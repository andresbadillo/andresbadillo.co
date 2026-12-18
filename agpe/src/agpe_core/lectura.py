"""Lectura y validación de la matriz horaria que sube el usuario.

Acepta dos formatos de .xlsx:

1. **La plantilla** (``plantilla.py``, reconocida por la marca de la celda ``AD1``). Se lee por
   posición: año y mes de ``B7``/``E7``, bloque kWhR en ``C11:Z41`` y bloque kWhD en
   ``C45:Z75`` (fila = día). No usa los valores de las fórmulas de FECHA, así que funciona
   aunque el archivo lo haya guardado un programa que no recalcula.
2. **Formato libre**: una hoja con la fila de encabezados ``FECHA, ENERGIA, 1..24`` y una fila
   por día y tipo de energía, en cualquier orden.

Salida: ``ResultadoLectura`` con la ``MatrizEnergia`` o con todos los errores encontrados.
Nunca lanza por datos del usuario y no escribe nada a disco.

Números: una celda numérica de Excel no tiene ambigüedad (Excel guarda el número; la coma o el
punto es solo presentación). Solo las celdas con **texto** se interpretan, y se rechazan las
ambiguas como ``1.234`` o ``1,234`` (pueden ser miles o decimales).
"""

from __future__ import annotations

import math
import re
import unicodedata
import zipfile
from collections import Counter
from dataclasses import dataclass
from datetime import date, datetime
from io import BytesIO

import numpy as np
import pandas as pd
from openpyxl import load_workbook
from openpyxl.utils import column_index_from_string, get_column_letter
from openpyxl.utils.cell import coordinate_from_string
from openpyxl.utils.datetime import from_excel
from pydantic import BaseModel, ConfigDict, Field

from agpe_core import plantilla as P
from agpe_core.tipos import HORAS_DIA, Aviso, MatrizEnergia, Periodo

MAX_BYTES_ARCHIVO = 1_000_000
MAX_BYTES_DESCOMPRIMIDOS = 20_000_000
MAX_ENTRADAS_ZIP = 300
MAX_FILAS_LEIDAS = 200
MAX_FILAS_DATOS = 70
MAX_DETALLES = 20

_COLUMNAS_HORA = [str(h) for h in range(1, HORAS_DIA + 1)]
_FORMATOS_FECHA = ("%Y-%m-%d", "%d/%m/%Y", "%d-%m-%Y", "%Y/%m/%d")
_ENERGIA = {t.lower(): t for t in P.TIPOS_ENERGIA}


class ErrorValidacion(BaseModel):
    """Problema que impide liquidar. ``detalle`` lista las celdas o filas afectadas."""

    model_config = ConfigDict(frozen=True)

    codigo: str
    mensaje: str
    detalle: list[str] = Field(default_factory=list)


class ResultadoLectura(BaseModel):
    model_config = ConfigDict(frozen=True, arbitrary_types_allowed=True)

    matriz: MatrizEnergia | None = None
    errores: list[ErrorValidacion] = Field(default_factory=list)
    avisos: list[Aviso] = Field(default_factory=list)
    formato: str | None = None
    """``plantilla`` o ``libre``."""

    @property
    def ok(self) -> bool:
        return self.matriz is not None and not self.errores


class _ArchivoInvalido(Exception):
    def __init__(self, codigo: str, mensaje: str, detalle: list[str] | None = None):
        super().__init__(mensaje)
        self.error = ErrorValidacion(codigo=codigo, mensaje=mensaje, detalle=detalle or [])


def _recortar(items: list[str]) -> list[str]:
    if len(items) <= MAX_DETALLES:
        return items
    return [*items[:MAX_DETALLES], f"… y {len(items) - MAX_DETALLES} más."]


def _sin_tildes(texto: str) -> str:
    return "".join(
        c for c in unicodedata.normalize("NFD", texto) if unicodedata.category(c) != "Mn"
    )


# --- Archivo ------------------------------------------------------------------------------


