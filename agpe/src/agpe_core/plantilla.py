"""Plantilla Excel general para cargar la matriz horaria de un mes.

Diseño (versión 2):
- Encabezado de dos filas con la marca personal (logo ``<AB/>``, nombre y sitio), sin foto.
- Año y mes **editables** (celdas ``B7`` y ``E7``): la plantilla sirve para cualquier mes.
  Las fechas se calculan con fórmulas y los días que no existen en el mes quedan en blanco.
- Dos bloques de 31 filas, primero **todo el mes de energía importada (kWhR)** y luego **todo
  el mes de energía entregada a la red (kWhD)**. Columnas ``FECHA, ENERGIA, 1..24`` más
  ``TOTAL`` y ``REVISIÓN`` (fórmulas que avisan de celdas vacías, texto o negativos).
- Pensada para **pegar**: las 24 columnas de horas de cada bloque son un rango continuo y
  desbloqueado (``C11:Z41`` y ``C45:Z75``). Todo lo demás está bloqueado (hoja protegida sin
  contraseña), así que pegar por error encima de las fechas o fórmulas no se permite.
- Pegar trae el formato y la validación de la celda de origen y puede borrar la de Excel; por
  eso el lector (``lectura.py``) vuelve a validar todo y no usa los valores de las fórmulas.

Todo se genera en memoria: devuelve bytes, sin tocar el disco.
"""

from __future__ import annotations

from io import BytesIO

from openpyxl import Workbook
from openpyxl.formatting.rule import CellIsRule, FormulaRule
from openpyxl.styles import Alignment, Border, Font, PatternFill, Protection, Side
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation

from agpe_core.tipos import HORAS_DIA, Periodo

VERSION_PLANTILLA = "2"
MARCA_PLANTILLA = f"agpe-plantilla-v{VERSION_PLANTILLA}"

HOJA_MATRIZ = "Matriz"
HOJA_INSTRUCCIONES = "Instrucciones"
ENCABEZADOS = ["FECHA", "ENERGIA", *[str(h) for h in range(1, HORAS_DIA + 1)]]
TIPOS_ENERGIA = ("kWhR", "kWhD")
MAX_KWH_CELDA = 1_000_000.0
MAX_DIAS = 31
MESES = (
    "Enero",
    "Febrero",
    "Marzo",
    "Abril",
    "Mayo",
    "Junio",
    "Julio",
    "Agosto",
    "Septiembre",
    "Octubre",
    "Noviembre",
    "Diciembre",
)

# --- Posiciones (1-based). El lector usa estas mismas constantes. ------------------------
CELDA_MARCA = "AD1"  # columna oculta con la versión de la plantilla
FILAS_MARCA = 2  # banda oscura: logo y nombre en la 1, sitio en la 2
FILA_TITULO, FILA_GUIA = 4, 5
FILA_SELECTOR = 7
CELDA_ANIO = f"B{FILA_SELECTOR}"
CELDA_MES = f"E{FILA_SELECTOR}"
CELDA_DIAS = f"I{FILA_SELECTOR}"
CELDA_MES_NUM = f"AD{FILA_SELECTOR}"  # auxiliar oculta: número del mes
FILA_TITULO_IMP, FILA_ENCABEZADO_IMP, FILA_INICIO_IMP = 9, 10, 11
FILA_TITULO_EXP = FILA_INICIO_IMP + MAX_DIAS + 1
FILA_ENCABEZADO_EXP, FILA_INICIO_EXP = FILA_TITULO_EXP + 1, FILA_TITULO_EXP + 2
COL_FECHA, COL_ENERGIA, COL_HORA_1 = 1, 2, 3
COL_HORA_24 = COL_HORA_1 + HORAS_DIA - 1  # Z
COL_TOTAL, COL_REVISION = COL_HORA_24 + 1, COL_HORA_24 + 2  # AA, AB
BLOQUES = {
    "kWhR": (FILA_TITULO_IMP, FILA_ENCABEZADO_IMP, FILA_INICIO_IMP),
    "kWhD": (FILA_TITULO_EXP, FILA_ENCABEZADO_EXP, FILA_INICIO_EXP),
}

