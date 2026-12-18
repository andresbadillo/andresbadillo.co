"""Subfase 1.3: cálculo de la liquidación (Exc1/Exc2, tope, VE, contribución, AP, total)."""

from datetime import date, datetime

import numpy as np
import pytest

from agpe_core import (
    Asignacion,
    Configuracion,
    MatrizEnergia,
    Modo,
    ModoNoDisponible,
    Parametros,
    Periodo,
    PreciosBolsa,
    ReglaTope,
    Tarifa,
    TopeEscasez,
    desglose,
    liquidar,
)
from agpe_core.calculo import precio_con_tope, repartir_exc2

NOV = Periodo(anio=2026, mes=11)
N = NOV.num_dias
PARAMS = Parametros(periodo=NOV)
TARIFA = Tarifa(cu=800, cvm=60)
CON_MCM = Configuracion(habilitar_mcm=True)


def matriz(imp=None, exp=None, periodo=NOV, **kwargs) -> MatrizEnergia:
    """``imp``/``exp``: dict {(día, hora): kWh} con día y hora desde 1."""
    n = periodo.num_dias
    arreglos = []
    for valores in (imp or {}, exp or {}):
        m = np.zeros((n, 24))
        for (dia, hora), kwh in valores.items():
            m[dia - 1, hora - 1] = kwh
        arreglos.append(m)
    return MatrizEnergia(periodo, arreglos[0], arreglos[1], **kwargs)


def precios(pb=300.0, ptb=None, periodo=NOV) -> PreciosBolsa:
    """``pb``: número o dict {(día, hora): precio} sobre una base de 300. ``ptb``: dict."""
    n = periodo.num_dias
    bolsa = np.full((n, 24), 300.0 if isinstance(pb, dict) else float(pb))
    for (dia, hora), valor in (pb if isinstance(pb, dict) else {}).items():
        bolsa[dia - 1, hora - 1] = valor
    transaccion = np.full((n, 24), np.nan)
    for (dia, hora), valor in (ptb or {}).items():
        transaccion[dia - 1, hora - 1] = valor
    return PreciosBolsa(periodo, bolsa, transaccion)


def tope(activacion=1400.0, ponderado=1000.0, periodo=NOV) -> TopeEscasez:
    n = periodo.num_dias
    return TopeEscasez(periodo, np.full(n, activacion), np.full(n, ponderado))


def un_dia_de(kwh):
    return {(1, h): kwh for h in range(1, 25)}


# --- Caso calculado a mano ----------------------------------------------------------------


class TestCasoAMano:
    """Noviembre de 2026, CU = 800 y Cvm = 60 COP/kWh.

    - Importación: 2 kWh en cada hora del día 1 → Imp = 48.
    - Exportación: 30 kWh el día 1 hora 12; 30 kWh el día 2 hora 12; 10 kWh el día 2 hora 13.
      Acumulada: 30, 60, 70 → Exp = 70, Exc1 = 48, Exc2 = 22.
    - El corte cae en el día 2 hora 12: allí Exc2 = 60 − 48 = 12; en la hora 13, 10.
    - Precios: bolsa 300 en todas las horas, salvo el día 2 hora 13 a 1.500, que supera la
      activación (1.400) y tiene precio de transacción 1.058 → se paga a 1.058.
    - Valor Exc2 = 12·300 + 10·1.058 = 3.600 + 10.580 = 14.180.
    - (Exc1 − Imp)·CU = 0; −Exc1·Cvm = −48·60 = −2.880; VE = 11.300.
    - Base = 0, contribución = AP = 0; Total = −11.300 (saldo a favor).
    """

    @pytest.fixture
    def resultado(self):
        m = matriz(imp=un_dia_de(2), exp={(1, 12): 30, (2, 12): 30, (2, 13): 10})
        p = precios(pb={(2, 13): 1500}, ptb={(2, 13): 1058})
        return liquidar(m, p, tope(), TARIFA, PARAMS)

    def test_energia(self, resultado):
        assert (resultado.imp, resultado.exp) == (48, 70)
        assert (resultado.exc1, resultado.exc2) == (48, 22)
        assert resultado.hora_corte == datetime(2026, 11, 2, 11)

    def test_valores(self, resultado):
        assert resultado.valor_exc2 == pytest.approx(14_180)
        assert resultado.energia_neta_cu == 0
        assert resultado.cobro_cvm == pytest.approx(-2_880)
        assert resultado.ve == pytest.approx(11_300)
        assert resultado.total == pytest.approx(-11_300)
        assert resultado.horas_con_tope == 1
        assert not resultado.provisional and not resultado.preliminar
        assert resultado.avisos == []


