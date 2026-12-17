"""API (Fase 4): configuración, JWT y rutas, sin red ni base reales."""

from __future__ import annotations

import time
from uuid import UUID, uuid4

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi.testclient import TestClient

from agpe_api import Contexto, crear_app
from agpe_api.ajustes import Ajustes, ErrorConfiguracion
from agpe_api.autenticacion import (
    ErrorAutenticacion,
    LlavesNoDisponibles,
    VerificadorJWT,
    token_de_cabecera,
)
from agpe_api.datos import BaseAgpe, Frontera
from agpe_xm.almacen import ErrorAlmacen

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


class DatosFalsos:
    def __init__(self, frontera: Frontera | None = None, falla: bool = False):
        self.frontera = frontera
        self.falla = falla
        self.consultas: list[UUID] = []

    def frontera_de(self, usuario_id):
        self.consultas.append(usuario_id)
        if self.falla:
            raise ErrorAlmacen("caída")
        return self.frontera


def cliente(datos=None, proveedor=None) -> TestClient:
    ajustes = Ajustes(URL, CLAVE)
    contexto = Contexto(ajustes=ajustes, verificador=verificador(), datos=datos or DatosFalsos())
    return TestClient(crear_app(proveedor or (lambda: contexto)), raise_server_exceptions=False)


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