# --- Marca personal (src/data/site.ts) y colores de los tokens del sitio (DESIGN.md) -----
MARCA_LOGO = "<AB/>"
MARCA_NOMBRE = "Andres Badillo"
MARCA_SITIO = "andresbadillo.co"
URL_HERRAMIENTA = "https://andresbadillo.co/liquidacionagpe"

_FUENTE = "Inter"
_HERO_BG = "1A1A1A"  # --home-hero-bg (oscuro)
_HERO_FG = "E2E4E8"  # --home-hero-fg
_HERO_MUTED = "9EA5AF"  # --home-hero-muted
_ACENTO_OSCURO = "F2A36B"  # --accent (oscuro)
_ACENTO = "C86F3A"  # --accent (claro)
_ACENTO_TEXTO = "A34F1F"  # --accent-text (claro)
_SOBRE_ACENTO = "111111"  # --on-accent
_BG = "F2F4F7"  # --bg (claro)
_BORDE = "C9D2DC"  # --border (claro)
_FG = "1F2329"  # --fg (claro)
_MUTED = "5D6670"  # --muted (claro)
_EXITO = "1F7A4A"  # --success-text (claro)
_PELIGRO = "A32F2F"  # --danger-text (claro)
_PELIGRO_FONDO = "F8E1E1"

_INSTRUCCIONES = [
    ("Cómo usar esta plantilla", True),
    ("", False),
    (
        f"1. En la hoja «Matriz», elige el año (celda {CELDA_ANIO}) y el mes (celda {CELDA_MES}).",
        False,
    ),
    ("   Las fechas se ajustan solas; los días que no existen en el mes quedan en blanco.", False),
    ("2. Llena el bloque de ENERGÍA IMPORTADA (kWhR): lo que tomaste de la red, en kWh.", False),
    ("   Luego el bloque de ENERGÍA ENTREGADA A LA RED (kWhD): tus excedentes, en kWh.", False),
    ("3. Para pegar desde otro Excel copia SOLO las 24 columnas de horas, sin fechas ni", False),
    (
        f"   encabezados, y pega en la celda C{FILA_INICIO_IMP} (importada) o "
        f"C{FILA_INICIO_EXP} (entregada).",
        False,
    ),
    ("   Usa «Pegado especial → Valores» (Ctrl+Alt+V, V) para no traer formatos.", False),
    ("4. Cada columna es una hora: la 1 va de 00:00 a 01:00 y la 24 de 23:00 a 24:00.", False),
    ("5. Escribe 0 en las horas sin energía. Si te falta un día, deja su fila vacía:", False),
    ("   te avisaremos y ese día se liquidará con 0 kWh.", False),
    ("6. Revisa la columna REVISIÓN: todas las filas con datos deben decir OK.", False),
    ("   «Hay texto» significa que alguna celda quedó como texto: conviértela a número.", False),
    (
        "7. Decimales: si las celdas son números de Excel, el separador da igual (Excel guarda",
        False,
    ),
    ("   el número; la coma o el punto es solo cómo lo muestra). Si son texto, evita", False),
    ("   valores ambiguos como 1.234 o 1,234: no se sabe si son miles o decimales.", False),
    ("8. Guarda el archivo como .xlsx y súbelo en la herramienta.", False),
    ("", False),
    ("Tus datos horarios se procesan y se descartan: solo guardamos los totales del mes.", False),
    ("Cálculo de referencia: no reemplaza la factura oficial de tu comercializador.", False),
]


def _fuente(**kwargs) -> Font:
    return Font(name=_FUENTE, **kwargs)


def _relleno(color: str) -> PatternFill:
    return PatternFill("solid", fgColor=color)


def _celda_fila(col: int, fila: int) -> str:
    return f"{get_column_letter(col)}{fila}"


def _rango_horas(fila_inicio: int) -> str:
    return (
        f"{_celda_fila(COL_HORA_1, fila_inicio)}:"
        f"{_celda_fila(COL_HORA_24, fila_inicio + MAX_DIAS - 1)}"
    )


def rango_pegado(tipo: str) -> str:
    """Rango de horas editable del bloque ``kWhR`` o ``kWhD`` (por ejemplo ``C11:Z41``)."""
    return _rango_horas(BLOQUES[tipo][2])


