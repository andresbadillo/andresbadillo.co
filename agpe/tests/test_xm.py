"""Pruebas de agpe_xm con respuestas de XM grabadas el 2026-12-17 (nov-2026) y sin red."""

from __future__ import annotations

import json
from datetime import UTC, date, datetime, timedelta
from pathlib import Path

import numpy as np
import pytest

from agpe_core import MatrizEnergia, Parametros, Periodo, Tarifa, liquidar
from agpe_xm import (
    Accion,
    ClienteXM,
    DatoInvalidoXM,
    ErrorAlmacen,
    ErrorXM,
    MesFuturo,
    Origen,
    PreciosMes,
    PreciosNoDisponibles,
    SupabaseREST,
    asegurar_agentes,
    cargar_ventana,
    descargar_mes,
    obtener_precios,
    politica,
)
from agpe_xm import __main__ as cli
from agpe_xm.almacen import es_agente_de_interes
from agpe_xm.cliente import Agente

FIXTURES = Path(__file__).parent / "fixtures" / "xm"
NOV = Periodo(anio=2026, mes=11)
COT = politica.ZONA_COLOMBIA


def en_colombia(*args: int) -> datetime:
    return datetime(*args, tzinfo=COT)


AHORA = en_colombia(2026, 12, 17, 10, 0)


def _grabada(metrica: str) -> dict | None:
    ruta = FIXTURES / f"{metrica}_2026-11.json"
    if metrica == "ListadoAgentes":
        ruta = FIXTURES / "ListadoAgentes.json"
    if not ruta.exists():
        return None
    return json.loads(ruta.read_text(encoding="utf-8"))


class XMFalso:
    """Transporte que responde con las grabaciones de nov-2026; otros meses vienen vacíos."""

    def __init__(self, *, sin: tuple[str, ...] = (), fallar: bool = False):
        self.sin = sin
        self.fallar = fallar
        self.llamadas: list[tuple[str, dict]] = []

    def __call__(self, url: str, cuerpo: dict) -> tuple[int, bytes]:
        self.llamadas.append((url, cuerpo))
        if self.fallar:
            raise ErrorXM("sin red")
        metrica = cuerpo["MetricId"]
        datos = _grabada(metrica)
        if datos is None or metrica in self.sin:
            return 200, json.dumps({"Items": []}).encode()
        if metrica != "ListadoAgentes":
            inicio = date.fromisoformat(cuerpo["StartDate"])
            fin = date.fromisoformat(cuerpo["EndDate"])
            datos = {
                **datos,
                "Items": [
                    i
                    for i in datos["Items"]
                    if inicio <= date.fromisoformat(i["Date"]) <= fin
                    or (url.endswith("monthly") and inicio.replace(day=1) == date(2026, 11, 1))
                ],
            }
        return 200, json.dumps(datos).encode()


def cliente(**kwargs) -> tuple[ClienteXM, XMFalso]:
    falso = XMFalso(**kwargs)
    return ClienteXM(falso, espera=0), falso


def respuesta(items: list) -> tuple[int, bytes]:
    return 200, json.dumps({"Items": items}).encode()


def dia_horario(fecha: str, **horas: str) -> dict:
    valores = {f"Hour{h:02d}": "100" for h in range(1, 25)}
    valores.update(horas)
    return {"Date": fecha, "HourlyEntities": [{"Id": "Sistema", "Values": valores}]}


# --- cliente -------------------------------------------------------------------------------


def test_horaria_lee_bolsa_de_noviembre():
    c, _ = cliente()
    datos = c.horaria("PrecBolsNaci", date(2026, 11, 1), date(2026, 11, 30))
    assert len(datos) == 30
    assert all(len(horas) == 24 for horas in datos.values())
    assert datos[date(2026, 11, 1)][0] == pytest.approx(260.03385)


def test_transaccion_vacia_es_none():
    c, _ = cliente()
    datos = c.horaria("PrecTransBolsa", date(2026, 11, 1), date(2026, 11, 30))
    con_valor = [v for horas in datos.values() for v in horas if v is not None]
    assert len(con_valor) == 12
    assert all(v == pytest.approx(1058.20862) for v in con_valor)


