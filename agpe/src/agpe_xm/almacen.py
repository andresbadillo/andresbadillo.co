"""Copia de precios en Supabase (esquema ``agpe``), vía la API REST (PostgREST).

Solo el servidor escribe, con la clave secreta del proyecto (``AGPE_SUPABASE_SECRET_KEY``):
las políticas RLS dejan las tablas de precios en solo lectura para todos los demás.
"""

from __future__ import annotations

import json
import math
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
from collections.abc import Callable, Iterable
from datetime import date, datetime
from typing import Protocol

import numpy as np

from agpe_core import Periodo
from agpe_core.tipos import HORAS_DIA
from agpe_xm.cliente import Agente
from agpe_xm.mes import METRICAS_DIARIAS, METRICAS_HORARIAS, PreciosMes

ESQUEMA = "agpe"
ACTIVIDADES_AGENTES = ("COMERCIALIZACION", "DISTRIBUCION")
"""Solo se guardan comercializadores y operadores de red (D-014)."""


class ErrorAlmacen(RuntimeError):
    """La base no respondió o rechazó la operación."""


class Almacen(Protocol):
    """Lo que el servicio necesita de la base. ``SupabaseREST`` lo implementa."""

    def leer_mes(self, periodo: Periodo) -> PreciosMes | None: ...
    def guardar_mes(self, precios: PreciosMes) -> None: ...
    def purgar_antes_de(self, dia: date) -> None: ...
    def agentes_cargados_en(self) -> datetime | None: ...
    def guardar_agentes(self, agentes: Iterable[Agente], ahora: datetime) -> int: ...


TransporteREST = Callable[[str, str, dict[str, str], bytes | None], tuple[int, bytes]]
"""(método, URL, cabeceras, cuerpo) → (código HTTP, cuerpo de la respuesta)."""


def transporte_rest_urllib(timeout: float = 20.0) -> TransporteREST:
    def enviar(
        metodo: str, url: str, cabeceras: dict[str, str], cuerpo: bytes | None
    ) -> tuple[int, bytes]:
        peticion = urllib.request.Request(url, data=cuerpo, method=metodo, headers=cabeceras)
        try:
            with urllib.request.urlopen(peticion, timeout=timeout) as respuesta:
                return respuesta.status, respuesta.read()
        except urllib.error.HTTPError as error:
            return error.code, error.read()
        except (urllib.error.URLError, TimeoutError, OSError) as error:
            raise ErrorAlmacen(f"No se pudo conectar con Supabase: {error}") from error

    return enviar


def _sin_tildes(texto: str) -> str:
    normal = unicodedata.normalize("NFKD", texto)
    return "".join(c for c in normal if not unicodedata.combining(c)).upper()


def es_agente_de_interes(agente: Agente) -> bool:
    return _sin_tildes(agente.actividad).startswith(ACTIVIDADES_AGENTES)


def _numero(valor: float) -> float | None:
    return None if valor is None or not math.isfinite(valor) else float(valor)


def _fecha_hora(texto: str) -> datetime:
    return datetime.fromisoformat(texto.replace("Z", "+00:00"))


