"""Acceso de la API al esquema ``agpe`` con la clave secreta (PostgREST).

La clave secreta salta las políticas RLS, así que **cada consulta filtra por el usuario del JWT**
(``usuario_id``). Nunca se filtra por un dato que mande el navegador.

``BaseAgpe`` extiende ``SupabaseREST`` (precios y agentes, Fase 3) con fronteras y liquidaciones.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Protocol
from uuid import UUID

from agpe_xm.almacen import Almacen, SupabaseREST


@dataclass(frozen=True)
class Frontera:
    id: int
    niu: str
    codigo_frontera_sic: str | None
    operador_red: str
    mercado: str | None
    comercializador_codigo: str
    comercializador_nombre: str
    nivel_tension: int
    capacidad_kw: float
    propiedad_activo: str


COLUMNAS_FRONTERA = (
    "id,niu,codigo_frontera_sic,operador_red,mercado,comercializador_codigo,"
    "comercializador_nombre,nivel_tension,capacidad_kw,propiedad_activo"
)


class Datos(Almacen, Protocol):
    """Lo que la API necesita de la base, además de los precios."""

    def frontera_de(self, usuario_id: UUID) -> Frontera | None: ...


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