class TestDeficitConContribucion:
    """Imp = 100, Exp = 30: el usuario paga 70 kWh a CU más el Cvm del crédito.

    (Exc1 − Imp)·CU = −70·800 = −56.000; −Exc1·Cvm = −30·60 = −1.800; VE = −57.800.
    Base = 56.000; contribución 20 % = 11.200; AP 10 % = 5.600; Total = 74.600.
    """

    def test_total(self):
        m = matriz(imp={(3, 19): 100}, exp={(3, 12): 30})
        r = liquidar(
            m, precios(), tope(), Tarifa(cu=800, cvm=60, contrib_pct=20, ap_pct=10), PARAMS
        )
        assert r.ve == pytest.approx(-57_800)
        assert r.base_contrib_ap == pytest.approx(56_000)
        assert (r.contribucion, r.ap) == (pytest.approx(11_200), pytest.approx(5_600))
        assert r.total == pytest.approx(74_600)
        assert r.exc2 == 0 and r.valor_exc2 == 0 and r.hora_corte is None


# --- Casos límite -------------------------------------------------------------------------


class TestCasosLimite:
    def test_sin_importacion_todo_es_exc2(self):
        r = liquidar(matriz(exp={(1, 10): 5, (4, 11): 7}), precios(), tope(), TARIFA, PARAMS)
        assert (r.exc1, r.exc2) == (0, 12)
        assert r.valor_exc2 == pytest.approx(12 * 300)
        assert r.total == pytest.approx(-3_600)
        assert r.hora_corte == datetime(2026, 11, 1, 9)

    def test_sin_exportacion(self):
        r = liquidar(matriz(imp=un_dia_de(1)), precios(), tope(), TARIFA, PARAMS)
        assert (r.exc1, r.exc2, r.valor_exc2) == (0, 0, 0)
        assert r.total == pytest.approx(24 * 800)

    def test_exportacion_igual_a_importacion_sin_residuos(self):
        # 0,1 sumado muchas veces deja residuos de coma flotante en la suma acumulada.
        imp = {(d, h): 0.1 for d in range(1, 31) for h in range(1, 25)}
        r = liquidar(matriz(imp=imp, exp=imp), precios(), tope(), TARIFA, PARAMS)
        assert r.exc2 == pytest.approx(0, abs=1e-9)
        assert r.valor_exc2 == pytest.approx(0, abs=1e-6)
        assert r.hora_corte is None
        assert r.total == pytest.approx(r.exc1 * 60)

    def test_matriz_vacia(self):
        r = liquidar(matriz(), precios(), tope(), TARIFA, PARAMS)
        assert r.total == 0 and r.ve == 0

    def test_dias_faltantes(self):
        presentes = np.ones(N, dtype=bool)
        presentes[[4, 9]] = False
        m = matriz(imp=un_dia_de(1), dias_con_imp=presentes)
        r = liquidar(m, precios(), tope(), TARIFA, PARAMS)
        assert r.dias_faltantes == [date(2026, 11, 5), date(2026, 11, 10)]
        assert [a.codigo for a in r.avisos] == ["dias_faltantes"]


# --- Reparto de Exc2 ----------------------------------------------------------------------


