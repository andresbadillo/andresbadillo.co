"""Subfases 1.2 y 1.5: plantilla general, lectura y validación de la matriz."""

import zipfile
from datetime import date
from io import BytesIO

import numpy as np
import pytest
from openpyxl import Workbook, load_workbook

from agpe_core import Periodo, generar_plantilla, leer_matriz, mes_del_archivo
from agpe_core import plantilla as P
from agpe_core.lectura import MAX_BYTES_ARCHIVO, texto_a_numero

NOV = Periodo(anio=2026, mes=11)
FEB = Periodo(anio=2028, mes=2)  # bisiesto


def llenar(
    contenido: bytes,
    valor=lambda dia, tipo, hora: 1.0,
    omitir=(),
    anio=None,
    mes=None,
    dias=None,
) -> bytes:
    """Llena los bloques de la plantilla como lo haría alguien al pegar.

    ``omitir``: días (int) o pares (día, tipo) que quedan vacíos. ``dias``: cuántos días llenar
    (por defecto, los del mes de la plantilla). ``anio``/``mes`` cambian el selector.
    """
    libro = load_workbook(BytesIO(contenido))
    hoja = libro[P.HOJA_MATRIZ]
    if anio is not None:
        hoja[P.CELDA_ANIO] = anio
    if mes is not None:
        hoja[P.CELDA_MES] = mes
    if dias is None:
        anio_sel = hoja[P.CELDA_ANIO].value
        mes_sel = P.MESES.index(hoja[P.CELDA_MES].value) + 1
        dias = Periodo(anio=anio_sel, mes=mes_sel).num_dias
    for tipo, (_, _, inicio) in P.BLOQUES.items():
        for dia in range(1, dias + 1):
            if dia in omitir or (dia, tipo) in omitir:
                continue
            for h in range(1, 25):
                hoja.cell(inicio + dia - 1, P.COL_HORA_1 + h - 1, valor(dia, tipo, h))
    salida = BytesIO()
    libro.save(salida)
    return salida.getvalue()


def poner(contenido: bytes, **celdas) -> bytes:
    libro = load_workbook(BytesIO(contenido))
    hoja = libro[P.HOJA_MATRIZ]
    for ref, valor in celdas.items():
        hoja[ref] = valor
    salida = BytesIO()
    libro.save(salida)
    return salida.getvalue()


def libro_simple(filas, encabezados=P.ENCABEZADOS, titulo="Hoja1", antes=()) -> bytes:
    libro = Workbook()
    hoja = libro.active
    hoja.title = titulo
    for fila in antes:
        hoja.append(list(fila))
    hoja.append(list(encabezados))
    for fila in filas:
        hoja.append(list(fila))
    salida = BytesIO()
    libro.save(salida)
    return salida.getvalue()


def fila(fecha, tipo, valor=1.0):
    return [fecha, tipo, *([valor] * 24)]


def codigos(resultado):
    return [e.codigo for e in resultado.errores]


@pytest.fixture(scope="module")
def plantilla_nov():
    return generar_plantilla(NOV)


# --- Plantilla ----------------------------------------------------------------------------


