"""App FastAPI de la herramienta, montada en ``/api/agpe`` (mismo origen que la web, D-003).

La app se crea sin leer el entorno: el contexto (ajustes, verificador del JWT, base, XM) se
arma en la primera petición que lo necesita. Así ``/salud`` responde aunque falte una variable,
y las pruebas inyectan un contexto falso.

Errores: siempre JSON ``{"error": {"codigo", "mensaje", "detalle"}}`` con mensajes en español.
Nunca se devuelven trazas, claves ni datos de otros usuarios.
"""

# Sin `from __future__ import annotations`: FastAPI resuelve las dependencias por anotación.

import logging
import os
from collections.abc import Callable
from dataclasses import asdict, dataclass, field
from datetime import UTC, datetime
from functools import cache
from typing import Annotated

from fastapi import Depends, FastAPI, File, Form, Header, Path, Query, Request, UploadFile
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse, Response

from agpe_api.ajustes import Ajustes, ErrorConfiguracion
from agpe_api.autenticacion import (
    ErrorAutenticacion,
    LlavesNoDisponibles,
    Usuario,
    VerificadorJWT,
    resolver_jwks,
    token_de_cabecera,
)
from agpe_api.correo import (
    VENTANA_CORREOS,
    AjustesCorreo,
    Enviador,
    EnviadorResend,
    ErrorCorreo,
    cupo_de_correos,
    mensaje_liquidacion,
)
from agpe_api.datos import BaseAgpe, Datos, Frontera, fila_liquidacion
from agpe_api.errores import ErrorApi
from agpe_api.liquidacion import (
    MAX_BYTES_PETICION,
    MENSAJE_ARCHIVO_GRANDE,
    VENTANA_LIMITE,
    ObtenerPrecios,
    calcular,
    leer_archivo,
    leer_periodo,
    leer_tarifa,
    revisar,
    revisar_limite,
)
from agpe_api.pdf import generar_pdf, nombre_archivo
from agpe_core import MOTOR_VERSION, desglose, generar_plantilla
from agpe_xm.almacen import ErrorAlmacen
from agpe_xm.cliente import ClienteXM
from agpe_xm.servicio import obtener_precios

log = logging.getLogger(__name__)

PREFIJO = "/api/agpe"
TIPO_XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"


def _error(estado: int, codigo: str, mensaje: str, detalle: list | None = None, **cab):
    return JSONResponse(
        status_code=estado,
        content={"error": {"codigo": codigo, "mensaje": mensaje, "detalle": detalle or []}},
        headers=cab or None,
    )


def _ahora() -> datetime:
    return datetime.now(UTC)


@dataclass
class Contexto:
    ajustes: Ajustes
    verificador: VerificadorJWT
    datos: Datos
    obtener_precios: ObtenerPrecios
    reloj: Callable[[], datetime] = field(default=_ahora)
    correo: Enviador | None = None
    """``None`` si no hay ``RESEND_API_KEY``: se liquida igual, sin enviar el PDF."""


def contexto_desde_entorno() -> Contexto:
    ajustes = Ajustes.desde_entorno(os.environ)
    datos = BaseAgpe(ajustes.supabase_url, ajustes.clave_secreta)
    cliente_xm = ClienteXM()
    ajustes_correo = AjustesCorreo.desde_entorno(os.environ)
    return Contexto(
        correo=None if ajustes_correo is None else EnviadorResend(ajustes_correo),
        ajustes=ajustes,
        verificador=VerificadorJWT(ajustes.emisor_jwt, resolver_jwks(ajustes.url_jwks)),
        datos=datos,
        obtener_precios=lambda periodo, ahora: obtener_precios(
            periodo, almacen=datos, cliente=cliente_xm, ahora=ahora
        ),
    )


