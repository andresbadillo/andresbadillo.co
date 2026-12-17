"""Servidor local de la API, para desarrollo.

Uso, desde ``agpe/``::

    uv run python -m agpe_api          # http://127.0.0.1:8077/api/agpe/salud

El puerto se cambia con ``AGPE_API_PUERTO``.

Lee las variables del entorno o, si faltan, de ``.env.local`` o ``.env`` en la raíz del
repositorio (igual que ``python -m agpe_xm``). En Vercel las pone la plataforma.
"""

from __future__ import annotations

import os
from pathlib import Path

import uvicorn

from agpe_xm.__main__ import _leer_env_local

VARIABLES = (
    "AGPE_SUPABASE_URL",
    "VITE_SUPABASE_URL",
    "AGPE_SUPABASE_SECRET_KEY",
    "AGPE_HABILITAR_MCM",
)


def main() -> None:
    archivo = _leer_env_local(Path.cwd())
    for variable in VARIABLES:
        if not os.environ.get(variable) and archivo.get(variable):
            os.environ[variable] = archivo[variable]
    puerto = int(os.environ.get("AGPE_API_PUERTO", "8077"))
    uvicorn.run("agpe_api.servidor:app", host="127.0.0.1", port=puerto, reload=False)


if __name__ == "__main__":
    main()