def _revisar_contenedor(contenido: bytes) -> None:
    """Tamaño, firma de .xlsx y protección contra archivos comprimidos maliciosos."""
    if len(contenido) == 0:
        raise _ArchivoInvalido("archivo_vacio", "El archivo está vacío.")
    if len(contenido) > MAX_BYTES_ARCHIVO:
        raise _ArchivoInvalido(
            "archivo_grande",
            f"El archivo pesa {len(contenido) / 1_000_000:.1f} MB; el máximo es 1 MB. "
            "Usa la plantilla del mes.",
        )
    if not contenido.startswith(b"PK\x03\x04"):
        raise _ArchivoInvalido(
            "formato_archivo",
            "El archivo no es un Excel .xlsx. Descarga la plantilla, llénala y guárdala como .xlsx "
            "(no .xls ni .csv).",
        )
    try:
        with zipfile.ZipFile(BytesIO(contenido)) as zf:
            entradas = zf.infolist()
            nombres = {e.filename for e in entradas}
            descomprimido = sum(e.file_size for e in entradas)
    except zipfile.BadZipFile as exc:
        raise _ArchivoInvalido(
            "archivo_danado", "El archivo está dañado y no se puede abrir."
        ) from exc
    if len(entradas) > MAX_ENTRADAS_ZIP or descomprimido > MAX_BYTES_DESCOMPRIMIDOS:
        raise _ArchivoInvalido(
            "archivo_sospechoso",
            "El archivo es demasiado grande por dentro. Usa la plantilla del mes.",
        )
    if "xl/workbook.xml" not in nombres:
        raise _ArchivoInvalido(
            "formato_archivo", "El archivo no es un libro de Excel .xlsx válido."
        )


@dataclass
class _Hoja:
    filas: list[tuple[object, ...]]
    """Valores de las primeras ``MAX_FILAS_LEIDAS`` filas; ``filas[0]`` es la fila 1 de Excel."""

    def celda(self, ref: str) -> object:
        letra, fila = coordinate_from_string(ref)
        col = column_index_from_string(letra)
        if fila > len(self.filas) or col > len(self.filas[fila - 1]):
            return None
        return self.filas[fila - 1][col - 1]


def _leer_hoja(contenido: bytes) -> _Hoja:
    try:
        libro = load_workbook(BytesIO(contenido), read_only=True, data_only=True)
    except Exception as exc:  # openpyxl lanza tipos variados ante archivos corruptos
        raise _ArchivoInvalido(
            "archivo_danado", "El archivo está dañado y no se puede abrir."
        ) from exc
    try:
        if P.HOJA_MATRIZ in libro.sheetnames:
            hoja = libro[P.HOJA_MATRIZ]
        elif len(libro.sheetnames) == 1:
            hoja = libro.worksheets[0]
        else:
            raise _ArchivoInvalido(
                "hoja_no_encontrada",
                f"No encontramos la hoja «{P.HOJA_MATRIZ}». Usa la plantilla o deja el libro con "
                "una sola hoja.",
                [f"Hojas del archivo: {', '.join(libro.sheetnames)}"],
            )
        filas = [
            tuple(fila)
            for fila in hoja.iter_rows(
                min_row=1, max_row=MAX_FILAS_LEIDAS, max_col=40, values_only=True
            )
        ]
        return _Hoja(filas)
    finally:
        libro.close()


# --- Valores de celdas --------------------------------------------------------------------


def _vacio(valor: object) -> bool:
    return valor is None or (isinstance(valor, str) and valor.strip() == "")


def _a_fecha(valor: object) -> date | None:
    if isinstance(valor, datetime):
        return valor.date()
    if isinstance(valor, date):
        return valor
    if isinstance(valor, bool):
        return None
    if isinstance(valor, int | float) and math.isfinite(valor) and 1 <= valor < 2_958_466:
        convertido = from_excel(valor)
        return convertido.date() if isinstance(convertido, datetime) else convertido
    if isinstance(valor, str):
        texto = valor.strip()
        for formato in _FORMATOS_FECHA:
            try:
                return datetime.strptime(texto, formato).date()
            except ValueError:
                continue
    return None


def _a_energia(valor: object) -> str | None:
    if not isinstance(valor, str):
        return None
    return _ENERGIA.get(valor.strip().lower())