class TestReparto:
    def test_cronologico(self):
        exc2 = repartir_exc2(np.array([3.0, 4.0, 5.0, 0.0, 2.0]), 6.0, Asignacion.CRONOLOGICA)
        np.testing.assert_allclose(exc2, [0, 1, 5, 0, 2])

    def test_prorrata(self):
        exc2 = repartir_exc2(np.array([3.0, 4.0, 5.0, 0.0, 2.0]), 6.0, Asignacion.PRORRATA)
        np.testing.assert_allclose(exc2, np.array([3, 4, 5, 0, 2]) * 8 / 14)

    def test_prorrata_cambia_el_valor_no_la_energia(self):
        m = matriz(imp={(1, 1): 10}, exp={(1, 1): 10, (1, 12): 10})
        p = precios(pb={(1, 1): 100, (1, 12): 500})
        params = Parametros(periodo=NOV, asignacion=Asignacion.PRORRATA)
        crono = liquidar(m, p, tope(), TARIFA, PARAMS)
        prorr = liquidar(m, p, tope(), TARIFA, params)
        assert crono.exc2 == prorr.exc2 == 10
        assert crono.valor_exc2 == pytest.approx(10 * 500)  # la hora 1 la cubre la importación
        assert prorr.valor_exc2 == pytest.approx(5 * 100 + 5 * 500)


# --- Tope por precio de escasez -----------------------------------------------------------


def _tope(pb, pea=1400.0, pep=1000.0, ptb=np.nan, regla=ReglaTope.ACTIVACION):
    valor, sin_tope = precio_con_tope(
        np.array([pb]), np.array([pea]), np.array([pep]), np.array([ptb]), regla
    )
    return float(valor[0]), bool(sin_tope[0])


class TestTope:
    def test_bajo_la_activacion_se_paga_bolsa(self):
        assert _tope(1400) == (1400, False)  # igual a la activación: no se topa
        assert _tope(1200) == (1200, False)  # entre ponderado y activación: no se topa

    def test_sobre_la_activacion_usa_transaccion(self):
        assert _tope(1450, ptb=1058.2) == (1058.2, False)

    def test_sobre_la_activacion_sin_transaccion_usa_ponderado(self):
        assert _tope(1450) == (1000, False)

    def test_no_es_monotono(self):
        m = matriz(exp={(1, 10): 1, (1, 11): 1})
        p = precios(pb={(1, 10): 1400, (1, 11): 1450}, ptb={(1, 11): 1058.2})
        r = liquidar(m, p, tope(), TARIFA, PARAMS)
        assert r.valor_exc2 == pytest.approx(1400 + 1058.2)
        assert r.horas_con_tope == 1

    def test_ponderado_siempre(self):
        assert _tope(1200, regla=ReglaTope.PONDERADO_SIEMPRE) == (1000, False)
        assert _tope(800, regla=ReglaTope.PONDERADO_SIEMPRE) == (800, False)

    def test_sin_dato_de_activacion(self):
        assert _tope(1450, pea=np.nan) == (1450, True)
        assert _tope(np.nan, pea=np.nan)[1] is False  # sin precio: lo reporta otra regla

    def test_aviso_tope_sin_dato_solo_en_horas_con_exc2(self):
        t = TopeEscasez(NOV, np.r_[np.nan, np.full(N - 1, 1400.0)], np.full(N, 1000.0))
        r = liquidar(matriz(exp={(2, 12): 5}), precios(), t, TARIFA, PARAMS)
        assert r.avisos == []
        r = liquidar(matriz(exp={(1, 12): 5}), precios(), t, TARIFA, PARAMS)
        assert [a.codigo for a in r.avisos] == ["tope_sin_dato"]
        assert r.avisos[0].detalle == ["2026-11-01 hora 12"]


# --- Precios faltantes y preliminares -----------------------------------------------------