def _encabezado_marca(hoja) -> None:
    ultima = get_column_letter(COL_REVISION)
    for fila in range(1, FILAS_MARCA + 1):
        for col in range(1, COL_REVISION + 1):
            hoja.cell(fila, col).fill = _relleno(_HERO_BG)
    hoja.row_dimensions[1].height = 30
    hoja.row_dimensions[2].height = 20

    # Logo centrado en el bloque A1:B2.
    hoja.merge_cells("A1:B2")
    hoja["A1"] = MARCA_LOGO
    hoja["A1"].font = _fuente(bold=True, size=20, color=_ACENTO_OSCURO)
    hoja["A1"].alignment = Alignment(horizontal="center", vertical="center")
    hoja["C1"] = MARCA_NOMBRE
    hoja["C1"].font = _fuente(bold=True, size=16, color=_HERO_FG)
    hoja["C1"].alignment = Alignment(vertical="center")
    hoja["C2"] = MARCA_SITIO
    hoja["C2"].hyperlink = URL_HERRAMIENTA
    hoja["C2"].font = _fuente(size=10, color=_ACENTO_OSCURO, underline="single")
    hoja["C2"].alignment = Alignment(vertical="center")
    producto = get_column_letter(COL_TOTAL)  # dos columnas para que el texto quepa
    hoja.merge_cells(f"{producto}1:{ultima}2")
    hoja[f"{producto}1"] = "Liquidación AGPE"
    hoja[f"{producto}1"].font = _fuente(bold=True, size=11, color=_HERO_FG)
    hoja[f"{producto}1"].alignment = Alignment(horizontal="right", vertical="center", indent=1)

    hoja[f"A{FILA_TITULO}"] = "Plantilla de energía horaria del mes"
    hoja[f"A{FILA_TITULO}"].font = _fuente(bold=True, size=14, color=_FG)
    hoja[f"A{FILA_GUIA}"] = (
        "Elige año y mes · pega o escribe los kWh de cada hora · revisa la columna REVISIÓN · "
        "guarda como .xlsx y súbela. Detalle en la hoja «Instrucciones»."
    )
    hoja[f"A{FILA_GUIA}"].font = _fuente(size=10, color=_MUTED)