_VACIA = "vacia"
_TEXTO = "texto"
_AMBIGUO = "ambiguo"
_NEGATIVO = "negativo"
_EXCESIVO = "excesivo"

_ENTERO = re.compile(r"^\d+$")
_UN_SEPARADOR = re.compile(r"^(\d+)([.,])(\d+)$")
_MILES_PUNTO = re.compile(r"^\d{1,3}(?:\.\d{3})+$")
_MILES_COMA = re.compile(r"^\d{1,3}(?:,\d{3})+$")
_MILES_PUNTO_DEC_COMA = re.compile(r"^\d{1,3}(?:\.\d{3})+,\d+$")
_MILES_COMA_DEC_PUNTO = re.compile(r"^\d{1,3}(?:,\d{3})+\.\d+$")


def texto_a_numero(texto: str) -> float | str:
    """Interpreta un número escrito como texto, o devuelve el código del problema.

    - ``12`` → 12; ``1,5`` y ``1.5`` → 1,5; ``0,125`` y ``0.125`` → 0,125;
    - ``1.234,5`` y ``1,234.5`` → 1234,5 (el último separador es el decimal);
    - ``1.234.567`` y ``1,234,567`` → 1234567 (varios separadores iguales = miles);
    - ``1.234`` y ``1,234`` → ambiguo: un solo separador seguido de exactamente tres cifras
      y parte entera sin cero inicial puede ser de miles o de decimales.
    """
    t = texto.strip().replace(" ", "").replace(" ", "")
    if t == "":
        return _VACIA
    signo = -1.0 if t.startswith("-") else 1.0
    if t[0] in "+-":
        t = t[1:]
    if _ENTERO.match(t):
        return signo * float(t)
    uno = _UN_SEPARADOR.match(t)
    if uno:
        entero, _, decimales = uno.groups()
        if len(decimales) == 3 and not entero.startswith("0") and len(entero) <= 3:
            return _AMBIGUO
        return signo * float(f"{entero}.{decimales}")
    if _MILES_PUNTO.match(t) or _MILES_COMA.match(t):
        return signo * float(t.replace(".", "").replace(",", ""))
    if _MILES_PUNTO_DEC_COMA.match(t):
        return signo * float(t.replace(".", "").replace(",", "."))
    if _MILES_COMA_DEC_PUNTO.match(t):
        return signo * float(t.replace(",", ""))
    return _TEXTO


def _a_kwh(valor: object) -> float | str:
    """Número de kWh o el código del problema."""
    if valor is None:
        return _VACIA
    if isinstance(valor, bool):
        return _TEXTO
    if isinstance(valor, int | float):
        numero = float(valor)
    elif isinstance(valor, str):
        resultado = texto_a_numero(valor)
        if isinstance(resultado, str):
            return resultado
        numero = resultado
    else:
        return _TEXTO
    if not math.isfinite(numero):
        return _TEXTO
    if numero < 0:
        return _NEGATIVO
    if numero > P.MAX_KWH_CELDA:
        return _EXCESIVO
    return numero


_PROBLEMAS_CELDA = (
    (_VACIA, "celda_vacia", "Hay celdas de horas vacías. Escribe 0 en las horas sin energía."),
    (
        _TEXTO,
        "valor_no_numerico",
        "Hay celdas de horas con texto u otro valor que no es un número.",
    ),
    (
        _AMBIGUO,
        "valor_ambiguo",
        "Hay números escritos como texto que pueden ser miles o decimales (por ejemplo 1.234). "
        "Conviértelos a número en Excel o escríbelos sin separador de miles.",
    ),
    (_NEGATIVO, "valor_negativo", "Hay valores negativos. La energía debe ser 0 o mayor."),
    (
        _EXCESIVO,
        "valor_excesivo",
        f"Hay valores mayores a {P.MAX_KWH_CELDA:,.0f} kWh en una hora. Revisa las unidades (kWh).",
    ),
)


