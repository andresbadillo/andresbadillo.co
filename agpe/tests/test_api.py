"""API (Fase 4): configuración, JWT y rutas, sin red ni base reales."""

from __future__ import annotations

import time
from datetime import UTC, datetime, timedelta
from io import BytesIO
from uuid import UUID, uuid4

import jwt
import numpy as np
import pytest
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi.testclient import TestClient
from openpyxl import load_workbook

from agpe_api import Contexto, ErrorApi, crear_app
from agpe_api.ajustes import Ajustes, ErrorConfiguracion
from agpe_api.autenticacion import (
    ErrorAutenticacion,
    LlavesNoDisponibles,
    VerificadorJWT,
    token_de_cabecera,
)
from agpe_api.correo import CORREOS_POR_DIA, CORREOS_POR_USUARIO, ErrorCorreo
from agpe_api.datos import POLITICA_VERSION, BaseAgpe, Frontera, fila_liquidacion
from agpe_core import Periodo, generar_plantilla
from agpe_core import plantilla as P
from agpe_xm.almacen import ErrorAlmacen
from agpe_xm.mes import METRICAS_DIARIAS, PreciosMes
from agpe_xm.servicio import Origen, PreciosNoDisponibles, ResultadoPrecios

URL = "https://proyecto.supabase.co"
EMISOR = f"{URL}/auth/v1"
LLAVE = ec.generate_private_key(ec.SECP256R1())
OTRA_LLAVE = ec.generate_private_key(ec.SECP256R1())
CLAVE = "sb_secret_" + "x" * 20


def firmar(llave=LLAVE, **cambios) -> str:
    ahora = int(time.time())
    datos = {
        "sub": str(uuid4()),
        "aud": "authenticated",
        "iss": EMISOR,
        "role": "authenticated",
        "email": "persona@ejemplo.com",
        "iat": ahora,
        "exp": ahora + 3600,
    }
    datos.update(cambios)
    datos = {k: v for k, v in datos.items() if v is not None}
    return jwt.encode(datos, llave, algorithm="ES256", headers={"kid": "k1"})


def verificador() -> VerificadorJWT:
    return VerificadorJWT(EMISOR, lambda _token: LLAVE.public_key())


# -- ajustes ---------------------------------------------------------------------------------


def test_ajustes_leen_el_entorno_y_usan_la_url_de_la_web_si_falta_la_propia():
    ajustes = Ajustes.desde_entorno(
        {"VITE_SUPABASE_URL": URL + "/", "AGPE_SUPABASE_SECRET_KEY": CLAVE}
    )
    assert ajustes.supabase_url == URL
    assert ajustes.url_jwks == f"{URL}/auth/v1/.well-known/jwks.json"
    assert ajustes.motor.habilitar_mcm is False
    assert CLAVE not in repr(ajustes)


@pytest.mark.parametrize(
    ("entorno", "texto"),
    [
        ({}, "AGPE_SUPABASE_URL, AGPE_SUPABASE_SECRET_KEY"),
        ({"AGPE_SUPABASE_URL": "http://otro.co", "AGPE_SUPABASE_SECRET_KEY": CLAVE}, "HTTPS"),
        ({"AGPE_SUPABASE_URL": URL, "AGPE_SUPABASE_SECRET_KEY": "sb_publishable_x"}, "sb_secret_"),
    ],
)
def test_ajustes_rechazan_valores_faltantes_o_inseguros(entorno, texto):
    with pytest.raises(ErrorConfiguracion, match=texto):
        Ajustes.desde_entorno(entorno)


# -- JWT -------------------------------------------------------------------------------------


def test_token_valido_devuelve_el_usuario():
    usuario_id = uuid4()
    usuario = verificador().verificar(firmar(sub=str(usuario_id)))
    assert usuario.id == usuario_id
    assert usuario.correo == "persona@ejemplo.com"


@pytest.mark.parametrize(
    ("token", "mensaje"),
    [
        ("", "Falta la sesión"),
        ("no-es-un-jwt", "no es válida"),
        (firmar(exp=int(time.time()) - 120), "venció"),
        (firmar(llave=OTRA_LLAVE), "no es válida"),
        (firmar(aud="otra"), "no es válida"),
        (firmar(iss="https://otro.supabase.co/auth/v1"), "no es válida"),
        (firmar(role="service_role"), "no es válida"),
        (firmar(role=None), "no es válida"),
        (firmar(sub="no-uuid"), "no es válida"),
        (firmar(exp=None), "no es válida"),
    ],
)
def test_tokens_invalidos_se_rechazan(token, mensaje):
    with pytest.raises(ErrorAutenticacion, match=mensaje):
        verificador().verificar(token)


def test_token_firmado_con_secreto_compartido_se_rechaza():
    token = jwt.encode(
        {
            "sub": str(uuid4()),
            "aud": "authenticated",
            "iss": EMISOR,
            "role": "authenticated",
            "exp": int(time.time()) + 60,
        },
        "secreto-hs256-cualquiera-de-32-bytes!!",
        algorithm="HS256",
    )
    with pytest.raises(ErrorAutenticacion):
        verificador().verificar(token)


