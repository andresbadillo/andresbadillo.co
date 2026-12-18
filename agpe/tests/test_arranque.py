"""Arranque en frío de la API (8.2): lo pesado se importa solo cuando se usa."""

import subprocess
import sys


def test_fpdf_no_se_importa_al_arrancar_la_api():
    # En un proceso aparte: en este, otras pruebas ya pudieron importar fpdf.
    codigo = "import sys, agpe_api.servidor; print('fpdf' in sys.modules)"
    salida = subprocess.run(
        [sys.executable, "-c", codigo], capture_output=True, text=True, check=True
    )
    assert salida.stdout.strip() == "False"
