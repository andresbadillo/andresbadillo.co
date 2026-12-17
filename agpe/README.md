# agpe

Parte Python de la herramienta `/liquidacionagpe`. El plan completo está en
[`docs/liquidacion-agpe/ROADMAP.md`](../docs/liquidacion-agpe/ROADMAP.md).

| Paquete | Qué es |
|---|---|
| `src/agpe_core` | Motor puro de liquidación: sin UI ni red. Unidades: kWh y COP/kWh. |
| `src/agpe_xm` | Precios de XM: cliente REST, copia en Supabase con ventana de 12 meses (D-023). |
| `src/agpe_api` | API FastAPI en `/api/agpe` (Fase 4): valida el JWT de Supabase con el JWKS del proyecto y usa la clave secreta solo del lado del servidor. |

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

## API en local

```powershell
uv run python -m agpe_api
```

Queda en `http://127.0.0.1:8077/api/agpe/salud` (otro puerto con `AGPE_API_PUERTO`). Lee las mismas variables que la carga de XM (`AGPE_SUPABASE_URL` o, si falta, `VITE_SUPABASE_URL`, y `AGPE_SUPABASE_SECRET_KEY`) del entorno, de `.env.local` o de `.env`.

| Ruta | Sesión | Qué hace |
|---|---|---|
| `GET /api/agpe/salud` | no | Responde `ok` y la versión del motor. |
| `GET /api/agpe/sesion` | sí | Usuario del token y su frontera, si la registró. |
| `GET /api/agpe/plantilla?periodo=AAAA-MM` | sí | Plantilla Excel del mes. |
| `POST /api/agpe/liquidar` | sí | Multipart: `archivo`, `periodo`, `cu`, `cvm`, `contrib_pct`, `ap_pct` (números con punto decimal). Liquida, guarda solo los totales y devuelve `id`, `resultado`, `desglose` y `precios`. |

Errores siempre en JSON: `{"error": {"codigo", "mensaje", "detalle"}}`, con mensajes en español.
