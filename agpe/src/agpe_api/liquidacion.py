"""Arma una liquidación: valida lo que manda el usuario, trae precios y llama al motor.

No conoce HTTP ni la base: recibe funciones y devuelve el resultado o lanza ``ErrorApi``.
La matriz horaria vive solo en memoria mientras dura la petición (no se escribe a disco ni a
registros).
"""

from __future__ import annotations

import math
from collections.abc import Callable
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from typing import BinaryIO

from pydantic import ValidationError

from agpe_api.errores import ErrorApi
from agpe_core import (
    Aviso,
    Configuracion,
    Modo,
    Parametros,
    Periodo,
    ResultadoLiquidacion,
    Tarifa,
    leer_matriz,
    liquidar,
    mes_del_archivo,
)
from agpe_core.lectura import MAX_BYTES_ARCHIVO
from agpe_xm import politica
from agpe_xm.servicio import Origen, PreciosNoDisponibles, ResultadoPrecios

PERIODO_MINIMO = date(2022, 1, 1)
"""Primer mes que se liquida: la Res. CREG 174 de 2021 rige desde finales de 2021."""

ObtenerPrecios = Callable[[Periodo, datetime], ResultadoPrecios]

LIQUIDACIONES_POR_HORA = 10
"""Liquidaciones guardadas por usuario en una hora móvil. Cada una puede consultar XM."""
VENTANA_LIMITE = timedelta(hours=1)

MAX_BYTES_PETICION = MAX_BYTES_ARCHIVO + 64_000
"""Tope de la petición completa: el archivo más los campos del formulario y el multipart."""

MENSAJE_ARCHIVO_GRANDE = "El archivo pesa más de 1 MB. Usa la plantilla del mes."


def leer_archivo(archivo: BinaryIO) -> bytes:
    """Lee a lo sumo 1 MB (+1 byte para detectar el exceso): nunca carga en memoria más."""
    contenido = archivo.read(MAX_BYTES_ARCHIVO + 1)
    if len(contenido) > MAX_BYTES_ARCHIVO:
        raise ErrorApi(413, "archivo_grande", MENSAJE_ARCHIVO_GRANDE)
    return contenido


def revisar_limite(recientes: list[datetime], ahora: datetime) -> None:
    """``recientes``: creación de las liquidaciones del usuario en la última hora, en orden."""
    if len(recientes) < LIQUIDACIONES_POR_HORA:
        return
    # Hay cupo otra vez cuando la que ocupa el último lugar permitido sale de la ventana.
    libre_en = recientes[-LIQUIDACIONES_POR_HORA] + VENTANA_LIMITE
    segundos = max(60, math.ceil((libre_en - ahora).total_seconds()))
    minutos = math.ceil(segundos / 60)
    raise ErrorApi(
        429,
        "demasiadas_liquidaciones",
        f"Hiciste {LIQUIDACIONES_POR_HORA} liquidaciones en la última hora. "
        f"Vuelve a intentarlo en {minutos} minuto{'' if minutos == 1 else 's'}.",
        cabeceras={"Retry-After": str(segundos)},
    )


@dataclass(frozen=True)
class Liquidacion:
    resultado: ResultadoLiquidacion
    origen_precios: Origen
    precios_cargados_en: datetime


def leer_periodo(texto: str | None, ahora: datetime) -> Periodo:
    """``AAAA-MM`` entre enero de 2022 y el mes en curso (hora de Colombia)."""
    try:
        periodo = Periodo.desde_texto(texto or "")
    except (ValueError, ValidationError) as error:
        raise ErrorApi(422, "periodo_invalido", "Elige un mes válido (formato AAAA-MM).") from error
    inicio = date(periodo.anio, periodo.mes, 1)
    hoy = politica.hoy_colombia(ahora)
    if inicio > date(hoy.year, hoy.month, 1):
        raise ErrorApi(422, "mes_futuro", "Ese mes todavía no ha empezado.")
    if inicio < PERIODO_MINIMO:
        raise ErrorApi(
            422,
            "mes_muy_antiguo",
            "La herramienta liquida desde enero de 2022 (Res. CREG 174 de 2021).",
        )
    return periodo


def _numero(nombre: str, texto: str | None) -> float:
    """El navegador manda números con punto decimal y sin separador de miles."""
    try:
        valor = float((texto or "").strip())
    except ValueError as error:
        raise ErrorApi(422, "tarifa_invalida", f"Revisa el valor de {nombre}.") from error
    if not math.isfinite(valor):
        raise ErrorApi(422, "tarifa_invalida", f"Revisa el valor de {nombre}.")
    return valor