class TestPlantilla:
    def test_hojas_marca_y_mes_inicial(self, plantilla_nov):
        libro = load_workbook(BytesIO(plantilla_nov))
        assert libro.sheetnames == [P.HOJA_MATRIZ, P.HOJA_INSTRUCCIONES]
        hoja = libro[P.HOJA_MATRIZ]
        assert hoja["A1"].value == "<AB/>"
        assert hoja["C1"].value == "Andres Badillo"
        assert hoja["C2"].hyperlink.target == P.URL_HERRAMIENTA
        assert "A1:B2" in {str(r) for r in hoja.merged_cells.ranges}
        assert hoja["A1"].alignment.horizontal == "center"
        assert hoja["A1"].alignment.vertical == "center"
        assert hoja["A3"].value is None and hoja["C3"].value is None
        assert hoja[P.CELDA_MARCA].value == P.MARCA_PLANTILLA
        assert hoja.column_dimensions["AD"].hidden
        assert hoja[P.CELDA_ANIO].value == 2026
        assert hoja[P.CELDA_MES].value == "Noviembre"
        assert P.CELDA_MES + ":G7" in {str(r) for r in hoja.merged_cells.ranges}

    def test_primero_importada_y_luego_exportada(self, plantilla_nov):
        hoja = load_workbook(BytesIO(plantilla_nov))[P.HOJA_MATRIZ]
        assert [c.value for c in hoja[P.FILA_ENCABEZADO_IMP]][:26] == P.ENCABEZADOS
        assert [c.value for c in hoja[P.FILA_ENCABEZADO_EXP]][:26] == P.ENCABEZADOS
        imp = [hoja.cell(r, 2).value for r in range(P.FILA_INICIO_IMP, P.FILA_INICIO_IMP + 31)]
        exp = [hoja.cell(r, 2).value for r in range(P.FILA_INICIO_EXP, P.FILA_INICIO_EXP + 31)]
        assert all(v.endswith(',"kWhR")') for v in imp)
        assert all(v.endswith(',"kWhD")') for v in exp)
        assert P.FILA_INICIO_EXP > P.FILA_INICIO_IMP + 30

    def test_fechas_y_dias_son_formulas_del_selector(self, plantilla_nov):
        hoja = load_workbook(BytesIO(plantilla_nov))[P.HOJA_MATRIZ]
        assert hoja["A11"].value.startswith("=IFERROR(IF(1>$I$7")
        assert "DATE($B$7,$AD$7,31)" in hoja["A41"].value
        assert "EOMONTH" in hoja[P.CELDA_DIAS].value
        assert hoja[P.CELDA_MES_NUM].value.startswith("=IFERROR(MATCH(E7,{")

    def test_rangos_de_pegado_desbloqueados_y_lo_demas_bloqueado(self, plantilla_nov):
        hoja = load_workbook(BytesIO(plantilla_nov))[P.HOJA_MATRIZ]
        assert hoja.protection.sheet
        assert P.rango_pegado("kWhR") == "C11:Z41"
        assert P.rango_pegado("kWhD") == "C45:Z75"
        for ref in ("C11", "Z41", "C45", "Z75", P.CELDA_ANIO, P.CELDA_MES):
            assert not hoja[ref].protection.locked, ref
        for ref in ("A11", "B11", "AA11", "AB11", "C10", "C42", "A45", P.CELDA_DIAS, "C7"):
            assert hoja[ref].protection.locked, ref

    def test_validaciones_de_datos(self, plantilla_nov):
        hoja = load_workbook(BytesIO(plantilla_nov))[P.HOJA_MATRIZ]
        por_rango = {str(v.sqref): v for v in hoja.data_validations.dataValidation}
        assert por_rango["C11:Z41"].type == "decimal"
        assert por_rango["C45:Z75"].type == "decimal"
        assert por_rango[P.CELDA_MES].type == "list"
        assert "Septiembre" in por_rango[P.CELDA_MES].formula1
        assert por_rango[P.CELDA_ANIO].type == "whole"

    def test_columnas_de_revision(self, plantilla_nov):
        hoja = load_workbook(BytesIO(plantilla_nov))[P.HOJA_MATRIZ]
        assert hoja["AA11"].value == '=IF(COUNT(C11:Z11)=0,"",SUM(C11:Z11))'
        assert '"Hay texto"' in hoja["AB11"].value and '"OK"' in hoja["AB75"].value

    def test_plantilla_vacia_no_se_puede_liquidar(self, plantilla_nov):
        resultado = leer_matriz(plantilla_nov, NOV)
        assert resultado.formato == "plantilla"
        assert codigos(resultado) == ["sin_datos"]


# --- Lectura de la plantilla --------------------------------------------------------------