def enviar_pdf(
    ctx: Contexto, usuario: Usuario, fila: dict, frontera: Frontera | None, motivo: str
) -> dict:
    """Envía el PDF de ``fila`` (con ``id``) al correo del usuario (6.2). Nunca lanza.

    Devuelve ``{"estado": ...}``: ``enviado`` (con ``para``), ``limite`` (con ``motivo``:
    ``usuario`` o ``dia``), ``sin_correo``, ``sin_configurar`` o ``fallo``.
    """
    if ctx.correo is None:
        return {"estado": "sin_configurar"}
    if not usuario.correo:
        return {"estado": "sin_correo"}
    ahora = ctx.reloj()
    try:
        envios = ctx.datos.envios_desde(ahora - VENTANA_CORREOS)
    except ErrorAlmacen as error:
        log.error("No se pudo contar los correos enviados: %s", error)
        return {"estado": "fallo"}
    sin_cupo = cupo_de_correos(envios, str(usuario.id))
    if sin_cupo:
        return {"estado": "limite", "motivo": sin_cupo}

    estado = "fallo"
    try:
        pdf = generar_pdf(fila, frontera, ahora)
        mensaje = mensaje_liquidacion(fila, usuario.correo, pdf, ctx.correo.sitio)
        # Al liquidar, la llave evita un correo doble si la petición se repite.
        llave = f"agpe-liquidacion-{fila['id']}" if motivo == "liquidar" else None
        ctx.correo.enviar(mensaje, idempotencia=llave)
        estado = "enviado"
    except ErrorCorreo as error:
        log.error("No se pudo enviar el correo de la liquidación %s: %s", fila.get("id"), error)
    except Exception:
        log.exception("Error al preparar el correo de la liquidación %s", fila.get("id"))
    try:
        ctx.datos.registrar_envio(
            {
                "usuario_id": str(usuario.id),
                "liquidacion_id": int(fila["id"]),
                "motivo": motivo,
                "estado": estado,
            }
        )
    except ErrorAlmacen as error:
        log.error("No se pudo registrar el envío: %s", error)
    if estado == "enviado":
        return {"estado": "enviado", "para": usuario.correo}
    return {"estado": "fallo"}


MENSAJES_REENVIO = {
    "limite_usuario": "Ya te enviamos 10 correos en las últimas 24 horas. Descarga el PDF.",
    "limite_dia": "Hoy se alcanzó el límite de correos de la herramienta. Descarga el PDF.",
    "sin_correo": "Tu cuenta no tiene un correo al que enviarlo. Descarga el PDF.",
    "sin_configurar": "El envío por correo no está disponible ahora. Descarga el PDF.",
    "fallo": "No pudimos enviar el correo. Inténtalo más tarde o descarga el PDF.",
}