def test_diaria_y_mensual():
    c, _ = cliente()
    activacion = c.diaria("PrecEscaAct", date(2026, 11, 1), date(2026, 11, 30))
    assert len(activacion) == 30
    assert all(v == pytest.approx(1426.55664) for v in activacion.values())
    assert c.mensual("MC", date(2026, 11, 1), date(2026, 11, 30)) == {
        date(2026, 11, 1): pytest.approx(332.70747)
    }


def test_parte_rangos_de_mas_de_31_dias():
    c, falso = cliente()
    c.horaria("PrecBolsNaci", date(2026, 10, 1), date(2026, 11, 30))
    rangos = [(b["StartDate"], b["EndDate"]) for _, b in falso.llamadas]
    assert rangos == [("2026-10-01", "2026-10-31"), ("2026-11-01", "2026-11-30")]


def test_rango_invertido_es_error():
    c, _ = cliente()
    with pytest.raises(ValueError):
        c.diaria("PrecEscaAct", date(2026, 11, 2), date(2026, 11, 1))


def test_error_4xx_no_se_reintenta():
    llamadas = []

    def falso(url, cuerpo):
        llamadas.append(1)
        return 400, "Id de Métrica no encontrada.".encode()

    with pytest.raises(ErrorXM, match="400"):
        ClienteXM(falso, espera=0).diaria("NoExiste", date(2026, 11, 1), date(2026, 11, 1))
    assert len(llamadas) == 1


def test_error_5xx_se_reintenta():
    respuestas = [(503, b""), respuesta([dia_horario("2026-11-01")])]
    c = ClienteXM(lambda url, cuerpo: respuestas.pop(0), espera=0)
    assert len(c.horaria("PrecBolsNaci", date(2026, 11, 1), date(2026, 11, 1))) == 1


def test_sin_red_tras_reintentos():
    c, falso = cliente(fallar=True)
    with pytest.raises(ErrorXM, match="3 intentos"):
        c.diaria("PrecEscaAct", date(2026, 11, 1), date(2026, 11, 1))
    assert len(falso.llamadas) == 3


@pytest.mark.parametrize(
    ("items", "mensaje"),
    [
        ([dia_horario("2026-11-01", Hour05="-3")], "fuera de rango"),
        ([dia_horario("2026-11-01", Hour05="abc")], "no numérico"),
        ([dia_horario("2026-11-01", Hour05="1e9")], "fuera de rango"),
        ([dia_horario("2026-11-01", Hour05="nan")], "fuera de rango"),
        ([dia_horario("2026-10-31")], "fuera del rango"),
        ([dia_horario("2026-11-01"), dia_horario("2026-11-01")], "repetido"),
        ([{"Date": "2026-11-01", "HourlyEntities": []}], "HourlyEntities"),
        ([{"Date": "2026-11-01", "HourlyEntities": [{"Id": "Otro", "Values": {}}]}], "Sistema"),
    ],
)
def test_datos_invalidos(items, mensaje):
    c = ClienteXM(lambda url, cuerpo: respuesta(items), espera=0)
    with pytest.raises(DatoInvalidoXM, match=mensaje):
        c.horaria("PrecBolsNaci", date(2026, 11, 1), date(2026, 11, 1))


def test_falta_una_hora():
    dia = dia_horario("2026-11-01")
    del dia["HourlyEntities"][0]["Values"]["Hour24"]
    c = ClienteXM(lambda url, cuerpo: respuesta([dia]), espera=0)
    with pytest.raises(DatoInvalidoXM, match="Hour24"):
        c.horaria("PrecBolsNaci", date(2026, 11, 1), date(2026, 11, 1))


def test_respuesta_sin_items_o_sin_json():
    c = ClienteXM(lambda url, cuerpo: (200, b'{"Metric": {}}'), espera=0)
    with pytest.raises(DatoInvalidoXM, match="Items"):
        c.diaria("PrecEscaAct", date(2026, 11, 1), date(2026, 11, 1))
    c = ClienteXM(lambda url, cuerpo: (200, b"<html>"), espera=0)
    with pytest.raises(ErrorXM, match="JSON"):
        c.diaria("PrecEscaAct", date(2026, 11, 1), date(2026, 11, 1))