def _errores_de_horas(horas: pd.DataFrame, col_inicial: int) -> list[ErrorValidacion]:
    """``horas`` ya pasó por ``_a_kwh``; su índice es el número de fila en Excel."""
    errores = []
    for codigo_celda, codigo, mensaje in _PROBLEMAS_CELDA:
        mascara = (horas == codigo_celda).to_numpy()
        if not mascara.any():
            continue
        filas_idx, cols_idx = np.nonzero(mascara)
        celdas = [
            f"Fila {horas.index[r]}, hora {c + 1} "
            f"(celda {get_column_letter(col_inicial + c)}{horas.index[r]})"
            for r, c in zip(filas_idx, cols_idx, strict=True)
        ]
        errores.append(
            ErrorValidacion(
                codigo=codigo,
                mensaje=mensaje,
                detalle=_recortar([f"{len(celdas)} celda(s)", *celdas]),
            )
        )
    return errores


# --- Ensamblado ---------------------------------------------------------------------------


def _armar(
    periodo: Periodo, dias: np.ndarray, es_imp: np.ndarray, valores: np.ndarray, formato: str
) -> ResultadoLectura:
    """``dias`` (base 0), ``es_imp`` y ``valores`` (n, 24) ya validados y sin duplicados."""
    n = periodo.num_dias
    imp = np.zeros((n, HORAS_DIA))
    exp = np.zeros((n, HORAS_DIA))
    imp[dias[es_imp]] = valores[es_imp]
    exp[dias[~es_imp]] = valores[~es_imp]
    con_imp = np.zeros(n, dtype=bool)
    con_exp = np.zeros(n, dtype=bool)
    con_imp[dias[es_imp]] = True
    con_exp[dias[~es_imp]] = True
    matriz = MatrizEnergia(periodo, imp, exp, dias_con_imp=con_imp, dias_con_exp=con_exp)

    faltantes = []
    for dia, tiene_imp, tiene_exp in zip(periodo.dias, con_imp, con_exp, strict=True):
        if not tiene_imp and not tiene_exp:
            faltantes.append(f"{dia.isoformat()} (kWhR y kWhD)")
        elif not tiene_imp:
            faltantes.append(f"{dia.isoformat()} (kWhR)")
        elif not tiene_exp:
            faltantes.append(f"{dia.isoformat()} (kWhD)")
    avisos = []
    if faltantes:
        avisos.append(
            Aviso(
                codigo="dias_faltantes",
                mensaje=f"Faltan datos de {len(faltantes)} día(s). Se liquidan con 0 kWh.",
                detalle=_recortar(faltantes),
            )
        )
    return ResultadoLectura(matriz=matriz, avisos=avisos, formato=formato)


def _sin_datos(formato: str) -> ResultadoLectura:
    return ResultadoLectura(
        errores=[
            ErrorValidacion(
                codigo="sin_datos",
                mensaje="Las celdas de las horas están vacías. Llena los kWh de cada hora.",
            )
        ],
        formato=formato,
    )


# --- Formato plantilla --------------------------------------------------------------------


def _mes_de_celda(valor: object) -> int | None:
    if isinstance(valor, int | float) and not isinstance(valor, bool) and float(valor).is_integer():
        return int(valor) if 1 <= valor <= 12 else None
    if isinstance(valor, str):
        texto = _sin_tildes(valor.strip().lower())
        nombres = {_sin_tildes(m.lower()): i for i, m in enumerate(P.MESES, start=1)}
        nombres["setiembre"] = 9
        if texto in nombres:
            return nombres[texto]
        if texto.isdigit() and 1 <= int(texto) <= 12:
            return int(texto)
    return None


def _anio_de_celda(valor: object) -> int | None:
    if isinstance(valor, int | float) and not isinstance(valor, bool) and float(valor).is_integer():
        return int(valor) if 2000 <= valor <= 2100 else None
    if isinstance(valor, str) and valor.strip().isdigit():
        anio = int(valor.strip())
        return anio if 2000 <= anio <= 2100 else None
    return None