def _base_caida(error: ErrorAlmacen, mensaje: str) -> ErrorApi:
    log.error("Base no disponible: %s", error)
    return ErrorApi(503, "base_no_disponible", mensaje)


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
        cabeceras = dict(error.cabeceras)
        if error.estado == 401:
            cabeceras["WWW-Authenticate"] = "Bearer"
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
        if request.method == "POST":
            # Antes de leer el cuerpo: sin tamaño declarado o con uno excesivo, no se procesa.
            # Sin Content-Length ni Transfer-Encoding el cuerpo mide 0 (RFC 9112, 6.3): así
            # llega a Vercel un POST sin cuerpo como «Enviármelo por correo». Lo que se rechaza
            # es un cuerpo por trozos sin tamaño declarado.
            largo = request.headers.get("content-length", "")
            if not largo and "transfer-encoding" not in request.headers:
                largo = "0"
            if not largo.isdigit():
                respuesta = _error(411, "sin_tamano", "La petición no indica su tamaño.")
            elif int(largo) > MAX_BYTES_PETICION:
                respuesta = _error(413, "archivo_grande", MENSAJE_ARCHIVO_GRANDE)
            else:
                respuesta = await siguiente(request)
        else:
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

    def usuario_autorizado(
        usuario: Annotated[Usuario, Depends(usuario_actual)],
        ctx: Annotated[Contexto, Depends(contexto)],
    ) -> Usuario:
        """El usuario de la sesión, si autorizó el tratamiento de datos en la versión vigente.

        Lo exige también el front (`AgpeRoute`), pero la API no se fía de él (8.3): sin
        autorización no se lee ni se liquida un archivo de energía.
        """
        try:
            vigente = ctx.datos.consentimiento_vigente(usuario.id)
        except ErrorAlmacen as error:
            raise _base_caida(error, "No pudimos leer tus datos. Inténtalo de nuevo.") from error
        if not vigente:
            raise ErrorApi(
                403,
                "sin_consentimiento",
                "Antes de continuar, autoriza el tratamiento de tus datos.",
            )
        return usuario

    def frontera_de(ctx: Contexto, usuario: Usuario) -> Frontera | None:
        try:
            return ctx.datos.frontera_de(usuario.id)
        except ErrorAlmacen as error:
            raise _base_caida(error, "No pudimos leer tus datos. Inténtalo de nuevo.") from error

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
        frontera = frontera_de(ctx, usuario)
        return {
            "usuario_id": str(usuario.id),
            "correo": usuario.correo,
            "frontera": None if frontera is None else asdict(frontera),
        }

    @app.get(f"{PREFIJO}/plantilla")
    def plantilla(
        _usuario: Annotated[Usuario, Depends(usuario_actual)],
        ctx: Annotated[Contexto, Depends(contexto)],
        periodo: Annotated[str | None, Query()] = None,
    ) -> Response:
        """Excel del mes para pegar la energía horaria."""
        mes = leer_periodo(periodo, ctx.reloj())
        return Response(
            content=generar_plantilla(mes),
            media_type=TIPO_XLSX,
            headers={
                "Content-Disposition": f'attachment; filename="plantilla-agpe-{mes.texto}.xlsx"'
            },
        )

    @app.get(f"{PREFIJO}/liquidaciones/{{liquidacion_id}}/pdf")
    def pdf_liquidacion(
        usuario: Annotated[Usuario, Depends(usuario_actual)],
        ctx: Annotated[Contexto, Depends(contexto)],
        liquidacion_id: Annotated[int, Path(ge=1, le=10**15)],
    ) -> Response:
        """PDF de una liquidación del usuario (6.1). Si no es suya, 404 como si no existiera."""
        try:
            fila = ctx.datos.liquidacion_de(usuario.id, liquidacion_id)
        except ErrorAlmacen as error:
            raise _base_caida(
                error, "No pudimos leer la liquidación. Inténtalo de nuevo."
            ) from error
        if fila is None:
            raise ErrorApi(404, "no_existe", "No encontramos esa liquidación en tu cuenta.")
        contenido = generar_pdf(fila, frontera_de(ctx, usuario), ctx.reloj())
        return Response(
            content=contenido,
            media_type="application/pdf",
            headers={"Content-Disposition": f'attachment; filename="{nombre_archivo(fila)}"'},
        )

    @app.post(f"{PREFIJO}/liquidaciones/{{liquidacion_id}}/enviar")
    def reenviar_pdf(
        usuario: Annotated[Usuario, Depends(usuario_actual)],
        ctx: Annotated[Contexto, Depends(contexto)],
        liquidacion_id: Annotated[int, Path(ge=1, le=10**15)],
    ) -> dict:
        """Vuelve a enviar el PDF al correo del usuario (6.2), dentro del límite diario."""
        try:
            fila = ctx.datos.liquidacion_de(usuario.id, liquidacion_id)
        except ErrorAlmacen as error:
            raise _base_caida(
                error, "No pudimos leer la liquidación. Inténtalo de nuevo."
            ) from error
        if fila is None:
            raise ErrorApi(404, "no_existe", "No encontramos esa liquidación en tu cuenta.")
        envio = enviar_pdf(ctx, usuario, fila, frontera_de(ctx, usuario), "reenvio")
        estado = envio["estado"]
        if estado == "enviado":
            return envio
        if estado == "limite":
            raise ErrorApi(429, "limite_correos", MENSAJES_REENVIO[f"limite_{envio['motivo']}"])
        codigos = {"sin_correo": 409, "sin_configurar": 503, "fallo": 502}
        raise ErrorApi(codigos[estado], f"correo_{estado}", MENSAJES_REENVIO[estado])

    @app.post(f"{PREFIJO}/revisar")
    def revisar_archivo(
        _usuario: Annotated[Usuario, Depends(usuario_autorizado)],
        ctx: Annotated[Contexto, Depends(contexto)],
        archivo: Annotated[UploadFile, File()],
    ) -> dict:
        """Mes y energía del archivo, para pedir el CU y el Cvm de ese mes (D-027).

        No consulta XM ni guarda nada: el archivo se lee en memoria y se descarta.
        """
        revision = revisar(leer_archivo(archivo.file), ctx.reloj())
        return {
            "periodo": revision.periodo.texto,
            "formato": revision.formato,
            "importacion_kwh": revision.importacion_kwh,
            "exportacion_kwh": revision.exportacion_kwh,
            "avisos": [aviso.model_dump(mode="json") for aviso in revision.avisos],
        }

    @app.post(f"{PREFIJO}/liquidar")
    def liquidar_mes(
        usuario: Annotated[Usuario, Depends(usuario_autorizado)],
        ctx: Annotated[Contexto, Depends(contexto)],
        archivo: Annotated[UploadFile, File()],
        periodo: Annotated[str, Form()],
        cu: Annotated[str, Form()],
        cvm: Annotated[str, Form()],
        contrib_pct: Annotated[str, Form()] = "0",
        ap_pct: Annotated[str, Form()] = "0",
    ) -> dict:
        """Calcula el mes y guarda solo los totales. La matriz se descarta al terminar."""
        ahora = ctx.reloj()
        mes = leer_periodo(periodo, ahora)
        tarifa = leer_tarifa(cu, cvm, contrib_pct, ap_pct)
        frontera = frontera_de(ctx, usuario)
        if frontera is None:
            raise ErrorApi(409, "sin_frontera", "Primero registra tu Cuenta/NIU.")
        try:
            recientes = ctx.datos.liquidaciones_desde(usuario.id, ahora - VENTANA_LIMITE)
        except ErrorAlmacen as error:
            raise _base_caida(error, "No pudimos leer tus datos. Inténtalo de nuevo.") from error
        revisar_limite(recientes, ahora)

        liquidacion = calcular(
            leer_archivo(archivo.file),
            mes,
            tarifa,
            obtener_precios=ctx.obtener_precios,
            config=ctx.ajustes.motor,
            ahora=ahora,
        )
        resultado = liquidacion.resultado
        try:
            liquidacion_id = ctx.datos.guardar_liquidacion(
                fila_liquidacion(
                    usuario.id, frontera.id, resultado, liquidacion.precios_cargados_en
                )
            )
        except ErrorAlmacen as error:
            raise _base_caida(
                error, "No pudimos guardar la liquidación. Inténtalo de nuevo."
            ) from error

        # El cálculo ya está guardado: si el correo falla, el resultado se muestra igual.
        guardada = {
            **fila_liquidacion(usuario.id, frontera.id, resultado, liquidacion.precios_cargados_en),
            "id": liquidacion_id,
            "creado_en": ahora.isoformat(),
        }
        correo = enviar_pdf(ctx, usuario, guardada, frontera, "liquidar")

        return {
            "id": liquidacion_id,
            "correo": correo,
            "resultado": resultado.model_dump(mode="json"),
            "desglose": [renglon.model_dump(mode="json") for renglon in desglose(resultado)],
            "precios": {
                "origen": liquidacion.origen_precios.value,
                "cargados_en": liquidacion.precios_cargados_en.isoformat(),
            },
        }

    return app
