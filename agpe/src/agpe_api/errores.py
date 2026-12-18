"""Error que la API devuelve como JSON ``{"error": {"codigo", "mensaje", "detalle"}}``."""

from __future__ import annotations


class ErrorApi(Exception):
    """``mensaje`` va al usuario, en español. ``detalle``: lista de textos u objetos JSON."""

    def __init__(
        self,
        estado: int,
        codigo: str,
        mensaje: str,
        detalle: list | None = None,
        cabeceras: dict[str, str] | None = None,
    ):
        super().__init__(mensaje)
        self.estado = estado
        self.codigo = codigo
        self.mensaje = mensaje
        self.detalle = detalle or []
        self.cabeceras = cabeceras or {}