def _leer_plantilla(hoja: _Hoja, periodo: Periodo) -> ResultadoLectura:
    formato = "plantilla"
    anio = _anio_de_celda(hoja.celda(P.CELDA_ANIO))
    mes = _mes_de_celda(hoja.celda(P.CELDA_MES))
    if anio is None or mes is None:
        return ResultadoLectura(
            errores=[
                ErrorValidacion(
                    codigo="mes_plantilla",
                    mensaje=f"Elige el año (celda {P.CELDA_ANIO}) y el mes (celda {P.CELDA_MES}) "
                    "en la plantilla.",
                )
            ],
            formato=formato,
        )
    if (anio, mes) != (periodo.anio, periodo.mes):
        return ResultadoLectura(
            errores=[
                ErrorValidacion(
                    codigo="plantilla_otro_mes",
                    mensaje=f"La plantilla está en {P.MESES[mes - 1].lower()} de {anio} y en la "
                    f"herramienta elegiste {P.MESES[periodo.mes - 1].lower()} de {periodo.anio}. "
                    f"Cambia el mes en la celda {P.CELDA_MES} o elige otro mes en la herramienta.",
                )
            ],
            formato=formato,
        )

    registros, indices = [], []
    for tipo, (_, _, fila_inicio) in P.BLOQUES.items():
        for n in range(1, P.MAX_DIAS + 1):
            fila_excel = fila_inicio + n - 1
            fila = hoja.filas[fila_excel - 1] if fila_excel <= len(hoja.filas) else ()
            valores = list(fila[P.COL_HORA_1 - 1 : P.COL_HORA_24])
            valores += [None] * (HORAS_DIA - len(valores))
            registros.append(valores)
            indices.append((fila_excel, tipo, n))
    crudo = pd.DataFrame(registros, columns=_COLUMNAS_HORA, dtype=object)
    crudo.index = pd.Index([f for f, _, _ in indices], name="fila")
    tipos = pd.Series([t for _, t, _ in indices], index=crudo.index)
    dias = pd.Series([n for _, _, n in indices], index=crudo.index)

    horas = crudo.map(_a_kwh)
    con_datos = ~(horas == _VACIA).all(axis=1)
    if not con_datos.any():
        return _sin_datos(formato)

    errores: list[ErrorValidacion] = []
    fuera = con_datos & (dias > periodo.num_dias)
    if fuera.any():
        errores.append(
            ErrorValidacion(
                codigo="dia_fuera_de_mes",
                mensaje=f"Hay datos en días que no existen en {P.MESES[periodo.mes - 1].lower()} "
                f"de {periodo.anio} (tiene {periodo.num_dias} días).",
                detalle=_recortar(
                    [f"Fila {f}: día {dias[f]} ({tipos[f]})" for f in crudo.index[fuera]]
                ),
            )
        )
    validas = con_datos & ~fuera
    horas = horas[validas]
    errores += _errores_de_horas(horas, P.COL_HORA_1)
    if errores:
        return ResultadoLectura(errores=errores, formato=formato)

    return _armar(
        periodo,
        (dias[validas] - 1).to_numpy(dtype=np.int64),
        (tipos[validas] == "kWhR").to_numpy(),
        horas.to_numpy(dtype=np.float64),
        formato,
    )


# --- Formato libre ------------------------------------------------------------------------


def _normalizar_encabezado(valor: object) -> str:
    if valor is None:
        return ""
    if isinstance(valor, float) and valor.is_integer():
        return str(int(valor))
    texto = _sin_tildes(str(valor).strip().upper())
    if re.fullmatch(r"\d+\.0+", texto):
        texto = texto.split(".")[0]
    return texto


def _revisar_encabezados(valores: tuple[object, ...]) -> None:
    encabezados = [_normalizar_encabezado(v) for v in valores]
    while encabezados and encabezados[-1] == "":
        encabezados.pop()
    esperados = ["FECHA", "ENERGIA", *_COLUMNAS_HORA]
    if encabezados == esperados:
        return
    faltan = [e for e in esperados if e not in encabezados]
    sobran = [e or "(vacío)" for e in encabezados if e not in esperados]
    detalle = []
    if faltan:
        detalle.append(f"Faltan: {', '.join(faltan)}")
    if sobran:
        detalle.append(f"Sobran: {', '.join(sobran)}")
    if not faltan and not sobran:
        detalle.append("Las columnas están en otro orden.")
    raise _ArchivoInvalido(
        "encabezados",
        "La fila de encabezados debe ser exactamente: FECHA, ENERGIA, 1, 2, …, 24. "
        "Lo más fácil es usar la plantilla.",
        detalle,
    )


