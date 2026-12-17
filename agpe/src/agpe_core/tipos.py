"""Tipos de entrada y salida del motor.

Convenciones:
- Energía en kWh y precios en COP/kWh.
- Las matrices horarias son arreglos numpy de forma (días del mes, 24). La columna 0 es la
  hora 1 (00:00-01:00), igual que ``Hour01`` en XM.
- ``NaN`` en un precio significa «sin dato».
"""

from __future__ import annotations

import calendar
import re
from dataclasses import dataclass, field
from datetime import date, datetime

import numpy as np
from pydantic import BaseModel, ConfigDict, Field

from agpe_core.config import Asignacion, Modo, ReglaTope

HORAS_DIA = 24
_PERIODO_RE = re.compile(r"^(\d{4})-(\d{2})$")


class Periodo(BaseModel):
    """Mes calendario que se liquida."""

    model_config = ConfigDict(frozen=True)

    anio: int = Field(ge=2000, le=2100)
    mes: int = Field(ge=1, le=12)

    @classmethod
    def desde_texto(cls, texto: str) -> Periodo:
        """Lee ``AAAA-MM``."""
        coincidencia = _PERIODO_RE.match(texto.strip())
        if not coincidencia:
            raise ValueError(f"El periodo debe tener el formato AAAA-MM; llegó «{texto}».")
        return cls(anio=int(coincidencia.group(1)), mes=int(coincidencia.group(2)))

    @property
    def texto(self) -> str:
        return f"{self.anio:04d}-{self.mes:02d}"

    @property
    def num_dias(self) -> int:
        return calendar.monthrange(self.anio, self.mes)[1]

    @property
    def dias(self) -> list[date]:
        return [date(self.anio, self.mes, d) for d in range(1, self.num_dias + 1)]

    def contiene(self, dia: date) -> bool:
        return dia.year == self.anio and dia.month == self.mes


class Tarifa(BaseModel):
    """Valores que el usuario copia de su factura."""

    model_config = ConfigDict(frozen=True)

    cu: float = Field(ge=0, allow_inf_nan=False, description="CU (componente variable), COP/kWh")
    cvm: float = Field(ge=0, allow_inf_nan=False, description="Cvm,i,j (comercialización), COP/kWh")
    contrib_pct: float = Field(
        default=0, ge=0, le=100, allow_inf_nan=False, description="Contribución, % entre 0 y 100"
    )
    ap_pct: float = Field(
        default=0, ge=0, le=100, allow_inf_nan=False, description="Alumbrado público, % 0-100"
    )


class Parametros(BaseModel):
    """Qué se liquida y con qué convenciones."""

    model_config = ConfigDict(frozen=True)

    periodo: Periodo
    asignacion: Asignacion = Asignacion.CRONOLOGICA
    regla_tope: ReglaTope = ReglaTope.ACTIVACION


def _como_matriz(valor: object, filas: int, nombre: str) -> np.ndarray:
    arreglo = np.asarray(valor, dtype=np.float64)
    if arreglo.shape != (filas, HORAS_DIA):
        raise ValueError(f"{nombre} debe tener forma ({filas}, 24); tiene {arreglo.shape}.")
    return arreglo


def _como_vector(valor: object, filas: int, nombre: str) -> np.ndarray:
    arreglo = np.asarray(valor, dtype=np.float64)
    if arreglo.shape != (filas,):
        raise ValueError(f"{nombre} debe tener forma ({filas},); tiene {arreglo.shape}.")
    return arreglo


def _sin_negativos(arreglo: np.ndarray, nombre: str) -> None:
    if np.any(arreglo[~np.isnan(arreglo)] < 0):
        raise ValueError(f"{nombre} no puede tener valores negativos.")


@dataclass(frozen=True)
class MatrizEnergia:
    """Energía horaria del mes ya validada. Los días ausentes valen 0 y se marcan."""

    periodo: Periodo
    imp: np.ndarray
    """kWhR (importada de la red), forma (días, 24)."""
    exp: np.ndarray
    """kWhD (entregada a la red), forma (días, 24)."""
    dias_con_imp: np.ndarray = field(default=None)  # type: ignore[assignment]
    dias_con_exp: np.ndarray = field(default=None)  # type: ignore[assignment]

    def __post_init__(self) -> None:
        n = self.periodo.num_dias
        imp = _como_matriz(self.imp, n, "La importación")
        exp = _como_matriz(self.exp, n, "La exportación")
        for arreglo, nombre in ((imp, "La importación"), (exp, "La exportación")):
            if not np.all(np.isfinite(arreglo)):
                raise ValueError(f"{nombre} no puede tener celdas vacías ni infinitas.")
            _sin_negativos(arreglo, nombre)
        con_imp = np.ones(n, dtype=bool) if self.dias_con_imp is None else self.dias_con_imp
        con_exp = np.ones(n, dtype=bool) if self.dias_con_exp is None else self.dias_con_exp
        con_imp = np.asarray(con_imp, dtype=bool)
        con_exp = np.asarray(con_exp, dtype=bool)
        if con_imp.shape != (n,) or con_exp.shape != (n,):
            raise ValueError(f"Las marcas de días presentes deben tener forma ({n},).")
        object.__setattr__(self, "imp", imp)
        object.__setattr__(self, "exp", exp)
        object.__setattr__(self, "dias_con_imp", con_imp)
        object.__setattr__(self, "dias_con_exp", con_exp)

    @property
    def dias_faltantes(self) -> list[date]:
        """Días a los que les falta la fila de importación o la de exportación."""
        completos = self.dias_con_imp & self.dias_con_exp
        return [dia for dia, ok in zip(self.periodo.dias, completos, strict=True) if not ok]


