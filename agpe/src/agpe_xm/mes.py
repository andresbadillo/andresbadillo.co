"""Precios de XM de un mes completo, listos para el motor y para guardar."""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from datetime import date, datetime

import numpy as np

from agpe_core import Periodo, PreciosBolsa, TopeEscasez
from agpe_core.tipos import HORAS_DIA
from agpe_xm.cliente import ClienteXM

METRICAS_HORARIAS = {"bolsa": "PrecBolsNaci", "transaccion": "PrecTransBolsa"}
METRICAS_DIARIAS = {
    "activacion": "PrecEscaAct",
    "ponderado": "PrecEscaPon",
    "escasez_071": "PrecEsca",
    "marginal": "PrecEscaMarg",
    "inferior": "PrecEscaInf",
    "superior": "PrecEscaSup",
}
METRICA_MC = "MC"


@dataclass(frozen=True)
class PreciosMes:
    """Precios de un mes. ``NaN`` = XM aún no publica ese dato.

    - ``bolsa`` y ``transaccion``: forma (días, 24). La transacción solo existe en horas con
      escasez activada.
    - Diarios (``activacion``, ``ponderado`` y los de trazabilidad): forma (días,).
    - ``mc``: MC del mes, o ``None``.
    - ``cargado_en``: cuándo se trajeron de XM (si vienen de la base, la carga más antigua).
    """

    periodo: Periodo
    bolsa: np.ndarray
    transaccion: np.ndarray
    diarios: dict[str, np.ndarray]
    mc: float | None
    cargado_en: datetime
    fuente: str = field(default="xm")

    def __post_init__(self) -> None:
        n = self.periodo.num_dias
        if self.bolsa.shape != (n, HORAS_DIA) or self.transaccion.shape != (n, HORAS_DIA):
            raise ValueError(f"Los precios horarios deben tener forma ({n}, {HORAS_DIA}).")
        if set(self.diarios) != set(METRICAS_DIARIAS):
            raise ValueError("Faltan o sobran precios diarios.")
        for nombre, valores in self.diarios.items():
            if valores.shape != (n,):
                raise ValueError(f"El precio diario {nombre} debe tener forma ({n},).")

    # -- vistas para el motor ----------------------------------------------------------------

    def precios_bolsa(self) -> PreciosBolsa:
        return PreciosBolsa(self.periodo, self.bolsa, self.transaccion)

    @property
    def activacion(self) -> np.ndarray:
        """Precio de escasez de activación por día (D-025).

        Usa ``PrecEscaAct`` de XM. Los días sin ese dato (XM no lo publicó de mar-2025 a
        abr-2026) lo derivan como el mayor entre ``PrecEsca`` (Res. 071), ``PrecEscaMarg`` y
        ``PrecEscaInf``. Donde XM sí lo publica, la derivación coincide todos los días: antes del
        vacío con la Res. 140 de 2017 (sin inferior) y después con la Res. 101 097 de 2026.
        """
        derivada = np.fmax(
            np.fmax(self.diarios["escasez_071"], self.diarios["marginal"]),
            self.diarios["inferior"],
        )
        publicada = self.diarios["activacion"]
        return np.where(np.isfinite(publicada), publicada, derivada)

    @property
    def dias_activacion_derivada(self) -> list[int]:
        """Días del mes (1..n) cuyo precio de activación salió de la derivación."""
        derivados = ~np.isfinite(self.diarios["activacion"]) & np.isfinite(self.activacion)
        return [int(i) + 1 for i in np.flatnonzero(derivados)]

    def tope_escasez(self) -> TopeEscasez:
        return TopeEscasez(self.periodo, self.activacion, self.diarios["ponderado"])

    # -- cobertura ---------------------------------------------------------------------------

    @property
    def dias_con_bolsa(self) -> int:
        """Días con las 24 horas de precio de bolsa."""
        return int(np.all(np.isfinite(self.bolsa), axis=1).sum())

    @property
    def completo(self) -> bool:
        """Todos los días con bolsa y tope, y el MC publicado."""
        tope = np.isfinite(self.activacion) & np.isfinite(self.diarios["ponderado"])
        return (
            self.dias_con_bolsa == self.periodo.num_dias
            and bool(tope.all())
            and self.mc is not None
        )

    @property
    def vacio(self) -> bool:
        return self.dias_con_bolsa == 0 and not np.isfinite(self.bolsa).any()


def _matriz_horaria(periodo: Periodo, datos: dict[date, list[float | None]]) -> np.ndarray:
    matriz = np.full((periodo.num_dias, HORAS_DIA), np.nan)
    for dia, horas in datos.items():
        if periodo.contiene(dia):
            matriz[dia.day - 1] = [np.nan if v is None else v for v in horas]
    return matriz


def _vector_diario(periodo: Periodo, datos: dict[date, float | None]) -> np.ndarray:
    vector = np.full(periodo.num_dias, np.nan)
    for dia, valor in datos.items():
        if periodo.contiene(dia) and valor is not None:
            vector[dia.day - 1] = valor
    return vector


def descargar_mes(cliente: ClienteXM, periodo: Periodo, ahora: datetime) -> PreciosMes:
    """Trae de XM los 9 datos del mes en paralelo (unas 9 consultas, ~1 s).

    Lanza ``ErrorXM`` si alguna consulta falla: no se arma un mes a medias.
    """
    inicio, fin = periodo.dias[0], periodo.dias[-1]
    with ThreadPoolExecutor(max_workers=9) as hilos:
        horarias = {
            nombre: hilos.submit(cliente.horaria, metrica, inicio, fin)
            for nombre, metrica in METRICAS_HORARIAS.items()
        }
        diarias = {
            nombre: hilos.submit(cliente.diaria, metrica, inicio, fin)
            for nombre, metrica in METRICAS_DIARIAS.items()
        }
        mensual = hilos.submit(cliente.mensual, METRICA_MC, inicio, fin)
        resultados_h = {nombre: futuro.result() for nombre, futuro in horarias.items()}
        resultados_d = {nombre: futuro.result() for nombre, futuro in diarias.items()}
        mc = mensual.result().get(inicio)
    return PreciosMes(
        periodo=periodo,
        bolsa=_matriz_horaria(periodo, resultados_h["bolsa"]),
        transaccion=_matriz_horaria(periodo, resultados_h["transaccion"]),
        diarios={n: _vector_diario(periodo, d) for n, d in resultados_d.items()},
        mc=mc,
        cargado_en=ahora,
    )
