"""Opciones del motor: modo de valoración, asignación horaria de Exc2 y regla del tope.

Ver ROADMAP.md, decisiones D-006, D-007 y D-013.
"""

from collections.abc import Mapping
from enum import StrEnum

from pydantic import BaseModel, ConfigDict


class Modo(StrEnum):
    """Cómo se valoran los excedentes que superan la importación (Exc2)."""

    TRANSICION_BOLSA = "transicion_bolsa"
    """Anexo 3/4 de la Res. CREG 101 072 de 2025: precio de bolsa horario con tope."""

    MCM = "mcm"
    """Art. 25 de la Res. CREG 174 de 2021 (modificado): Exc2 · MCm. Desactivado por bandera."""


class Asignacion(StrEnum):
    """Qué horas de exportación forman Exc2."""

    CRONOLOGICA = "cronologica"
    """Anexo 4: se acumula desde la primera hora del mes; desde la hora hx todo es Exc2."""

    PRORRATA = "prorrata"
    """Alternativa de comparación: Exc2 repartido en proporción a la exportación de cada hora."""


class ReglaTope(StrEnum):
    """Cómo se aplica el tope por precio de escasez."""

    ACTIVACION = "activacion"
    """Solo si el precio supera el de escasez de activación: min(precio, precio de transacción)."""

    PONDERADO_SIEMPRE = "ponderado_siempre"
    """Lectura literal de la definición de Pbolsa del Anexo 4: min(precio, escasez ponderado)."""


_VERDADEROS = {"1", "true", "si", "sí", "yes", "on"}


class Configuracion(BaseModel):
    """Banderas de despliegue. No se leen del entorno dentro del motor: las pasa quien lo llama."""

    model_config = ConfigDict(frozen=True)

    habilitar_mcm: bool = False

    @classmethod
    def desde_entorno(cls, entorno: Mapping[str, str]) -> "Configuracion":
        """Construye la configuración a partir de variables como ``AGPE_HABILITAR_MCM``."""
        valor = entorno.get("AGPE_HABILITAR_MCM", "").strip().lower()
        return cls(habilitar_mcm=valor in _VERDADEROS)
