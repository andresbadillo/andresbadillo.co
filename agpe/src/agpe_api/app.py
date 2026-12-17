"""App FastAPI de la herramienta, montada en ``/api/agpe`` (mismo origen que la web, D-003).

La app se crea sin leer el entorno: el contexto (ajustes, verificador del JWT, base) se arma en
la primera petición que lo necesita. Así ``/salud`` responde aunque falte una variable, y las
pruebas inyectan un contexto falso.

Errores: siempre JSON ``{"error": {"codigo", "mensaje", "detalle"}}`` con mensajes en español.
Nunca se devuelven trazas, claves ni datos de otros usuarios.
"""

# Sin `from __future__ import annotations`: FastAPI resuelve las dependencias por anotación.

import logging
import os
from collections.abc import Callable
from dataclasses import dataclass, field
from datetime import UTC, datetime
from functools import cache
from typing import Annotated

from fastapi import Depends, FastAPI, Header, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from agpe_api.ajustes import Ajustes, ErrorConfiguracion
from agpe_api.autenticacion import (
    ErrorAutenticacion,
    LlavesNoDisponibles,
    Usuario,
    VerificadorJWT,
    resolver_jwks,
    token_de_cabecera,
)
from agpe_api.datos import BaseAgpe, Datos
from agpe_core import MOTOR_VERSION
from agpe_xm.almacen import ErrorAlmacen

log = logging.getLogger(__name__)

PREFIJO = "/api/agpe"


class ErrorApi(Exception):
    def __init__(self, estado: int, codigo: str, mensaje: str, detalle: list[str] | None = None):
        super().__init__(mensaje)
        self.estado = estado
        self.codigo = codigo
        self.mensaje = mensaje
        self.detalle = detalle or []


def _error(estado: int, codigo: str, mensaje: str, detalle: list[str] | None = None, **cab):
    return JSONResponse(
        status_code=estado,
        content={"error": {"codigo": codigo, "mensaje": mensaje, "detalle": detalle or []}},
        headers=cab or None,
    )


@dataclass
class Contexto:
    ajustes: Ajustes
    verificador: VerificadorJWT
    datos: Datos
    reloj: Callable[[], datetime] = field(default=lambda: datetime.now(UTC))


def contexto_desde_entorno() -> Contexto:
    ajustes = Ajustes.desde_entorno(os.environ)
    return Contexto(
        ajustes=ajustes,
        verificador=VerificadorJWT(ajustes.emisor_jwt, resolver_jwks(ajustes.url_jwks)),
        datos=BaseAgpe(ajustes.supabase_url, ajustes.clave_secreta),
    )


def crear_app(proveedor: Callable[[], Contexto] | None = None) -> FastAPI:
    """``proveedor`` arma el contexto; por defecto, desde el entorno y una sola vez."""
    obtener_contexto = cache(proveedor or contexto_desde_entorno)

    app = FastAPI(
        title="Liquidación AGPE",
        docs_url=None,
        redoc_url=None,
        openapi_url=None,
    )

    # -- manejo de errores -------------------------------------------------------------------

    @app.exception_handler(ErrorApi)
    async def _error_api(_: Request, error: ErrorApi):
        cabeceras = {"WWW-Authenticate": "Bearer"} if error.estado == 401 else {}
        return _error(error.estado, error.codigo, error.mensaje, error.detalle, **cabeceras)

    @app.exception_handler(RequestValidationError)
    async def _error_validacion(_: Request, error: RequestValidationError):
        detalle = []
        for item in error.errors():
            campo = ".".join(str(p) for p in item.get("loc", ()) if p not in ("body", "query"))
            detalle.append(f"{campo}: {item.get('msg', 'valor inválido')}")
        return _error(422, "datos_invalidos", "Revisa los datos enviados.", detalle[:10])

    @app.exception_handler(Exception)
    async def _error_inesperado(_: Request, error: Exception):
        log.exception("Error inesperado en la API", exc_info=error)
        return _error(500, "error_interno", "Algo falló de nuestro lado. Inténtalo de nuevo.")

    @app.middleware("http")
    async def _sin_cache(request: Request, siguiente):
        respuesta = await siguiente(request)
        # Respuestas con datos del usuario: que ningún proxy ni navegador las guarde.
        respuesta.headers.setdefault("Cache-Control", "no-store")
        return respuesta

    # -- dependencias ------------------------------------------------------------------------

    def contexto() -> Contexto:
        try:
            return obtener_contexto()
        except ErrorConfiguracion as error:
            log.error("Configuración incompleta de la API: %s", error)
            raise ErrorApi(
                503, "no_configurado", "El servicio no está disponible en este momento."
            ) from error

    def usuario_actual(
        ctx: Annotated[Contexto, Depends(contexto)],
        authorization: Annotated[str | None, Header()] = None,
    ) -> Usuario:
        try:
            return ctx.verificador.verificar(token_de_cabecera(authorization))
        except ErrorAutenticacion as error:
            raise ErrorApi(401, "sin_sesion", str(error)) from error
        except LlavesNoDisponibles as error:
            log.error("JWKS no disponible: %s", error)
            raise ErrorApi(
                503, "auth_no_disponible", "No pudimos verificar tu sesión. Inténtalo de nuevo."
            ) from error

    # -- rutas -------------------------------------------------------------------------------

    @app.get(f"{PREFIJO}/salud")
    def salud() -> dict:
        """Sin sesión ni base: sirve para medir el arranque en frío (4.4)."""
        return {"ok": True, "motor_version": MOTOR_VERSION}

    @app.get(f"{PREFIJO}/sesion")
    def sesion(
        usuario: Annotated[Usuario, Depends(usuario_actual)],
        ctx: Annotated[Contexto, Depends(contexto)],
    ) -> dict:
        """Quién es el usuario y si ya registró su frontera."""
        try:
            frontera = ctx.datos.frontera_de(usuario.id)
        except ErrorAlmacen as error:
            log.error("Base no disponible: %s", error)
            raise ErrorApi(
                503, "base_no_disponible", "No pudimos leer tus datos. Inténtalo de nuevo."
            ) from error
        return {
            "usuario_id": str(usuario.id),
            "correo": usuario.correo,
            "frontera": None if frontera is None else frontera.__dict__,
        }

    return app
