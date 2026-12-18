"""PDF de la liquidación (6.1): contenido y formatos, sin depender de la API."""

import re
from datetime import UTC, datetime

import pytest

from agpe_api.datos import Frontera
from agpe_api.pdf import (
    formato_fecha,
    formato_kwh,
    formato_pesos,
    formato_pesos_kwh,
    generar_pdf,
    marca,
    nombre_archivo,
    nombre_mes,
    renglones,
    seguro,
)

# Ejemplo de la landing (src/features/liquidacionagpe/lib/ejemplo.ts), calculado con el motor.
FILA = {
    "id": 5,
    "periodo": "2026-11-01",
    "modo": "transicion_bolsa",
    "imp": 378.0,
    "exp": 450.0,
    "exc1": 378.0,
    "exc2": 72.0,
    "cu": 850.0,
    "cvm": 65.0,
    "contrib_pct": 0.0,
    "ap_pct": 0.0,
    "energia_neta_cu": 0.0,
    "cobro_cvm": -24570.0,
    "valor_exc2": 44926.86,
    "ve": 20356.86,
    "base_contrib_ap": 0.0,
    "contribucion": 0.0,
    "ap": 0.0,
    "total": -20356.86,
    "provisional": False,
    "preliminar": False,
    "avisos": [
        {
            "codigo": "dias_faltantes",
            "mensaje": "Faltan datos de 1 día(s).",
            "detalle": ["2026-11-03"],
        }
    ],
    "motor_version": "0.1.0",
    "creado_en": "2026-12-18T15:00:00+00:00",
    "precios_cargados_en": "2026-12-10T12:00:00+00:00",
}
FRONTERA = Frontera(
    1, "2001", None, None, None, "EJEM", "Comercializadora de Ejemplo S.A. E.S.P.", None, 20.0, None
)


def test_renglones_hasta_el_ve_con_las_etiquetas_del_motor():
    assert renglones(FILA) == [
        ("Importación del mes", "378 kWh", False),
        ("Exportación del mes", "450 kWh", False),
        ("Crédito de energía permutado (Exc1)", "378 kWh", False),
        ("Excedentes sobre la importación (Exc2)", "72 kWh", False),
        ("Energía neta a CU: (Exc1 − Imp) × CU", "$ 0", False),
        ("Comercialización del crédito: −Exc1 × Cvm,i,j", "−$ 24.570", False),
        ("Valoración horaria de Exc2 a precio de bolsa", "$ 44.927", False),
        ("Saldo a favor: valor de los excedentes (VE)", "$ 20.357", True),
    ]


def test_ve_negativo_es_a_pagar_y_en_positivo():
    fila = {**FILA, "ve": -1500.4}
    assert renglones(fila)[-1] == ("A pagar: valor de los excedentes (VE)", "$ 1.500", True)


def test_mcm_cambia_la_etiqueta_de_exc2():
    etiquetas = [e for e, _, _ in renglones({**FILA, "modo": "mcm"})]
    assert "Valoración de Exc2 al MCm" in etiquetas


@pytest.mark.parametrize(
    ("valor", "texto"),
    [(0, "0 kWh"), (729.18, "729,18 kWh"), (1234.5, "1.234,5 kWh"), (12.004, "12 kWh")],
)
def test_formato_kwh(valor, texto):
    assert formato_kwh(valor) == texto


def test_formatos_de_pesos_fechas_y_meses():
    assert formato_pesos(106957.6) == "$ 106.958"
    assert formato_pesos(-32224.5) == "−$ 32.224"
    assert formato_pesos_kwh(850.25) == "$ 850,25/kWh"
    assert formato_pesos_kwh(65.1) == "$ 65,1/kWh"
    assert formato_pesos_kwh(850) == "$ 850/kWh"
    assert nombre_mes("2026-11-01") == "noviembre de 2026"
    # 1 de diciembre a las 02:00 UTC = 30 de noviembre en Bogotá.
    assert formato_fecha("2026-12-01T02:00:00+00:00") == "30 nov 2026"
    assert formato_fecha(None) == "sin fecha"
    assert nombre_archivo(FILA) == "liquidacion-agpe-2026-11.pdf"


def test_seguro_cambia_lo_que_no_esta_en_las_fuentes():
    assert seguro("(Exc1 − Imp) × CU — ñ á ☕") == "(Exc1 − Imp) × CU — ñ á ?"


def test_marca_provisional_antes_que_preliminar():
    assert marca(FILA) is None
    assert marca({**FILA, "provisional": True, "preliminar": True}).startswith("Provisional")
    assert marca({**FILA, "preliminar": True}).startswith("Preliminar")


@pytest.mark.parametrize("frontera", [FRONTERA, None])
def test_genera_un_pdf_valido(frontera):
    contenido = generar_pdf(
        {**FILA, "provisional": True},
        frontera,
        datetime(2026, 12, 18, tzinfo=UTC),
    )
    assert contenido.startswith(b"%PDF-")
    assert contenido.rstrip().endswith(b"%%EOF")
    assert 1_000 < len(contenido) < 100_000
    # El logo enlaza al inicio de la web.
    assert b"/URI (https://andresbadillo.co)" in contenido
    # Con marca y un aviso, el caso típico cabe en una hoja.
    assert len(re.findall(rb"/Type /Page\b", contenido)) == 1


def test_el_texto_del_metodo_cambia_con_el_modo():
    from agpe_api.pdf import EXC2_BOLSA, EXC2_MCM, SUPUESTOS

    assert "{exc2}" in SUPUESTOS
    assert "precio de bolsa" in EXC2_BOLSA and "MCm" in EXC2_MCM
