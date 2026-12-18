"""Función de Python de Vercel para /liquidacionagpe: sirve la API en /api/agpe/*.

`vercel.ts` reescribe /api/agpe/(.*) a esta función; FastAPI recibe la ruta original y sus
rutas ya llevan el prefijo /api/agpe. El código vive en agpe/src (paquetes agpe_core,
agpe_xm y agpe_api) y las dependencias en requirements.txt (exportado de agpe/uv.lock).
"""

import sys
from pathlib import Path

_FUENTES = Path(__file__).resolve().parent.parent / "agpe" / "src"
if str(_FUENTES) not in sys.path:
    sys.path.insert(0, str(_FUENTES))

from agpe_api.servidor import app  # noqa: E402

__all__ = ["app"]
