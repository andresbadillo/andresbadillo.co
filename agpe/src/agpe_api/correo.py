"""Correo con el PDF de la liquidación (6.2), por la API HTTP de Resend.

- ``RESEND_API_KEY``: la misma clave del formulario de contacto (dominio ``andresbadillo.co``
  verificado en la 2.4). Si falta, la API funciona igual y solo no envía correos.
- ``AGPE_RESEND_FROM``: remitente. Por defecto ``Liquidación AGPE <liquidacion@andresbadillo.co>``.
- ``AGPE_RESEND_REPLY_TO``: opcional, a dónde llegan las respuestas (no se guarda en el repo).
- ``AGPE_SITIO_URL``: opcional, para el enlace al resultado. Por defecto ``https://andresbadillo.co``.

Límites (la cuota gratis de Resend es de 100 correos al día y la comparten los códigos de
acceso): ``CORREOS_POR_USUARIO`` al día por usuario y ``CORREOS_POR_DIA`` en total. Cada envío
queda en ``agpe.envios_correo`` sin la dirección ni el contenido.

La clave nunca se imprime ni se devuelve en errores.
"""

from __future__ import annotations

import base64
import html
import json
import urllib.error
import urllib.request
from collections.abc import Callable, Mapping
from dataclasses import dataclass, field
from datetime import timedelta
from typing import Protocol

from agpe_api.pdf import formato_pesos, nombre_archivo, nombre_mes

URL_RESEND = "https://api.resend.com/emails"
REMITENTE = "Liquidación AGPE <liquidacion@andresbadillo.co>"
SITIO = "https://andresbadillo.co"

CORREOS_POR_USUARIO = 10
"""Correos con el PDF por usuario en 24 horas (al liquidar y reenvíos)."""
CORREOS_POR_DIA = 80
"""Correos con el PDF de todos los usuarios en 24 horas: deja cupo para los códigos de acceso."""
VENTANA_CORREOS = timedelta(hours=24)


class ErrorCorreo(RuntimeError):
    """Resend no aceptó el correo o no respondió."""


@dataclass(frozen=True)
class AjustesCorreo:
    clave: str = field(repr=False)
    remitente: str = REMITENTE
    responder_a: str | None = field(default=None, repr=False)
    sitio: str = SITIO

    @classmethod
    def desde_entorno(cls, entorno: Mapping[str, str]) -> AjustesCorreo | None:
        """``None`` si no hay clave: la API sigue funcionando sin enviar correos."""
        clave = (entorno.get("RESEND_API_KEY") or "").strip()
        if not clave:
            return None
        return cls(
            clave=clave,
            remitente=(entorno.get("AGPE_RESEND_FROM") or "").strip() or REMITENTE,
            responder_a=(entorno.get("AGPE_RESEND_REPLY_TO") or "").strip() or None,
            sitio=((entorno.get("AGPE_SITIO_URL") or "").strip() or SITIO).rstrip("/"),
        )


@dataclass(frozen=True)
class Mensaje:
    para: str
    asunto: str
    texto: str
    html: str
    adjunto_nombre: str
    adjunto: bytes = field(repr=False)


class Enviador(Protocol):
    sitio: str

    def enviar(self, mensaje: Mensaje, idempotencia: str | None = None) -> None: ...


Transporte = Callable[[str, dict, bytes], tuple[int, bytes]]


def _transporte_urllib(url: str, cabeceras: dict, cuerpo: bytes) -> tuple[int, bytes]:
    peticion = urllib.request.Request(url, data=cuerpo, headers=cabeceras, method="POST")
    try:
        with urllib.request.urlopen(peticion, timeout=20) as respuesta:
            return respuesta.status, respuesta.read()
    except urllib.error.HTTPError as error:
        return error.code, error.read()
    except (urllib.error.URLError, TimeoutError) as error:
        raise ErrorCorreo(f"Resend no respondió: {error.__class__.__name__}") from error


class EnviadorResend:
    def __init__(self, ajustes: AjustesCorreo, transporte: Transporte | None = None):
        self._ajustes = ajustes
        self._transporte = transporte or _transporte_urllib
        self.sitio = ajustes.sitio

    def cuerpo(self, mensaje: Mensaje) -> dict:
        cuerpo = {
            "from": self._ajustes.remitente,
            "to": [mensaje.para],
            "subject": mensaje.asunto,
            "text": mensaje.texto,
            "html": mensaje.html,
            "attachments": [
                {
                    "filename": mensaje.adjunto_nombre,
                    "content": base64.b64encode(mensaje.adjunto).decode("ascii"),
                }
            ],
        }
        if self._ajustes.responder_a:
            cuerpo["reply_to"] = self._ajustes.responder_a
        return cuerpo

    def enviar(self, mensaje: Mensaje, idempotencia: str | None = None) -> None:
        cabeceras = {
            "Authorization": f"Bearer {self._ajustes.clave}",
            "Content-Type": "application/json",
            "User-Agent": "liquidacion-agpe/1.0",
        }
        if idempotencia:
            # Si la API reintenta el mismo envío, Resend no lo manda dos veces.
            cabeceras["Idempotency-Key"] = idempotencia
        datos = json.dumps(self.cuerpo(mensaje)).encode("utf-8")
        codigo, contenido = self._transporte(URL_RESEND, cabeceras, datos)
        if codigo >= 300:
            # El detalle de Resend no trae la clave; se recorta por si acaso.
            detalle = contenido[:200].decode("utf-8", "replace")
            raise ErrorCorreo(f"Resend respondió {codigo}: {detalle}")


