"""Subfase 1.4: caso completo calculado a mano.

Cada número sale de ``docs/liquidacion-agpe/caso-a-mano.md``; si cambia uno, cambia el otro.
"""

from datetime import date, datetime

import numpy as np
import pytest

from agpe_core import (
    Asignacion,
    MatrizEnergia,
    Parametros,
    Periodo,
    PreciosBolsa,
    Tarifa,
    TopeEscasez,
    desglose,
    liquidar,
)

NOV = Periodo(anio=2026, mes=11)
PEA, PEP = 1426.55664, 1058.20862  # escasez de activación y ponderado, XM nov-2026
TARIFA = Tarifa(cu=812.35, cvm=61.27, contrib_pct=20, ap_pct=15)
CARGA = date(2026, 12, 17)


def _matriz(horas_exportacion: range) -> MatrizEnergia:
    imp = np.zeros((30, 24))
    imp[:, 0:6] = 1  # horas 1 a 6
    imp[:, 18:24] = 1  # horas 19 a 24
    exp = np.zeros((30, 24))
    exp[:, [h - 1 for h in horas_exportacion]] = 3.2
    return MatrizEnergia(NOV, imp, exp)


def _precios() -> PreciosBolsa:
    bolsa = np.full((30, 24), 300.0)
    transaccion = np.full((30, 24), np.nan)
    bolsa[5 - 1, 12 - 1] = 2000  # antes del corte
    bolsa[24 - 1, 12 - 1] = 1450
    transaccion[24 - 1, 12 - 1] = PEP
    bolsa[24 - 1, 13 - 1] = 1400
    bolsa[25 - 1 : 30, 12 - 1] = 1450  # sin precio de transacción
    return PreciosBolsa(NOV, bolsa, transaccion)


TOPE = TopeEscasez(NOV, np.full(30, PEA), np.full(30, PEP))


@pytest.fixture(scope="module")
def caso():
    return liquidar(
        _matriz(range(10, 15)),
        _precios(),
        TOPE,
        TARIFA,
        Parametros(periodo=NOV),
        fecha_precios=CARGA,
    )


def test_energia(caso):
    assert caso.imp == pytest.approx(360)
    assert caso.exp == pytest.approx(480)
    assert caso.exc1 == pytest.approx(360)
    assert caso.exc2 == pytest.approx(120)


def test_corte_a_mitad_de_hora(caso):
    assert caso.hora_corte == datetime(2026, 11, 23, 11)


def test_valoracion_de_exc2(caso):
    dia_23 = 2_400
    dia_24 = 2_880 + 3.2 * PEP + 4_480
    dias_25_a_30 = 23_040 + 6 * 3.2 * PEP
    esperado = dia_23 + dia_24 + dias_25_a_30
    assert esperado == pytest.approx(56_503.873088)
    assert caso.valor_exc2 == pytest.approx(esperado)
    assert caso.horas_con_tope == 7


def test_valores_y_desglose(caso):
    assert caso.energia_neta_cu == pytest.approx(0)
    assert caso.cobro_cvm == pytest.approx(-22_057.20)
    assert caso.ve == pytest.approx(34_446.673088)
    assert (caso.base_contrib_ap, caso.contribucion, caso.ap) == (0, 0, 0)
    assert caso.total == pytest.approx(-34_446.673088)
    valores = {r.clave: r.valor for r in desglose(caso)}
    assert valores["valor_exc2"] == 56_503.87
    assert valores["ve"] == 34_446.67
    assert valores["contribucion"] == 0 and valores["ap"] == 0
    assert valores["total"] == -34_446.67


def test_sin_avisos(caso):
    assert caso.avisos == []
    assert not caso.provisional and not caso.preliminar


def test_variante_prorrata():
    r = liquidar(
        _matriz(range(10, 15)),
        _precios(),
        TOPE,
        TARIFA,
        Parametros(periodo=NOV, asignacion=Asignacion.PRORRATA),
        fecha_precios=CARGA,
    )
    assert r.exc2 == pytest.approx(120)
    assert r.valor_exc2 == pytest.approx(41_732.535168)


def test_variante_deficit():
    r = liquidar(
        _matriz(range(10, 13)),
        _precios(),
        TOPE,
        TARIFA,
        Parametros(periodo=NOV),
        fecha_precios=CARGA,
    )
    assert (r.exp, r.exc1, r.exc2) == (pytest.approx(288), pytest.approx(288), 0)
    assert r.energia_neta_cu == pytest.approx(-58_489.20)
    assert r.cobro_cvm == pytest.approx(-17_645.76)
    assert r.ve == pytest.approx(-76_134.96)
    assert r.contribucion == pytest.approx(11_697.84)
    assert r.ap == pytest.approx(8_773.38)
    assert r.total == pytest.approx(96_606.18)
