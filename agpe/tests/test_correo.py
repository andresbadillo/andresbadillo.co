"""Correo con el PDF (6.2): ajustes, contenido y la llamada a Resend, sin red."""

import base64
import json

import pytest

from agpe_api.correo import (
    REMITENTE,
    AjustesCorreo,
    EnviadorResend,
    ErrorCorreo,
    Mensaje,
    cupo_de_correos,
    mensaje_liquidacion,
)

FILA = {
    "id": 5,
    "periodo": "2026-11-01",
    "ve": 106957.6,
    "provisional": False,
    "preliminar": True,
}


def test_ajustes_desde_el_entorno():
    assert AjustesCorreo.desde_entorno({}) is None
    ajustes = AjustesCorreo.desde_entorno({"RESEND_API_KEY": "re_x"})
    assert ajustes.remitente == REMITENTE
    assert ajustes.sitio == "https://andresbadillo.co"
    assert ajustes.responder_a is None
    otro = AjustesCorreo.desde_entorno(
        {
            "RESEND_API_KEY": "re_x",
            "AGPE_RESEND_FROM": "AGPE <a@b.co>",
            "AGPE_RESEND_REPLY_TO": "c@d.co",
            "AGPE_SITIO_URL": "http://localhost:5173/",
        }
    )
    assert (otro.remitente, otro.responder_a, otro.sitio) == (
        "AGPE <a@b.co>",
        "c@d.co",
        "http://localhost:5173",
    )
    assert "re_x" not in repr(otro)


def test_mensaje_de_la_liquidacion():
    mensaje = mensaje_liquidacion(FILA, "ana@ejemplo.com", b"%PDF-1", "https://andresbadillo.co")
    assert mensaje.asunto == "Tu liquidación AGPE de noviembre de 2026"
    assert "Saldo a favor: $ 106.958" in mensaje.texto
    assert "preliminar" in mensaje.texto
    assert "https://andresbadillo.co/liquidacionagpe/resultado/5" in mensaje.texto
    assert 'href="https://andresbadillo.co/liquidacionagpe/resultado/5"' in mensaje.html
    assert mensaje.adjunto_nombre == "liquidacion-agpe-2026-11.pdf"
    # Aporte voluntario (6.3): la llave de Bre-B, en el texto y en el HTML.
    assert "invitarme un café por Bre-B con la llave @raul064" in mensaje.texto
    assert "<strong>@raul064</strong>" in mensaje.html


def test_ve_negativo_es_a_pagar():
    mensaje = mensaje_liquidacion({**FILA, "ve": -1500.4, "preliminar": False}, "a@b.co", b"", "s")
    assert "A pagar: $ 1.500" in mensaje.texto
    assert "preliminar" not in mensaje.texto


def test_enviador_arma_la_peticion_de_resend():
    llamadas = []

    def transporte(url, cabeceras, cuerpo):
        llamadas.append((url, cabeceras, json.loads(cuerpo)))
        return 200, b'{"id":"x"}'

    ajustes = AjustesCorreo(clave="re_secreta", responder_a="r@b.co")
    mensaje = Mensaje("ana@ejemplo.com", "Asunto", "texto", "<p>html</p>", "a.pdf", b"%PDF-1")
    EnviadorResend(ajustes, transporte).enviar(mensaje, idempotencia="agpe-liquidacion-5")
    [(url, cabeceras, cuerpo)] = llamadas
    assert url == "https://api.resend.com/emails"
    assert cabeceras["Authorization"] == "Bearer re_secreta"
    assert cabeceras["Idempotency-Key"] == "agpe-liquidacion-5"
    assert cuerpo["to"] == ["ana@ejemplo.com"]
    assert cuerpo["from"] == REMITENTE
    assert cuerpo["reply_to"] == "r@b.co"
    assert base64.b64decode(cuerpo["attachments"][0]["content"]) == b"%PDF-1"


def test_enviador_falla_sin_mostrar_la_clave():
    ajustes = AjustesCorreo(clave="re_secreta")
    mensaje = Mensaje("a@b.co", "A", "t", "h", "a.pdf", b"")
    with pytest.raises(ErrorCorreo) as error:
        EnviadorResend(ajustes, lambda *_: (422, b'{"message":"invalid"}')).enviar(mensaje)
    assert "422" in str(error.value)
    assert "re_secreta" not in str(error.value)


def test_cupo_de_correos():
    assert cupo_de_correos([], "u") is None
    assert cupo_de_correos([{"usuario_id": "u"}] * 9, "u") is None
    assert cupo_de_correos([{"usuario_id": "u"}] * 10, "u") == "usuario"
    assert cupo_de_correos([{"usuario_id": "otro"}] * 80, "u") == "dia"