def test_jwks_caido_es_un_fallo_del_servicio():
    def sin_red(_token):
        raise jwt.PyJWKClientConnectionError("sin red")

    with pytest.raises(LlavesNoDisponibles):
        VerificadorJWT(EMISOR, sin_red).verificar(firmar())


@pytest.mark.parametrize(
    ("cabecera", "token"),
    [(None, ""), ("Bearer abc", "abc"), ("bearer  abc ", "abc"), ("Basic abc", ""), ("abc", "")],
)
def test_token_de_cabecera(cabecera, token):
    assert token_de_cabecera(cabecera) == token


# -- base ------------------------------------------------------------------------------------


class RESTFalso:
    def __init__(self, respuesta: tuple[int, bytes]):
        self.respuesta = respuesta
        self.pedidos: list[tuple[str, str, dict]] = []

    def __call__(self, metodo, url, cabeceras, cuerpo):
        self.pedidos.append((metodo, url, cabeceras))
        return self.respuesta


def test_frontera_de_filtra_por_el_usuario_y_lee_el_esquema_agpe():
    usuario_id = uuid4()
    fila = (
        b'[{"id":7,"niu":"123","codigo_frontera_sic":null,"operador_red":"ESSD",'
        b'"mercado":null,"comercializador_codigo":"ESSC","comercializador_nombre":"X",'
        b'"nivel_tension":1,"capacidad_kw":"9.500","propiedad_activo":"usuario"}]'
    )
    rest = RESTFalso((200, fila))
    frontera = BaseAgpe(URL, CLAVE, rest).frontera_de(usuario_id)
    assert frontera == Frontera(7, "123", None, "ESSD", None, "ESSC", "X", 1, 9.5, "usuario")
    metodo, url, cabeceras = rest.pedidos[0]
    assert metodo == "GET"
    assert f"usuario_id=eq.{usuario_id}" in url
    assert cabeceras["Accept-Profile"] == "agpe"
    assert cabeceras["apikey"] == CLAVE
    assert "Authorization" not in cabeceras


def test_frontera_de_sin_registro():
    assert BaseAgpe(URL, CLAVE, RESTFalso((200, b"[]"))).frontera_de(uuid4()) is None


# -- rutas -----------------------------------------------------------------------------------


FRONTERA = Frontera(7, "123", None, "ESSD", None, "ESSC", "Comercializador", 1, 9.5, "usuario")
# 17-dic-2026, 12:00 en Colombia.
AHORA = datetime(2026, 12, 17, 17, 0, tzinfo=UTC)
NOV = Periodo(anio=2026, mes=11)
CARGADOS = datetime(2026, 12, 10, 15, 0, tzinfo=UTC)


class DatosFalsos:
    def __init__(
        self,
        frontera: Frontera | None = None,
        falla: bool = False,
        falla_guardar=False,
        recientes: list[datetime] | None = None,
        falla_conteo=False,
        consentimiento: bool = True,
    ):
        self.consentimiento = consentimiento
        self.falla_consentimiento = False
        self.frontera = frontera
        self.falla = falla
        self.falla_guardar = falla_guardar
        self.recientes = recientes or []
        self.falla_conteo = falla_conteo
        self.consultas: list[UUID] = []
        self.guardadas: list[dict] = []
        self.ventanas: list[datetime] = []
        self.liquidaciones: dict[tuple[str, int], dict] = {}
        self.falla_leer = False
        self.envios: list[dict] = []
        self.falla_envios = False

    def envios_desde(self, desde):
        if self.falla_envios:
            raise ErrorAlmacen("caída")
        return list(self.envios)

    def registrar_envio(self, fila):
        self.envios.append(fila)

    def liquidacion_de(self, usuario_id, liquidacion_id):
        if self.falla_leer:
            raise ErrorAlmacen("caída")
        return self.liquidaciones.get((str(usuario_id), liquidacion_id))

    def liquidaciones_desde(self, usuario_id, desde):
        self.ventanas.append(desde)
        if self.falla_conteo:
            raise ErrorAlmacen("caída")
        return self.recientes

    def consentimiento_vigente(self, usuario_id):
        if self.falla_consentimiento:
            raise ErrorAlmacen("caída")
        return self.consentimiento

    def frontera_de(self, usuario_id):
        self.consultas.append(usuario_id)
        if self.falla:
            raise ErrorAlmacen("caída")
        return self.frontera

    def guardar_liquidacion(self, fila):
        if self.falla_guardar:
            raise ErrorAlmacen("caída")
        self.guardadas.append(fila)
        return 41 + len(self.guardadas)


def precios_constantes(periodo: Periodo, bolsa=300.0, cargado_en=CARGADOS) -> PreciosMes:
    n = periodo.num_dias
    diarios = {nombre: np.full(n, 1400.0) for nombre in METRICAS_DIARIAS}
    diarios["ponderado"] = np.full(n, 1000.0)
    return PreciosMes(
        periodo,
        np.full((n, 24), bolsa),
        np.full((n, 24), np.nan),
        diarios,
        330.0,
        cargado_en,
        "copia",
    )


class PreciosFalsos:
    def __init__(self, origen=Origen.COPIA, error: Exception | None = None):
        self.origen = origen
        self.error = error
        self.pedidos: list[Periodo] = []

    def __call__(self, periodo, ahora):
        self.pedidos.append(periodo)
        if self.error:
            raise self.error
        return ResultadoPrecios(precios_constantes(periodo), self.origen)


