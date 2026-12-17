"""Cliente de la API REST de XM (``https://servapibi.xm.com.co``).

Cada consulta es un ``POST`` a ``/{hourly|daily|monthly|lists}`` con ``MetricId``, ``Entity``,
``StartDate``, ``EndDate`` y ``Filter``. XM limita el rango a 31 días en métricas horarias y
diarias; el cliente parte los rangos largos.

El transporte HTTP se inyecta (``Transporte``) para probar con respuestas grabadas.
"""

from __future__ import annotations

import json
import math
import time
import urllib.error
import urllib.request
from collections.abc import Callable
from dataclasses import dataclass
from datetime import date, timedelta
from enum import StrEnum

URL_XM = "https://servapibi.xm.com.co"
ENTIDAD = "Sistema"
MAX_DIAS_CONSULTA = 31
HORAS_DIA = 24
PRECIO_MAXIMO = 50_000.0
"""Tope de cordura en COP/kWh: un valor mayor se trata como dato dañado, no como precio."""


class Granularidad(StrEnum):
    HORARIA = "hourly"
    DIARIA = "daily"
    MENSUAL = "monthly"
    LISTA = "lists"


class ErrorXM(RuntimeError):
    """XM no respondió o respondió con un error (red, HTTP 4xx/5xx o JSON ilegible)."""


class DatoInvalidoXM(ErrorXM):
    """XM respondió, pero con datos que no tienen la forma o los valores esperados."""


Transporte = Callable[[str, dict], tuple[int, bytes]]
"""Recibe la URL y el cuerpo JSON; devuelve (código HTTP, cuerpo de la respuesta)."""


def transporte_urllib(timeout: float = 20.0) -> Transporte:
    """Transporte real con la librería estándar."""

    def enviar(url: str, cuerpo: dict) -> tuple[int, bytes]:
        datos = json.dumps(cuerpo).encode("utf-8")
        peticion = urllib.request.Request(
            url,
            data=datos,
            method="POST",
            headers={"Content-Type": "application/json", "Accept": "application/json"},
        )
        try:
            with urllib.request.urlopen(peticion, timeout=timeout) as respuesta:
                return respuesta.status, respuesta.read()
        except urllib.error.HTTPError as error:
            return error.code, error.read()
        except (urllib.error.URLError, TimeoutError, OSError) as error:
            raise ErrorXM(f"No se pudo conectar con XM: {error}") from error

    return enviar


@dataclass(frozen=True)
class Agente:
    """Un agente del mercado según ``ListadoAgentes``."""

    codigo: str
    nombre: str
    actividad: str
    estado: str
    inicio_operacion: date | None


def _rangos(inicio: date, fin: date) -> list[tuple[date, date]]:
    if fin < inicio:
        raise ValueError("La fecha final debe ser igual o posterior a la inicial.")
    rangos = []
    actual = inicio
    while actual <= fin:
        tope = min(fin, actual + timedelta(days=MAX_DIAS_CONSULTA - 1))
        rangos.append((actual, tope))
        actual = tope + timedelta(days=1)
    return rangos


def _fecha(texto: object, metrica: str) -> date:
    try:
        return date.fromisoformat(str(texto)[:10])
    except ValueError as error:
        raise DatoInvalidoXM(f"{metrica}: fecha ilegible {texto!r}.") from error


def _precio(texto: object, metrica: str, cuando: str) -> float | None:
    """Convierte un valor de XM. Vacío = sin dato. Negativo, no finito o absurdo = error."""
    if texto is None or (isinstance(texto, str) and not texto.strip()):
        return None
    try:
        valor = float(texto)
    except (TypeError, ValueError) as error:
        raise DatoInvalidoXM(f"{metrica} {cuando}: valor no numérico {texto!r}.") from error
    if not math.isfinite(valor) or valor < 0 or valor > PRECIO_MAXIMO:
        raise DatoInvalidoXM(f"{metrica} {cuando}: valor fuera de rango {valor!r}.")
    return valor