# --- Contenido --------------------------------------------------------------------------------


# Aporte voluntario (6.3): la misma llave pública que muestra la tarjeta del resultado.
LLAVE_BREB = "@raul064"


def mensaje_liquidacion(fila: dict, para: str, pdf: bytes, sitio: str) -> Mensaje:
    """Correo con el PDF de la liquidación ``fila`` (con ``id``)."""
    mes = nombre_mes(str(fila["periodo"]))
    ve = float(fila["ve"])
    saldo = (
        f"Saldo a favor: {formato_pesos(abs(ve))}"
        if round(ve) >= 0
        else f"A pagar: {formato_pesos(abs(ve))}"
    )
    enlace = f"{sitio}/liquidacionagpe/resultado/{int(fila['id'])}"
    marca = ""
    if fila.get("provisional"):
        marca = (
            "Es provisional: algunas horas con excedentes aún no tenían precio de bolsa publicado."
        )
    elif fila.get("preliminar"):
        marca = (
            "Es preliminar: se calculó con precios de bolsa que aún no son los definitivos. "
            "Vuelve a liquidar desde el día 8 del mes siguiente."
        )
    aviso = "Es un cálculo de referencia: no reemplaza la factura oficial de tu comercializador."
    cafe = (
        f"¿Te sirvió? Puedes invitarme un café por Bre-B con la llave {LLAVE_BREB}. Es voluntario."
    )

    texto = "\n\n".join(
        parte
        for parte in (
            "Hola,",
            f"Adjunto va el PDF de tu liquidación AGPE de {mes}.",
            f"Valor de los excedentes (VE). {saldo}.",
            marca,
            f"También la puedes ver en línea: {enlace}",
            cafe,
            aviso,
            "Andrés Badillo\nandresbadillo.co",
        )
        if parte
    )

    e = html.escape
    parrafo = 'style="margin:0 0 16px;font-size:15px;line-height:1.55;color:#1f2329"'
    tenue = 'style="margin:0 0 16px;font-size:13px;line-height:1.5;color:#5d6670"'
    cuerpo_html = f"""<!DOCTYPE html>
<html lang="es"><body style="margin:0;padding:24px;background:#f2f4f7">
<div style="max-width:560px;margin:0 auto;padding:28px;background:#ffffff;border-radius:12px;font-family:Inter,-apple-system,'Segoe UI',Arial,sans-serif">
<p style="margin:0 0 20px;font-family:'JetBrains Mono',Consolas,monospace;font-size:20px;font-weight:600"><a href="{e(sitio)}" style="color:#c86f3a;text-decoration:none">&lt;AB/&gt;</a></p>
<p {parrafo}>Hola,</p>
<p {parrafo}>Adjunto va el PDF de tu liquidación AGPE de {e(mes)}.</p>
<p style="margin:0 0 16px;font-size:13px;color:#5d6670">Valor de los excedentes (VE)</p>
<p style="margin:-10px 0 16px;font-size:22px;font-weight:600;color:#c86f3a">{e(saldo)}</p>
{f"<p {parrafo}>{e(marca)}</p>" if marca else ""}
<p style="margin:0 0 24px"><a href="{e(enlace)}" style="display:inline-block;padding:10px 20px;border-radius:999px;background:#c86f3a;color:#ffffff;font-weight:600;text-decoration:none">Ver la liquidación en línea</a></p>
<p {parrafo}>¿Te sirvió? Puedes invitarme un café ☕ por Bre-B con la llave <strong>{e(LLAVE_BREB)}</strong>. Es voluntario.</p>
<p {tenue}>{e(aviso)}</p>
<p {tenue}>Andrés Badillo · <a href="{e(sitio)}" style="color:#c86f3a">andresbadillo.co</a></p>
</div></body></html>"""

    return Mensaje(
        para=para,
        asunto=f"Tu liquidación AGPE de {mes}",
        texto=texto,
        html=cuerpo_html,
        adjunto_nombre=nombre_archivo(fila),
        adjunto=pdf,
    )


def cupo_de_correos(envios: list[dict], usuario_id: str) -> str | None:
    """``envios``: los de las últimas 24 horas (``usuario_id`` de cada uno). Motivo si no hay cupo."""
    if len(envios) >= CORREOS_POR_DIA:
        return "dia"
    if sum(1 for envio in envios if str(envio.get("usuario_id")) == usuario_id) >= (
        CORREOS_POR_USUARIO
    ):
        return "usuario"
    return None