def test_agentes_sin_duplicados_y_filtrados():
    c, _ = cliente()
    agentes = c.agentes()
    codigos = [a.codigo for a in agentes]
    assert len(codigos) == len(set(codigos))
    egrg = next(a for a in agentes if a.codigo == "EGRG")
    assert egrg.inicio_operacion == date(2026, 11, 23)  # el registro más reciente
    de_interes = {a.codigo for a in agentes if es_agente_de_interes(a)}
    assert {"ESSC", "ESSD", "EPMC", "EPMD"} <= de_interes
    assert "EGRG" not in de_interes  # generador


# --- mes -----------------------------------------------------------------------------------


def test_descargar_mes_completo():
    c, falso = cliente()
    precios = descargar_mes(c, NOV, AHORA)
    assert len(falso.llamadas) == 9
    assert precios.completo
    assert precios.dias_con_bolsa == 30
    assert precios.mc == pytest.approx(332.70747)
    assert int(np.isfinite(precios.transaccion).sum()) == 12
    assert precios.dias_activacion_derivada == []
    np.testing.assert_allclose(precios.tope_escasez().activacion, 1426.55664)


def test_activacion_derivada_coincide_con_xm():
    c, _ = cliente(sin=("PrecEscaAct",))
    precios = descargar_mes(c, NOV, AHORA)
    assert precios.dias_activacion_derivada == list(range(1, 31))
    np.testing.assert_allclose(precios.activacion, 1426.55664)
    assert precios.completo


def test_mes_sin_datos_es_vacio():
    c, _ = cliente()
    precios = descargar_mes(c, Periodo(anio=2026, mes=10), AHORA)
    assert precios.vacio
    assert not precios.completo


def test_los_precios_sirven_al_motor():
    c, _ = cliente()
    precios = descargar_mes(c, NOV, AHORA)
    imp = np.ones((30, 24))
    exp = np.zeros((30, 24))
    exp[:, 9:14] = 3.2
    resultado = liquidar(
        MatrizEnergia(NOV, imp, exp),
        precios.precios_bolsa(),
        precios.tope_escasez(),
        Tarifa(cu=800, cvm=60, contrib_pct=0, ap_pct=0),
        Parametros(periodo=NOV),
        fecha_precios=date(2026, 12, 17),
    )
    assert not resultado.preliminar
    assert "tope_sin_dato" not in {a.codigo for a in resultado.avisos}


def test_precios_mes_valida_formas():
    c, _ = cliente()
    precios = descargar_mes(c, NOV, AHORA)
    with pytest.raises(ValueError):
        PreciosMes(NOV, np.zeros((3, 24)), precios.transaccion, precios.diarios, None, AHORA)
    with pytest.raises(ValueError):
        PreciosMes(NOV, precios.bolsa, precios.transaccion, {}, None, AHORA)


# --- política ------------------------------------------------------------------------------


def test_ventana_de_12_meses_mas_el_actual():
    assert politica.inicio_ventana(AHORA) == date(2025, 12, 1)
    meses = politica.meses_de_ventana(AHORA)
    assert len(meses) == 13
    assert (meses[0].texto, meses[-1].texto) == ("2025-12", "2026-12")
    enero = politica.meses_de_ventana(en_colombia(2027, 1, 3))
    assert (enero[0].texto, enero[-1].texto) == ("2026-01", "2027-01")


def test_dia_en_hora_de_colombia():
    utc = datetime(2027, 1, 1, 3, 0, tzinfo=UTC)  # 31-dic 22:00 en Colombia
    assert politica.hoy_colombia(utc) == date(2026, 12, 31)
    with pytest.raises(ValueError):
        politica.hoy_colombia(datetime(2026, 12, 17))


def test_fecha_definitiva():
    assert politica.fecha_definitiva(NOV) == date(2026, 12, 8)
    assert politica.fecha_definitiva(Periodo(anio=2026, mes=12)) == date(2027, 1, 8)


def decidir(periodo=NOV, ahora=AHORA, cargado_en=None, completa=True):
    return politica.decidir(periodo, ahora, cargado_en=cargado_en, completa=completa)


def test_decidir():
    assert decidir() is Accion.DESCARGAR_Y_GUARDAR
    assert decidir(Periodo(anio=2025, mes=11)) is Accion.DESCARGAR_SIN_GUARDAR
    with pytest.raises(MesFuturo):
        decidir(Periodo(anio=2027, mes=1))
    # Copia definitiva y completa: no se vuelve a pedir, por vieja que sea.
    assert decidir(cargado_en=en_colombia(2026, 12, 8, 0, 1)) is Accion.USAR_COPIA
    # Copia definitiva pero incompleta y vieja: se refresca.
    vieja = en_colombia(2026, 12, 9)
    assert decidir(cargado_en=vieja, completa=False) is Accion.DESCARGAR_Y_GUARDAR