def cliente(datos=None, proveedor=None, precios=None, correo=None) -> TestClient:
    contexto = Contexto(
        correo=correo,
        ajustes=Ajustes(URL, CLAVE),
        verificador=verificador(),
        datos=datos or DatosFalsos(),
        obtener_precios=precios or PreciosFalsos(),
        reloj=lambda: AHORA,
    )
    return TestClient(crear_app(proveedor or (lambda: contexto)), raise_server_exceptions=False)


def con_sesion(usuario_id: UUID | None = None) -> dict:
    return {"Authorization": f"Bearer {firmar(sub=str(usuario_id or uuid4()))}"}


def test_salud_no_necesita_sesion_ni_configuracion():
    def sin_config():
        raise ErrorConfiguracion("falta")

    respuesta = cliente(proveedor=sin_config).get("/api/agpe/salud")
    assert respuesta.status_code == 200
    assert respuesta.json()["ok"] is True
    assert respuesta.headers["cache-control"] == "no-store"


def test_sesion_sin_token_responde_401_en_espanol():
    respuesta = cliente().get("/api/agpe/sesion")
    assert respuesta.status_code == 401
    assert respuesta.headers["www-authenticate"] == "Bearer"
    assert respuesta.json()["error"]["codigo"] == "sin_sesion"
    assert "sesión" in respuesta.json()["error"]["mensaje"]


def test_sesion_consulta_la_frontera_del_usuario_del_token():
    usuario_id = uuid4()
    datos = DatosFalsos()
    respuesta = cliente(datos).get(
        "/api/agpe/sesion", headers={"Authorization": f"Bearer {firmar(sub=str(usuario_id))}"}
    )
    assert respuesta.status_code == 200
    assert respuesta.json() == {
        "usuario_id": str(usuario_id),
        "correo": "persona@ejemplo.com",
        "frontera": None,
    }
    assert datos.consultas == [usuario_id]


def test_sesion_con_base_caida_responde_503():
    respuesta = cliente(DatosFalsos(falla=True)).get(
        "/api/agpe/sesion", headers={"Authorization": f"Bearer {firmar()}"}
    )
    assert respuesta.status_code == 503
    assert respuesta.json()["error"]["codigo"] == "base_no_disponible"


def test_sin_configuracion_las_rutas_con_sesion_responden_503_sin_detalles():
    def sin_config():
        raise ErrorConfiguracion("Faltan variables de entorno: AGPE_SUPABASE_SECRET_KEY.")

    respuesta = cliente(proveedor=sin_config).get(
        "/api/agpe/sesion", headers={"Authorization": f"Bearer {firmar()}"}
    )
    assert respuesta.status_code == 503
    assert "SECRET" not in respuesta.text


def test_no_se_publica_la_documentacion_automatica():
    c = cliente()
    for ruta in ("/docs", "/redoc", "/openapi.json"):
        assert c.get(ruta).status_code == 404


# -- plantilla y liquidación (4.2) -----------------------------------------------------------


def plantilla_llena(periodo: Periodo = NOV, imp=1.0, exp=2.0, omitir=()) -> bytes:
    """La plantilla del mes con energía constante: ``imp`` kWhR y ``exp`` kWhD por hora."""
    libro = load_workbook(BytesIO(generar_plantilla(periodo)))
    hoja = libro[P.HOJA_MATRIZ]
    valores = {"kWhR": imp, "kWhD": exp}
    for tipo, (_, _, inicio) in P.BLOQUES.items():
        for dia in range(1, periodo.num_dias + 1):
            if dia in omitir:
                continue
            for h in range(1, 25):
                hoja.cell(inicio + dia - 1, P.COL_HORA_1 + h - 1, valores[tipo])
    salida = BytesIO()
    libro.save(salida)
    return salida.getvalue()


def liquidar(c: TestClient, archivo: bytes | None = None, usuario_id=None, **campos):
    datos = {"periodo": "2026-11", "cu": "800.5", "cvm": "60", "contrib_pct": "0", "ap_pct": "0"}
    datos.update(campos)
    datos = {k: v for k, v in datos.items() if v is not None}
    return c.post(
        "/api/agpe/liquidar",
        data=datos,
        files={
            "archivo": ("energia.xlsx", archivo or plantilla_llena(), "application/octet-stream")
        },
        headers=con_sesion(usuario_id),
    )


def test_plantilla_del_mes_se_descarga_con_sesion():
    respuesta = cliente().get("/api/agpe/plantilla?periodo=2026-11", headers=con_sesion())
    assert respuesta.status_code == 200
    assert respuesta.headers["content-type"].startswith("application/vnd.openxmlformats")
    assert 'filename="plantilla-agpe-2026-11.xlsx"' in respuesta.headers["content-disposition"]
    hoja = load_workbook(BytesIO(respuesta.content))[P.HOJA_MATRIZ]
    assert hoja[P.CELDA_MARCA].value == P.MARCA_PLANTILLA


def test_plantilla_sin_sesion_responde_401():
    assert cliente().get("/api/agpe/plantilla?periodo=2026-11").status_code == 401