@dataclass(frozen=True)
class PreciosBolsa:
    """Precios horarios del mes, en COP/kWh. ``NaN`` = sin dato."""

    periodo: Periodo
    precio_bolsa: np.ndarray
    """``PrecBolsNaci`` de XM, forma (días, 24)."""
    precio_transaccion: np.ndarray = field(default=None)  # type: ignore[assignment]
    """``PrecTransBolsa`` de XM; solo existe en horas con escasez activada. Forma (días, 24)."""

    def __post_init__(self) -> None:
        n = self.periodo.num_dias
        bolsa = _como_matriz(self.precio_bolsa, n, "El precio de bolsa")
        if self.precio_transaccion is None:
            transaccion = np.full((n, HORAS_DIA), np.nan)
        else:
            transaccion = _como_matriz(self.precio_transaccion, n, "El precio de transacción")
        _sin_negativos(bolsa, "El precio de bolsa")
        _sin_negativos(transaccion, "El precio de transacción")
        object.__setattr__(self, "precio_bolsa", bolsa)
        object.__setattr__(self, "precio_transaccion", transaccion)


@dataclass(frozen=True)
class TopeEscasez:
    """Precios de escasez diarios del mes, en COP/kWh. ``NaN`` = sin dato."""

    periodo: Periodo
    activacion: np.ndarray
    """``PrecEscaAct`` de XM, forma (días,)."""
    ponderado: np.ndarray
    """``PrecEscaPon`` de XM, forma (días,)."""

    def __post_init__(self) -> None:
        n = self.periodo.num_dias
        activacion = _como_vector(self.activacion, n, "El precio de escasez de activación")
        ponderado = _como_vector(self.ponderado, n, "El precio de escasez ponderado")
        _sin_negativos(activacion, "El precio de escasez de activación")
        _sin_negativos(ponderado, "El precio de escasez ponderado")
        object.__setattr__(self, "activacion", activacion)
        object.__setattr__(self, "ponderado", ponderado)


class Aviso(BaseModel):
    """Situación que no impide liquidar pero que el usuario debe conocer."""

    model_config = ConfigDict(frozen=True)

    codigo: str
    mensaje: str
    detalle: list[str] = Field(default_factory=list)


class RenglonDesglose(BaseModel):
    """Una línea del desglose, en el orden del art. 26 de la Res. CREG 174 de 2021."""

    model_config = ConfigDict(frozen=True)

    clave: str
    etiqueta: str
    valor: float
    unidad: str


class ResultadoLiquidacion(BaseModel):
    """Totales de un mes. Es lo único que se guarda: la matriz horaria se descarta."""

    model_config = ConfigDict(frozen=True)

    periodo: str
    modo: Modo
    asignacion: Asignacion
    regla_tope: ReglaTope

    imp: float
    exp: float
    exc1: float
    exc2: float

    cu: float
    cvm: float
    contrib_pct: float
    ap_pct: float
    mcm: float | None = None
    """MCm usado (COP/kWh), solo en modo ``mcm``."""

    energia_neta_cu: float
    """(Exc1 − Imp) · CU, en COP."""
    cobro_cvm: float
    """−Exc1 · Cvm,i,j, en COP."""
    valor_exc2: float
    """Valoración de Exc2, en COP."""
    ve: float
    base_contrib_ap: float
    contribucion: float
    ap: float
    total: float
    """−VE + contribución + AP. Negativo = saldo a favor del usuario."""

    hora_corte: datetime | None = None
    """Inicio de la primera hora con Exc2 (la hora hx del Anexo 4). ``None`` si Exp ≤ Imp."""
    horas_con_tope: int = 0
    horas_sin_precio: list[datetime] = Field(default_factory=list)
    dias_faltantes: list[date] = Field(default_factory=list)
    provisional: bool = False
    """Hay horas con Exc2 sin precio: el valor de Exc2 está incompleto."""
    preliminar: bool = False
    """Precios cargados antes del día 8 del mes siguiente: aún no son los definitivos (TXF)."""
    avisos: list[Aviso] = Field(default_factory=list)
    motor_version: str