def test_decidir_copia_preliminar():
    dic = Periodo(anio=2026, mes=12)
    # Mes en curso: copia reciente se usa; con más de 6 horas se refresca.
    assert decidir(dic, cargado_en=AHORA - timedelta(hours=5), completa=False) is Accion.USAR_COPIA
    assert (
        decidir(dic, cargado_en=AHORA - timedelta(hours=6), completa=False)
        is Accion.DESCARGAR_Y_GUARDAR
    )
    # Copia de noviembre de la noche del 7-dic: el 8-dic ya es definitiva y se refresca.
    noche = en_colombia(2026, 12, 7, 23, 0)
    assert decidir(ahora=en_colombia(2026, 12, 8, 1, 0), cargado_en=noche) is (
        Accion.DESCARGAR_Y_GUARDAR
    )
    assert decidir(ahora=en_colombia(2026, 12, 7, 23, 30), cargado_en=noche) is Accion.USAR_COPIA


# --- servicio ------------------------------------------------------------------------------


class AlmacenFalso:
    def __init__(self, copia: PreciosMes | None = None, *, fallar_al_guardar=False):
        self.copias = {copia.periodo: copia} if copia else {}
        self.lecturas: list[Periodo] = []
        self.purgas: list[date] = []
        self.fallar_al_guardar = fallar_al_guardar
        self.agentes: list[Agente] = []
        self.agentes_en: datetime | None = None

    def leer_mes(self, periodo):
        self.lecturas.append(periodo)
        return self.copias.get(periodo)

    def guardar_mes(self, precios):
        if self.fallar_al_guardar:
            raise ErrorAlmacen("base caída")
        self.copias[precios.periodo] = precios

    def purgar_antes_de(self, dia):
        self.purgas.append(dia)

    def agentes_cargados_en(self):
        return self.agentes_en

    def guardar_agentes(self, agentes, ahora):
        self.agentes = [a for a in agentes if es_agente_de_interes(a)]
        self.agentes_en = ahora
        return len(self.agentes)


def copia_de_nov(cargado_en: datetime) -> PreciosMes:
    c, _ = cliente()
    precios = descargar_mes(c, NOV, cargado_en)
    return PreciosMes(
        NOV, precios.bolsa, precios.transaccion, precios.diarios, precios.mc, cargado_en, "copia"
    )


def test_sin_copia_descarga_guarda_y_purga():
    almacen = AlmacenFalso()
    c, _ = cliente()
    r = obtener_precios(NOV, almacen=almacen, cliente=c, ahora=AHORA)
    assert (r.origen, r.guardado) == (Origen.XM, True)
    assert NOV in almacen.copias
    assert almacen.purgas == [date(2025, 12, 1)]
    assert r.fecha_precios == date(2026, 12, 17)


def test_copia_definitiva_no_llama_a_xm():
    almacen = AlmacenFalso(copia_de_nov(en_colombia(2026, 12, 9)))
    c, falso = cliente()
    r = obtener_precios(NOV, almacen=almacen, cliente=c, ahora=AHORA)
    assert r.origen is Origen.COPIA
    assert falso.llamadas == []


def test_xm_caido_usa_copia_preliminar():
    almacen = AlmacenFalso(copia_de_nov(en_colombia(2026, 12, 3)))
    c, _ = cliente(fallar=True)
    r = obtener_precios(NOV, almacen=almacen, cliente=c, ahora=AHORA)
    assert r.origen is Origen.COPIA_SIN_XM
    assert r.fecha_precios == date(2026, 12, 3)


def test_xm_caido_sin_copia():
    c, _ = cliente(fallar=True)
    with pytest.raises(PreciosNoDisponibles):
        obtener_precios(NOV, almacen=AlmacenFalso(), cliente=c, ahora=AHORA)


