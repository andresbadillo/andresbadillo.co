"""Precios de XM para la liquidación AGPE: cliente REST, copia en Supabase y política (D-023).

- ``cliente``: consultas a la API de XM, con validación.
- ``mes``: los precios de un mes, listos para el motor.
- ``politica``: ventana de 12 meses, regla del día 8 y cuándo refrescar.
- ``almacen``: copia en el esquema ``agpe`` de Supabase.
- ``servicio``: lo que usa la API al liquidar y la carga inicial.
"""

from agpe_xm.almacen import Almacen, ErrorAlmacen, SupabaseREST
from agpe_xm.cliente import Agente, ClienteXM, DatoInvalidoXM, ErrorXM
from agpe_xm.mes import PreciosMes, descargar_mes
from agpe_xm.politica import Accion, MesFuturo
from agpe_xm.servicio import (
    Origen,
    PreciosNoDisponibles,
    ResultadoPrecios,
    asegurar_agentes,
    cargar_ventana,
    obtener_precios,
)

__all__ = [
    "Accion",
    "Agente",
    "Almacen",
    "ClienteXM",
    "DatoInvalidoXM",
    "ErrorAlmacen",
    "ErrorXM",
    "MesFuturo",
    "Origen",
    "PreciosMes",
    "PreciosNoDisponibles",
    "ResultadoPrecios",
    "SupabaseREST",
    "asegurar_agentes",
    "cargar_ventana",
    "descargar_mes",
    "obtener_precios",
]
