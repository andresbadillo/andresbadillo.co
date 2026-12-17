# agpe

Parte Python de la herramienta `/liquidacionagpe`. El plan completo está en
[`docs/liquidacion-agpe/ROADMAP.md`](../docs/liquidacion-agpe/ROADMAP.md).

| Paquete | Qué es |
|---|---|
| `src/agpe_core` | Motor puro de liquidación: sin UI ni red. Unidades: kWh y COP/kWh. |

## Comandos

Requiere [uv](https://docs.astral.sh/uv/). Desde esta carpeta:

```powershell
uv sync
uv run pytest
uv run ruff check .
```

uv descarga Python 3.12 si no está instalado (`.python-version`).