@pytest.mark.parametrize(
    ("periodo", "codigo"),
    [
        (None, "periodo_invalido"),
        ("2026-13", "periodo_invalido"),
        ("nov-2026", "periodo_invalido"),
        ("2027-01", "mes_futuro"),
        ("2021-12", "mes_muy_antiguo"),
    ],
)
def test_plantilla_valida_el_periodo(periodo, codigo):
    url = "/api/agpe/plantilla" + (f"?periodo={periodo}" if periodo else "")
    respuesta = cliente().get(url, headers=con_sesion())
    assert respuesta.status_code == 422
    assert respuesta.json()["error"]["codigo"] == codigo


def test_el_mes_en_curso_se_puede_liquidar_en_hora_de_colombia():
    # 1-dic-2026 a las 02:00 UTC todavía es 30-nov en Colombia: diciembre aún es futuro.
    contexto = Contexto(
        ajustes=Ajustes(URL, CLAVE),
        verificador=verificador(),
        datos=DatosFalsos(),
        obtener_precios=PreciosFalsos(),
        reloj=lambda: datetime(2026, 12, 1, 2, 0, tzinfo=UTC),
    )
    c = TestClient(crear_app(lambda: contexto))
    assert c.get("/api/agpe/plantilla?periodo=2026-11", headers=con_sesion()).status_code == 200
    respuesta = c.get("/api/agpe/plantilla?periodo=2026-12", headers=con_sesion())
    assert respuesta.json()["error"]["codigo"] == "mes_futuro"


def test_liquidar_calcula_guarda_los_totales_y_devuelve_el_desglose():
    usuario_id = uuid4()
    datos = DatosFalsos(frontera=FRONTERA)
    precios = PreciosFalsos()
    respuesta = liquidar(cliente(datos, precios=precios), usuario_id=usuario_id)
    assert respuesta.status_code == 200, respuesta.text
    cuerpo = respuesta.json()

    resultado = cuerpo["resultado"]
    horas = NOV.num_dias * 24
    assert resultado["imp"] == pytest.approx(horas * 1.0)
    assert resultado["exp"] == pytest.approx(horas * 2.0)
    assert resultado["exc2"] == pytest.approx(horas * 1.0)
    assert resultado["valor_exc2"] == pytest.approx(horas * 300.0)
    assert resultado["cu"] == pytest.approx(800.5)
    assert [r["clave"] for r in cuerpo["desglose"]][0] == "imp"
    assert cuerpo["precios"] == {"origen": "copia", "cargados_en": CARGADOS.isoformat()}
    assert cuerpo["id"] == 42
    assert precios.pedidos == [NOV]

    (fila,) = datos.guardadas
    assert fila["usuario_id"] == str(usuario_id)
    assert fila["frontera_id"] == FRONTERA.id
    assert fila["periodo"] == "2026-11-01"
    assert fila["total"] == pytest.approx(resultado["total"])
    assert fila["precios_cargados_en"] == CARGADOS.isoformat()
    # Solo totales: nada con forma de matriz horaria.
    assert all(not isinstance(v, list) or len(v) < 24 for v in fila.values())


def test_liquidar_acepta_numeros_en_texto_y_porcentajes():
    datos = DatosFalsos(frontera=FRONTERA)
    respuesta = liquidar(cliente(datos), contrib_pct="20", ap_pct="15.5")
    assert respuesta.status_code == 200
    assert datos.guardadas[0]["contrib_pct"] == 20
    assert datos.guardadas[0]["ap_pct"] == 15.5


@pytest.mark.parametrize(
    ("campos", "detalle"),
    [
        ({"cu": "ochocientos"}, None),
        ({"cu": "nan"}, None),
        ({"cvm": "-1"}, "no puede ser negativo"),
        ({"contrib_pct": "120"}, "entre 0 y 100"),
    ],
)
def test_liquidar_rechaza_tarifas_invalidas(campos, detalle):
    datos = DatosFalsos(frontera=FRONTERA)
    respuesta = liquidar(cliente(datos), **campos)
    assert respuesta.status_code == 422
    error = respuesta.json()["error"]
    assert error["codigo"] == "tarifa_invalida"
    if detalle:
        assert any(detalle in d for d in error["detalle"])
    assert datos.guardadas == []


def test_liquidar_sin_frontera_responde_409():
    respuesta = liquidar(cliente(DatosFalsos(frontera=None)))
    assert respuesta.status_code == 409
    assert respuesta.json()["error"]["codigo"] == "sin_frontera"


def test_liquidar_con_archivo_invalido_devuelve_los_errores_de_la_lectura():
    datos = DatosFalsos(frontera=FRONTERA)
    precios = PreciosFalsos()
    respuesta = liquidar(cliente(datos, precios=precios), archivo=b"no es un excel")
    assert respuesta.status_code == 422
    error = respuesta.json()["error"]
    assert error["codigo"] == "archivo_invalido"
    assert error["detalle"] and {"codigo", "mensaje", "detalle"} <= set(error["detalle"][0])
    assert precios.pedidos == []  # no se consulta XM si el archivo no sirve
    assert datos.guardadas == []