class ClienteXM:
    """Consultas tipadas a XM. Reintenta errores de red y 5xx; los 4xx no se reintentan."""

    def __init__(
        self,
        transporte: Transporte | None = None,
        *,
        url_base: str = URL_XM,
        reintentos: int = 2,
        espera: float = 0.5,
    ) -> None:
        self._transporte = transporte or transporte_urllib()
        self._url_base = url_base.rstrip("/")
        self._reintentos = reintentos
        self._espera = espera

    # -- bajo nivel --------------------------------------------------------------------------

    def _consultar(self, granularidad: Granularidad, cuerpo: dict) -> list[dict]:
        url = f"{self._url_base}/{granularidad.value}"
        metrica = cuerpo.get("MetricId", "?")
        ultimo: Exception | None = None
        for intento in range(self._reintentos + 1):
            if intento:
                time.sleep(self._espera * intento)
            try:
                codigo, contenido = self._transporte(url, cuerpo)
            except ErrorXM as error:
                ultimo = error
                continue
            if codigo >= 500:
                ultimo = ErrorXM(f"{metrica}: XM respondió {codigo}.")
                continue
            if codigo != 200:
                detalle = contenido[:200].decode("utf-8", "replace")
                raise ErrorXM(f"{metrica}: XM respondió {codigo}: {detalle}")
            try:
                datos = json.loads(contenido)
            except ValueError as error:
                raise ErrorXM(f"{metrica}: XM devolvió una respuesta que no es JSON.") from error
            items = datos.get("Items") if isinstance(datos, dict) else None
            if not isinstance(items, list):
                raise DatoInvalidoXM(f"{metrica}: la respuesta no trae la lista 'Items'.")
            return items
        raise ErrorXM(
            f"{metrica}: XM no respondió tras {self._reintentos + 1} intentos."
        ) from ultimo

    def _cuerpo(self, metrica: str, inicio: date, fin: date) -> dict:
        return {
            "MetricId": metrica,
            "Entity": ENTIDAD,
            "StartDate": inicio.isoformat(),
            "EndDate": fin.isoformat(),
            "Filter": [],
        }

    @staticmethod
    def _entidad(item: dict, clave: str, metrica: str) -> dict:
        entidades = item.get(clave)
        if not isinstance(entidades, list) or not entidades:
            raise DatoInvalidoXM(f"{metrica}: el día {item.get('Date')} no trae '{clave}'.")
        for entidad in entidades:
            if isinstance(entidad, dict) and entidad.get("Id") == ENTIDAD:
                return entidad
        raise DatoInvalidoXM(f"{metrica}: el día {item.get('Date')} no trae la entidad Sistema.")

    # -- consultas tipadas -------------------------------------------------------------------

    def horaria(self, metrica: str, inicio: date, fin: date) -> dict[date, list[float | None]]:
        """Valores por día y hora (hora 1 = 00:00–01:00). Los días sin publicar no aparecen."""
        salida: dict[date, list[float | None]] = {}
        for desde, hasta in _rangos(inicio, fin):
            for item in self._consultar(Granularidad.HORARIA, self._cuerpo(metrica, desde, hasta)):
                dia = _fecha(item.get("Date"), metrica)
                if not desde <= dia <= hasta:
                    raise DatoInvalidoXM(f"{metrica}: XM devolvió el día {dia}, fuera del rango.")
                valores = self._entidad(item, "HourlyEntities", metrica).get("Values")
                if not isinstance(valores, dict):
                    raise DatoInvalidoXM(f"{metrica}: el día {dia} no trae 'Values'.")
                horas = []
                for hora in range(1, HORAS_DIA + 1):
                    clave = f"Hour{hora:02d}"
                    if clave not in valores:
                        raise DatoInvalidoXM(f"{metrica}: al día {dia} le falta {clave}.")
                    horas.append(_precio(valores[clave], metrica, f"{dia} h{hora}"))
                if dia in salida:
                    raise DatoInvalidoXM(f"{metrica}: el día {dia} viene repetido.")
                salida[dia] = horas
        return salida

    def diaria(self, metrica: str, inicio: date, fin: date) -> dict[date, float | None]:
        """Un valor por día. Los días sin publicar no aparecen."""
        salida: dict[date, float | None] = {}
        for desde, hasta in _rangos(inicio, fin):
            for item in self._consultar(Granularidad.DIARIA, self._cuerpo(metrica, desde, hasta)):
                dia = _fecha(item.get("Date"), metrica)
                if not desde <= dia <= hasta:
                    raise DatoInvalidoXM(f"{metrica}: XM devolvió el día {dia}, fuera del rango.")
                entidad = self._entidad(item, "DailyEntities", metrica)
                if dia in salida:
                    raise DatoInvalidoXM(f"{metrica}: el día {dia} viene repetido.")
                salida[dia] = _precio(entidad.get("Value"), metrica, str(dia))
        return salida

    def mensual(self, metrica: str, inicio: date, fin: date) -> dict[date, float | None]:
        """Un valor por mes, con la fecha del día 1."""
        salida: dict[date, float | None] = {}
        for item in self._consultar(Granularidad.MENSUAL, self._cuerpo(metrica, inicio, fin)):
            mes = _fecha(item.get("Date"), metrica).replace(day=1)
            entidad = self._entidad(item, "MonthlyEntities", metrica)
            salida[mes] = _precio(entidad.get("Value"), metrica, mes.strftime("%Y-%m"))
        return salida

    def agentes(self) -> list[Agente]:
        """``ListadoAgentes``. Si un código aparece varias veces, queda el de inicio más reciente."""
        cuerpo = {"MetricId": "ListadoAgentes", "Entity": ENTIDAD, "Filter": []}
        por_codigo: dict[str, Agente] = {}
        for item in self._consultar(Granularidad.LISTA, cuerpo):
            for entidad in item.get("ListEntities") or []:
                valores = entidad.get("Values") if isinstance(entidad, dict) else None
                if not isinstance(valores, dict):
                    continue
                codigo = str(valores.get("Code") or "").strip()
                nombre = str(valores.get("Name") or "").strip()
                if not codigo or not nombre:
                    continue
                texto_inicio = str(valores.get("OperStartdate") or "")[:10]
                try:
                    inicio = date.fromisoformat(texto_inicio) if texto_inicio else None
                except ValueError:
                    inicio = None
                agente = Agente(
                    codigo=codigo,
                    nombre=nombre,
                    actividad=str(valores.get("Activity") or "").strip().upper(),
                    estado=str(valores.get("State") or "").strip().upper(),
                    inicio_operacion=inicio,
                )
                previo = por_codigo.get(codigo)
                if previo is None or (agente.inicio_operacion or date.min) > (
                    previo.inicio_operacion or date.min
                ):
                    por_codigo[codigo] = agente
        if not por_codigo:
            raise DatoInvalidoXM("ListadoAgentes: XM devolvió una lista vacía.")
        return sorted(por_codigo.values(), key=lambda a: a.codigo)