def _leer_libre(hoja: _Hoja, periodo: Periodo) -> ResultadoLectura:
    formato = "libre"
    no_vacias = [
        (i + 1, fila) for i, fila in enumerate(hoja.filas) if any(not _vacio(v) for v in fila)
    ]
    if not no_vacias:
        return ResultadoLectura(
            errores=[ErrorValidacion(codigo="sin_datos", mensaje="El archivo no tiene datos.")],
            formato=formato,
        )
    # La fila de encabezados es la primera que empieza por FECHA; si no hay, la primera con datos.
    pos = next(
        (
            k
            for k, (_, fila) in enumerate(no_vacias)
            if fila and _normalizar_encabezado(fila[0]) == "FECHA"
        ),
        0,
    )
    try:
        _revisar_encabezados(no_vacias[pos][1])
    except _ArchivoInvalido as fallo:
        return ResultadoLectura(errores=[fallo.error], formato=formato)

    datos = no_vacias[pos + 1 :]
    if not datos:
        return _sin_datos(formato)
    if len(datos) > MAX_FILAS_DATOS:
        return ResultadoLectura(
            errores=[
                ErrorValidacion(
                    codigo="demasiadas_filas",
                    mensaje=f"El archivo tiene más de {MAX_FILAS_DATOS} filas con datos; un mes "
                    "tiene como máximo 62 (dos por día).",
                )
            ],
            formato=formato,
        )

    ancho = 2 + HORAS_DIA
    marco = pd.DataFrame(
        [tuple(v[:ancho]) + (None,) * max(0, ancho - len(v)) for _, v in datos],
        columns=["FECHA", "ENERGIA", *_COLUMNAS_HORA],
        dtype=object,
    )
    marco.index = pd.Index([numero for numero, _ in datos], name="fila")

    # Una fila con las 24 horas vacías es un día sin datos: aviso de día faltante, no error.
    horas = marco[_COLUMNAS_HORA].map(_a_kwh)
    con_datos = ~(horas == _VACIA).all(axis=1)
    marco, horas = marco[con_datos], horas[con_datos]
    if marco.empty:
        return _sin_datos(formato)

    errores: list[ErrorValidacion] = []

    fechas = marco["FECHA"].map(_a_fecha)
    sin_fecha = fechas.isna()
    if sin_fecha.any():
        errores.append(
            ErrorValidacion(
                codigo="fecha_invalida",
                mensaje="Hay fechas vacías o que no se entienden. Usa el formato AAAA-MM-DD.",
                detalle=_recortar([f"Fila {f} (celda A{f})" for f in marco.index[sin_fecha]]),
            )
        )
    fuera = ~sin_fecha & ~fechas.map(lambda d: d is not None and periodo.contiene(d))
    if fuera.any():
        errores.append(
            ErrorValidacion(
                codigo="fecha_fuera_de_mes",
                mensaje=f"Hay fechas que no son de {periodo.texto}, el mes que elegiste.",
                detalle=_recortar(
                    [f"Fila {f}: {fechas[f].isoformat()}" for f in marco.index[fuera]]
                ),
            )
        )

    energias = marco["ENERGIA"].map(_a_energia)
    sin_energia = energias.isna()
    if sin_energia.any():
        errores.append(
            ErrorValidacion(
                codigo="energia_invalida",
                mensaje="La columna ENERGIA solo admite kWhR (importada) o kWhD (entregada a la red).",
                detalle=_recortar([f"Fila {f} (celda B{f})" for f in marco.index[sin_energia]]),
            )
        )

    validas = ~sin_fecha & ~fuera & ~sin_energia
    claves = pd.DataFrame({"fecha": fechas[validas], "energia": energias[validas]})
    repetidas = claves.duplicated(keep=False)
    if repetidas.any():
        grupos = claves[repetidas].groupby(["fecha", "energia"]).groups
        errores.append(
            ErrorValidacion(
                codigo="dia_duplicado",
                mensaje="Hay días repetidos para el mismo tipo de energía. Deja una sola fila por "
                "día y tipo.",
                detalle=_recortar(
                    [
                        f"{fecha.isoformat()} {energia}: filas {', '.join(map(str, filas_grupo))}"
                        for (fecha, energia), filas_grupo in grupos.items()
                    ]
                ),
            )
        )

    errores += _errores_de_horas(horas, P.COL_HORA_1)
    if errores:
        return ResultadoLectura(errores=errores, formato=formato)

    return _armar(
        periodo,
        fechas.map(lambda d: d.day - 1).to_numpy(dtype=np.int64),
        (energias == "kWhR").to_numpy(),
        horas.to_numpy(dtype=np.float64),
        formato,
    )