ETIQUETAS_TARIFA = {
    "cu": "CU",
    "cvm": "Cvm,i,j",
    "contrib_pct": "la contribución",
    "ap_pct": "el alumbrado público",
}


def leer_tarifa(
    cu: str | None, cvm: str | None, contrib_pct: str | None, ap_pct: str | None
) -> Tarifa:
    valores = {
        "cu": _numero("CU", cu),
        "cvm": _numero("Cvm,i,j", cvm),
        "contrib_pct": _numero("la contribución", contrib_pct or "0"),
        "ap_pct": _numero("el alumbrado público", ap_pct or "0"),
    }
    try:
        return Tarifa(**valores)
    except ValidationError as error:
        detalle = []
        for item in error.errors():
            campo = str(item["loc"][0]) if item.get("loc") else ""
            etiqueta = ETIQUETAS_TARIFA.get(campo, campo)
            if campo in ("contrib_pct", "ap_pct"):
                detalle.append(f"El porcentaje de {etiqueta} debe estar entre 0 y 100.")
            else:
                detalle.append(f"{etiqueta} no puede ser negativo.")
        raise ErrorApi(
            422, "tarifa_invalida", "Revisa los valores de tu factura.", detalle
        ) from error


@dataclass(frozen=True)
class Revision:
    """Lo que se sabe del archivo antes de pedir el CU: el mes y la energía total."""

    periodo: Periodo
    formato: str
    importacion_kwh: float
    exportacion_kwh: float
    avisos: list[Aviso]


def _error_de_lectura(errores) -> ErrorApi:
    return ErrorApi(
        422,
        "archivo_invalido",
        "El archivo tiene problemas. Corrígelos y vuelve a cargarlo.",
        [e.model_dump() for e in errores],
    )


def revisar(contenido: bytes, ahora: datetime) -> Revision:
    """Detecta el mes del archivo y valida la matriz sin consultar XM ni guardar nada."""
    deteccion = mes_del_archivo(contenido)
    if deteccion.periodo is None:
        raise _error_de_lectura([deteccion.error] if deteccion.error else [])
    periodo = leer_periodo(deteccion.periodo.texto, ahora)
    lectura = leer_matriz(contenido, periodo)
    if not lectura.ok:
        raise _error_de_lectura(lectura.errores)
    matriz = lectura.matriz
    return Revision(
        periodo=periodo,
        formato=lectura.formato or deteccion.formato or "",
        importacion_kwh=round(float(matriz.imp.sum()), 3),
        exportacion_kwh=round(float(matriz.exp.sum()), 3),
        avisos=list(lectura.avisos),
    )


def calcular(
    contenido: bytes,
    periodo: Periodo,
    tarifa: Tarifa,
    *,
    obtener_precios: ObtenerPrecios,
    config: Configuracion,
    ahora: datetime,
) -> Liquidacion:
    lectura = leer_matriz(contenido, periodo)
    if not lectura.ok:
        raise _error_de_lectura(lectura.errores)

    try:
        precios = obtener_precios(periodo, ahora)
    except politica.MesFuturo as error:
        raise ErrorApi(422, "mes_futuro", "Ese mes todavía no ha empezado.") from error
    except PreciosNoDisponibles as error:
        raise ErrorApi(503, "precios_no_disponibles", str(error)) from error

    resultado = liquidar(
        lectura.matriz,
        precios.precios.precios_bolsa(),
        precios.precios.tope_escasez(),
        tarifa,
        Parametros(periodo=periodo),
        Modo.TRANSICION_BOLSA,
        mcm=precios.precios.mc,
        config=config,
        fecha_precios=precios.fecha_precios,
    )

    # La lectura y el motor avisan los días faltantes: queda el de la lectura, que dice si falta
    # kWhR, kWhD o los dos.
    codigos_lectura = {aviso.codigo for aviso in lectura.avisos}
    avisos = [*lectura.avisos, *(a for a in resultado.avisos if a.codigo not in codigos_lectura)]
    if precios.origen is Origen.COPIA_SIN_XM:
        avisos.append(
            Aviso(
                codigo="precios_de_respaldo",
                mensaje=(
                    "XM no respondió y usamos los precios guardados el "
                    f"{precios.fecha_precios.isoformat()}. Si hay una versión más reciente, "
                    "vuelve a liquidar más tarde."
                ),
            )
        )
    return Liquidacion(
        resultado=resultado.model_copy(update={"avisos": avisos}),
        origen_precios=precios.origen,
        precios_cargados_en=precios.precios.cargado_en,
    )