class TestLecturaPlantilla:
    def test_ida_y_vuelta(self, plantilla_nov):
        contenido = llenar(
            plantilla_nov,
            lambda dia, tipo, h: dia + h / 100 if tipo == "kWhR" else (h if 9 <= h <= 16 else 0),
        )
        resultado = leer_matriz(contenido, NOV)
        assert resultado.ok, resultado.errores
        assert resultado.avisos == []
        m = resultado.matriz
        assert m.imp[0, 0] == pytest.approx(1.01)  # día 1, hora 1
        assert m.imp[29, 23] == pytest.approx(30.24)  # día 30, hora 24
        assert m.exp[0, 8] == 9 and m.exp[0, 7] == 0
        assert m.exp.sum() == pytest.approx(30 * sum(range(9, 17)))
        assert m.imp.dtype == np.float64

    def test_cambiar_el_mes_en_la_plantilla(self, plantilla_nov):
        contenido = llenar(plantilla_nov, anio=2028, mes="Febrero")
        resultado = leer_matriz(contenido, FEB)
        assert resultado.ok, resultado.errores
        assert resultado.matriz.imp.shape == (29, 24)

    @pytest.mark.parametrize("mes", ["noviembre", "NOVIEMBRE", " Noviembre ", 11, "11"])
    def test_mes_tolerante(self, plantilla_nov, mes):
        assert leer_matriz(llenar(plantilla_nov, mes=mes, dias=30), NOV).ok

    def test_setiembre_con_y_sin_p(self):
        sep = Periodo(anio=2026, mes=9)
        contenido = llenar(generar_plantilla(sep), mes="Setiembre", dias=30)
        assert leer_matriz(contenido, sep).ok

    def test_plantilla_de_otro_mes(self, plantilla_nov):
        contenido = llenar(plantilla_nov, mes="Octubre", dias=31)
        resultado = leer_matriz(contenido, NOV)
        assert codigos(resultado) == ["plantilla_otro_mes"]
        assert "octubre de 2026" in resultado.errores[0].mensaje
        assert "noviembre de 2026" in resultado.errores[0].mensaje

    def test_mes_o_anio_vacios(self, plantilla_nov):
        contenido = poner(llenar(plantilla_nov), E7=None)
        assert codigos(leer_matriz(contenido, NOV)) == ["mes_plantilla"]
        contenido = poner(llenar(plantilla_nov), B7="hola")
        assert codigos(leer_matriz(contenido, NOV)) == ["mes_plantilla"]

    def test_datos_en_dia_que_no_existe(self, plantilla_nov):
        contenido = llenar(plantilla_nov, dias=31)  # noviembre tiene 30
        resultado = leer_matriz(contenido, NOV)
        assert codigos(resultado) == ["dia_fuera_de_mes"]
        assert resultado.errores[0].detalle == ["Fila 41: día 31 (kWhR)", "Fila 75: día 31 (kWhD)"]

    def test_dias_sin_datos_son_aviso(self, plantilla_nov):
        contenido = llenar(plantilla_nov, omitir={5, (6, "kWhD")})
        resultado = leer_matriz(contenido, NOV)
        assert resultado.ok
        assert resultado.avisos[0].codigo == "dias_faltantes"
        assert resultado.avisos[0].detalle == ["2026-11-05 (kWhR y kWhD)", "2026-11-06 (kWhD)"]
        assert resultado.matriz.dias_faltantes == [date(2026, 11, 5), date(2026, 11, 6)]

    def test_errores_con_celda_exacta(self, plantilla_nov):
        contenido = poner(llenar(plantilla_nov), F11=None, D46="abc", E49=-2, G12="1.234")
        resultado = leer_matriz(contenido, NOV)
        por_codigo = {e.codigo: e.detalle for e in resultado.errores}
        assert por_codigo["celda_vacia"] == ["1 celda(s)", "Fila 11, hora 4 (celda F11)"]
        assert por_codigo["valor_no_numerico"] == ["1 celda(s)", "Fila 46, hora 2 (celda D46)"]
        assert por_codigo["valor_negativo"] == ["1 celda(s)", "Fila 49, hora 3 (celda E49)"]
        assert por_codigo["valor_ambiguo"] == ["1 celda(s)", "Fila 12, hora 5 (celda G12)"]

    def test_pegado_como_texto_no_ambiguo(self, plantilla_nov):
        contenido = llenar(plantilla_nov, lambda d, t, h: "0,125" if t == "kWhR" else "2.5")
        resultado = leer_matriz(contenido, NOV)
        assert resultado.ok, resultado.errores
        assert resultado.matriz.imp.sum() == pytest.approx(30 * 24 * 0.125)
        assert resultado.matriz.exp.sum() == pytest.approx(30 * 24 * 2.5)

    def test_ignora_lo_que_haya_fuera_de_los_bloques(self, plantilla_nov):
        contenido = poner(llenar(plantilla_nov), AA11="basura", A11="no es fecha", C42=99)
        assert leer_matriz(contenido, NOV).ok

    def test_usa_la_hoja_matriz_si_hay_varias(self, plantilla_nov):
        libro = load_workbook(BytesIO(llenar(plantilla_nov)))
        libro.create_sheet("Notas")
        salida = BytesIO()
        libro.save(salida)
        assert leer_matriz(salida.getvalue(), NOV).ok


# --- Números escritos como texto ----------------------------------------------------------


