"""Instancia ASGI de la API. La usan el servidor local y la entrada de Vercel (4.4)."""

from agpe_api.app import crear_app

app = crear_app()