def test_liquidar_avisa_una_vez_los_dias_faltantes():
    datos = DatosFalsos(frontera=FRONTERA)
    respuesta = liquidar(cliente(datos), archivo=plantilla_llena(omitir=(3,)))
    assert respuesta.status_code == 200
    codigos = [a["codigo"] for a in respuesta.json()["resultado"]["avisos"]]
    assert codigos.count("dias_faltantes") == 1


def test_liquidar_sin_precios_responde_503_y_no_guarda():
    datos = DatosFalsos(frontera=FRONTERA)
    precios = PreciosFalsos(error=PreciosNoDisponibles("XM no está respondiendo."))
    respuesta = liquidar(cliente(datos, precios=precios))
    assert respuesta.status_code == 503
    assert respuesta.json()["error"] == {
        "codigo": "precios_no_disponibles",
        "mensaje": "XM no está respondiendo.",
        "detalle": [],
    }
    assert datos.guardadas == []


def test_liquidar_con_precios_de_respaldo_lo_avisa():
    datos = DatosFalsos(frontera=FRONTERA)
    respuesta = liquidar(cliente(datos, precios=PreciosFalsos(origen=Origen.COPIA_SIN_XM)))
    assert respuesta.status_code == 200
    avisos = respuesta.json()["resultado"]["avisos"]
    assert "precios_de_respaldo" in [a["codigo"] for a in avisos]
    assert respuesta.json()["precios"]["origen"] == "copia_sin_xm"


def test_liquidar_si_falla_el_guardado_responde_503():
    respuesta = liquidar(cliente(DatosFalsos(frontera=FRONTERA, falla_guardar=True)))
    assert respuesta.status_code == 503
    assert respuesta.json()["error"]["codigo"] == "base_no_disponible"


def test_liquidar_sin_archivo_o_sin_sesion():
    c = cliente(DatosFalsos(frontera=FRONTERA))
    sin_archivo = c.post("/api/agpe/liquidar", data={"periodo": "2026-11"}, headers=con_sesion())
    assert sin_archivo.status_code == 422
    assert sin_archivo.json()["error"]["codigo"] == "datos_invalidos"
    sin_sesion = c.post(
        "/api/agpe/liquidar",
        data={"periodo": "2026-11", "cu": "1", "cvm": "1"},
        files={"archivo": ("a.xlsx", plantilla_llena(), "application/octet-stream")},
    )
    assert sin_sesion.status_code == 401


def test_guardar_liquidacion_pide_el_id_y_escribe_en_agpe():
    rest = RESTFalso((201, b'[{"id": 9}]'))
    fila = {"usuario_id": str(uuid4()), "total": 1.0}
    assert BaseAgpe(URL, CLAVE, rest).guardar_liquidacion(fila) == 9
    metodo, url, cabeceras = rest.pedidos[0]
    assert (metodo, cabeceras["Content-Profile"]) == ("POST", "agpe")
    assert url.endswith("/rest/v1/liquidaciones?select=id")
    assert cabeceras["Prefer"] == "return=representation"


def test_guardar_liquidacion_sin_id_es_error():
    with pytest.raises(ErrorAlmacen):
        BaseAgpe(URL, CLAVE, RESTFalso((201, b"[]"))).guardar_liquidacion({})


def test_fila_liquidacion_tiene_las_columnas_de_la_tabla():
    datos = DatosFalsos(frontera=FRONTERA)
    liquidar(cliente(datos))
    columnas = {
        "usuario_id", "frontera_id", "periodo", "modo", "asignacion", "regla_tope", "imp", "exp",
        "exc1", "exc2", "cu", "cvm", "contrib_pct", "ap_pct", "mcm", "energia_neta_cu",
        "cobro_cvm", "valor_exc2", "ve", "base_contrib_ap", "contribucion", "ap", "total",
        "hora_corte", "horas_con_tope", "horas_sin_precio", "dias_faltantes", "provisional",
        "preliminar", "avisos", "motor_version", "precios_cargados_en",
    }  # fmt: skip
    assert set(datos.guardadas[0]) == columnas
    assert fila_liquidacion is not None


# -- límites (4.3) ---------------------------------------------------------------------------


def hace(minutos: float) -> datetime:
    return AHORA - timedelta(minutes=minutos)


def test_con_cupo_en_la_hora_se_liquida_y_se_mira_la_ultima_hora():
    datos = DatosFalsos(frontera=FRONTERA, recientes=[hace(50 - i) for i in range(9)])
    assert liquidar(cliente(datos)).status_code == 200
    assert datos.ventanas == [AHORA - timedelta(hours=1)]


def test_al_llegar_al_limite_responde_429_con_retry_after():
    # 10 en la última hora; la más antigua salió hace 50 min: hay cupo en 10 min.
    datos = DatosFalsos(frontera=FRONTERA, recientes=[hace(50 - i) for i in range(10)])
    precios = PreciosFalsos()
    respuesta = liquidar(cliente(datos, precios=precios))
    assert respuesta.status_code == 429
    error = respuesta.json()["error"]
    assert error["codigo"] == "demasiadas_liquidaciones"
    assert "10 minutos" in error["mensaje"]
    assert respuesta.headers["retry-after"] == "600"
    assert precios.pedidos == [] and datos.guardadas == []