def _selector_mes(hoja, periodo: Periodo) -> None:
    etiqueta = _fuente(bold=True, size=9, color=_MUTED)
    entrada = _fuente(bold=True, size=12, color=_FG)
    borde = Border(*(Side(style="medium", color=_ACENTO),) * 4)

    for celda, texto in (
        (f"A{FILA_SELECTOR}", "AÑO"),
        (f"D{FILA_SELECTOR}", "MES"),
        (f"H{FILA_SELECTOR}", "DÍAS"),
    ):
        hoja[celda] = texto
        hoja[celda].font = etiqueta
        hoja[celda].alignment = Alignment(horizontal="right", vertical="center")
    hoja.row_dimensions[FILA_SELECTOR].height = 24

    hoja[CELDA_ANIO] = periodo.anio
    hoja[CELDA_MES] = MESES[periodo.mes - 1]
    for celda in (CELDA_ANIO, CELDA_MES):
        hoja[celda].font = entrada
        hoja[celda].border = borde
        hoja[celda].alignment = Alignment(horizontal="center", vertical="center")
        hoja[celda].protection = Protection(locked=False)
    # El mes ocupa tres columnas (E:G) para que quepa «Septiembre»; el valor vive en E.
    hoja.merge_cells(f"{CELDA_MES}:G{FILA_SELECTOR}")
    for ref in (f"F{FILA_SELECTOR}", f"G{FILA_SELECTOR}"):
        hoja[ref].border = borde

    lista = ",".join(MESES)
    constante = "{" + ",".join(f'"{m}"' for m in MESES) + "}"
    hoja[CELDA_MES_NUM] = f'=IFERROR(MATCH({CELDA_MES},{constante},0),"")'
    hoja[CELDA_DIAS] = f'=IFERROR(DAY(EOMONTH(DATE({CELDA_ANIO},{CELDA_MES_NUM},1),0)),"")'
    hoja[CELDA_DIAS].font = entrada
    hoja[CELDA_DIAS].alignment = Alignment(horizontal="center", vertical="center")

    anio_dv = DataValidation(
        type="whole",
        operator="between",
        formula1="2020",
        formula2="2100",
        showErrorMessage=True,
        errorTitle="Año no válido",
        error="Escribe el año con cuatro cifras, por ejemplo 2026.",
        showInputMessage=True,
        promptTitle="Año",
        prompt="Año del mes que vas a liquidar.",
    )
    mes_dv = DataValidation(
        type="list",
        formula1=f'"{lista}"',
        showErrorMessage=True,
        errorTitle="Mes no válido",
        error="Elige el mes de la lista.",
        showInputMessage=True,
        promptTitle="Mes",
        prompt="Elige el mes que vas a liquidar.",
    )
    anio_dv.add(CELDA_ANIO)
    mes_dv.add(CELDA_MES)
    hoja.add_data_validation(anio_dv)
    hoja.add_data_validation(mes_dv)

    # Resumen: totales y filas por revisar.
    fin_imp = FILA_INICIO_IMP + MAX_DIAS - 1
    fin_exp = FILA_INICIO_EXP + MAX_DIAS - 1
    col_total = get_column_letter(COL_TOTAL)
    col_rev = get_column_letter(COL_REVISION)
    revisar = "=" + "+".join(
        f'COUNTIF({col_rev}{FILA_INICIO_IMP}:{col_rev}{fin_exp},"{estado}")'
        for estado in ("Faltan horas", "Hay texto", "Negativo", "Día fuera del mes")
    )
    # (rango de la etiqueta, texto, rango del valor, fórmula, formato)
    resumen = (
        (
            f"J{FILA_SELECTOR}:L{FILA_SELECTOR}",
            "IMPORTADA kWh",
            f"M{FILA_SELECTOR}:O{FILA_SELECTOR}",
            f"=SUM({col_total}{FILA_INICIO_IMP}:{col_total}{fin_imp})",
            "#,##0.00",
        ),
        (
            f"P{FILA_SELECTOR}:R{FILA_SELECTOR}",
            "ENTREGADA kWh",
            f"S{FILA_SELECTOR}:U{FILA_SELECTOR}",
            f"=SUM({col_total}{FILA_INICIO_EXP}:{col_total}{fin_exp})",
            "#,##0.00",
        ),
        (
            f"V{FILA_SELECTOR}:X{FILA_SELECTOR}",
            "FILAS POR REVISAR",
            f"Y{FILA_SELECTOR}:Y{FILA_SELECTOR}",
            revisar,
            "0",
        ),
    )
    for rango_etiqueta, texto, rango_valor, formula, formato in resumen:
        celda_etiqueta = rango_etiqueta.split(":")[0]
        celda_valor = rango_valor.split(":")[0]
        hoja[celda_etiqueta] = texto
        hoja[celda_etiqueta].font = etiqueta
        hoja[celda_etiqueta].alignment = Alignment(horizontal="right", vertical="center")
        hoja[celda_valor] = formula
        hoja[celda_valor].font = entrada
        hoja[celda_valor].number_format = formato
        hoja[celda_valor].alignment = Alignment(horizontal="left", vertical="center", indent=1)
        for rango in (rango_etiqueta, rango_valor):
            if rango.split(":")[0] != rango.split(":")[1]:
                hoja.merge_cells(rango)
    hoja.conditional_formatting.add(
        f"Y{FILA_SELECTOR}",
        CellIsRule(operator="greaterThan", formula=["0"], font=Font(color=_PELIGRO)),
    )


