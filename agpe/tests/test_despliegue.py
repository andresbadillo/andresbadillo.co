"""Despliegue en Vercel (4.4): la función de la raíz y sus dependencias."""

from __future__ import annotations

import re
import runpy
import tomllib
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[2]
AGPE = RAIZ / "agpe"


def _requeridos() -> dict[str, str]:
    texto = (RAIZ / "requirements.txt").read_text(encoding="utf-8")
    pares = re.findall(r"^([A-Za-z0-9_.\-]+)==([^\s;]+)", texto, flags=re.MULTILINE)
    return {nombre.lower().replace("_", "-"): version for nombre, version in pares}


def test_requirements_coincide_con_uv_lock():
    """Si falla: desde agpe/, vuelve a correr el comando que encabeza requirements.txt."""
    lock = tomllib.loads((AGPE / "uv.lock").read_text(encoding="utf-8"))
    versiones = {p["name"]: p.get("version") for p in lock["package"]}
    requeridos = _requeridos()
    assert requeridos, "requirements.txt está vacío"
    for nombre, version in requeridos.items():
        assert versiones.get(nombre) == version, f"{nombre}: {version} ≠ uv.lock"

    proyecto = tomllib.loads((AGPE / "pyproject.toml").read_text(encoding="utf-8"))
    for dependencia in proyecto["project"]["dependencies"]:
        nombre = re.match(r"[A-Za-z0-9_.\-]+", dependencia).group().lower()
        assert nombre in requeridos, f"falta {nombre} en requirements.txt"
    for de_desarrollo in ("pytest", "ruff", "uvicorn", "httpx2"):
        assert de_desarrollo not in requeridos


def test_la_funcion_de_vercel_expone_la_app():
    modulo = runpy.run_path(str(RAIZ / "api" / "agpe.py"))
    rutas = {ruta.path for ruta in modulo["app"].routes}
    assert {"/api/agpe/salud", "/api/agpe/liquidar", "/api/agpe/plantilla"} <= rutas