def test_el_cupo_se_libera_con_la_decima_mas_reciente():
    from agpe_api.liquidacion import revisar_limite

    # 12 en la hora: hay cupo cuando la 3.ª más antigua (hace 40 min) salga, en 20 min.
    recientes = [hace(m) for m in (55, 50, 40, 30, 20, 10, 8, 6, 4, 3, 2, 1)]
    with pytest.raises(ErrorApi) as error:
        revisar_limite(recientes, AHORA)
    assert error.value.cabeceras == {"Retry-After": "1200"}
    # Nunca menos de un minuto, y en singular.
    with pytest.raises(ErrorApi) as error:
        revisar_limite([hace(59.99)] * 10, AHORA)
    assert error.value.cabeceras == {"Retry-After": "60"}
    assert "1 minuto." in error.value.mensaje


def test_si_no_se_puede_contar_responde_503():
    respuesta = liquidar(cliente(DatosFalsos(frontera=FRONTERA, falla_conteo=True)))
    assert respuesta.status_code == 503
    assert respuesta.json()["error"]["codigo"] == "base_no_disponible"


def test_archivo_de_mas_de_1_mb_se_rechaza_sin_leerlo_entero():
    datos = DatosFalsos(frontera=FRONTERA)
    respuesta = liquidar(cliente(datos), archivo=b"PK\x03\x04" + b"0" * 1_000_000)
    assert respuesta.status_code == 413
    assert respuesta.json()["error"]["codigo"] == "archivo_grande"
    assert datos.guardadas == []


def test_peticion_muy_grande_se_corta_antes_de_procesarla():
    datos = DatosFalsos(frontera=FRONTERA)
    respuesta = liquidar(cliente(datos), archivo=b"0" * 2_000_000)
    assert respuesta.status_code == 413
    assert respuesta.headers["cache-control"] == "no-store"
    assert datos.consultas == []  # ni siquiera se consultó la frontera


def test_post_sin_tamano_declarado_responde_411():
    def trozos():
        yield b"--x\r\n"

    respuesta = cliente().post(
        "/api/agpe/liquidar",
        content=trozos(),
        headers={**con_sesion(), "Content-Type": "multipart/form-data; boundary=x"},
    )
    assert respuesta.status_code == 411
    assert respuesta.json()["error"]["codigo"] == "sin_tamano"


def test_post_sin_cuerpo_y_sin_tamano_se_acepta_como_vacio():
    # Así llega a la función de Vercel «Enviármelo por correo»: un POST sin cuerpo pierde el
    # «Content-Length: 0» del navegador. Sin Content-Length ni Transfer-Encoding, el cuerpo
    # mide 0 (RFC 9112, 6.3): no es un envío de tamaño desconocido.
    c = cliente()
    pedido = c.build_request("POST", "/api/agpe/liquidaciones/1/enviar")
    del pedido.headers["content-length"]
    assert "transfer-encoding" not in pedido.headers
    respuesta = c.send(pedido)
    assert respuesta.status_code == 401
    assert respuesta.json()["error"]["codigo"] == "sin_sesion"


def test_liquidaciones_desde_filtra_por_usuario_y_fecha():
    rest = RESTFalso((200, b'[{"creado_en": "2026-12-17T16:10:00+00:00"}]'))
    usuario_id = uuid4()
    fechas = BaseAgpe(URL, CLAVE, rest).liquidaciones_desde(usuario_id, hace(60))
    assert fechas == [datetime(2026, 12, 17, 16, 10, tzinfo=UTC)]
    metodo, url, _ = rest.pedidos[0]
    assert metodo == "GET"
    assert f"usuario_id=eq.{usuario_id}" in url
    assert "creado_en=gte.2026-12-17T16%3A00%3A00%2B00%3A00" in url
    assert "order=creado_en.asc" in url


# --- Revisar el archivo (D-027) -------------------------------------------------------------


def revisar(c: TestClient, archivo: bytes, usuario_id=None):
    return c.post(
        "/api/agpe/revisar",
        files={"archivo": ("energia.xlsx", archivo, "application/octet-stream")},
        headers=con_sesion(usuario_id),
    )


def test_revisar_devuelve_el_mes_y_la_energia_sin_xm_ni_guardar():
    datos, precios = DatosFalsos(frontera=FRONTERA), PreciosFalsos()
    respuesta = revisar(cliente(datos, precios=precios), plantilla_llena(imp=1.0, exp=2.0))
    assert respuesta.status_code == 200
    cuerpo = respuesta.json()
    assert cuerpo["periodo"] == "2026-11"
    assert cuerpo["formato"] == "plantilla"
    assert cuerpo["importacion_kwh"] == 30 * 24 * 1.0
    assert cuerpo["exportacion_kwh"] == 30 * 24 * 2.0
    assert cuerpo["avisos"] == []
    assert precios.pedidos == [] and datos.guardadas == []


def test_revisar_avisa_los_dias_faltantes():
    cuerpo = revisar(cliente(), plantilla_llena(omitir=(3,))).json()
    assert [a["codigo"] for a in cuerpo["avisos"]]


