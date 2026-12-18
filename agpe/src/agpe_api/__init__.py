"""API de la herramienta /liquidacionagpe (FastAPI). Depende de ``agpe_core`` y ``agpe_xm``."""

from agpe_api.app import PREFIJO, Contexto, contexto_desde_entorno, crear_app
from agpe_api.errores import ErrorApi

__all__ = ["PREFIJO", "Contexto", "ErrorApi", "contexto_desde_entorno", "crear_app"]
