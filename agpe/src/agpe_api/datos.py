"""Acceso de la API al esquema ``agpe`` con la clave secreta (PostgREST).

La clave secreta salta las políticas RLS, así que **cada consulta filtra por el usuario del JWT**
(``usuario_id``). Nunca se filtra por un dato que mande el navegador.

``BaseAgpe`` extiende ``SupabaseREST`` (precios y agentes, Fase 3) con fronteras y liquidaciones.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date, datetime
from typing import Protocol
from uuid import UUID

from agpe_core import Periodo, ResultadoLiquidacion
from agpe_xm.almacen import Almacen, ErrorAlmacen, SupabaseREST


@dataclass(frozen=True)
class Frontera:
    id: int
    niu: str
    codigo_frontera_sic: str | None
    operador_red: str | None
    mercado: str | None
    comercializador_codigo: str
    comercializador_nombre: str
    nivel_tension: int | None
    capacidad_kw: float
    propiedad_activo: str | None


COLUMNAS_FRONTERA = (
    "id,niu,codigo_frontera_sic,operador_red,mercado,comercializador_codigo,"
    "comercializador_nombre,nivel_tension,capacidad_kw,propiedad_activo"
)


# Versión vigente de la política de datos. Debe ser la misma de
# src/features/liquidacionagpe/lib/consentimiento.ts (una prueba lo comprueba).
POLITICA_VERSION = "2026-12-18-provisional"


COLUMNAS_LIQUIDACION = (
    "id,periodo,modo,imp,exp,exc1,exc2,cu,cvm,contrib_pct,ap_pct,energia_neta_cu,cobro_cvm,"
    "valor_exc2,ve,base_contrib_ap,contribucion,ap,total,provisional,preliminar,avisos,"
    "motor_version,creado_en,precios_cargados_en"
)


class Datos(Almacen, Protocol):
    """Lo que la API necesita de la base, además de los precios."""

    def frontera_de(self, usuario_id: UUID) -> Frontera | None: ...
    def consentimiento_vigente(self, usuario_id: UUID) -> bool: ...
    def guardar_liquidacion(self, fila: dict) -> int: ...
    def liquidaciones_desde(self, usuario_id: UUID, desde: datetime) -> list[datetime]: ...
    def liquidacion_de(self, usuario_id: UUID, liquidacion_id: int) -> dict | None: ...
    def envios_desde(self, desde: datetime) -> list[dict]: ...
    def registrar_envio(self, fila: dict) -> None: ...


class BaseAgpe(SupabaseREST):
    def frontera_de(self, usuario_id: UUID) -> Frontera | None:
        filas = self._pedir(
            "GET",
            "fronteras",
            [("select", COLUMNAS_FRONTERA), ("usuario_id", f"eq.{usuario_id}"), ("limit", "1")],
        )
        if not filas:
            return None
        fila = filas[0]
        return Frontera(**{**fila, "capacidad_kw": float(fila["capacidad_kw"])})

    def consentimiento_vigente(self, usuario_id: UUID) -> bool:
        """Si el último registro de tratamiento de datos del usuario lo acepta en la versión
        vigente de la política (el mismo criterio que el front, 8.3)."""
        filas = self._pedir(
            "GET",
            "consentimientos",
            [
                ("select", "version_politica,aceptado"),
                ("usuario_id", f"eq.{usuario_id}"),
                ("tipo", "eq.tratamiento_datos"),
                ("order", "registrado_en.desc,id.desc"),
                ("limit", "1"),
            ],
        )
        return bool(
            filas and filas[0]["aceptado"] and filas[0]["version_politica"] == POLITICA_VERSION
        )

    def guardar_liquidacion(self, fila: dict) -> int:
        """Inserta la liquidación y devuelve su id."""
        creadas = self._pedir(
            "POST", "liquidaciones", [("select", "id")], [fila], prefer="return=representation"
        )
        if not creadas:
            raise ErrorAlmacen("Supabase no devolvió el id de la liquidación.")
        return int(creadas[0]["id"])

    def liquidacion_de(self, usuario_id: UUID, liquidacion_id: int) -> dict | None:
        """La liquidación ``liquidacion_id`` si es del usuario; si no, ``None``."""
        filas = self._pedir(
            "GET",
            "liquidaciones",
            [
                ("select", COLUMNAS_LIQUIDACION),
                ("id", f"eq.{int(liquidacion_id)}"),
                ("usuario_id", f"eq.{usuario_id}"),
                ("limit", "1"),
            ],
        )
        return filas[0] if filas else None

    def envios_desde(self, desde: datetime) -> list[dict]:
        """Correos con el PDF desde ``desde``, de todos los usuarios (solo ``usuario_id``)."""
        filas = self._pedir(
            "GET",
            "envios_correo",
            [
                ("select", "usuario_id"),
                ("creado_en", f"gte.{desde.isoformat()}"),
                ("limit", "1000"),
            ],
        )
        return list(filas or [])

    def registrar_envio(self, fila: dict) -> None:
        self._pedir("POST", "envios_correo", [], [fila], prefer="return=minimal")

    def liquidaciones_desde(self, usuario_id: UUID, desde: datetime) -> list[datetime]:
        """Cuándo se crearon las liquidaciones del usuario desde ``desde``, en orden (máx. 100)."""
        filas = self._pedir(
            "GET",
            "liquidaciones",
            [
                ("select", "creado_en"),
                ("usuario_id", f"eq.{usuario_id}"),
                ("creado_en", f"gte.{desde.isoformat()}"),
                ("order", "creado_en.asc"),
                ("limit", "100"),
            ],
        )
        return [datetime.fromisoformat(fila["creado_en"]) for fila in filas or []]


def fila_liquidacion(
    usuario_id: UUID,
    frontera_id: int,
    resultado: ResultadoLiquidacion,
    precios_cargados_en: datetime,
) -> dict:
    """Fila de ``agpe.liquidaciones``: solo totales y metadatos, nunca la matriz horaria."""
    periodo = Periodo.desde_texto(resultado.periodo)
    return {
        "usuario_id": str(usuario_id),
        "frontera_id": frontera_id,
        "periodo": date(periodo.anio, periodo.mes, 1).isoformat(),
        "modo": resultado.modo.value,
        "asignacion": resultado.asignacion.value,
        "regla_tope": resultado.regla_tope.value,
        **{campo: getattr(resultado, campo) for campo in CAMPOS_NUMERICOS},
        "mcm": resultado.mcm,
        "hora_corte": resultado.hora_corte.isoformat() if resultado.hora_corte else None,
        "horas_con_tope": resultado.horas_con_tope,
        "horas_sin_precio": len(resultado.horas_sin_precio),
        "dias_faltantes": [dia.isoformat() for dia in resultado.dias_faltantes],
        "provisional": resultado.provisional,
        "preliminar": resultado.preliminar,
        "avisos": [aviso.model_dump() for aviso in resultado.avisos],
        "motor_version": resultado.motor_version,
        "precios_cargados_en": precios_cargados_en.isoformat(),
    }


CAMPOS_NUMERICOS = (
    "imp",
    "exp",
    "exc1",
    "exc2",
    "cu",
    "cvm",
    "contrib_pct",
    "ap_pct",
    "energia_neta_cu",
    "cobro_cvm",
    "valor_exc2",
    "ve",
    "base_contrib_ap",
    "contribucion",
    "ap",
    "total",
)
