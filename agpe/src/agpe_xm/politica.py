"""Cuándo usar la copia guardada y cuándo ir a XM (D-023). Lógica pura, sin red.

- Ventana: el mes en curso y los 12 meses cerrados anteriores. Lo que sale de la ventana
  (el «mes 13») se borra.
- Un mes de la ventana se guarda. Fuera de la ventana se consulta a XM sin guardar.
- Los precios de un mes son definitivos desde el día 8 del mes siguiente (D-017). Una copia
  cargada desde esa fecha y completa no se vuelve a pedir. Una copia anterior (preliminar) o
  incompleta se refresca si tiene más de ``VIGENCIA_COPIA``.
"""

from __future__ import annotations

from datetime import date, datetime, timedelta, timezone
from enum import StrEnum

from agpe_core import Periodo
from agpe_core.calculo import DIA_PRECIOS_DEFINITIVOS

ZONA_COLOMBIA = timezone(timedelta(hours=-5), "COT")
"""Colombia no tiene horario de verano: UTC−5 fijo (evita depender de ``tzdata`` en Windows)."""

MESES_CERRADOS_EN_VENTANA = 12
VIGENCIA_COPIA = timedelta(hours=6)
"""Edad máxima de una copia preliminar o incompleta antes de volver a pedirla a XM."""


class Accion(StrEnum):
    USAR_COPIA = "usar_copia"
    DESCARGAR_Y_GUARDAR = "descargar_y_guardar"
    DESCARGAR_SIN_GUARDAR = "descargar_sin_guardar"


class MesFuturo(ValueError):
    """El mes pedido aún no empieza: XM no tiene precios."""


def hoy_colombia(ahora: datetime) -> date:
    if ahora.tzinfo is None:
        raise ValueError("La hora debe tener zona horaria.")
    return ahora.astimezone(ZONA_COLOMBIA).date()


def _mes_siguiente(periodo: Periodo) -> Periodo:
    if periodo.mes == 12:
        return Periodo(anio=periodo.anio + 1, mes=1)
    return Periodo(anio=periodo.anio, mes=periodo.mes + 1)


def _restar_meses(dia: date, meses: int) -> date:
    total = dia.year * 12 + (dia.month - 1) - meses
    return date(total // 12, total % 12 + 1, 1)


def inicio_ventana(ahora: datetime) -> date:
    """Primer día del mes más antiguo que se conserva. Lo anterior es el «mes 13» y se borra."""
    return _restar_meses(hoy_colombia(ahora), MESES_CERRADOS_EN_VENTANA)


def meses_de_ventana(ahora: datetime) -> list[Periodo]:
    """Los 12 meses cerrados, del más antiguo al más reciente, más el mes en curso al final."""
    inicio = inicio_ventana(ahora)
    meses = []
    for i in range(MESES_CERRADOS_EN_VENTANA + 1):
        total = inicio.year * 12 + (inicio.month - 1) + i
        meses.append(Periodo(anio=total // 12, mes=total % 12 + 1))
    return meses


def fecha_definitiva(periodo: Periodo) -> date:
    """Desde este día los precios del mes son definitivos (TXF)."""
    siguiente = _mes_siguiente(periodo)
    return date(siguiente.anio, siguiente.mes, DIA_PRECIOS_DEFINITIVOS)


def es_definitiva(periodo: Periodo, cargado_en: datetime) -> bool:
    return hoy_colombia(cargado_en) >= fecha_definitiva(periodo)


def decidir(
    periodo: Periodo,
    ahora: datetime,
    *,
    cargado_en: datetime | None,
    completa: bool,
) -> Accion:
    """Qué hacer con un mes, dada la copia guardada (``cargado_en`` = None si no hay)."""
    hoy = hoy_colombia(ahora)
    primero = date(periodo.anio, periodo.mes, 1)
    if primero > hoy:
        raise MesFuturo(f"El mes {periodo.texto} aún no empieza: no hay precios de XM.")
    if primero < inicio_ventana(ahora):
        return Accion.DESCARGAR_SIN_GUARDAR
    if cargado_en is None:
        return Accion.DESCARGAR_Y_GUARDAR
    if completa and es_definitiva(periodo, cargado_en):
        return Accion.USAR_COPIA
    if ahora - cargado_en >= VIGENCIA_COPIA:
        return Accion.DESCARGAR_Y_GUARDAR
    if not es_definitiva(periodo, cargado_en) and hoy >= fecha_definitiva(periodo):
        return Accion.DESCARGAR_Y_GUARDAR
    return Accion.USAR_COPIA