def test_revisar_archivo_invalido_o_de_mes_futuro():
    respuesta = revisar(cliente(), b"no es un excel")
    assert respuesta.status_code == 422
    assert respuesta.json()["error"]["codigo"] == "archivo_invalido"
    futuro = revisar(cliente(), plantilla_llena(Periodo(anio=2027, mes=1)))
    assert futuro.status_code == 422
    assert futuro.json()["error"]["codigo"] == "mes_futuro"


def test_revisar_sin_sesion_responde_401():
    respuesta = cliente().post(
        "/api/agpe/revisar", files={"archivo": ("e.xlsx", b"x", "application/octet-stream")}
    )
    assert respuesta.status_code == 401


# --- Consentimiento exigido por la API (8.3) ------------------------------------------------


@pytest.mark.parametrize("ruta", ["revisar", "liquidar"])
def test_sin_consentimiento_vigente_no_se_revisa_ni_se_liquida(ruta):
    datos = DatosFalsos(frontera=FRONTERA, consentimiento=False)
    c = cliente(datos)
    respuesta = revisar(c, plantilla_llena()) if ruta == "revisar" else liquidar(c)
    assert respuesta.status_code == 403
    assert respuesta.json()["error"]["codigo"] == "sin_consentimiento"
    assert datos.guardadas == []


def test_consentimiento_con_la_base_caida_responde_503():
    datos = DatosFalsos(frontera=FRONTERA)
    datos.falla_consentimiento = True
    assert revisar(cliente(datos), plantilla_llena()).status_code == 503


@pytest.mark.parametrize(
    ("cuerpo", "vigente"),
    [
        (f'[{{"version_politica":"{POLITICA_VERSION}","aceptado":true}}]', True),
        (f'[{{"version_politica":"{POLITICA_VERSION}","aceptado":false}}]', False),
        ('[{"version_politica":"2026-12-17-provisional","aceptado":true}]', False),
        ("[]", False),
    ],
)
def test_consentimiento_vigente_lee_el_ultimo_del_usuario(cuerpo, vigente):
    usuario_id = uuid4()
    rest = RESTFalso((200, cuerpo.encode()))
    assert BaseAgpe(URL, CLAVE, rest).consentimiento_vigente(usuario_id) is vigente
    _, url, _ = rest.pedidos[0]
    assert "/consentimientos?" in url
    assert f"usuario_id=eq.{usuario_id}" in url
    assert "tipo=eq.tratamiento_datos" in url
    assert "order=registrado_en.desc%2Cid.desc" in url
    assert "limit=1" in url


def test_la_version_de_la_politica_es_la_misma_del_front():
    from pathlib import Path

    ts = (
        Path(__file__).resolve().parents[2] / "src/features/liquidacionagpe/lib/consentimiento.ts"
    ).read_text(encoding="utf-8")
    assert f'export const POLITICA_VERSION = "{POLITICA_VERSION}";' in ts


# --- PDF de una liquidación (6.1) -------------------------------------------------------------


USUARIO = UUID("00000000-0000-4000-8000-000000000042")


def fila_guardada(datos: DatosFalsos, usuario_id=USUARIO) -> dict:
    """Liquida con la API falsa y devuelve la fila como la leería la base."""
    assert (
        liquidar(cliente(datos, precios=PreciosFalsos()), usuario_id=usuario_id).status_code == 200
    )
    fila = {**datos.guardadas[-1], "id": 42, "creado_en": "2026-12-18T15:00:00+00:00"}
    datos.liquidaciones[(str(usuario_id), 42)] = fila
    return fila


def test_pdf_de_una_liquidacion_propia():
    datos = DatosFalsos(frontera=FRONTERA)
    fila_guardada(datos)
    respuesta = cliente(datos).get("/api/agpe/liquidaciones/42/pdf", headers=con_sesion(USUARIO))
    assert respuesta.status_code == 200
    assert respuesta.headers["content-type"] == "application/pdf"
    assert 'filename="liquidacion-agpe-2026-11.pdf"' in respuesta.headers["content-disposition"]
    assert respuesta.content.startswith(b"%PDF-")
    assert respuesta.headers["cache-control"] == "no-store"


def test_pdf_de_otro_usuario_o_inexistente_responde_404():
    datos = DatosFalsos(frontera=FRONTERA)
    fila_guardada(datos)
    otro = cliente(datos).get("/api/agpe/liquidaciones/42/pdf", headers=con_sesion(uuid4()))
    assert otro.status_code == 404
    assert otro.json()["error"]["codigo"] == "no_existe"
    assert (
        cliente(datos).get("/api/agpe/liquidaciones/7/pdf", headers=con_sesion(USUARIO)).status_code
        == 404
    )
    assert (
        cliente(datos).get("/api/agpe/liquidaciones/0/pdf", headers=con_sesion(USUARIO)).status_code
        == 422
    )
    assert cliente(datos).get("/api/agpe/liquidaciones/42/pdf").status_code == 401


def test_pdf_con_base_caida_responde_503():
    datos = DatosFalsos(frontera=FRONTERA)
    datos.falla_leer = True
    respuesta = cliente(datos).get("/api/agpe/liquidaciones/42/pdf", headers=con_sesion(USUARIO))
    assert respuesta.status_code == 503


# --- Correo con el PDF (6.2) ------------------------------------------------------------------


