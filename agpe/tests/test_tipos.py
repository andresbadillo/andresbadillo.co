"""Subfase 1.1: tipos y configuración."""

from datetime import date

import numpy as np
import pytest
from pydantic import ValidationError

from agpe_core import (
    Asignacion,
    Configuracion,
    MatrizEnergia,
    Parametros,
    Periodo,
    PreciosBolsa,
    ReglaTope,
    Tarifa,
    TopeEscasez,
)

NOV = Periodo(anio=2026, mes=11)


class TestPeriodo:
    def test_lee_texto(self):
        assert Periodo.desde_texto("2026-11") == NOV
        assert NOV.texto == "2026-11"

    @pytest.mark.parametrize("texto", ["2026-1", "11-2026", "2026/11", "", "2026-13"])
    def test_rechaza_formatos_invalidos(self, texto):
        with pytest.raises((ValueError, ValidationError)):
            Periodo.desde_texto(texto)

    def test_dias_del_mes(self):
        assert NOV.num_dias == 30
        assert Periodo(anio=2028, mes=2).num_dias == 29
        assert NOV.dias[0] == date(2026, 11, 1)
        assert NOV.dias[-1] == date(2026, 11, 30)

    def test_contiene(self):
        assert NOV.contiene(date(2026, 11, 15))
        assert not NOV.contiene(date(2026, 12, 1))


class TestTarifa:
    def test_porcentajes_por_defecto_en_cero(self):
        tarifa = Tarifa(cu=800, cvm=60)
        assert tarifa.contrib_pct == 0
        assert tarifa.ap_pct == 0

    @pytest.mark.parametrize("campo", ["contrib_pct", "ap_pct"])
    @pytest.mark.parametrize("valor", [-0.01, 100.01, float("nan")])
    def test_porcentajes_fuera_de_rango(self, campo, valor):
        with pytest.raises(ValidationError):
            Tarifa(cu=800, cvm=60, **{campo: valor})

    def test_porcentaje_100_es_valido(self):
        assert Tarifa(cu=800, cvm=60, contrib_pct=100, ap_pct=100).ap_pct == 100

    @pytest.mark.parametrize("campo", ["cu", "cvm"])
    def test_precios_no_negativos_ni_infinitos(self, campo):
        base = {"cu": 800, "cvm": 60}
        for valor in (-1, float("inf")):
            with pytest.raises(ValidationError):
                Tarifa(**{**base, campo: valor})


class TestParametros:
    def test_valores_por_defecto(self):
        params = Parametros(periodo=NOV)
        assert params.asignacion is Asignacion.CRONOLOGICA
        assert params.regla_tope is ReglaTope.ACTIVACION


class TestMatrizEnergia:
    def test_forma_correcta_y_dias_completos(self):
        matriz = MatrizEnergia(NOV, np.zeros((30, 24)), np.ones((30, 24)))
        assert matriz.imp.dtype == np.float64
        assert matriz.dias_faltantes == []

    def test_forma_incorrecta(self):
        with pytest.raises(ValueError, match=r"forma \(30, 24\)"):
            MatrizEnergia(NOV, np.zeros((31, 24)), np.zeros((30, 24)))

    def test_rechaza_negativos_y_vacios(self):
        exp = np.zeros((30, 24))
        exp[3, 5] = -1
        with pytest.raises(ValueError, match="negativos"):
            MatrizEnergia(NOV, np.zeros((30, 24)), exp)
        exp[3, 5] = np.nan
        with pytest.raises(ValueError, match="vacías"):
            MatrizEnergia(NOV, np.zeros((30, 24)), exp)

    def test_dias_faltantes(self):
        con_exp = np.ones(30, dtype=bool)
        con_exp[[1, 9]] = False
        matriz = MatrizEnergia(NOV, np.zeros((30, 24)), np.zeros((30, 24)), dias_con_exp=con_exp)
        assert matriz.dias_faltantes == [date(2026, 11, 2), date(2026, 11, 10)]


class TestPrecios:
    def test_precio_transaccion_por_defecto_sin_dato(self):
        precios = PreciosBolsa(NOV, np.full((30, 24), 500.0))
        assert np.isnan(precios.precio_transaccion).all()

    def test_precio_negativo(self):
        bolsa = np.full((30, 24), 500.0)
        bolsa[0, 0] = -1
        with pytest.raises(ValueError, match="negativos"):
            PreciosBolsa(NOV, bolsa)

    def test_nan_es_sin_dato(self):
        bolsa = np.full((30, 24), 500.0)
        bolsa[0, 0] = np.nan
        assert np.isnan(PreciosBolsa(NOV, bolsa).precio_bolsa[0, 0])

    def test_tope_diario(self):
        tope = TopeEscasez(NOV, np.full(30, 1426.56), np.full(30, 1058.21))
        assert tope.activacion.shape == (30,)
        with pytest.raises(ValueError, match=r"forma \(30,\)"):
            TopeEscasez(NOV, np.full(31, 1426.56), np.full(30, 1058.21))


class TestConfiguracion:
    def test_mcm_desactivado_por_defecto(self):
        assert Configuracion().habilitar_mcm is False
        assert Configuracion.desde_entorno({}).habilitar_mcm is False

    @pytest.mark.parametrize("valor", ["true", "1", "SI", " sí "])
    def test_activa_mcm_desde_entorno(self, valor):
        assert Configuracion.desde_entorno({"AGPE_HABILITAR_MCM": valor}).habilitar_mcm

    def test_valor_desconocido_no_activa(self):
        assert not Configuracion.desde_entorno({"AGPE_HABILITAR_MCM": "quizas"}).habilitar_mcm
