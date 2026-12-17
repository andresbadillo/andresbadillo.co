"""Carga inicial de precios de XM (3.3).

Uso, desde ``agpe/``::

    uv run python -m agpe_xm --seco    # solo descarga y cuenta; no escribe nada
    uv run python -m agpe_xm           # descarga y guarda en Supabase

Lee ``AGPE_SUPABASE_URL`` y ``AGPE_SUPABASE_SECRET_KEY`` del entorno o, si no están, de
``.env.local`` o ``.env`` en la raíz del repositorio (``.env.local`` gana, como en Vite). Los
dos están en ``.gitignore``. La clave nunca se imprime.
"""

from __future__ import annotations

import argparse
import os
import sys
from datetime import UTC, datetime
from pathlib import Path

from agpe_xm import politica
from agpe_xm.almacen import SupabaseREST
from agpe_xm.cliente import ClienteXM
from agpe_xm.servicio import MesCargado, cargar_ventana

VARIABLES = ("AGPE_SUPABASE_URL", "AGPE_SUPABASE_SECRET_KEY")


def _leer_archivo(archivo: Path) -> dict[str, str]:
    valores = {}
    for linea in archivo.read_text(encoding="utf-8").splitlines():
        linea = linea.strip()
        if not linea or linea.startswith("#") or "=" not in linea:
            continue
        clave, valor = linea.split("=", 1)
        valores[clave.strip()] = valor.strip().strip('"').strip("'")
    return valores


def _leer_env_local(inicio: Path) -> dict[str, str]:
    """Sube desde ``inicio`` hasta la primera carpeta con ``.env.local`` o ``.env`` y los lee.

    Si están los dos, ``.env.local`` tiene prioridad.
    """
    for carpeta in (inicio, *inicio.parents):
        archivos = [carpeta / ".env", carpeta / ".env.local"]
        if any(a.is_file() for a in archivos):
            valores: dict[str, str] = {}
            for archivo in archivos:
                if archivo.is_file():
                    valores.update(_leer_archivo(archivo))
            return valores
    return {}


def configuracion() -> dict[str, str]:
    archivo = _leer_env_local(Path.cwd())
    valores = {v: os.environ.get(v) or archivo.get(v, "") for v in VARIABLES}
    faltan = [v for v, valor in valores.items() if not valor]
    if faltan:
        raise SystemExit(
            "Faltan variables: " + ", ".join(faltan) + ". Agrégalas a .env.local o .env en la "
            "raíz del repositorio (ver .env.example)."
        )
    return valores


def _imprimir(mes: MesCargado) -> None:
    estado = "completo" if mes.completo else "parcial"
    print(f"  {mes.periodo.texto}: {mes.dias_con_bolsa:2d} días con precio de bolsa ({estado})")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="agpe_xm", description=__doc__.splitlines()[0])
    parser.add_argument("--seco", action="store_true", help="solo descargar; no escribir")
    args = parser.parse_args(argv)

    ahora = datetime.now(UTC)
    meses = politica.meses_de_ventana(ahora)
    print(f"Ventana: {meses[0].texto} a {meses[-1].texto} ({len(meses)} meses).")
    almacen = None
    if not args.seco:
        config = configuracion()
        almacen = SupabaseREST(config["AGPE_SUPABASE_URL"], config["AGPE_SUPABASE_SECRET_KEY"])
        print(f"Destino: {config['AGPE_SUPABASE_URL']} (esquema agpe).")
    else:
        print("Prueba en seco: no se escribe nada.")

    _, agentes = cargar_ventana(
        almacen=almacen, cliente=ClienteXM(), ahora=ahora, al_avanzar=_imprimir
    )
    print(f"Agentes (comercializadores y OR): {agentes}.")
    if almacen is not None:
        print(f"Borrado lo anterior a {politica.inicio_ventana(ahora).isoformat()}.")
    print("Listo.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