class EnviadorFalso:
    sitio = "https://andresbadillo.co"

    def __init__(self, falla=False):
        self.falla = falla
        self.enviados: list[tuple] = []

    def enviar(self, mensaje, idempotencia=None):
        if self.falla:
            raise ErrorCorreo("Resend respondió 500")
        self.enviados.append((mensaje, idempotencia))


def test_al_liquidar_se_envia_el_pdf_al_correo_de_la_sesion():
    datos, correo = DatosFalsos(frontera=FRONTERA), EnviadorFalso()
    respuesta = liquidar(cliente(datos, correo=correo), usuario_id=USUARIO)
    assert respuesta.status_code == 200
    assert respuesta.json()["correo"] == {"estado": "enviado", "para": "persona@ejemplo.com"}
    [(mensaje, llave)] = correo.enviados
    assert mensaje.para == "persona@ejemplo.com"
    assert mensaje.asunto == "Tu liquidación AGPE de noviembre de 2026"
    assert mensaje.adjunto.startswith(b"%PDF-")
    assert mensaje.adjunto_nombre == "liquidacion-agpe-2026-11.pdf"
    assert "https://andresbadillo.co/liquidacionagpe/resultado/42" in mensaje.texto
    assert llave == "agpe-liquidacion-42"
    assert datos.envios == [
        {
            "usuario_id": str(USUARIO),
            "liquidacion_id": 42,
            "motivo": "liquidar",
            "estado": "enviado",
        }
    ]


def test_si_el_correo_falla_la_liquidacion_se_guarda_igual():
    datos = DatosFalsos(frontera=FRONTERA)
    respuesta = liquidar(cliente(datos, correo=EnviadorFalso(falla=True)))
    assert respuesta.status_code == 200
    assert respuesta.json()["correo"] == {"estado": "fallo"}
    assert len(datos.guardadas) == 1
    assert datos.envios[0]["estado"] == "fallo"


def test_sin_resend_configurado_se_liquida_sin_correo():
    datos = DatosFalsos(frontera=FRONTERA)
    respuesta = liquidar(cliente(datos))
    assert respuesta.json()["correo"] == {"estado": "sin_configurar"}
    assert datos.envios == []


def test_limite_diario_de_correos_por_usuario_y_total():
    datos, correo = DatosFalsos(frontera=FRONTERA), EnviadorFalso()
    datos.envios = [{"usuario_id": str(USUARIO)}] * CORREOS_POR_USUARIO
    respuesta = liquidar(cliente(datos, correo=correo), usuario_id=USUARIO)
    assert respuesta.status_code == 200
    assert respuesta.json()["correo"] == {"estado": "limite", "motivo": "usuario"}
    assert correo.enviados == []

    datos.envios = [{"usuario_id": str(uuid4())}] * CORREOS_POR_DIA
    respuesta = liquidar(cliente(datos, correo=correo), usuario_id=USUARIO)
    assert respuesta.json()["correo"] == {"estado": "limite", "motivo": "dia"}


def test_reenviar_el_pdf_de_una_liquidacion_propia():
    datos, correo = DatosFalsos(frontera=FRONTERA), EnviadorFalso()
    fila_guardada(datos)
    c = cliente(datos, correo=correo)
    respuesta = c.post("/api/agpe/liquidaciones/42/enviar", headers=con_sesion(USUARIO))
    assert respuesta.status_code == 200
    assert respuesta.json() == {"estado": "enviado", "para": "persona@ejemplo.com"}
    mensaje, llave = correo.enviados[-1]
    assert llave is None
    assert datos.envios[-1]["motivo"] == "reenvio"


def test_reenvio_de_otro_usuario_limite_y_fallos():
    datos, correo = DatosFalsos(frontera=FRONTERA), EnviadorFalso()
    fila_guardada(datos)
    ruta = "/api/agpe/liquidaciones/42/enviar"
    assert cliente(datos, correo=correo).post(ruta, headers=con_sesion()).status_code == 404

    datos.envios = [{"usuario_id": str(USUARIO)}] * CORREOS_POR_USUARIO
    limite = cliente(datos, correo=correo).post(ruta, headers=con_sesion(USUARIO))
    assert limite.status_code == 429
    assert limite.json()["error"]["codigo"] == "limite_correos"

    datos.envios = []
    caido = cliente(datos, correo=EnviadorFalso(falla=True)).post(ruta, headers=con_sesion(USUARIO))
    assert caido.status_code == 502
    sin_config = cliente(datos).post(ruta, headers=con_sesion(USUARIO))
    assert sin_config.status_code == 503
    datos.falla_envios = True
    assert cliente(datos, correo=correo).post(ruta, headers=con_sesion(USUARIO)).status_code == 502


def test_sesion_sin_correo_no_envia():
    datos, correo = DatosFalsos(frontera=FRONTERA), EnviadorFalso()
    fila_guardada(datos)
    cabecera = {"Authorization": f"Bearer {firmar(sub=str(USUARIO), email=None)}"}
    respuesta = cliente(datos, correo=correo).post(
        "/api/agpe/liquidaciones/42/enviar", headers=cabecera
    )
    assert respuesta.status_code == 409
    assert correo.enviados == []
