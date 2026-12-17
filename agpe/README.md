# agpe

Parte Python de la herramienta `/liquidacionagpe`. El plan completo está en
[`docs/liquidacion-agpe/ROADMAP.md`](../docs/liquidacion-agpe/ROADMAP.md).

| Paquete | Qué es |
|---|---|
| `src/agpe_core` | Motor puro de liquidación: sin UI ni red. Unidades: kWh y COP/kWh. |
| `src/agpe_xm` | Precios de XM: cliente REST, copia en Supabase con ventana de 12 meses (D-023). |

## Comandos

Requiere [uv](https://docs.astral.sh/uv/). Desde esta carpeta:

```powershell
uv sync
uv run pytest
uv run ruff check .
```

uv descarga Python 3.12 si no está instalado (`.python-version`).

## Carga inicial de precios de XM

Trae de XM los 12 meses cerrados y el mes en curso, y la lista de agentes. Primero en seco
(no escribe nada); luego de verdad, con `AGPE_SUPABASE_URL` y `AGPE_SUPABASE_SECRET_KEY` en el
`.env.local` o el `.env` de la raíz del repositorio:

```powershell
uv run python -m agpe_xm --seco
uv run python -m agpe_xm
```

Tarda menos de un minuto. Se puede repetir: guarda con `upsert` y borra lo anterior a la ventana.
