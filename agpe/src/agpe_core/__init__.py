"""Motor de liquidación de excedentes AGPE (≤ 100 kW, FNCER) — Res. CREG 174 de 2021.

Paquete puro: sin interfaz ni red. Energía en kWh y precios en COP/kWh.
"""

from agpe_core.config import Asignacion, Configuracion, Modo, ReglaTope
from agpe_core.tipos import (
    Aviso,
    MatrizEnergia,
    Parametros,
    Periodo,
    PreciosBolsa,
    RenglonDesglose,
    ResultadoLiquidacion,
    Tarifa,
    TopeEscasez,
)

MOTOR_VERSION = "0.1.0"

__all__ = [
    "MOTOR_VERSION",
    "Asignacion",
    "Aviso",
    "Configuracion",
    "MatrizEnergia",
    "Modo",
    "Parametros",
    "Periodo",
    "PreciosBolsa",
    "ReglaTope",
    "RenglonDesglose",
    "ResultadoLiquidacion",
    "Tarifa",
    "TopeEscasez",
]