def _bloque(hoja, tipo: str) -> None:
    fila_titulo, fila_encabezado, fila_inicio = BLOQUES[tipo]
    fin = fila_inicio + MAX_DIAS - 1
    ultima = get_column_letter(COL_REVISION)
    titulo = (
        f"ENERGÍA IMPORTADA DE LA RED (kWhR) · pega desde la celda {rango_pegado(tipo)[:3]}"
        if tipo == "kWhR"
        else f"ENERGÍA ENTREGADA A LA RED (kWhD) · pega desde la celda {rango_pegado(tipo)[:3]}"
    )

    hoja.merge_cells(f"A{fila_titulo}:{ultima}{fila_titulo}")
    hoja[f"A{fila_titulo}"] = titulo
    hoja[f"A{fila_titulo}"].font = _fuente(bold=True, size=11, color=_SOBRE_ACENTO)
    hoja[f"A{fila_titulo}"].fill = _relleno(_ACENTO)
    hoja[f"A{fila_titulo}"].alignment = Alignment(vertical="center", indent=1)
    hoja.row_dimensions[fila_titulo].height = 22

    for col, texto in enumerate([*ENCABEZADOS, "TOTAL", "REVISIÓN"], start=1):
        celda = hoja.cell(fila_encabezado, col, texto)
        celda.font = _fuente(bold=True, size=9, color=_FG)
        celda.fill = _relleno(_BG)
        celda.alignment = Alignment(horizontal="center", vertical="center")
        celda.border = Border(bottom=Side(style="thin", color=_BORDE))

    fila_anio, fila_mes = CELDA_ANIO.replace("B", "$B$"), CELDA_MES_NUM.replace("AD", "$AD$")
    dias = CELDA_DIAS.replace("I", "$I$")
    for n in range(1, MAX_DIAS + 1):
        r = fila_inicio + n - 1
        horas = f"{_celda_fila(COL_HORA_1, r)}:{_celda_fila(COL_HORA_24, r)}"
        fecha = hoja.cell(
            r, COL_FECHA, f'=IFERROR(IF({n}>{dias},"",DATE({fila_anio},{fila_mes},{n})),"")'
        )
        fecha.number_format = "yyyy-mm-dd"
        energia = hoja.cell(r, COL_ENERGIA, f'=IF($A{r}="","","{tipo}")')
        for celda in (fecha, energia):
            celda.font = _fuente(size=9, color=_MUTED)
            celda.alignment = Alignment(horizontal="center")
        for col in range(COL_HORA_1, COL_HORA_24 + 1):
            celda = hoja.cell(r, col)
            celda.number_format = "#,##0.0000"
            celda.font = _fuente(size=9, color=_FG)
            celda.protection = Protection(locked=False)
        total = hoja.cell(r, COL_TOTAL, f'=IF(COUNT({horas})=0,"",SUM({horas}))')
        total.number_format = "#,##0.00"
        total.font = _fuente(bold=True, size=9, color=_FG)
        a = f"$A{r}"
        revision = hoja.cell(
            r,
            COL_REVISION,
            f'=IF({a}="",IF(COUNTA({horas})>0,"Día fuera del mes",""),'
            f'IF(COUNTA({horas})=0,"Sin datos",'
            f'IF(COUNTA({horas})>COUNT({horas}),"Hay texto",'
            f'IF(COUNT({horas})<24,"Faltan horas",'
            f'IF(COUNTIF({horas},"<0")>0,"Negativo","OK")))))',
        )
        revision.font = _fuente(bold=True, size=9, color=_MUTED)
        revision.alignment = Alignment(horizontal="center")

    rango_rev = f"{ultima}{fila_inicio}:{ultima}{fin}"
    hoja.conditional_formatting.add(
        rango_rev, CellIsRule(operator="equal", formula=['"OK"'], font=Font(color=_EXITO))
    )
    hoja.conditional_formatting.add(
        rango_rev,
        FormulaRule(
            formula=[
                f'AND({ultima}{fila_inicio}<>"",{ultima}{fila_inicio}<>"OK",'
                f'{ultima}{fila_inicio}<>"Sin datos")'
            ],
            font=Font(color=_PELIGRO),
            fill=_relleno(_PELIGRO_FONDO),
        ),
    )
    hoja.conditional_formatting.add(
        _rango_horas(fila_inicio),
        CellIsRule(operator="lessThan", formula=["0"], fill=_relleno(_PELIGRO_FONDO)),
    )
    # Días que no existen en el mes elegido: gris.
    hoja.conditional_formatting.add(
        f"A{fila_inicio}:{ultima}{fin}",
        FormulaRule(formula=[f'$A{fila_inicio}=""'], fill=_relleno(_BG)),
    )

    validacion = DataValidation(
        type="decimal",
        operator="between",
        formula1="0",
        formula2=str(int(MAX_KWH_CELDA)),
        allow_blank=True,
        showErrorMessage=True,
        errorStyle="stop",
        errorTitle="Valor no válido",
        error="Escribe un número de kWh mayor o igual a 0.",
    )
    validacion.add(_rango_horas(fila_inicio))
    hoja.add_data_validation(validacion)