class TestTextoANumero:
    @pytest.mark.parametrize(
        ("texto", "esperado"),
        [
            ("12", 12.0),
            ("1,5", 1.5),
            ("1.5", 1.5),
            ("0,125", 0.125),
            ("0.125", 0.125),
            ("12,3456", 12.3456),
            ("1234,567", 1234.567),
            ("1.234,56", 1234.56),
            ("1,234.56", 1234.56),
            ("1.234.567", 1234567.0),
            ("1,234,567", 1234567.0),
            (" 7 ", 7.0),
            ("1 234,5", 1234.5),
            ("-2,5", -2.5),
        ],
    )
    def test_validos(self, texto, esperado):
        assert texto_a_numero(texto) == pytest.approx(esperado)

    @pytest.mark.parametrize("texto", ["1.234", "1,234", "12,500", "999.000"])
    def test_ambiguos(self, texto):
        assert texto_a_numero(texto) == "ambiguo"

    @pytest.mark.parametrize(
        "texto", ["abc", "1.2.3,4,5", "1,23.4", "12.34.5", "1e3", "--1", "1,2,3"]
    )
    def test_invalidos(self, texto):
        assert texto_a_numero(texto) == "texto"


# --- Formato libre ------------------------------------------------------------------------


class TestFormatoLibre:
    def base(self):
        return [fila(d, t) for d in NOV.dias for t in ("kWhR", "kWhD")]

    def test_correcto(self):
        resultado = leer_matriz(libro_simple(self.base()), NOV)
        assert resultado.ok and resultado.formato == "libre"

    def test_encabezados_debajo_de_un_titulo(self):
        contenido = libro_simple(self.base(), antes=[["Mi medidor"], []])
        assert leer_matriz(contenido, NOV).ok

    def test_formatos_tolerados(self):
        filas = []
        for d in NOV.dias:
            filas.append([d.strftime("%d/%m/%Y"), "kwhr", *(["1,5"] * 24)])
            filas.append([d.isoformat(), " KWHD ", *([2] * 24)])
        resultado = leer_matriz(libro_simple(filas, ["fecha", "Energía", *range(1, 25)]), NOV)
        assert resultado.ok, resultado.errores
        assert resultado.matriz.imp.sum() == pytest.approx(30 * 24 * 1.5)

    def test_fecha_como_numero_serial_de_excel(self):
        filas = [[46327 + i, t, *([1] * 24)] for i in range(30) for t in ("kWhR", "kWhD")]
        assert leer_matriz(libro_simple(filas), NOV).ok  # 46327 = 2026-11-01

    def test_falta_un_tipo_un_dia(self):
        filas = [f for f in self.base() if not (f[0] == date(2026, 11, 3) and f[1] == "kWhD")]
        resultado = leer_matriz(libro_simple(filas), NOV)
        assert resultado.ok and resultado.avisos[0].detalle == ["2026-11-03 (kWhD)"]

    def test_encabezados_incorrectos(self):
        resultado = leer_matriz(libro_simple([], ["FECHA", "TIPO", *range(1, 24)]), NOV)
        assert codigos(resultado) == ["encabezados"]
        assert "Faltan: ENERGIA, 24" in resultado.errores[0].detalle
        assert "Sobran: TIPO" in resultado.errores[0].detalle

    def test_fecha_fuera_del_mes_e_invalida(self):
        filas = self.base()
        filas[0][0] = date(2026, 10, 31)
        filas[3][0] = "31/02/2026"
        resultado = leer_matriz(libro_simple(filas), NOV)
        por_codigo = {e.codigo: e.detalle for e in resultado.errores}
        assert por_codigo["fecha_fuera_de_mes"] == ["Fila 2: 2026-10-31"]
        assert por_codigo["fecha_invalida"] == ["Fila 5 (celda A5)"]

    def test_energia_invalida(self):
        filas = self.base()
        filas[0][1] = "kWh"
        assert codigos(leer_matriz(libro_simple(filas), NOV)) == ["energia_invalida"]

    def test_dia_duplicado(self):
        filas = [*self.base(), fila(date(2026, 11, 7), "kWhD")]
        resultado = leer_matriz(libro_simple(filas), NOV)
        assert codigos(resultado) == ["dia_duplicado"]
        assert resultado.errores[0].detalle == ["2026-11-07 kWhD: filas 15, 62"]

    def test_valores_problematicos(self):
        filas = self.base()
        filas[0][2] = -0.5
        filas[1][3] = "abc"
        filas[2][4] = True
        filas[3][5] = 2_000_000
        filas[4][6] = None
        assert sorted(codigos(leer_matriz(libro_simple(filas), NOV))) == [
            "celda_vacia",
            "valor_excesivo",
            "valor_negativo",
            "valor_no_numerico",
        ]

    def test_recorta_el_detalle_largo(self):
        filas = self.base()
        for f in filas:
            f[2] = -1
        detalle = leer_matriz(libro_simple(filas), NOV).errores[0].detalle
        assert detalle[0] == "60 celda(s)"
        assert detalle[-1] == "… y 41 más."

    def test_demasiadas_filas(self):
        filas = [fila(date(2026, 11, 1), "kWhR")] * 71
        assert codigos(leer_matriz(libro_simple(filas), NOV)) == ["demasiadas_filas"]