def test_fuera_de_ventana_no_toca_la_base():
    almacen = AlmacenFalso()
    c, _ = cliente()
    viejo = Periodo(anio=2025, mes=6)
    r = obtener_precios(viejo, almacen=almacen, cliente=c, ahora=AHORA)
    assert r.origen is Origen.XM and not r.guardado
    assert almacen.lecturas == [] and almacen.copias == {} and almacen.purgas == []


def test_error_al_guardar_no_impide_liquidar():
    c, _ = cliente()
    r = obtener_precios(NOV, almacen=AlmacenFalso(fallar_al_guardar=True), cliente=c, ahora=AHORA)
    assert r.origen is Origen.XM and not r.guardado
    assert r.precios.completo


def test_mes_vacio_no_se_guarda():
    almacen = AlmacenFalso()
    c, _ = cliente()
    r = obtener_precios(Periodo(anio=2026, mes=12), almacen=almacen, cliente=c, ahora=AHORA)
    assert r.precios.vacio and not r.guardado
    assert almacen.copias == {}


def test_agentes_se_refrescan_cada_7_dias():
    almacen = AlmacenFalso()
    c, _ = cliente()
    assert asegurar_agentes(almacen=almacen, cliente=c, ahora=AHORA) == 6
    luego = AHORA + timedelta(days=6)
    assert asegurar_agentes(almacen=almacen, cliente=c, ahora=luego) is None
    assert asegurar_agentes(almacen=almacen, cliente=c, ahora=AHORA + timedelta(days=7)) == 6


def test_carga_inicial():
    almacen = AlmacenFalso()
    c, _ = cliente()
    vistos = []
    meses, agentes = cargar_ventana(
        almacen=almacen, cliente=c, ahora=AHORA, al_avanzar=vistos.append
    )
    assert len(meses) == len(vistos) == 13
    assert [m.periodo for m in meses if m.completo] == [NOV]
    assert list(almacen.copias) == [NOV]  # los meses vacíos no se guardan
    assert almacen.purgas == [date(2025, 12, 1)]
    assert agentes == 6


def test_carga_en_seco_no_escribe():
    c, _ = cliente()
    meses, agentes = cargar_ventana(almacen=None, cliente=c, ahora=AHORA)
    assert len(meses) == 13 and agentes == 6


# --- Supabase REST -------------------------------------------------------------------------


class PostgRESTFalso:
    """Guarda lo que recibe por tabla y lo devuelve en los GET (sin aplicar filtros)."""

    def __init__(self, codigo: int = 200):
        self.codigo = codigo
        self.peticiones: list[tuple[str, str, dict, object]] = []
        self.tablas: dict[str, list[dict]] = {}

    def __call__(self, metodo, url, cabeceras, cuerpo):
        datos = json.loads(cuerpo) if cuerpo else None
        self.peticiones.append((metodo, url, cabeceras, datos))
        if self.codigo >= 300:
            return self.codigo, b'{"message":"no autorizado"}'
        tabla = url.split("/rest/v1/")[1].split("?")[0]
        if metodo == "POST":
            self.tablas.setdefault(tabla, []).extend(datos)
            return 201, b""
        if metodo == "GET":
            return 200, json.dumps(self.tablas.get(tabla, [])).encode()
        return 204, b""


def test_guardar_y_leer_mes():
    rest = PostgRESTFalso()
    base = SupabaseREST("https://abc.supabase.co/", "sb_secret_x", rest)
    c, _ = cliente()
    precios = descargar_mes(c, NOV, AHORA)
    base.guardar_mes(precios)

    posts = [p for p in rest.peticiones if p[0] == "POST"]
    assert [p[1].split("/rest/v1/")[1] for p in posts] == [
        "precios_bolsa?on_conflict=fecha%2Chora",
        "precios_escasez?on_conflict=fecha",
        "mcm?on_conflict=mes",
    ]
    for _, _, cabeceras, _ in posts:
        assert cabeceras["Content-Profile"] == "agpe"
        assert cabeceras["apikey"] == "sb_secret_x"
        assert "Authorization" not in cabeceras
        assert cabeceras["Prefer"] == "resolution=merge-duplicates,return=minimal"
    assert len(rest.tablas["precios_bolsa"]) == 720
    assert len(rest.tablas["precios_escasez"]) == 30
    assert rest.tablas["mcm"][0]["mes"] == "2026-11-01"

    leido = base.leer_mes(NOV)
    assert leido is not None and leido.fuente == "copia"
    np.testing.assert_allclose(leido.bolsa, precios.bolsa)
    np.testing.assert_array_equal(np.isnan(leido.transaccion), np.isnan(precios.transaccion))
    assert leido.mc == pytest.approx(precios.mc)
    assert leido.cargado_en == AHORA
    assert leido.completo
    gets = [p for p in rest.peticiones if p[0] == "GET"]
    assert all(p[2]["Accept-Profile"] == "agpe" for p in gets)
    assert "fecha=gte.2026-11-01&fecha=lte.2026-11-30" in gets[0][1]