class TestPrecios:
    def test_horas_sin_precio(self):
        m = matriz(exp={(1, 12): 5, (30, 24): 2})
        p = precios(pb={(30, 24): np.nan, (15, 1): np.nan})
        r = liquidar(m, p, tope(), TARIFA, PARAMS)
        assert r.provisional
        assert r.horas_sin_precio == [datetime(2026, 11, 30, 23)]
        assert r.valor_exc2 == pytest.approx(5 * 300)
        assert r.avisos[0].codigo == "horas_sin_precio"
        assert r.avisos[0].detalle == ["2026-11-30 hora 24"]

    @pytest.mark.parametrize(
        ("periodo", "fecha", "preliminar"),
        [
            (NOV, date(2026, 12, 7), True),
            (NOV, date(2026, 12, 8), False),
            (NOV, date(2027, 3, 1), False),
            (Periodo(anio=2026, mes=12), date(2027, 1, 7), True),
            (Periodo(anio=2026, mes=12), date(2027, 1, 8), False),
        ],
    )
    def test_preliminar(self, periodo, fecha, preliminar):
        r = liquidar(
            matriz(periodo=periodo),
            precios(periodo=periodo),
            tope(periodo=periodo),
            TARIFA,
            Parametros(periodo=periodo),
            fecha_precios=fecha,
        )
        assert r.preliminar is preliminar
        assert ("precios_preliminares" in [a.codigo for a in r.avisos]) is preliminar


# --- Modo MCm -----------------------------------------------------------------------------


class TestMcm:
    def test_desactivado_por_defecto(self):
        with pytest.raises(ModoNoDisponible):
            liquidar(matriz(), None, tope(), TARIFA, PARAMS, Modo.MCM, mcm=332.7)

    def test_necesita_el_mcm(self):
        with pytest.raises(ValueError, match="MCm"):
            liquidar(matriz(), None, tope(), TARIFA, PARAMS, Modo.MCM, config=CON_MCM)

    def test_valora_exc2_al_mcm(self):
        m = matriz(imp=un_dia_de(1), exp={(2, 12): 30})
        r = liquidar(m, None, tope(), TARIFA, PARAMS, Modo.MCM, mcm=332.70747, config=CON_MCM)
        assert r.exc2 == 6
        assert r.valor_exc2 == pytest.approx(6 * 332.70747)
        assert r.mcm == 332.70747 and r.modo is Modo.MCM

    def test_mcm_con_tope(self):
        m = matriz(exp={(2, 12): 10})
        r = liquidar(m, None, tope(), TARIFA, PARAMS, Modo.MCM, mcm=1500, config=CON_MCM)
        assert r.valor_exc2 == pytest.approx(10 * 1000)
        assert r.horas_con_tope == 1


# --- Errores de programación y desglose ---------------------------------------------------


class TestEntradas:
    def test_periodos_distintos(self):
        oct_ = Periodo(anio=2026, mes=10)
        with pytest.raises(ValueError, match="2026-10"):
            liquidar(matriz(), precios(periodo=oct_), tope(), TARIFA, PARAMS)

    def test_bolsa_obligatoria_en_transicion(self):
        with pytest.raises(ValueError, match="precios de bolsa"):
            liquidar(matriz(), None, tope(), TARIFA, PARAMS)

    @pytest.mark.parametrize("pct", [-1, 100.5, float("nan")])
    def test_porcentajes_fuera_de_rango(self, pct):
        with pytest.raises(ValueError):
            Tarifa(cu=800, cvm=60, contrib_pct=pct)


class TestDesglose:
    def test_orden_del_art_26(self):
        m = matriz(imp={(1, 1): 10}, exp={(1, 12): 4})
        r = liquidar(m, precios(), tope(), Tarifa(cu=800.123456, cvm=60, contrib_pct=20), PARAMS)
        renglones = desglose(r)
        assert [x.clave for x in renglones] == [
            "imp",
            "exp",
            "exc1",
            "exc2",
            "energia_neta_cu",
            "cobro_cvm",
            "valor_exc2",
            "ve",
            "contribucion",
            "total",
        ]
        assert renglones[-1].valor == round(r.total, 2)
        assert renglones[-1].unidad == "COP" and renglones[0].unidad == "kWh"

    def test_total_cuadra(self):
        m = matriz(imp=un_dia_de(3.3), exp={(1, 12): 50, (2, 12): 80})
        r = liquidar(
            m, precios(), tope(), Tarifa(cu=812.5, cvm=61.2, contrib_pct=20, ap_pct=15), PARAMS
        )
        assert r.total == pytest.approx(-r.ve + r.contribucion + r.ap)
        assert r.ve == pytest.approx(r.energia_neta_cu + r.cobro_cvm + r.valor_exc2)
        assert r.exc1 + r.exc2 == pytest.approx(r.exp)