# --- Errores de archivo -------------------------------------------------------------------


class TestErroresDeArchivo:
    def test_vacio(self):
        assert codigos(leer_matriz(b"", NOV)) == ["archivo_vacio"]

    def test_csv_o_xls(self):
        assert codigos(leer_matriz(b"FECHA,ENERGIA,1\n", NOV)) == ["formato_archivo"]
        assert codigos(leer_matriz(b"\xd0\xcf\x11\xe0" + b"0" * 100, NOV)) == ["formato_archivo"]

    def test_demasiado_grande(self):
        contenido = b"PK\x03\x04" + b"0" * MAX_BYTES_ARCHIVO
        assert codigos(leer_matriz(contenido, NOV)) == ["archivo_grande"]

    def test_zip_que_no_es_excel(self):
        salida = BytesIO()
        with zipfile.ZipFile(salida, "w") as zf:
            zf.writestr("hola.txt", "hola")
        assert codigos(leer_matriz(salida.getvalue(), NOV)) == ["formato_archivo"]

    def test_zip_bomba(self):
        salida = BytesIO()
        with zipfile.ZipFile(salida, "w", zipfile.ZIP_DEFLATED) as zf:
            zf.writestr("xl/workbook.xml", b"0" * 25_000_000)
        contenido = salida.getvalue()
        assert len(contenido) < MAX_BYTES_ARCHIVO
        assert codigos(leer_matriz(contenido, NOV)) == ["archivo_sospechoso"]

    def test_danado(self, plantilla_nov):
        assert codigos(leer_matriz(plantilla_nov[: len(plantilla_nov) // 2], NOV)) == [
            "archivo_danado"
        ]

    def test_varias_hojas_sin_matriz(self):
        libro = Workbook()
        libro.create_sheet("Otra")
        salida = BytesIO()
        libro.save(salida)
        assert codigos(leer_matriz(salida.getvalue(), NOV)) == ["hoja_no_encontrada"]


# --- Mes del archivo (D-027) ---------------------------------------------------------------


class TestMesDelArchivo:
    def test_plantilla_usa_las_celdas_del_selector(self, plantilla_nov):
        mes = mes_del_archivo(llenar(plantilla_nov, anio=2028, mes="Febrero"))
        assert (mes.periodo, mes.formato, mes.error) == (FEB, "plantilla", None)

    def test_plantilla_sin_mes(self, plantilla_nov):
        mes = mes_del_archivo(poner(llenar(plantilla_nov), **{P.CELDA_MES: None}))
        assert mes.periodo is None and mes.error.codigo == "mes_plantilla"

    def test_libre_usa_el_mes_con_mas_fechas(self):
        filas = [fila(f"2026-11-{d:02d}", "kWhR") for d in range(1, 4)]
        filas.append(fila("2026-12-01", "kWhD"))
        mes = mes_del_archivo(libro_simple(filas))
        assert (mes.periodo, mes.formato) == (NOV, "libre")

    def test_libre_sin_fechas_o_sin_encabezados(self):
        assert mes_del_archivo(libro_simple([fila("ayer", "kWhR")])).error.codigo == "sin_fechas"
        sin_encabezados = libro_simple([fila("2026-11-01", "kWhR")], encabezados=["X", "Y"])
        assert mes_del_archivo(sin_encabezados).error.codigo == "encabezados"

    def test_archivo_que_no_es_excel(self):
        mes = mes_del_archivo(b"no es un excel")
        assert mes.periodo is None and mes.error is not None