def test_leer_mes_sin_copia():
    assert SupabaseREST("https://abc.supabase.co", "k", PostgRESTFalso()).leer_mes(NOV) is None


def test_purgar():
    rest = PostgRESTFalso()
    SupabaseREST("https://abc.supabase.co", "k", rest).purgar_antes_de(date(2025, 12, 1))
    borrados = [(m, u.split("/rest/v1/")[1]) for m, u, _, _ in rest.peticiones]
    assert borrados == [
        ("DELETE", "precios_bolsa?fecha=lt.2025-12-01"),
        ("DELETE", "precios_escasez?fecha=lt.2025-12-01"),
        ("DELETE", "mcm?mes=lt.2025-12-01"),
    ]


def test_guardar_agentes_solo_comercializadores_y_or():
    rest = PostgRESTFalso()
    base = SupabaseREST("https://abc.supabase.co", "k", rest)
    c, _ = cliente()
    assert base.guardar_agentes(c.agentes(), AHORA) == 6
    actividades = {f["actividad"] for f in rest.tablas["agentes"]}
    assert actividades == {"COMERCIALIZACIÓN", "DISTRIBUCIÓN"}
    assert base.agentes_cargados_en() == AHORA


def test_error_de_supabase():
    base = SupabaseREST("https://abc.supabase.co", "k", PostgRESTFalso(codigo=401))
    with pytest.raises(ErrorAlmacen, match="401"):
        base.leer_mes(NOV)
    with pytest.raises(ValueError):
        SupabaseREST("", "k")


# --- comando -------------------------------------------------------------------------------


def test_lee_env_local(tmp_path, monkeypatch):
    (tmp_path / ".env.local").write_text(
        "# comentario\nAGPE_SUPABASE_URL=https://x.supabase.co\n"
        "AGPE_SUPABASE_SECRET_KEY='sb_secret_y'\n",
        encoding="utf-8",
    )
    sub = tmp_path / "agpe"
    sub.mkdir()
    monkeypatch.chdir(sub)
    for v in cli.VARIABLES:
        monkeypatch.delenv(v, raising=False)
    assert cli.configuracion() == {
        "AGPE_SUPABASE_URL": "https://x.supabase.co",
        "AGPE_SUPABASE_SECRET_KEY": "sb_secret_y",
    }


def test_lee_env_y_env_local_gana(tmp_path, monkeypatch):
    (tmp_path / ".env").write_text(
        "AGPE_SUPABASE_URL=https://desde-env.supabase.co\nAGPE_SUPABASE_SECRET_KEY=k_env\n",
        encoding="utf-8",
    )
    monkeypatch.chdir(tmp_path)
    for v in cli.VARIABLES:
        monkeypatch.delenv(v, raising=False)
    assert cli.configuracion()["AGPE_SUPABASE_SECRET_KEY"] == "k_env"
    (tmp_path / ".env.local").write_text("AGPE_SUPABASE_SECRET_KEY=k_local\n", encoding="utf-8")
    config = cli.configuracion()
    assert config["AGPE_SUPABASE_SECRET_KEY"] == "k_local"
    assert config["AGPE_SUPABASE_URL"] == "https://desde-env.supabase.co"


def test_faltan_variables(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    for v in cli.VARIABLES:
        monkeypatch.delenv(v, raising=False)
    with pytest.raises(SystemExit, match="AGPE_SUPABASE_URL"):
        cli.configuracion()


def test_comando_en_seco(monkeypatch, capsys):
    monkeypatch.setattr(cli, "ClienteXM", lambda: ClienteXM(XMFalso(), espera=0))
    assert cli.main(["--seco"]) == 0
    salida = capsys.readouterr().out
    assert "no se escribe nada" in salida
    assert "Agentes (comercializadores y OR): 6." in salida