# --- Contribución y alumbrado público -----------------------------------------------------


class TestContribucionYAp:
    """Déficit de 70 kWh a CU 800 → base 56.000."""

    @pytest.mark.parametrize(
        ("contrib", "ap", "esperado_contrib", "esperado_ap"),
        [(0, 0, 0, 0), (20, 0, 11_200, 0), (0, 20, 0, 11_200), (20, 20, 11_200, 11_200)],
    )
    def test_porcentajes(self, contrib, ap, esperado_contrib, esperado_ap):
        m = matriz(imp={(3, 19): 100}, exp={(3, 12): 30})
        r = liquidar(
            m, precios(), tope(), Tarifa(cu=800, cvm=60, contrib_pct=contrib, ap_pct=ap), PARAMS
        )
        assert r.contribucion == pytest.approx(esperado_contrib)
        assert r.ap == pytest.approx(esperado_ap)
        assert r.total == pytest.approx(57_800 + esperado_contrib + esperado_ap)
        claves = [x.clave for x in desglose(r)]
        assert ("contribucion" in claves) is (contrib > 0)
        assert ("ap" in claves) is (ap > 0)

    def test_sin_deficit_no_hay_contribucion(self):
        m = matriz(imp={(3, 19): 10}, exp={(3, 12): 30})
        r = liquidar(
            m, precios(), tope(), Tarifa(cu=800, cvm=60, contrib_pct=20, ap_pct=20), PARAMS
        )
        assert r.base_contrib_ap == 0 and r.contribucion == 0 and r.ap == 0


# --- Propiedades con datos aleatorios -----------------------------------------------------


@pytest.mark.parametrize("semilla", range(25))
def test_invariantes(semilla):
    rng = np.random.default_rng(semilla)
    imp = rng.random((N, 24)) * rng.choice([0, 1, 3])
    exp = rng.random((N, 24)) * rng.choice([0, 1, 4]) * (rng.random((N, 24)) > 0.5)
    pb = rng.random((N, 24)) * 2000
    ptb = np.where(rng.random((N, 24)) > 0.7, 1058.20862, np.nan)
    tarifa = Tarifa(cu=rng.random() * 1000, cvm=rng.random() * 100, contrib_pct=20, ap_pct=15)
    r = liquidar(
        MatrizEnergia(NOV, imp, exp),
        PreciosBolsa(NOV, pb, ptb),
        TopeEscasez(NOV, np.full(N, 1426.55664), np.full(N, 1058.20862)),
        tarifa,
        PARAMS,
    )
    assert r.exc1 == pytest.approx(min(r.imp, r.exp))
    assert r.exc1 + r.exc2 == pytest.approx(r.exp)
    assert r.ve == pytest.approx(r.energia_neta_cu + r.cobro_cvm + r.valor_exc2)
    assert r.total == pytest.approx(-r.ve + r.contribucion + r.ap)
    # Ninguna hora se paga por encima de su precio de bolsa ni de 2.000.
    assert 0 <= r.valor_exc2 <= r.exc2 * 2000 + 1e-6
    # El reparto horario suma Exc2 en las dos asignaciones.
    for asignacion in Asignacion:
        exc2_h = repartir_exc2(exp.ravel(), r.imp, asignacion)
        assert exc2_h.sum() == pytest.approx(r.exc2, abs=1e-6)
        assert np.all(exc2_h <= exp.ravel() + 1e-12)


def test_resultado_se_serializa():
    m = matriz(imp=un_dia_de(1), exp={(2, 12): 30})
    r = liquidar(m, precios(), tope(), TARIFA, PARAMS, fecha_precios=date(2026, 12, 1))
    copia = r.model_validate_json(r.model_dump_json())
    assert copia == r
    assert copia.hora_corte == datetime(2026, 11, 2, 11)
    assert "imp_h" not in r.model_dump()  # solo totales: nada horario se guarda