# --- Mes del archivo ---------------------------------------------------------------------


class MesDelArchivo(BaseModel):
    """Mes que trae el archivo (D-027): con él se lee la matriz y se pide el CU de ese mes."""

    model_config = ConfigDict(frozen=True)

    periodo: Periodo | None = None
    error: ErrorValidacion | None = None
    formato: str | None = None


def _mes_de_plantilla(hoja: _Hoja) -> MesDelArchivo:
    anio = _anio_de_celda(hoja.celda(P.CELDA_ANIO))
    mes = _mes_de_celda(hoja.celda(P.CELDA_MES))
    if anio is None or mes is None:
        return MesDelArchivo(
            error=ErrorValidacion(
                codigo="mes_plantilla",
                mensaje=f"Elige el año (celda {P.CELDA_ANIO}) y el mes (celda {P.CELDA_MES}) "
                "en la plantilla.",
            ),
            formato="plantilla",
        )
    return MesDelArchivo(periodo=Periodo(anio=anio, mes=mes), formato="plantilla")


def _mes_de_libre(hoja: _Hoja) -> MesDelArchivo:
    """El mes con más fechas en la columna FECHA; si hay de otros meses, la lectura lo dice."""
    no_vacias = [fila for fila in hoja.filas if any(not _vacio(v) for v in fila)]
    pos = next(
        (
            k
            for k, fila in enumerate(no_vacias)
            if fila and _normalizar_encabezado(fila[0]) == "FECHA"
        ),
        0,
    )
    try:
        _revisar_encabezados(no_vacias[pos] if no_vacias else ())
    except _ArchivoInvalido as fallo:
        return MesDelArchivo(error=fallo.error, formato="libre")
    meses = Counter(
        (fecha.year, fecha.month)
        for fila in no_vacias[pos + 1 :]
        if fila and (fecha := _a_fecha(fila[0])) is not None and 2000 <= fecha.year <= 2100
    )
    if not meses:
        return MesDelArchivo(
            error=ErrorValidacion(
                codigo="sin_fechas",
                mensaje="No encontramos fechas en la columna FECHA. Usa el formato AAAA-MM-DD.",
            ),
            formato="libre",
        )
    (anio, mes), _ = max(meses.items(), key=lambda par: (par[1], par[0]))
    return MesDelArchivo(periodo=Periodo(anio=anio, mes=mes), formato="libre")


def mes_del_archivo(contenido: bytes) -> MesDelArchivo:
    """Qué mes trae el archivo: el de las celdas de la plantilla o el de sus fechas."""
    try:
        _revisar_contenedor(contenido)
        hoja = _leer_hoja(contenido)
    except _ArchivoInvalido as fallo:
        return MesDelArchivo(error=fallo.error)
    if hoja.celda(P.CELDA_MARCA) == P.MARCA_PLANTILLA:
        return _mes_de_plantilla(hoja)
    return _mes_de_libre(hoja)


# --- Entrada principal --------------------------------------------------------------------


def leer_matriz(contenido: bytes, periodo: Periodo) -> ResultadoLectura:
    """Lee y valida la matriz del mes. Nunca lanza por datos del usuario: devuelve errores."""
    try:
        _revisar_contenedor(contenido)
        hoja = _leer_hoja(contenido)
    except _ArchivoInvalido as fallo:
        return ResultadoLectura(errores=[fallo.error])
    if hoja.celda(P.CELDA_MARCA) == P.MARCA_PLANTILLA:
        return _leer_plantilla(hoja, periodo)
    return _leer_libre(hoja, periodo)