def _hoja_instrucciones(libro) -> None:
    hoja = libro.create_sheet(HOJA_INSTRUCCIONES)
    hoja["A1"] = f"{MARCA_LOGO}  {MARCA_NOMBRE}"
    hoja["A1"].font = _fuente(bold=True, size=14, color=_ACENTO_TEXTO)
    hoja["A2"] = f"Liquidación AGPE · {URL_HERRAMIENTA}"
    hoja["A2"].font = _fuente(size=10, color=_MUTED)
    for i, (texto, negrita) in enumerate(_INSTRUCCIONES, start=4):
        hoja.cell(i, 1, texto).font = _fuente(bold=negrita, size=12 if negrita else 10, color=_FG)
    hoja.column_dimensions["A"].width = 100
    hoja.protection.sheet = True


def _impresion(hoja) -> None:
    hoja.page_setup.orientation = "landscape"
    hoja.page_setup.fitToWidth = 1
    hoja.page_setup.fitToHeight = 0
    hoja.sheet_properties.pageSetUpPr.fitToPage = True
    hoja.oddHeader.left.text = f"{MARCA_LOGO} {MARCA_NOMBRE}"
    hoja.oddHeader.right.text = "Liquidación AGPE · plantilla de energía horaria"
    hoja.oddFooter.left.text = MARCA_SITIO
    hoja.oddFooter.right.text = "Página &P de &N"
    hoja.print_title_rows = f"1:{FILA_SELECTOR}"


def generar_plantilla(periodo: Periodo) -> bytes:
    """Devuelve la plantilla .xlsx con ``periodo`` como año y mes iniciales (editables)."""
    libro = Workbook()
    hoja = libro.active
    hoja.title = HOJA_MATRIZ
    hoja.sheet_view.showGridLines = False

    _encabezado_marca(hoja)
    _selector_mes(hoja, periodo)
    _bloque(hoja, "kWhR")
    _bloque(hoja, "kWhD")

    nota = FILA_INICIO_EXP + MAX_DIAS + 1
    hoja[f"A{nota}"] = (
        "Tus datos horarios se procesan y se descartan: solo se guardan los totales del mes. "
        "Cálculo de referencia: no reemplaza la factura oficial."
    )
    hoja[f"A{nota}"].font = _fuente(size=9, italic=True, color=_MUTED)

    hoja[CELDA_MARCA] = MARCA_PLANTILLA
    hoja.column_dimensions["AD"].hidden = True
    hoja.column_dimensions["A"].width = 12
    hoja.column_dimensions["B"].width = 9
    for col in range(COL_HORA_1, COL_HORA_24 + 1):
        hoja.column_dimensions[get_column_letter(col)].width = 8.5
    hoja.column_dimensions[get_column_letter(COL_TOTAL)].width = 11
    hoja.column_dimensions[get_column_letter(COL_REVISION)].width = 17
    hoja.freeze_panes = f"C{FILA_SELECTOR + 1}"

    hoja.protection.sheet = True
    hoja.protection.formatColumns = False  # permite ajustar el ancho de columnas
    hoja.protection.formatRows = False
    hoja.protection.selectLockedCells = False
    hoja.protection.selectUnlockedCells = False
    _impresion(hoja)

    _hoja_instrucciones(libro)

    libro.properties.title = "Plantilla de energía horaria — Liquidación AGPE"
    libro.properties.creator = MARCA_NOMBRE
    libro.properties.keywords = f"agpe;{MARCA_PLANTILLA}"
    libro.active = 0

    salida = BytesIO()
    libro.save(salida)
    return salida.getvalue()