class SupabaseREST:
    """Lee y escribe las tablas de precios y agentes del esquema ``agpe``."""

    def __init__(self, url: str, clave_secreta: str, transporte: TransporteREST | None = None):
        if not url or not clave_secreta:
            raise ValueError("Faltan la URL de Supabase o la clave secreta.")
        self._base = url.rstrip("/") + "/rest/v1"
        self._clave = clave_secreta
        self._transporte = transporte or transporte_rest_urllib()

    # -- bajo nivel --------------------------------------------------------------------------

    def _pedir(
        self,
        metodo: str,
        tabla: str,
        params: list[tuple[str, str]],
        cuerpo: object | None = None,
        prefer: str | None = None,
    ) -> object:
        url = f"{self._base}/{tabla}"
        if params:
            url += "?" + urllib.parse.urlencode(params)
        cabeceras = {"apikey": self._clave, "Accept": "application/json"}
        if metodo == "GET":
            cabeceras["Accept-Profile"] = ESQUEMA
        else:
            cabeceras["Content-Profile"] = ESQUEMA
        datos = None
        if cuerpo is not None:
            datos = json.dumps(cuerpo).encode("utf-8")
            cabeceras["Content-Type"] = "application/json"
        if prefer:
            cabeceras["Prefer"] = prefer
        codigo, contenido = self._transporte(metodo, url, cabeceras, datos)
        if codigo >= 300:
            detalle = contenido[:300].decode("utf-8", "replace")
            raise ErrorAlmacen(f"Supabase respondió {codigo} en {metodo} {tabla}: {detalle}")
        if not contenido:
            return None
        try:
            return json.loads(contenido)
        except ValueError as error:
            raise ErrorAlmacen(f"Supabase devolvió algo que no es JSON en {tabla}.") from error

    def _insertar(self, tabla: str, filas: list[dict], conflicto: str) -> None:
        if filas:
            self._pedir(
                "POST",
                tabla,
                [("on_conflict", conflicto)],
                filas,
                prefer="resolution=merge-duplicates,return=minimal",
            )

    # -- precios -----------------------------------------------------------------------------

    def leer_mes(self, periodo: Periodo) -> PreciosMes | None:
        inicio, fin = periodo.dias[0].isoformat(), periodo.dias[-1].isoformat()
        rango = [("fecha", f"gte.{inicio}"), ("fecha", f"lte.{fin}")]
        horas = self._pedir(
            "GET",
            "precios_bolsa",
            [("select", "fecha,hora,precio_bolsa,precio_transaccion,cargado_en"), *rango],
        )
        columnas = ",".join(["fecha", *METRICAS_DIARIAS, "cargado_en"])
        dias = self._pedir("GET", "precios_escasez", [("select", columnas), *rango])
        mcm = self._pedir("GET", "mcm", [("select", "valor,cargado_en"), ("mes", f"eq.{inicio}")])
        filas = [*(horas or []), *(dias or []), *(mcm or [])]
        if not filas:
            return None

        n = periodo.num_dias
        bolsa = np.full((n, HORAS_DIA), np.nan)
        transaccion = np.full((n, HORAS_DIA), np.nan)
        for fila in horas or []:
            d, h = date.fromisoformat(fila["fecha"]).day - 1, int(fila["hora"]) - 1
            if fila["precio_bolsa"] is not None:
                bolsa[d, h] = fila["precio_bolsa"]
            if fila["precio_transaccion"] is not None:
                transaccion[d, h] = fila["precio_transaccion"]
        diarios = {nombre: np.full(n, np.nan) for nombre in METRICAS_DIARIAS}
        for fila in dias or []:
            d = date.fromisoformat(fila["fecha"]).day - 1
            for nombre in METRICAS_DIARIAS:
                if fila[nombre] is not None:
                    diarios[nombre][d] = fila[nombre]
        return PreciosMes(
            periodo=periodo,
            bolsa=bolsa,
            transaccion=transaccion,
            diarios=diarios,
            mc=mcm[0]["valor"] if mcm else None,
            cargado_en=min(_fecha_hora(f["cargado_en"]) for f in filas),
            fuente="copia",
        )

    def guardar_mes(self, precios: PreciosMes) -> None:
        cuando = precios.cargado_en.isoformat()
        horas = []
        for i, dia in enumerate(precios.periodo.dias):
            for h in range(HORAS_DIA):
                b, t = _numero(precios.bolsa[i, h]), _numero(precios.transaccion[i, h])
                if b is None and t is None:
                    continue
                horas.append(
                    {
                        "fecha": dia.isoformat(),
                        "hora": h + 1,
                        "precio_bolsa": b,
                        "precio_transaccion": t,
                        "fuente": "/".join(METRICAS_HORARIAS.values()),
                        "cargado_en": cuando,
                    }
                )
        dias = []
        for i, dia in enumerate(precios.periodo.dias):
            valores = {n: _numero(v[i]) for n, v in precios.diarios.items()}
            if all(v is None for v in valores.values()):
                continue
            dias.append(
                {
                    "fecha": dia.isoformat(),
                    **valores,
                    "fuente": "/".join(METRICAS_DIARIAS.values()),
                    "cargado_en": cuando,
                }
            )
        self._insertar("precios_bolsa", horas, "fecha,hora")
        self._insertar("precios_escasez", dias, "fecha")
        if precios.mc is not None:
            primero = precios.periodo.dias[0].isoformat()
            fila = {"mes": primero, "valor": precios.mc, "fuente": "MC", "cargado_en": cuando}
            self._insertar("mcm", [fila], "mes")

    def purgar_antes_de(self, dia: date) -> None:
        limite = dia.isoformat()
        self._pedir("DELETE", "precios_bolsa", [("fecha", f"lt.{limite}")], prefer="return=minimal")
        self._pedir(
            "DELETE", "precios_escasez", [("fecha", f"lt.{limite}")], prefer="return=minimal"
        )
        self._pedir("DELETE", "mcm", [("mes", f"lt.{limite}")], prefer="return=minimal")

    # -- agentes -----------------------------------------------------------------------------

    def agentes_cargados_en(self) -> datetime | None:
        """Fecha de la carga más reciente (un agente que XM ya no lista conserva la vieja)."""
        filas = self._pedir(
            "GET",
            "agentes",
            [("select", "cargado_en"), ("order", "cargado_en.desc"), ("limit", "1")],
        )
        return _fecha_hora(filas[0]["cargado_en"]) if filas else None

    def guardar_agentes(self, agentes: Iterable[Agente], ahora: datetime) -> int:
        filas = [
            {
                "codigo": a.codigo,
                "nombre": a.nombre,
                "actividad": a.actividad,
                "estado": a.estado,
                "fuente": "ListadoAgentes",
                "cargado_en": ahora.isoformat(),
            }
            for a in agentes
            if es_agente_de_interes(a)
        ]
        self._insertar("agentes", filas, "codigo")
        return len(filas)
