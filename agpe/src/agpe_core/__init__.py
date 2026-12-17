"""Motor de liquidación de excedentes AGPE (≤ 100 kW, FNCER) — Res. CREG 174 de 2021.

Paquete puro: sin interfaz ni red. Energía en kWh y precios en COP/kWh.
"""

from agpe_core.config import Asignacion, Configuracion, Modo, ReglaTope
from agpe_core.lectura import ErrorValidacion, ResultadoLectura, leer_matriz
from agpe_core.plantilla import generar_plantilla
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
    "ErrorValidacion",
    "MatrizEnergia",
    "Modo",
    "Parametros",
    "Periodo",
    "PreciosBolsa",
    "ReglaTope",
    "RenglonDesglose",
    "ResultadoLectura",
    "ResultadoLiquidacion",
    "Tarifa",
    "TopeEscasez",
    "generar_plantilla",
    "leer_matriz",
]
