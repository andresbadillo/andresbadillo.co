"""Motor de liquidación de excedentes AGPE (≤ 100 kW, FNCER) — Res. CREG 174 de 2021.

Paquete puro: sin interfaz ni red. Energía en kWh y precios en COP/kWh.
"""

from agpe_core.calculo import ModoNoDisponible, desglose, liquidar
from agpe_core.config import Asignacion, Configuracion, Modo, ReglaTope
from agpe_core.lectura import (
    ErrorValidacion,
    MesDelArchivo,
    ResultadoLectura,
    leer_matriz,
    mes_del_archivo,
)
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
from agpe_core.version import MOTOR_VERSION

__all__ = [
    "MOTOR_VERSION",
    "Asignacion",
    "Aviso",
    "Configuracion",
    "ErrorValidacion",
    "MatrizEnergia",
    "MesDelArchivo",
    "Modo",
    "ModoNoDisponible",
    "Parametros",
    "Periodo",
    "PreciosBolsa",
    "ReglaTope",
    "RenglonDesglose",
    "ResultadoLectura",
    "ResultadoLiquidacion",
    "Tarifa",
    "TopeEscasez",
    "desglose",
    "generar_plantilla",
    "leer_matriz",
    "liquidar",
    "mes_del_archivo",
]
