"""Precios para una liquidación: copia guardada o XM, según la política (D-023)."""

from __future__ import annotations

import logging
from collections.abc import Callable
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from enum import StrEnum

from agpe_core import Periodo
from agpe_xm import politica
from agpe_xm.almacen import Almacen, ErrorAlmacen, es_agente_de_interes
from agpe_xm.cliente import ClienteXM, ErrorXM
from agpe_xm.mes import PreciosMes, descargar_mes

log = logging.getLogger(__name__)

VIGENCIA_AGENTES = timedelta(days=7)


class Origen(StrEnum):
    COPIA = "copia"
    XM = "xm"
    COPIA_SIN_XM = "copia_sin_xm"
    """XM falló y se usó la copia guardada, aunque tocaba refrescarla."""


class PreciosNoDisponibles(RuntimeError):
    """XM falló y no hay copia guardada del mes: no se puede liquidar."""


@dataclass(frozen=True)
class ResultadoPrecios:
    precios: PreciosMes
    origen: Origen
    guardado: bool = False
    """True si esta consulta guardó los precios en la base."""

    @property
    def fecha_precios(self) -> date:
        """Día (hora de Colombia) en que se trajeron de XM: el motor la usa para «preliminar»."""
        return politica.hoy_colombia(self.precios.cargado_en)


def obtener_precios(
    periodo: Periodo, *, almacen: Almacen, cliente: ClienteXM, ahora: datetime
) -> ResultadoPrecios:
    """Precios del mes para liquidar.

    Lanza ``politica.MesFuturo`` si el mes aún no empieza y ``PreciosNoDisponibles`` si XM
    falla sin copia de respaldo. Un fallo al guardar no impide liquidar: se registra y sigue.
    """
    en_ventana = date(periodo.anio, periodo.mes, 1) >= politica.inicio_ventana(ahora)
    copia = almacen.leer_mes(periodo) if en_ventana else None
    accion = politica.decidir(
        periodo,
        ahora,
        cargado_en=copia.cargado_en if copia else None,
        completa=bool(copia and copia.completo),
    )
    if accion is politica.Accion.USAR_COPIA and copia is not None:
        return ResultadoPrecios(copia, Origen.COPIA)

    try:
        nuevos = descargar_mes(cliente, periodo, ahora)
    except ErrorXM as error:
        if copia is not None:
            log.warning("XM no respondió para %s; se usa la copia: %s", periodo.texto, error)
            return ResultadoPrecios(copia, Origen.COPIA_SIN_XM)
        raise PreciosNoDisponibles(
            f"XM no está respondiendo y no hay precios guardados de {periodo.texto}. "
            "Intenta de nuevo en unos minutos."
        ) from error

    guardado = False
    if accion is politica.Accion.DESCARGAR_Y_GUARDAR and not nuevos.vacio:
        try:
            almacen.guardar_mes(nuevos)
            almacen.purgar_antes_de(politica.inicio_ventana(ahora))
            guardado = True
        except ErrorAlmacen as error:
            log.error("No se pudieron guardar los precios de %s: %s", periodo.texto, error)
    return ResultadoPrecios(nuevos, Origen.XM, guardado)


def asegurar_agentes(
    *, almacen: Almacen, cliente: ClienteXM, ahora: datetime, forzar: bool = False
) -> int | None:
    """Refresca la lista de agentes si tiene más de 7 días. Devuelve cuántos guardó, o None."""
    cargados = almacen.agentes_cargados_en()
    if not forzar and cargados is not None and ahora - cargados < VIGENCIA_AGENTES:
        return None
    return almacen.guardar_agentes(cliente.agentes(), ahora)


@dataclass(frozen=True)
class MesCargado:
    periodo: Periodo
    dias_con_bolsa: int
    completo: bool


def cargar_ventana(
    *,
    almacen: Almacen | None,
    cliente: ClienteXM,
    ahora: datetime,
    al_avanzar: Callable[[MesCargado], None] | None = None,
) -> tuple[list[MesCargado], int | None]:
    """Carga inicial (3.3): los 12 meses cerrados y el mes en curso, más los agentes.

    Con ``almacen=None`` solo descarga y cuenta (prueba en seco, sin escribir nada).
    Al final borra lo anterior a la ventana. Devuelve los meses y cuántos agentes guardó.
    """
    cargados = []
    for periodo in politica.meses_de_ventana(ahora):
        precios = descargar_mes(cliente, periodo, ahora)
        if almacen is not None and not precios.vacio:
            almacen.guardar_mes(precios)
        mes = MesCargado(periodo, precios.dias_con_bolsa, precios.completo)
        cargados.append(mes)
        if al_avanzar:
            al_avanzar(mes)
    if almacen is None:
        return cargados, sum(es_agente_de_interes(a) for a in cliente.agentes())
    almacen.purgar_antes_de(politica.inicio_ventana(ahora))
    agentes = asegurar_agentes(almacen=almacen, cliente=cliente, ahora=ahora, forzar=True)
    return cargados, agentes
