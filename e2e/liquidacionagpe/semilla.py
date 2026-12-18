"""Datos de las pruebas de punta a punta de la herramienta AGPE (7.3).

Uso, desde la raíz del repositorio::

    uv run --project agpe python e2e/liquidacionagpe/semilla.py archivo
    uv run --project agpe python e2e/liquidacionagpe/semilla.py precios

- ``archivo``: genera ``fixtures/energia-2026-11.xlsx`` con la plantilla real de la herramienta
  y una energía simple, para que el desglose se pueda comprobar a mano (ver ``ENERGIA``).
- ``precios``: carga en el Supabase **local** los precios de noviembre de 2026 y los agentes que
  ya usan las pruebas de Python (``agpe/tests/fixtures/xm``). Así la API no consulta XM y el
  resultado es siempre el mismo. Lee ``AGPE_SUPABASE_URL`` y ``AGPE_SUPABASE_SECRET_KEY`` del
  entorno (las pone ``playwright.config.ts``) y se niega a escribir en una URL que no sea local.
"""

from __future__ import annotations

import io
import json
import os
import sys
from datetime import date, datetime
from pathlib import Path

from openpyxl import load_workbook

from agpe_core import Periodo
from agpe_core.plantilla import generar_plantilla
from agpe_xm import politica
from agpe_xm.almacen import SupabaseREST
from agpe_xm.cliente import ClienteXM
from agpe_xm.mes import descargar_mes

AQUI = Path(__file__).resolve().parent
RAIZ = AQUI.parents[1]
GRABACIONES = RAIZ / "agpe" / "tests" / "fixtures" / "xm"
ARCHIVO = AQUI / "fixtures" / "energia-2026-11.xlsx"
NOV = Periodo(anio=2026, mes=11)

# Cada día de noviembre (30 días): 1 kWh importado en las horas 19 a 24 y 2 kWh entregados en
# las horas 10 a 14. Mes: Imp = 180 kWh, Exp = 300 kWh, Exc1 = 180 kWh, Exc2 = 120 kWh.
# Exc2 empieza el día 18 (al terminar el día 18 van 18 × 10 = 180 kWh entregados).
ENERGIA = {"importacion": (range(19, 25), 1.0), "exportacion": (range(10, 15), 2.0)}
FILA_INICIO = {"importacion": 11, "exportacion": 45}  # filas del día 1 en la plantilla
COLUMNA_HORA_1 = 3  # columna C

# Los precios se «cargaron» el 17 de diciembre: después del día 8, así que son definitivos.
CARGADOS_EN = datetime(2026, 12, 17, 10, 0, tzinfo=politica.ZONA_COLOMBIA)


def generar_archivo() -> None:
    libro = load_workbook(io.BytesIO(generar_plantilla(NOV)))
    hoja = libro["Matriz"]
    # La plantilla exige las 24 horas de cada día: las demás van en 0.
    for tipo, (horas, kwh) in ENERGIA.items():
        for d in range(len(NOV.dias)):
            for hora in range(1, 25):
                valor = kwh if hora in horas else 0.0
                hoja.cell(row=FILA_INICIO[tipo] + d, column=COLUMNA_HORA_1 + hora - 1, value=valor)
    ARCHIVO.parent.mkdir(parents=True, exist_ok=True)
    libro.save(ARCHIVO)
    print(f"Archivo: {ARCHIVO.relative_to(RAIZ)}")


def _grabada(metrica: str) -> dict | None:
    nombre = "ListadoAgentes.json" if metrica == "ListadoAgentes" else f"{metrica}_2026-11.json"
    ruta = GRABACIONES / nombre
    return json.loads(ruta.read_text(encoding="utf-8")) if ruta.exists() else None


def _xm_grabado(url: str, cuerpo: dict) -> tuple[int, bytes]:
    """Responde como XM con las grabaciones de noviembre de 2026; nunca sale a la red."""
    datos = _grabada(cuerpo["MetricId"])
    if datos is None:
        return 200, json.dumps({"Items": []}).encode()
    if cuerpo["MetricId"] != "ListadoAgentes":
        inicio = date.fromisoformat(cuerpo["StartDate"])
        fin = date.fromisoformat(cuerpo["EndDate"])
        datos = {
            **datos,
            "Items": [
                i
                for i in datos["Items"]
                if inicio <= date.fromisoformat(i["Date"]) <= fin or url.endswith("monthly")
            ],
        }
    return 200, json.dumps(datos).encode()


def cargar_precios() -> None:
    url = os.environ.get("AGPE_SUPABASE_URL", "")
    clave = os.environ.get("AGPE_SUPABASE_SECRET_KEY", "")
    if not url.startswith(("http://127.0.0.1", "http://localhost")):
        sys.exit(f"Solo se cargan precios en el Supabase local, no en {url or '(vacío)'}.")
    almacen = SupabaseREST(url, clave)
    cliente = ClienteXM(_xm_grabado, espera=0)
    precios = descargar_mes(cliente, NOV, CARGADOS_EN)
    almacen.guardar_mes(precios)
    agentes = almacen.guardar_agentes(cliente.agentes(), CARGADOS_EN)
    print(f"Precios de {NOV.texto}: {precios.dias_con_bolsa} días. Agentes: {agentes}.")


if __name__ == "__main__":
    ordenes = {"archivo": generar_archivo, "precios": cargar_precios}
    if len(sys.argv) != 2 or sys.argv[1] not in ordenes:
        sys.exit(f"Uso: semilla.py {{{' | '.join(ordenes)}}}")
    ordenes[sys.argv[1]]()
