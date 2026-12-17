"""Configuración de la API, leída del entorno (variables de Vercel en producción).

- ``AGPE_SUPABASE_URL``: URL del proyecto. Si falta, se usa ``VITE_SUPABASE_URL`` (es el mismo
  proyecto de la web, D-002), para no repetir la variable en Vercel.
- ``AGPE_SUPABASE_SECRET_KEY``: clave secreta (solo servidor). Escribe precios y liquidaciones.
- ``AGPE_HABILITAR_MCM``: bandera del modo ``mcm`` (D-013), apagada por defecto.

La clave nunca se imprime ni se devuelve en errores.
"""

from __future__ import annotations

from collections.abc import Mapping
from dataclasses import dataclass, field
from urllib.parse import urlparse

from agpe_core import Configuracion


class ErrorConfiguracion(RuntimeError):
    """Falta una variable o tiene un valor inválido."""


@dataclass(frozen=True)
class Ajustes:
    supabase_url: str
    clave_secreta: str = field(repr=False)
    motor: Configuracion = field(default_factory=Configuracion)

    @property
    def emisor_jwt(self) -> str:
        """``iss`` de los JWT de Supabase Auth."""
        return f"{self.supabase_url}/auth/v1"

    @property
    def url_jwks(self) -> str:
        return f"{self.emisor_jwt}/.well-known/jwks.json"

    @classmethod
    def desde_entorno(cls, entorno: Mapping[str, str]) -> Ajustes:
        url = (entorno.get("AGPE_SUPABASE_URL") or entorno.get("VITE_SUPABASE_URL") or "").strip()
        clave = (entorno.get("AGPE_SUPABASE_SECRET_KEY") or "").strip()
        faltan = []
        if not url:
            faltan.append("AGPE_SUPABASE_URL")
        if not clave:
            faltan.append("AGPE_SUPABASE_SECRET_KEY")
        if faltan:
            raise ErrorConfiguracion("Faltan variables de entorno: " + ", ".join(faltan) + ".")

        partes = urlparse(url)
        local = partes.hostname in {"localhost", "127.0.0.1"}
        if partes.scheme != "https" and not local:
            raise ErrorConfiguracion("AGPE_SUPABASE_URL debe usar HTTPS.")
        if not clave.startswith("sb_secret_"):
            raise ErrorConfiguracion(
                "AGPE_SUPABASE_SECRET_KEY debe ser una clave secreta de Supabase (sb_secret_…)."
            )
        return cls(
            supabase_url=url.rstrip("/"),
            clave_secreta=clave,
            motor=Configuracion.desde_entorno(entorno),
        )
