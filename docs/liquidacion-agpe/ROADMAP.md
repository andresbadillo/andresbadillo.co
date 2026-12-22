# Liquidación AGPE — Roadmap

Herramienta web gratuita para que un usuario AGPE (autogeneración a pequeña escala, ≤ 100 kW, con FNCER) calcule la liquidación mensual de sus excedentes en Colombia. Vive en `/liquidacionagpe` dentro de la web personal. Pide el correo para usarla y, después del resultado, invita a un aporte voluntario por Bre-B.

**Estado actual:** en producción en [andresbadillo.co/liquidacionagpe](https://andresbadillo.co/liquidacionagpe) desde el 2026-12-18, con las 8 fases hechas. Motor `agpe_core`, precios de XM bajo demanda (`agpe_xm`), login con código, Google y Microsoft con CAPTCHA, autorización de datos antes de ingresar, registro de la Cuenta/NIU, API FastAPI en Vercel (`agpe_api`), nueva liquidación, resultado, PDF por correo, Bre-B, metodología, política de datos (`2026-12-22`), eliminar la cuenta, limpieza diaria, pruebas de punta a punta y revisión final de accesibilidad, rendimiento y seguridad. Las migraciones están aplicadas en el proyecto real. Lo que queda está en [Pendientes](#pendientes).
**Ramas:** una corta por cambio, desde `master`, con PR (el merge lo hace Andrés).
**Última actualización:** 2026-12-22.

### Después del primer merge

| PR | Qué |
|---|---|
| 3 | La herramienta en producción |
| 4 | El reenvío por correo ya no falla con 411 en Vercel |
| 5 y 6 | Landing con política de datos, logo, app de Google publicada y marca verificada (D-033) |
| 7 y 8 | Herramienta en el sitemap y como botón aparte en el header |
| 9 | Título, descripción e imagen propios al compartir |
| 10 y 11 | Accesibilidad del sitio en el tema claro |
| 12 | Autorización antes de ingresar, eliminar la cuenta, plazos de conservación y política `2026-12-21` (D-036) |

El ingreso con Google y con Microsoft funciona en producción con la autorización previa (probado por Andrés el 2026-12-21).

### Pendientes

Nada bloquea el uso.

- **Correo de aviso de Google** (guía, bloque 14): comprobar, con una cuenta que entre por primera vez, si ya dice «Liquidación AGPE» o sigue mostrando el dominio de Supabase (D-033). La app ya está publicada, con la marca verificada y probada con otra cuenta.
- **Vercel**: preguntar a soporte si el plan Hobby sirve para la herramienta (su acuerdo de tratamiento de datos solo cubre Pro y Enterprise, y Hobby es para uso personal o no comercial; la herramienta recibe aportes voluntarios).
- Preguntas abiertas que no bloquean: P-7, P-10 y P-11 (sección 7).

---

## Cómo retomar (para cualquier agente)

1. Lee este archivo completo, luego `DESIGN.md` (sistema de diseño) y `README.md`.
2. Mira [Pendientes](#pendientes) y `git log --oneline master`. Las fases de la sección 4 están hechas y quedan como registro.
3. Reglas obligatorias:
   - Crea una rama corta desde `master` al día (`feature/agpe-…`, `fix/agpe-…`, `docs/agpe-…`). Nunca hagas merge a `master`.
   - **Los commits y el push los hace Andrés.** El agente no ejecuta `git commit` ni `git push`: al terminar un cambio entrega los comandos y el mensaje sugerido. Abre el PR cuando Andrés confirme el push.
   - Commits en español, estilo Conventional Commits: `feat(agpe): …`, `fix(agpe): …`, `test(agpe): …`, `docs(agpe): …`. Actualiza este archivo en el mismo commit.
   - Las migraciones se muestran antes de aplicarlas en el proyecto real, y se aplican antes del merge si el código las necesita. El archivo lleva la versión que registra Supabase.
   - Mantén abierto el localhost (`npm run dev`, configuración `dev` de `.claude/launch.json`) para revisar los cambios.
   - Pregunta antes de: crear o pagar servicios externos, crear infraestructura, cambiar el sistema de diseño o tocar algo fuera de `/liquidacionagpe` y sus archivos de soporte (ver [Cambios fuera del alcance](#cambios-fuera-de-liquidacionagpe-que-necesitan-aprobación)).
   - Secretos solo en `.env.local` (ignorado por git). `.env.example` se mantiene al día.
   - Solo tokens y componentes de `DESIGN.md`. Nada de estilos nuevos.
   - La app anterior en Streamlit (`andresbadillo/liquidacion_agpe_app`) es solo referencia de lógica. No se copia código ni marcas, logos, colores o configuración de terceros.

---

## 1. Reconocimiento del repo (Fase 0)

| Pieza | Lo que hay hoy |
|---|---|
| Stack | SPA con Vite 8, React 18 y TypeScript estricto. Alias `@/` → `src/`. |
| Routing | `react-router-dom` 7 con `<Routes>` declarativas en `src/router.tsx`. El admin se carga con `lazy()` en su propio chunk. Rewrite SPA `/(.*) → /index.html` en `vercel.ts`. |
| Estilos | SCSS modules + tokens CSS (`src/styles/theme.scss`, `tokens.scss`, `_breakpoints.scss`), Inter y JetBrains Mono locales, tema claro/oscuro. Controles de formulario compartidos en `src/styles/formControls.module.scss`. Reglas en `DESIGN.md`. |
| Estado y datos | Contextos React (`AuthContext`, `PostsContext`, `ProjectsContext`). Cliente Supabase único en `src/lib/supabaseClient.ts` con `detectSessionInUrl: false`. |
| i18n | `LocaleProvider` detecta el idioma del navegador (es/en). |
| Auth actual | Supabase Auth solo para el admin del blog: correo + contraseña, **registro público deshabilitado** (`enable_signup = false`) y escritura por RLS con `app_metadata.role = "admin"`. |
| Base de datos | Supabase (Postgres 17). Migraciones en `supabase/migrations/`, prueba de RLS en `supabase/tests/posts_rls.sql`. |
| Funciones de servidor | Vercel Functions en `api/` (TypeScript). `api/contact.ts` envía correo con **Resend** por su API HTTP. |
| Hosting y despliegue | Vercel (`vercel.ts` con `@vercel/config`). CSP estricta: `connect-src 'self' <origen de Supabase>`, `script-src 'self'`, `img-src 'self' data:`. Vercel Analytics y Speed Insights. Despliega desde `origin/master`; cada rama tiene preview. |
| CI | GitHub Actions `security.yml`: `npm run verify` (generados, typecheck, lint, vitest, build, audit) en cada push y PR. |
| Pruebas | Vitest en el front. No hay Python en el repo. |
| Repo | Público en GitHub. Todo lo que se suba aquí es visible. |

---

## 2. Arquitectura propuesta

```mermaid
flowchart LR
  U[Usuario] -->|SPA /liquidacionagpe/*| W[Web en Vercel\nReact + Vite]
  W -->|Auth: OTP, Google, Microsoft\nlectura con RLS| S[(Supabase de la web\nAuth + esquema agpe)]
  W -->|POST /api/agpe/liquidar\nJWT de Supabase| A[API FastAPI\nVercel Python Function]
  A -->|agpe_core| A
  A -->|lee precios, frontera\nescribe totales| S
  A -->|PDF adjunto| R[Resend]
  S -->|SMTP de Auth| R
  A -->|precios del mes si faltan\no no son definitivos| X[(XM servapibi)]
```

### 2.1 Front (en la web actual)

- Todo bajo `src/features/liquidacionagpe/` (páginas, componentes, hooks, cliente de datos y estilos en SCSS modules con tokens).
- Una sola entrada en `src/router.tsx`: `/liquidacionagpe/*` con `lazy()`, igual que el admin. Quien visita el portafolio no descarga la herramienta.
- Rutas internas:

| Ruta | Pantalla | Requiere |
|---|---|---|
| `/liquidacionagpe` | Landing: qué hace, ejemplo de resultado, «Liquidar mi energía», enlace a metodología | — |
| `/liquidacionagpe/ingresar` | Autorización de datos (antes de cualquier método, D-036) y login: correo (código OTP), Google, Microsoft | — |
| `/liquidacionagpe/auth/callback` | Intercambio PKCE del código OAuth / enlace mágico | — |
| `/liquidacionagpe/consentimiento` | Autorización para quien tiene sesión y no la ha dado (cambió la versión de la política o abrió el enlace en otro equipo); si no acepta, puede eliminar su cuenta | sesión |
| `/liquidacionagpe/registro` | Registro de la frontera con filtros ≤ 100 kW y precio pactado | sesión + consentimiento |
| `/liquidacionagpe/panel` | Datos de la frontera, historial, «Nueva liquidación», «Eliminar mi cuenta» | frontera |
| `/liquidacionagpe/nueva` | Mes y plantilla, archivo (botón o arrastrar), CU y Cvm,i,j del mes del archivo (sin contribución ni AP, D-026) | frontera |
| `/liquidacionagpe/resultado/:id` | Desglose, PDF, aviso de correo y, después, el bloque Bre-B | frontera |
| `/liquidacionagpe/metodologia` | Fórmulas, fuentes de datos, supuestos | — |
| `/liquidacionagpe/politica-datos` | Política de tratamiento (versión `2026-12-22`, D-037) | — |

Cada página va en su propio chunk salvo la landing (8.2).

- Un guardián (`AgpeRoute`) encadena: sesión → consentimiento vigente → frontera registrada.
- Cliente Supabase **propio de la herramienta** (`flowType: 'pkce'`, `detectSessionInUrl` activo solo en el callback y `storageKey` distinto). No se toca `src/lib/supabaseClient.ts` ni el `AuthContext` del admin.
- La herramienta va solo en español (aplica regulación colombiana). Header y footer del sitio siguen con su i18n.

### 2.2 Autenticación y base de datos (Supabase)

**Decisión (D-002, revisada el 2026-12-17): el proyecto de Supabase de la web (`andresbadillo-web`), con un esquema propio `agpe`.**

Se intentó un proyecto separado, pero la cuenta llegó al límite de 2 proyectos gratuitos activos. Se revisó el proyecto de la web antes de compartirlo:

- Toda escritura en `public` (`posts`, `projects` y sus funciones) exige `app_metadata.role = 'admin'`, que un usuario no puede asignarse. Hay pruebas pgTAP que lo cubren (`supabase/tests/posts_rls.sql`).
- El admin entra con contraseña y la ruta del panel rechaza a quien no sea admin. No hay buckets de Storage.

Cómo queda:

- Tablas en el esquema `agpe`, aisladas de `public`. Migraciones en `supabase/migrations/` (archivos `*_agpe_*.sql`) y pruebas en `supabase/tests/agpe_rls.sql`, incluida una que confirma que un usuario de la herramienta no escribe en `posts` ni en `projects`.
- El esquema `agpe` debe estar en *Exposed schemas* de la Data API (local: `supabase/config.toml`).
- El registro público se habilita en 2.5, cuando exista el login de la herramienta, con CAPTCHA (Cloudflare Turnstile). Hasta entonces sigue cerrado.
- El cliente de la herramienta usa un `storageKey` propio para no pisar la sesión del admin.
- Comparte con la web: plantillas y SMTP de correo, URLs de redirección, límites del plan gratuito y copias de seguridad. Las visitas a la web mantienen el proyecto activo.
- La CSP de `vercel.ts` ya permite este origen: no hay que cambiarla.
- Si un día hace falta separarlo, el esquema `agpe` se exporta completo; los usuarios de Auth requieren migración aparte.

Métodos de entrada (todos con Supabase Auth):

1. **Correo sin contraseña**: `signInWithOtp` + `verifyOtp` con código de 6 dígitos. La plantilla del correo lleva el código y también el enlace mágico. El código funciona aunque el correo se abra en otro dispositivo. El enlace con PKCE solo funciona en el mismo navegador.
2. **Google**: cliente OAuth en Google Cloud Console.
3. **Microsoft**: proveedor `azure`, app registrada en Microsoft Entra como multiinquilino + cuentas personales, URL `https://login.microsoftonline.com/common`. Se añade el claim opcional `xms_edov` para que Supabase considere verificado el correo y pueda vincular identidades.

Una cuenta = un correo: Supabase vincula automáticamente identidades con el mismo correo verificado. Quien entra con Google y luego con OTP al mismo correo cae en el mismo usuario.

**SMTP propio obligatorio**: el servicio de correo incluido en Supabase solo envía a miembros del equipo y con un límite muy bajo. Se usa el SMTP de Resend (mismo proveedor que el formulario de contacto).

### 2.3 Motor de cálculo en Python

```
agpe/                      # todo lo Python y el Supabase de la herramienta
  pyproject.toml           # uv; Python >= 3.12
  src/agpe_core/           # paquete puro: pandas, numpy, pydantic, openpyxl. Sin UI ni red.
  src/agpe_api/            # FastAPI (depende de agpe_core)
  src/agpe_xm/             # cargador de precios de XM
  tests/                   # pytest
api/agpe.py                # entrada de Vercel: expone la app ASGI de agpe_api
```

- `agpe_core.liquidar(matriz, precios_bolsa, tope_escasez, tarifa, params, modo) -> ResultadoLiquidacion`, con tipos Pydantic. Vectorizado con numpy (suma acumulada), sin `iterrows`.
- `agpe_core.validacion` devuelve errores y avisos con mensajes claros. `agpe_core.plantilla` genera y lee el Excel; trabaja con bytes, sin disco.

**Dónde alojar la API: Vercel Python Functions, en el mismo proyecto de Vercel (recomendado).**

- Mismo origen (`/api/agpe/*`): sin CORS y sin abrir la CSP para la API.
- Sin infraestructura nueva: mismo despliegue, previews por rama y variables en un solo sitio. FastAPI tiene soporte nativo.
- Límites: paquete Python de hasta 500 MB sin comprimir (pandas + numpy + openpyxl + fpdf2 rondan 150 MB), cuerpo de petición de 4,5 MB (la matriz de un mes pesa ~20 KB) y arranque en frío de 1–3 s.
- Riesgo validado en la subfase 4.4 (sin problemas: 81,9 MB, arranque en frío ≈ 4,8 s): que el empaquetado Python conviva con el build de Vite. Si falla, la alternativa es **Google Cloud Run** (contenedor, escala a cero y nivel gratuito amplio, pero pide cuenta de facturación de GCP, CORS y ampliar la CSP).
- Revisa en qué plan está el proyecto de Vercel: el plan Hobby es para uso personal no comercial.

API:

| Método | Ruta | Qué hace |
|---|---|---|
| `GET` | `/api/agpe/plantilla?periodo=AAAA-MM` | Excel del mes: una fila por día y tipo (`kWhR`, `kWhD`), columnas `FECHA, ENERGIA, 1..24`. Requiere JWT. |
| `POST` | `/api/agpe/liquidar` | `multipart/form-data`: archivo + periodo + CU + Cvm,i,j + contribución % + AP %. Valida JWT, lee frontera y precios, calcula, guarda totales, genera el PDF y lo envía por correo. Devuelve el resultado. |
| `GET` | `/api/agpe/liquidaciones/{id}/pdf` | Regenera el PDF desde los totales guardados (solo el dueño). |
| `POST` | `/api/agpe/liquidaciones/{id}/enviar` | Vuelve a enviar el PDF al correo de la sesión (solo el dueño, dentro del límite diario). |

- JWT validado contra el JWKS del proyecto (`/auth/v1/.well-known/jwks.json`), con `aud = authenticated` y el emisor del proyecto.
- La matriz se procesa en memoria y se descarta: no se escribe a disco ni a Storage ni a logs. Solo se guardan totales y resultado.

### 2.4 Correo con el PDF

**Resend** (ya usado en `api/contact.ts`): API HTTP con adjuntos y SMTP para los correos de Auth.

- Gratis hasta 3.000 correos/mes y **100/día**, compartidos entre códigos OTP y PDF. Alcanza para empezar; si se queda corto, el plan de pago es el siguiente paso (pregunto antes).
- Requiere **verificar el dominio** `andresbadillo.co` en Resend (registros DNS SPF/DKIM) y elegir un remitente, por ejemplo `liquidacion@andresbadillo.co`. **Necesita tu aprobación y acceso al DNS.**
- PDF generado en Python con **fpdf2** (Python puro y liviano, fuentes TTF Unicode). Usa Inter (licencia OFL) y los colores de los tokens del sitio.

### 2.5 Precios de XM: ventana de 12 meses, carga bajo demanda (D-023)

Sin job programado. La API trae de XM lo que falte en el momento de liquidar y mantiene en la base una **ventana móvil de 12 meses**.

- **Ventana:** el mes en curso y los 12 meses cerrados anteriores. El 17-dic-2026 son dic-2025 a nov-2026, más lo que haya de dic-2026.
- **Carga inicial:** los 12 meses cerrados, más la lista de agentes. Se corre una vez con un comando de `agpe_xm` (unas 50 consultas, un par de minutos). La corre Andrés con la clave secreta en su `.env.local`.
- **Al liquidar un mes dentro de la ventana:**
  - si está guardado y es definitivo, se usa la copia, sin llamar a XM;
  - si falta, o si es el mes anterior y aún no es el día 8 del mes en curso, la API lo trae de XM (4 consultas en paralelo, 0,6–0,9 s medidos el 17-dic-2026), lo guarda (`upsert` por (fecha, hora), (fecha) o (mes), con `fuente` y `cargado_en`) y liquida;
  - si XM falla y hay copia, se liquida con la copia y se avisa. Sin copia, sale un error claro.
- **Al liquidar un mes fuera de la ventana:** se consulta a XM en el momento y **no se guarda**. Si XM falla, no se puede liquidar ese mes.
- **Purga del mes 13:** cada vez que la API guarda precios, borra los de meses anteriores a la ventana (`precios_bolsa`, `precios_escasez`, `mcm`). Decisión de Andrés: se borra aunque haya liquidaciones de ese mes. Para conservar un rastro mínimo, cada liquidación guarda `precios_cargados_en`, la fecha de la copia de precios usada (columna nueva en la Fase 4).
- **Agentes** (`ListadoAgentes`): se refrescan bajo demanda si la copia tiene más de 7 días. No se purgan.
- **Cliente:** `agpe_xm` llama **directamente la API REST de XM** (`https://servapibi.xm.com.co/{hourly|daily|monthly|lists}`, `POST` con `MetricId`, `Entity`, `StartDate`, `EndDate`, máximo 31 días por consulta). No usa `pydataxm` en ejecución: la versión 0.3.19 falla en Python 3.14 (`nest_asyncio`) y añade dependencias pesadas. Sí se usó para verificar el catálogo de métricas.
- Escribe con la clave secreta de Supabase, solo del lado del servidor (variables de Vercel). Nunca en el repo.

Métricas verificadas en el catálogo de XM (`ListadoMetricas`) y con datos reales el 2026-12-17:

| Dato | `MetricId` | Entidad | Granularidad | Unidad | Observado |
|---|---|---|---|---|---|
| Precio de bolsa nacional | `PrecBolsNaci` | Sistema | horaria (`Hour01..Hour24`) | COP/kWh | ok, retraso 2–3 días |
| Precio de transacción en bolsa | `PrecTransBolsa` | Sistema | horaria | COP/kWh | trae horas sueltas, no todo el mes; casi siempre igual al precio de bolsa. En las horas con `PB > PEa` vale el precio de escasez ponderado (12 horas en nov-2026). El motor solo lo usa en esas horas |
| Precio de escasez de activación | `PrecEscaAct` | Sistema | **diaria** | COP/kWh | 1.426,56 (nov-2026). XM lo publica hasta feb-2025 y desde may-2026; **falta de mar-2025 a abr-2026** y se deriva (D-025) |
| Precio de escasez ponderado | `PrecEscaPon` | Sistema | **diaria** | COP/kWh | 1.058,21 (nov-2026) |
| Precio de escasez (Res. 071/2006) | `PrecEsca` | Sistema | diaria | COP/kWh | trazabilidad |
| Precio marginal de escasez | `PrecEscaMarg` | Sistema | diaria | COP/kWh | trazabilidad |
| Precio de escasez inferior / superior | `PrecEscaInf` / `PrecEscaSup` | Sistema | diaria | COP/kWh | trazabilidad |
| MC (MCm) | `MC` | Sistema | mensual | COP/kWh | 332,71 (nov-2026) |
| Agentes (comercializadores y OR) | `ListadoAgentes` | Sistema | lista | — | actividad `COMERCIALIZACIÓN` / `DISTRIBUCIÓN`, estado |

### 2.6 Modelo de datos (esquema `agpe`, RLS en todas las tablas)

| Tabla | Columnas principales | RLS |
|---|---|---|
| `perfiles` | `id` (= `auth.uid()`), `correo`, `nombre`, `proveedor`, `creado_en` | el dueño lee y edita `nombre`. Se crea por trigger al registrarse. |
| `consentimientos` | `id`, `usuario_id`, `tipo` (`tratamiento_datos` \| `novedades`), `version_politica`, `aceptado`, `registrado_en` | el dueño inserta y lee; no edita ni borra (registro histórico, gana el último por tipo). `novedades` ya no se pide (D-036) |
| `pruebas_autorizacion` | `id`, `correo_sha256`, `tipo`, `version_politica`, `aceptado`, `registrado_en`, `cuenta_eliminada_en` (la llena un trigger al borrar el perfil; se borra a los 2 años, D-036) | sin permisos para el navegador; el service role solo lee |
| `fronteras` | `id`, `usuario_id` **único**, `niu` (se puede repetir entre usuarios, D-035), `codigo_frontera_sic` (opcional; no se pide desde D-031), `operador_red` (opcional desde D-029), `mercado`, `comercializador_codigo`, `comercializador_nombre`, `nivel_tension` (1–4, opcional desde D-030), `capacidad_kw` (> 0 y **≤ 100**), `propiedad_activo` (`OR` \| `usuario`, opcional desde D-029), `creado_en` | el dueño inserta una vez y lee; **sin update ni delete** |
| `liquidaciones` | `id`, `usuario_id`, `frontera_id`, `periodo`, `modo`, `asignacion`, `imp`, `exp`, `exc1`, `exc2`, `cu`, `cvm`, `contrib_pct`, `ap_pct`, `valor_exc2`, `ve`, `contribucion`, `ap`, `total`, `regla_tope`, `mcm`, `energia_neta_cu`, `cobro_cvm`, `base_contrib_ap`, `hora_corte`, `horas_con_tope`, `dias_faltantes`, `horas_sin_precio`, `provisional`, `preliminar`, `avisos`, `motor_version`, `precios_cargados_en`, `creado_en` | el dueño **solo lee**; inserta la API con la clave de servicio |
| `envios_correo` | `id`, `usuario_id`, `liquidacion_id`, `motivo` (`liquidar` \| `reenvio`), `estado` (`enviado` \| `fallo`), `creado_en` (sin dirección ni contenido, 6.2) | sin permisos para el navegador; solo la API |
| `precios_bolsa` | `fecha`, `hora` (1–24), `precio_bolsa`, `precio_transaccion` (nulo salvo horas con escasez), `fuente`, `cargado_en`; PK (`fecha`, `hora`) | lectura pública; escribe solo el service role |
| `precios_escasez` | `fecha` (**diaria**), `activacion`, `ponderado`, `escasez_071`, `marginal`, `inferior`, `superior`, `fuente`, `cargado_en` | lectura pública; escribe solo el service role |
| `mcm` | `mes`, `valor` (COP/kWh), `fuente`, `cargado_en` | lectura pública; escribe solo el service role |
| `agentes` | `codigo`, `nombre`, `actividad`, `estado`, `fuente`, `cargado_en` | lectura pública; escribe solo el service role |

Diferencias con el planteamiento inicial (ver decisiones D-008, D-010 y pregunta P-3): `precios_escasez` es diaria, `precios_bolsa` guarda también el precio de transacción, las liquidaciones solo las escribe la API y el NIU se puede repetir (D-016, revisada por D-029 y D-035). La API exige además el consentimiento vigente antes de revisar o liquidar un archivo (8.3).

---

## 3. Regulación y motor

### 3.1 Texto vigente revisado (17-dic-2026)

Fuentes: texto consolidado de la Res. CREG 174 de 2021 en el gestor normativo de la CREG, PDF original de la Res. CREG 101 072 de 2025 (arts. 28 y 29, anexos 3 y 4) y Res. CREG 101 097 de 2026.

- **Art. 25 de la Res. 174** (modificado por el art. 28 de la 101 072): al cierre de cada período, los excedentes se dividen en (i) los acumulados que igualan la importación (crédito de energía, se permutan y se cobra Cvm,i,j por kWh) y (ii) los que superan la importación, valorados al MCm.
- **Parágrafo transitorio** (modificado por el art. 4 de la Res. 101 087 de 2025): hasta que la CREG expida la resolución de traslado del costo de compras al MCm, se aplica el **Anexo 3** (precio de bolsa horario). El MCm aplica desde el tercer mes de vigencia de esa resolución. A 17-dic-2026 no se ha encontrado esa resolución, así que **el modo por defecto es `transicion_bolsa`**.
- **Parágrafo 1 del art. 25** (modificado por el art. 26 de la Res. 101 097 de 2026): cuando la variable supere el precio de escasez de activación (Res. 071 de 2006), el precio, según aplique, (i) no podrá superar el precio de escasez ponderado o (ii) no podrá superar el precio de transacción en bolsa. La Res. 101 097 define el precio de escasez de activación como el mayor entre el precio de escasez de la Res. 071, el precio marginal de escasez y el precio de escasez inferior, y dispone que las transacciones en bolsa de las horas en que el precio de bolsa supera ese precio se liquidan al *precio de transacción en bolsa*.
- **Anexo 3** (régimen transitorio, ≤ 100 kW): misma división; lo que supera la importación se liquida al precio horario de bolsa, con la misma regla de tope.
- **Art. 26 de la Res. 174** (modificado por el art. 29 de la 101 072) y **Anexo 4** (transición), literal a):

  ```
  VE = (Exc1 − Imp)·CUv − Exc1·Cvm + Σ_{h = hx..H} Exc2_h · Pbolsa_h
  ```

  - `Exc1`: suma de la energía entregada **desde la primera hora del mes**, como máximo `Imp`.
  - `hx`: la hora en que los excedentes horarios acumulados (EEHA) igualan o superan `Imp`. En `hx` se valora `EEHA − Imp`; en las horas siguientes, toda la energía entregada.
  - Unidades: `CUv` y `Cvm` en $/kWh. El MCm aparece en COP/MWh en el art. 25 y en $/kWh en el art. 26; XM lo publica en COP/kWh.

### 3.2 Cómo se interpreta (y queda configurable)

**Asignación horaria de Exc2 (D-006).** El Anexo 4 sí fija una regla: la acumulación cronológica desde la primera hora del mes (`hx`, EEHA). No es solo una convención. Por eso `asignacion = "cronologica"` es el valor por defecto y la que sigue la norma en el régimen transitorio. Queda una alternativa configurable, `"prorrata"` (Exc2 repartido en proporción a la exportación de cada hora), solo para comparar, y la página de metodología explica las dos.

**Tope por precio de escasez (D-007).** Con los datos de XM:

```
PEa_d = precio de escasez de activación del día (PrecEscaAct)
PEp_d = precio de escasez ponderado del día (PrecEscaPon)
PTB_h = precio de transacción en bolsa de la hora (PrecTransBolsa; XM solo lo publica en horas con escasez)

si PB_h ≤ PEa_d:  Pvalor_h = PB_h
si PB_h >  PEa_d: Pvalor_h = min(PB_h, PTB_h)   # si XM no publicó PTB_h: min(PB_h, PEp_d)
```

- Se condiciona a `PB_h > PEa_d` porque así lo dice el parágrafo y así liquida XM. En nov-2026 hubo 12 horas con `PB > PEa` (por ejemplo 1.450,91 frente a 1.426,56) y en todas ellas `PTB = PEp = 1.058,21`.
- Consecuencia que conviene ver: la remuneración **no es monótona**. Una hora a 1.400 (bajo la activación) se paga a 1.400; una a 1.450 (sobre la activación) se paga a 1.058,21.
- Diferencia con la fórmula del planteamiento inicial (`min(PB_h, tope_m)` siempre): esa lectura recortaría también horas entre `PEp` y `PEa`. La definición de `Pbolsa` del Anexo 4 dice «siempre y cuando no supere el precio de escasez ponderado», lo que admite esa lectura. Por eso queda como opción `tope = "ponderado_siempre"`, no como valor por defecto. **Pendiente de tu confirmación (P-8).**
- Los precios de escasez son **diarios** en XM y pueden cambiar dentro del mes, así que el tope se aplica con el valor del día de cada hora (D-008).

**Modo `mcm` (desactivado por bandera).** `Valor_Exc2 = Σ exc2_h · P_h` con `P_h` = MCm del mes y el mismo tope hora a hora contra el precio de escasez del día. Como el precio de transacción es propio de la bolsa, en este modo el tope usa el escasez ponderado. Queda abierto qué MC se usa (`MC_m` o `MC_{m−1}`) según el art. 6 de la Res. 119 de 2007 (P-11); el motor recibe el valor que le pasen.

### 3.3 Fórmula del motor

```
Imp   = Σ kWhR del mes
Exp   = Σ kWhD del mes
Exc1  = min(Exp, Imp)
Exc2  = max(0, Exp − Imp)

cronológica (día, hora 1→24):  C_h = Σ_{k ≤ h} exp_k
                               exc2_h = clip(C_h − Imp, 0, exp_h)
                               # Imp = 0 ⇒ exc2_h = exp_h en todas las horas
Pvalor_h según el tope (3.2)
Valor_Exc2 = Σ_h exc2_h · Pvalor_h                   # modo transicion_bolsa
           = Exc2 · min(MCm_m, tope)                 # modo mcm

VE           = (Exc1 − Imp)·CU − Exc1·Cvm + Valor_Exc2
Base         = (Imp − Exc1)·CU
Contribución = Base · contrib_% / 100     # 0 ≤ contrib_% ≤ 100
AP           = Base · ap_% / 100          # 0 ≤ ap_% ≤ 100
Total        = −VE + Contribución + AP    # negativo = saldo a favor del usuario
```

- `CU` es el componente variable que trae la factura (CU-OR o CU-US según la propiedad del activo; la interfaz indica cuál buscar).
- Hora 1 = 00:00–01:00, igual que `Hour01` en XM.
- Cálculo en `float64` sin redondeos intermedios. Se redondea al presentar y al guardar: energía a 4 decimales y pesos a 2.

**Errores de la app anterior que no se repiten:** (1) con `Imp = 0` toda la exportación es Exc2 y se valora; (2) contribución y AP son porcentajes 0–100 validados y se dividen por 100; (3) se aplica el tope por precio de escasez; (4) en la interfaz dice **Cvm,i,j (comercialización)**, no «tarifa de energía».

### 3.4 Desglose en pantalla y en el PDF (orden del art. 26, lit. a)

1. Importación del mes — `Imp` (kWh)
2. Exportación del mes — `Exp` (kWh)
3. Crédito de energía permutado — `Exc1` (kWh)
4. Excedentes sobre la importación — `Exc2` (kWh), con la hora de corte `hx`
5. Energía neta a CU — `(Exc1 − Imp)·CU`
6. Cobro de comercialización por el crédito — `−Exc1·Cvm,i,j`
7. Valoración horaria de Exc2 — `Σ exc2_h·Pvalor_h` (horas con tope, si las hubo)
8. **Valor de los excedentes (VE)**
9. Contribución y alumbrado público (si aplican)
10. **Total a pagar** (negativo = saldo a favor)

Siempre visible: «Cálculo de referencia, no reemplaza la factura oficial», con enlace a la metodología.

### 3.5 Plantilla y validaciones de la matriz

**Plantilla general** (`agpe_core.plantilla.generar_plantilla`, versión 2), pensada para pegar desde otro Excel:

- Encabezado con la marca personal (dos filas: `<AB/>` centrado, «Andres Badillo» y `andresbadillo.co` con enlace a la herramienta; sin foto), colores de los tokens del sitio y fuente Inter. Encabezado y pie de página para imprimir.
- **Año y mes editables** (`B7` y `E7`, con lista de meses): las fechas se calculan con fórmulas y los días que no existen en el mes quedan en blanco. Resumen con totales importada/entregada y «filas por revisar».
- **Primero todo el mes de importada** (`kWhR`, filas 11–41) **y luego todo el mes de entregada** (`kWhD`, filas 45–75), 31 filas por bloque. Columnas `FECHA, ENERGIA, 1..24, TOTAL, REVISIÓN`.
- Para pegar: cada bloque de horas es un rango continuo y desbloqueado (`C11:Z41` y `C45:Z75`). Todo lo demás está bloqueado (hoja protegida sin contraseña). Probado en Excel: pegar un bloque de 30×24 en `C11` funciona; pegar encima de las fechas se bloquea.
- La columna REVISIÓN marca cada fila: `OK`, `Sin datos`, `Faltan horas`, `Hay texto`, `Negativo`, `Día fuera del mes`.
- Pegar trae el formato y puede borrar la validación de Excel; por eso el lector revalida todo. El lector **lee la plantilla por posición** (marca oculta en `AD1`) y no usa los valores de las fórmulas de FECHA, así que funciona aunque otro programa guarde el archivo sin recalcular.

**Formato libre** (cualquier libro sin la marca): fila de encabezados `FECHA, ENERGIA, 1..24` (puede haber filas de título encima) y una fila por día y tipo, en cualquier orden.

| Regla | Tipo |
|---|---|
| Archivo `.xlsx` (firma ZIP con `xl/workbook.xml`), ≤ 1 MB, ≤ 20 MB descomprimido; hoja «Matriz» o una sola hoja | error |
| Plantilla: año y mes válidos e iguales al mes elegido en la herramienta | error |
| Plantilla: sin datos en días que no existen en el mes (por ejemplo el 31 de noviembre) | error |
| Libre: encabezados exactos, fechas válidas y del mes, `ENERGIA` ∈ {`kWhR`, `kWhD`}, sin días duplicados por tipo, ≤ 70 filas con datos | error |
| Horas: sin celdas vacías, sin texto, sin negativos, sin valores > 1.000.000 kWh, sin números ambiguos escritos como texto | error |
| Faltan días, o el kWhR o el kWhD de un día (se liquidan como 0 y se listan). Una fila con las 24 horas vacías cuenta como día faltante | aviso |
| Faltan precios de bolsa para horas con Exc2 (se listan; resultado marcado «provisional») | aviso (1.3) |

**Decimales (D-021).** Una celda numérica de Excel no tiene ambigüedad: Excel guarda el número y la coma o el punto es solo cómo lo muestra según la configuración regional. Solo las celdas con **texto** (por ejemplo, pegadas desde un CSV o una web) se interpretan:

- `12`, `1,5`, `1.5`, `0,125`, `0.125` y `12,3456` se aceptan;
- con los dos separadores, el último es el decimal: `1.234,56` y `1,234.56` → 1234,56;
- varios separadores iguales en grupos de tres son miles: `1.234.567` → 1234567;
- **`1.234` o `1,234` se rechazan como ambiguos** (un solo separador seguido de exactamente tres cifras y parte entera de 1 a 3 cifras sin cero inicial): pueden ser miles o decimales. El mensaje pide convertir la celda a número.

Todos los errores se reportan juntos, con fila y celda (máximo 20 por tipo). En el formato libre se toleran fechas como fecha de Excel, número serial o texto (`AAAA-MM-DD`, `DD/MM/AAAA`, `DD-MM-AAAA`, `AAAA/MM/DD`), `kwhr`/`KWHD` sin importar mayúsculas y el encabezado `Energía`. En la plantilla, el mes se acepta con o sin tildes, como número o como «Setiembre».

---|---|
| Columnas exactas `FECHA, ENERGIA, 1..24`; `ENERGIA` ∈ {`kWhR`, `kWhD`} | error |
| Fechas válidas y dentro del mes elegido | error |
| Sin días duplicados por tipo de energía | error |
| Sin valores negativos ni celdas vacías | error |
| Archivo `.xlsx` (firma ZIP con `xl/workbook.xml`), ≤ 1 MB, ≤ 20 MB descomprimido, ≤ 70 filas con datos; hoja «Matriz» o una sola hoja | error |
| Valores no numéricos (texto, booleanos) o mayores a 1.000.000 kWh por hora | error |
| Faltan días del mes, o el kWhR o el kWhD de un día (se liquidan como 0 y se listan). Una fila con las 24 horas vacías cuenta como día faltante | aviso |

Tolerancias: fechas como fecha de Excel, número serial o texto (`AAAA-MM-DD`, `DD/MM/AAAA`, `DD-MM-AAAA`, `AAAA/MM/DD`); `kwhr`/`KWHD` sin importar mayúsculas; decimales con punto o coma; encabezados `Energía` o numéricos. Todos los errores se reportan juntos, con fila y celda (máximo 20 por tipo).

**Plantilla tipada** (`agpe_core.plantilla.generar_plantilla`): hoja «Matriz» con las fechas reales del mes y `kWhR`/`kWhD` ya escritos y bloqueados (hoja protegida sin contraseña); solo las 24 columnas de horas son editables, con validación de Excel «decimal entre 0 y 1.000.000» y formato `0.0000`; paneles inmovilizados; hoja «Instrucciones». Pegar puede saltarse la validación de Excel, por eso el lector revalida todo.
| Faltan precios de bolsa para horas con Exc2 (se listan; resultado marcado «provisional») | aviso |

---

## 4. Fases

Estados: `pendiente`, `en curso`, `hecho`.

### Fase 0 — Reconocimiento y roadmap · `hecho` (aprobada el 2026-12-17)

| # | Subfase | Estado |
|---|---|---|
| 0.1 | Revisar stack, routing, estilos, hosting y despliegue | hecho |
| 0.2 | Revisar la lógica de la app anterior (solo referencia) | hecho |
| 0.3 | Revisar el texto vigente de la regulación y fijar la interpretación del tope | hecho |
| 0.4 | Verificar métricas de XM con datos reales | hecho |
| 0.5 | Proponer arquitectura y escribir este roadmap | hecho |

### Fase 1 — Motor `agpe_core` con pruebas (sin UI) · `hecho`

| # | Subfase | Estado |
|---|---|---|
| 1.1 | Estructura `agpe/` con uv, tipos Pydantic (`Matriz`, `PreciosBolsa`, `TopeEscasez`, `Tarifa`, `Parametros`, `ResultadoLiquidacion`) y configuración (`modo`, `asignacion`, `tope`, bandera de `mcm`) | hecho |
| 1.2 | Lectura y validación de la matriz con mensajes claros (`agpe_core.lectura.leer_matriz`) | hecho |
| 1.3 | Cálculo: Exc1/Exc2 horario vectorizado, valoración con tope, VE, contribución, AP y total; modo `mcm` (`agpe_core.calculo.liquidar` y `desglose`) | hecho |
| 1.4 | Pruebas: Imp = 0, Exp = 0, Exp = Imp, corte a mitad de hora, días faltantes, precios sobre y bajo el tope, horas sin PTB, `mcm`, contribución y AP en 0 % y 20 %, porcentajes fuera de rango, invariantes con datos aleatorios y **un caso completo calculado a mano** ([caso-a-mano.md](caso-a-mano.md), `tests/test_caso_a_mano.py`) | hecho |
| 1.5 | Generación de la plantilla Excel tipada del mes (bytes en memoria) — se adelantó y se hizo junto con 1.2 | hecho |

### Fase 2 — Supabase: esquema, RLS, autenticación y consentimiento · `hecho`

| # | Subfase | Estado |
|---|---|---|
| 2.1 | Proyecto: se usa el de la web con el esquema `agpe` (D-002 revisada) | hecho |
| 2.2 | Migraciones: tablas, restricciones (≤ 100 kW, unicidades), trigger de `perfiles`, RLS y grants (`supabase/migrations/20261217165849_agpe_schema.sql`, aplicada) | hecho |
| 2.3 | Pruebas de RLS con pgTAP (cada usuario solo lo suyo; precios solo lectura; frontera inmutable; sin permisos sobre la web): `supabase/tests/agpe_rls.sql`, 34 pruebas. Se ejecutaron contra la base real en una transacción revertida, antes de aplicar la migración | hecho |
| 2.4 | Auth: esquema `agpe` expuesto en la Data API; dominio `andresbadillo.co` verificado en Resend y SMTP propio (`liquidacion@andresbadillo.co`, probado); código OTP de 6 dígitos, 15 min, plantillas propias; Google (app en estado Prueba) y Microsoft (`azure`, `common`, `xms_edov`) activos. Guía: [guia-auth.md](guia-auth.md) | hecho |
| 2.5 | Cliente Supabase de la herramienta (`storageKey` propio), login, callback y consentimiento con versión de política; política de datos publicada y, con ella, **publicar la app de Google** (exige página principal y política); **habilitar el registro público con CAPTCHA**, también en `/admin/login`. Hecho: cliente `agpe` (PKCE, `storageKey` `agpe-auth`), `/ingresar` (código de 6 dígitos, Google, Microsoft), `/auth/callback` (código OAuth y `token_hash`), `/consentimiento` (dos casillas, versión `2026-12-17-provisional`), `/politica-datos` provisional, guardián `AgpeRoute` y panel provisional; chunk propio de 21 kB. CAPTCHA Turnstile (`src/components/Turnstile`) en `/ingresar` y `/admin/login`, CSP con `challenges.cloudflare.com`, variable `VITE_TURNSTILE_SITE_KEY`. En paneles: widget de Turnstile, CAPTCHA activo en Supabase, `VITE_TURNSTILE_SITE_KEY` en Vercel y registro público abierto (2026-12-17). Migración `agpe_perfiles_usuarios_previos`: perfil para los usuarios creados antes del esquema (el admin no lo tenía y su consentimiento fallaba). Probado en local: código por correo con usuario existente y nuevo, Microsoft con cuenta personal (correo confirmado), consentimiento, panel y `/admin/login` con CAPTCHA. **Queda tras el merge:** publicar la app de Google (guía, bloque 14) | hecho |

### Fase 3 — Precios de XM bajo demanda (ventana de 12 meses) · `hecho`

| # | Subfase | Estado |
|---|---|---|
| 3.1 | Cliente REST de XM (`agpe_xm.cliente`): rangos de 31 días, reintentos en 5xx y red, validación (horas completas, días en rango y sin repetir, valores numéricos entre 0 y 50.000 COP/kWh) | hecho |
| 3.2 | Copia en Supabase (`agpe_xm.almacen`, PostgREST con la clave secreta): `upsert` con fuente y `cargado_en`; política (`agpe_xm.politica`): ventana, regla del día 8, vigencia de 6 h para copias preliminares o incompletas y purga del mes 13; servicio `obtener_precios` con respaldo en la copia si XM falla. Pruebas con respuestas grabadas de nov-2026 | hecho |
| 3.3 | Comando `uv run python -m agpe_xm` (`--seco` para probar sin escribir; lee `.env.local` o `.env`). Carga inicial corrida por Andrés el 2026-12-17: dic-2025 a dic-2026 (9.096 horas de bolsa, 379 días de escasez, 12 MC) y 446 agentes | hecho |
| 3.4 | Agentes (D-014): solo comercialización y distribución (446 de 726), sin códigos repetidos (queda el de inicio de operación más reciente); se refrescan si la copia tiene más de 7 días | hecho |

### Fase 4 — API FastAPI y plantilla · `hecho`

| # | Subfase | Estado |
|---|---|---|
| 4.1 | App FastAPI, validación del JWT con JWKS y acceso a Supabase con la clave de servicio. Hecho: paquete `agpe_api` (FastAPI, PyJWT con ES256 contra el JWKS del proyecto: `aud`, `iss`, `exp`, `sub` y `role = authenticated`), `BaseAgpe` (extiende `SupabaseREST`; toda consulta filtra por el `sub` del JWT), errores JSON en español, `Cache-Control: no-store`, sin `/docs`. Rutas `GET /salud` y `GET /sesion`. Servidor local `python -m agpe_api` (puerto 8077). 30 pruebas nuevas | hecho |
| 4.2 | `GET /plantilla` y `POST /liquidar` (persistencia de totales, sin guardar la matriz). Hecho: `GET /plantilla?periodo=AAAA-MM` (Excel del mes) y `POST /liquidar` (multipart: archivo, periodo, CU, Cvm, % contribución y % AP). Valida el mes (de enero de 2022 al mes en curso, hora de Colombia) y la tarifa; exige frontera (409); errores de lectura con su lista (422); precios de la copia o de XM (503 si no hay, aviso si se usó la copia porque XM no respondió); guarda solo totales con `BaseAgpe.guardar_liquidacion` y responde resultado, desglose y origen de precios. Migración `20261217204638`: columna `precios_cargados_en` en `liquidaciones`; pgTAP ajustado (34 pruebas en verde). Probado con precios reales de noviembre e inserción real en transacción revertida. 24 pruebas nuevas | hecho |
| 4.3 | Límites: tamaño de archivo, tipo, filas, liquidaciones por hora y usuario. Hecho: los POST con cuerpo por trozos sin `Content-Length` se rechazan (411; arreglado tras el merge: un POST sin `Content-Length` ni `Transfer-Encoding` cuenta como vacío, porque así llega a Vercel «Enviármelo por correo», que fallaba en producción) y los de más de 1 MB + 64 KB se cortan antes de leer el cuerpo (413); el archivo se lee con tope de 1 MB (413). Tipo, filas y archivos comprimidos maliciosos ya los valida `leer_matriz` (firma .xlsx, 70 filas de datos, 300 entradas y 20 MB descomprimidos). Máximo 10 liquidaciones guardadas por usuario en una hora móvil, contadas en `agpe.liquidaciones` (sirve igual en serverless): 429 con `Retry-After` y mensaje en minutos, sin consultar XM. 8 pruebas nuevas | hecho |
| 4.4 | Despliegue en preview de Vercel: tamaño del paquete y arranque en frío (decide Vercel vs. Cloud Run). Preparado: `api/agpe.py` (agrega `agpe/src` al path y expone la `app`), `requirements.txt` en la raíz exportado de `agpe/uv.lock` (sin dependencias de desarrollo; una prueba avisa si se desincroniza), `.python-version` 3.12 y, en `vercel.ts`, el rewrite `/api/agpe/(.*)` antes del de la SPA más `maxDuration` 60 s y exclusión de lo que no es de la API. Sin `pyproject.toml` en la raíz, para que Vercel no cambie el framework de la web. Probado en un entorno limpio solo con `requirements.txt` (`/salud` 200; dependencias ≈128 MB, bajo el límite de 500 MB). Medido en el preview (2026-12-17): función de 81,9 MB (Python 3.12, IAD1, ≤ 60 s); arranque en frío ≈ 4,8 s (instala dependencias en ≈ 0,7–1,1 s) y ≈ 150–250 ms en caliente; rewrite, 404, 413 de 2 MB, `no-store` y CSP correctos; la web (`/`, `/blog`, `/liquidacionagpe`) y `/api/contact` sin cambios; con `AGPE_SUPABASE_SECRET_KEY` en Preview y Production, `/sesion` y `/plantilla` piden sesión y un token falso se rechaza tras consultar el JWKS. **Decisión: se queda en Vercel** (no hace falta Cloud Run). Sesión real verificada en localhost con el proxy de Vite (`/sesion` 200 sin frontera, `/plantilla` 200 con el .xlsx, mes futuro 422, `/liquidar` 409 `sin_frontera`). No se prueba en los previews: en los previews el CAPTCHA falla con el error 110200 porque `*.vercel.app` no está en los dominios de Turnstile, y no se agrega porque cada preview tiene otro dominio | hecho |

### Fase 5 — Front: flujo completo · `hecha`

| # | Subfase | Estado |
|---|---|---|
| 5.1 | Ruta lazy, guardián `AgpeRoute` y estructura de `src/features/liquidacionagpe/`. Hecho: ruta, guardián y estructura venían de la 2.5; se agrega `lib/api.ts` (cliente de `/api/agpe`: JWT de la sesión en cada llamada, `no-store`, errores de la API o de Vercel como `ErrorApiAgpe` con mensaje en español y `Retry-After`; `leerSesionApi`, `descargarPlantilla`, `liquidarMes`, `guardarArchivo`) y el proxy de Vite. Turnstile: los errores de configuración (110xxx y 400xxx, p. ej. dominio no autorizado) ya no se reintentan en bucle y muestran un mensaje claro en el ingreso de la herramienta y del admin. Prettier aplicado a los archivos de la herramienta. 23 pruebas nuevas | hecho |
| 5.2 | Landing con ejemplo de resultado. Hecho: `/liquidacionagpe` es pública e indexable (antes redirigía al panel): para quién es, cómo funciona, botón «Liquidar mi energía» («Ir a mi panel» con sesión) y una tarjeta con el ejemplo de una casa de 5 kW en noviembre de 2026, calculado con el motor y los precios reales (`lib/ejemplo.ts`), con el aviso «Cálculo de referencia». Componente `TablaDesglose` (lo reutiliza el resultado en 5.6) y `lib/formato.ts` (kWh y pesos en formato colombiano). Las rutas desconocidas vuelven a la landing. Probado en tema oscuro y claro, escritorio y móvil (375 px). 7 pruebas nuevas | hecho |
| 5.3 | Registro de frontera con filtros (≤ 100 kW, precio pactado) y enlace de contacto para otra frontera. Hecho: `/liquidacionagpe/registro`. Primero pregunta si vende a precio pactado: con «sí» explica que la herramienta no aplica y ofrece el contacto; con «no» muestra el formulario: capacidad (hasta 100 kW, acepta coma decimal, máximo tres decimales), Cuenta/NIU, «¿Quién factura tu energía?» (campo con búsqueda por nombre y sugerencias de los 171 comercializadores de XM en operación; los inactivos no aparecen; hay que elegir un nombre de la lista, sin importar mayúsculas ni tildes) (D-028, D-029, D-030). Antes de enviar hay que confirmar que se revisaron los datos, porque la frontera no se edita. El navegador inserta con RLS (`lib/frontera.ts`); los errores de unicidad se distinguen («ya tienes una Cuenta/NIU» y «esa Cuenta/NIU ya está registrada con esa empresa»). `mercado` queda vacío. `AgpeRoute` agrega el tercer paso (sesión → consentimiento → frontera): sin frontera, el panel lleva al registro, y con frontera el registro lleva al panel. Enlace a `/contact` para otra frontera. Probado en localhost con sesión real: filtros, listas, errores por campo y redirección; no se registró una frontera de prueba porque no se puede borrar. 10 pruebas nuevas | hecho |
| 5.4 | Panel e historial. Hecho: «Tu panel» con el correo, «Cerrar sesión» y el botón «Nueva liquidación» (`/nueva`, página de espera hasta 5.5). Historial con RLS (`lib/panel.ts`, hasta 36, del más reciente al más antiguo): mes, exportación, VE en palabras («Saldo a favor» o «A pagar», D-026), marca «Provisional» o «Preliminar» y fecha en hora de Colombia; en móvil la tabla se desplaza de lado. Si no hay liquidaciones, lo dice; si falla, «Reintentar». Tarjeta «Tu frontera» con los datos registrados, el nombre del OR según XM y el enlace de contacto para otra frontera. Componentes `TarjetaFrontera` y `TablaHistorial`; `resumenVe`, `formatoKw` y `formatoFecha`. El enlace de cada fila al resultado llega en 5.6. 5 pruebas nuevas | hecho |
| 5.5 | Nueva liquidación. Hecho: tres pasos en `/nueva`. 1) Mes (del mes en curso a enero de 2022, por defecto el anterior, en hora de Colombia) y «Descargar plantilla». 2) «Elegir archivo»: el endpoint nuevo `POST /api/agpe/revisar` detecta el mes del archivo (celdas de la plantilla o, en formato libre, el mes con más fechas; `agpe_core.mes_del_archivo`), lo valida sin consultar XM ni guardar nada y devuelve la energía importada y entregada y los avisos; los problemas del archivo se listan con sus celdas. 3) CU y Cvm,i,j de ese mes, cada uno con qué es y dónde está en la factura; aceptan coma o punto y «1.050,23», piden escribir sin miles si es ambiguo («1.050») y exigen Cvm < CU. «Liquidar» manda contribución y AP en 0 (D-026) y muestra el desglose hasta el VE con «Ir al panel» y «Liquidar otro mes» (la página propia del resultado llega en 5.6). Componente `Campo` compartido con el registro. Panel reorganizado: la tarjeta de la Cuenta/NIU a la derecha de «Tu panel» (en móvil, entre el saludo y «Nueva liquidación») y el historial a todo el ancho: mes corto (MM-AAAA, con el nombre completo al pasar el ratón), importación, exportación, Exc1, Exc2, VE y fecha del cálculo, con los encabezados alineados a sus cifras. 14 pruebas web y 9 de Python nuevas Después: el archivo también se puede arrastrar y soltar sobre el paso 2 (zona punteada que se resalta; solo un .xlsx, con el mismo camino de revisión que el botón; 2 pruebas) El mes se elige con un selector propio (`SelectorMes`, misma lista que el buscador de empresas, combobox accesible con teclado) en lugar del `select` nativo; ofrece los últimos 12 meses (el en curso y los 11 anteriores) con 6 a la vista; un archivo más antiguo, desde enero de 2022, se puede subir igual | hecho |
| 5.6 | Resultado. Hecho: página `/resultado/:id` que lee la liquidación con RLS (otro usuario o un id inválido ven «No encontramos esa liquidación en tu cuenta») y rehace el desglose en el orden del art. 26 hasta el VE (`lib/resultado.ts`; una prueba lo compara con la salida de `agpe_core.desglose` del ejemplo de la landing). Marca «Provisional» o «Preliminar» con su explicación, avisos guardados (días faltantes, tope sin dato), tarjeta «Datos usados» (CU, Cvm,i,j, fecha de consulta de los precios de XM, fecha del cálculo y versión del motor) y «Nueva liquidación». Al liquidar se llega a esta página; en el historial, el mes es el enlace. Componente `Avisos` compartido. Meses liquidados varias veces (D-034): el historial muestra solo la última de cada mes, ordenado del mes más reciente al más antiguo, con la más reciente de cada mes, sin contador; el resultado de una anterior avisa «Hay una liquidación más reciente de este mes» con enlace. 6 pruebas nuevas | hecho |

### Fase 6 — PDF, correo y Bre-B · `hecha`

| # | Subfase | Estado |
|---|---|---|
| 6.1 | PDF. Hecho: `agpe_api.pdf` arma una hoja A4 con fpdf2 desde la fila guardada (sin la matriz horaria): logo «<AB/>» con enlace al inicio de la web, marca «Provisional» o «Preliminar», «Cuenta/NIU y datos usados» (Cuenta/NIU, empresa, capacidad, CU, Cvm,i,j, fecha de los precios de XM, fecha del cálculo y versión del motor; sin el correo), desglose de `agpe_core.desglose` hasta el VE (D-026), avisos, «Cómo se calcula» (art. 26 de la 174 modificado por el art. 29 de la 101 072; anexo 4 y tope de la 101 097, o MCm según el modo) y aviso legal. Tipografía del sitio: Inter 400/600 y JetBrains Mono 600 como TTF estáticas recortadas (`agpe_api/fuentes/`, OFL, ~136 KB). `GET /api/agpe/liquidaciones/{id}/pdf` filtra por el usuario del JWT (de otro usuario: 404). Botón «Descargar PDF» en el resultado. Dependencia nueva: `fpdf2` (con `pillow` y `fonttools`). 16 pruebas nuevas en Python | hecho |
| 6.2 | Correo. Hecho: `agpe_api.correo` envía el PDF adjunto por la API HTTP de Resend (misma `RESEND_API_KEY`, remitente `liquidacion@andresbadillo.co`, `AGPE_RESEND_REPLY_TO` opcional) al correo del JWT, con asunto «Tu liquidación AGPE de {mes}», el VE, la marca provisional o preliminar y el enlace al resultado. Se envía al liquidar (con `Idempotency-Key` por liquidación) y con «Enviármelo por correo» en el resultado (`POST /liquidaciones/{id}/enviar`). Si el correo falla, la liquidación se guarda igual y el resultado lo dice. Límites (cuota gratis de 100/día compartida con los códigos de acceso): 10 correos por usuario y 80 en total en 24 horas, contados en `agpe.envios_correo` (migración `20261218141848`; sin dirección ni contenido; RLS sin políticas: solo la API). La API local lee las variables de correo del `.env` y enlaza a `localhost:5173`. En el resultado, «Nueva liquidación» y «Volver al panel» son botones enmarcados en el color del texto (`.botonNeutro`). Probado con un envío real a la cuenta de Andrés. 14 pruebas nuevas en Python y 4 en la web | hecho |
| 6.3 | Bre-B. Hecho: tarjeta «¿Te sirvió? Invítame un café☕» debajo del resultado (`TintoBreb`), con texto de aporte voluntario, la llave `@raul064` (`lib/breb.ts`) con un botón de ícono para copiarla («Llave copiada») y el QR de Bancolombia en `public/liquidacionagpe/breb-qr.png` (recortado de la imagen de la app a 578 × 578 px y 38 KB, en escala de grises; se verificó que se lee igual que el original y que lleva la llave), a 200 px sobre fondo blanco (también en el tema oscuro); la tarjeta va centrada y, en el celular, el QR queda centrado debajo del texto; si falta el QR se oculta la imagen. 2 pruebas nuevas Sin modal (decisión de UX: pedir después de entregar el valor, sin bloquear el resultado): 1) al llegar desde «Liquidar», el resultado abre con «Tu liquidación de {mes} está lista» y el aviso del correo; 2) la tarjeta sale siempre completa (se probó un «Ahora no» que la reducía a una línea y se quitó a pedido de Andrés); 3) el correo con el PDF trae una línea con la llave Bre-B | hecho |

### Fase 7 — Metodología, política de datos, avisos y pruebas de punta a punta · `hecha`

| # | Subfase | Estado |
|---|---|---|
| 7.1 | Metodología. Hecho: página pública `/metodologia` (`MetodologiaPage`) con índice y ocho secciones: qué calcula (hasta el VE), datos que usa (archivo, factura, XM), la fórmula del art. 26 con las mismas etiquetas del desglose, la asignación cronológica de Exc2 (`hx`, con ejemplo; la prorrata solo para comparar), el tope por precio de escasez de D-007 (con el caso de nov-2026 y la lectura alternativa `ponderado_siempre`), preliminar y provisional, normas (174/2021, 101 072/2025, 101 087/2025, 101 097/2026, XM) y lo que no hace. Fórmulas en mono con scroll horizontal en el celular. Enlaces: «Cómo se calcula» junto al botón de la landing, «Ver la metodología» en el ejemplo y «Cómo se calcula» en el aviso del resultado. 4 pruebas | hecho |
| 7.2 | Política de datos. Hecho: la política provisional («pendiente de revisión legal») se revisó contra lo que hace la herramienta hoy y pasa a la versión `2026-12-18-provisional` (cada usuario vuelve a autorizar al ingresar). Cambios: liquidaciones con CU, Cvm y fechas (sin contribución ni AP, D-026) y las anteriores conservadas (D-034); registro de envíos de correo (el PDF no se guarda); límites de liquidaciones y correos como finalidad de seguridad; Cloudflare (Turnstile) y estadísticas de Vercel entre los encargados; a XM no se le envían datos; nueva sección de almacenamiento en el navegador (sesión y ruta de regreso, sin cookies de rastreo); nueva sección de aportes voluntarios por Bre-B (sin datos de pago); enlace a la metodología. 4 pruebas. **Rehecha en D-036** (2026-12-21) | hecho |
| 7.3 | Pruebas de punta a punta. Hecho: Playwright (Chromium) con `npm run e2e`, fuera de `verify` y del CI. Corren contra el Supabase local en Docker (sin Studio ni servicios que no se usan; `playwright.config.ts` se niega si la URL no es local), con su propia API (8078, sin `RESEND_API_KEY`: no sale ningún correo) y un build de producción servido en el 5174, sin chocar con `npm run dev`. Antes de correr borra los usuarios de prueba, vacía el buzón y carga los precios grabados de nov-2026 (`e2e/liquidacionagpe/semilla.py`), así que no se consulta XM y el resultado es fijo. 2 pruebas: un usuario nuevo de punta a punta (código leído del buzón local, autorización, registro de la Cuenta/NIU, selector de mes y plantilla, archivo, CU y Cvm, resultado con desglose y VE = $ 53.810 comprobado a mano, PDF, reenvío sin correo configurado, historial) y los enlaces de metodología y política. En `supabase/config.toml` (solo local): registro abierto y plantilla de correo con el código. Lista manual para Google y Microsoft en `checklist-e2e.md` | hecho |

### Fase 8 — Revisión final · `hecha`

| # | Subfase | Estado |
|---|---|---|
| 8.1 | Accesibilidad (WCAG 2.1 AA) y móvil. Hecho: revisión con axe-core (dependencia de desarrollo) dentro de `npm run e2e` (`e2e/liquidacionagpe/accesibilidad.ts`): las 11 pantallas del recorrido, del `<main>`, en tema oscuro, claro y en 375 px, más que ninguna se desborde de lado en el celular. Corregido: texto y borde de `.botonSecundario` en `--accent-text` (el naranja de marca daba 3,3:1 en el tema claro); el enlace del mes del historial ya no cambia a `--accent` al pasar el ratón (3,6:1) y su nombre accesible empieza por el texto visible («11-2026: ver la liquidación de…», WCAG 2.5.3); en el tema claro los campos llevan un borde de `--muted` (el blanco sobre el gris daba 1,1:1, WCAG 1.4.11); la tabla del historial y las fórmulas de la metodología se pueden enfocar y desplazar con el teclado; el buscador de empresas anuncia cuántas coinciden (WCAG 4.1.3); al pasar de una página de la herramienta a otra el foco va al `<h1>` (`FocoAlNavegar`, también cuando el título cambia tras la carga); el botón del archivo se ve inactivo mientras se revisa o liquida. Ya estaban bien: `lang="es"`, títulos por página, etiquetas y errores enlazados con `aria-describedby`, `autocomplete` de correo, nombre y código, combobox con teclado, `prefers-reduced-motion` y el foco visible global. **Fuera de la herramienta (sitio, sin tocar; pendientes en la sección 5):** el logo del encabezado tiene un nombre accesible («Ir al inicio») que no incluye su texto visible; `a:hover` global usa `--accent` (3,3:1 en el tema claro); los campos del formulario de contacto no tienen borde en el tema claro. 3 pruebas nuevas | hecho |
| 8.2 | Rendimiento (tamaño del chunk, arranque en frío). Hecho, medido en local: el chunk de la herramienta era solo código propio, 79 kB (24,8 kB gzip), sin librerías (Supabase y React vienen en el bundle del sitio). Ahora cada página va en su propio chunk (`React.lazy` en `LiquidacionAgpe.tsx`, con un `Suspense` que deja el espacio de la página) salvo la landing: el chunk de entrada baja a 17,5 kB (6,7 kB gzip) y cada página pesa de 0,8 a 3,8 kB gzip. API: importarla tardaba ≈ 4,5 s en local y fpdf2 (con pillow y fonttools) era ≈ 1,8 s; ahora se importa solo al generar un PDF (`_clase_documento` en `agpe_api.pdf`), y el arranque baja a ≈ 2,5 s (lo que queda: FastAPI ≈ 1,2 s y el motor con pandas y openpyxl ≈ 1,1 s, que usan la plantilla, la revisión y la liquidación). Además, el panel y `/nueva` despiertan la API con `GET /salud` al abrirse (`precalentarApi`, como mucho cada 5 min, sin sesión ni espera), así el arranque en frío pasa mientras la persona lee y no al descargar la plantilla o subir el archivo. Medido en el preview del commit `5877c64` (2026-12-18, IAD1, desde el navegador con la sesión de Vercel porque el preview está protegido): primera petición a `/salud` tras el despliegue ≈ 4,0 s (antes ≈ 4,8 s; una sola muestra, incluye la red) y 150–220 ms en caliente; la landing solo baja el chunk de entrada (7,3 kB transferidos) y la metodología el suyo (3,9 kB). Fuera de la herramienta (sin tocar): el bundle principal del sitio pesa 558 kB (166 kB gzip), con supabase-js completo (auth, storage, realtime, postgrest). 3 pruebas nuevas | hecho |
| 8.3 | Seguridad: RLS, validación de archivos, límites de tamaño y de peticiones, CSP, secretos. Hecho: revisión de la rama contra `master` sin vulnerabilidades. JWT con algoritmos fijos (ES256/RS256), `aud`, `iss`, `exp`, `sub` y `role`; toda consulta con la clave secreta filtra por el usuario del JWT (PDF y reenvío de otro: 404); URLs de PostgREST con `urlencode` y solo valores del servidor; RLS con permisos por columna, frontera y liquidaciones inmutables desde el navegador, `envios_correo` sin permisos y `crear_perfil` con `search_path` vacío; HTML del correo escapado y destinatario del JWT; .xlsx con firma, tamaños y `defusedxml` (sin XXE); `volver` limitado a `/liquidacionagpe/`; sin `dangerouslySetInnerHTML`; CSP sin `unsafe-eval` ni comodines; sin secretos en los commits; `npm audit` y `pip-audit` sin vulnerabilidades. Corregido: la API exige el consentimiento vigente en `/revisar` y `/liquidar` (403 `sin_consentimiento`; antes solo lo pedía el front), con la versión de la política en `agpe_api.datos.POLITICA_VERSION` y una prueba que la compara con la del front. D-035: la Cuenta/NIU se puede repetir (migración `20261218210926`, aplicada en local y en el proyecto real; pgTAP: 54 → 53 pruebas, todas en verde). Además: `FocoAlNavegar` (8.1) ya no le quita el foco a un control que la persona está usando (cerraba el selector de mes en la prueba de punta a punta de vez en cuando). Migración aplicada también en el proyecto real (2026-12-18). 8 pruebas de Python nuevas | hecho |
| 8.4 | Roadmap al día y rama lista para merge. Hecho: encabezado y [Pendientes](#pendientes); rutas (2.1) y modelo de datos (2.6) al día con D-026, D-035, `envios_correo` y las columnas reales de `liquidaciones`. Rama sin cambios por commitear, al día con su remoto y sin commits nuevos en `master` (el merge no tiene conflictos). Verificación completa en verde: `npm run verify` (generados, tipos, lint, vitest, build con sitemap y `npm audit`), ruff, pytest, `uv lock --check`, pgTAP y `npm run e2e` | hecho |

---

## 5. Cambios fuera de `/liquidacionagpe` que necesitan aprobación

| Archivo o servicio | Cambio | Cuándo |
|---|---|---|
| `src/router.tsx` | Una ruta lazy `/liquidacionagpe/*` | hecho (2.5) |
| `vercel.ts` (CSP) | `https://challenges.cloudflare.com` en `script-src` y `frame-src` para Turnstile (aprobado por Andrés) | hecho (2.5) |
| `src/components/Turnstile/`, `src/pages/Admin/AdminLoginPage.tsx` | Widget de CAPTCHA compartido; el login del admin envía el token, porque Supabase lo exige en todo el proyecto (aprobado por Andrés) | hecho (2.5) |
| `vercel.ts` | Rewrite `/api/agpe/(.*)` antes del fallback SPA y configuración de la función Python (la CSP ya permite el Supabase de la web) (aprobado por Andrés) | hecho (4.4) |
| `requirements.txt` y `.python-version` en la raíz; `api/agpe.py` | Dependencias y punto de entrada de la función Python (sin `pyproject.toml` en la raíz) | hecho (4.4) |
| `vite.config.ts` | Proxy de desarrollo `/api/agpe` → `127.0.0.1:8077` (o `AGPE_API_PUERTO`); no afecta el build ni producción (aprobado por Andrés) | hecho (inicio de la Fase 5) |
| `.github/workflows/` | `agpe-python.yml`: en cada push o PR que toque `agpe/`, `api/agpe.py`, `requirements.txt` o `.python-version`, corre `uv sync --locked`, ruff (lint y formato) y pytest, sin red ni secretos. Ya no hay cron de XM (D-023) | hecho (cierre de la Fase 4) |
| `.env.example` | Variables nuevas (ver abajo) | cada fase |
| `scripts/generate-sitemap.mjs`, navegación | Hecho el 2026-12-21 (aprobado por Andrés): `/liquidacionagpe` y `/liquidacionagpe/metodologia` en el sitemap, y «Liquidación AGPE» en el header como botón aparte, junto al interruptor de tema (al final del menú móvil), para distinguir la herramienta de las secciones del sitio. Entre 768 y 960px el menú va más compacto. `index.html` ya no trae `canonical` ni `og:url`: declaraba todas las páginas copias de la portada hasta que corría el JavaScript; los pone `Seo` | hecho |
| `scripts/generate-share-pages.mjs`, `Seo` | Hecho el 2026-12-21 (aprobado por Andrés): al compartir `/liquidacionagpe` y `/liquidacionagpe/metodologia` salen su título, su descripción y su imagen. WhatsApp y LinkedIn no ejecutan JavaScript, así que el build escribe un `index.html` propio para cada una. Los textos están en `lib/compartir.json` (los usa también `Seo`) y la imagen, `public/liquidacionagpe/og-image.png`, sale de `scripts/generate-agpe-og.mjs` (`npm run images`). Si se añade otra página pública, va en `compartir.json` | hecho |
| Supabase (proyecto de la web) | Esquema `agpe` (hecho, 2.2), esquema expuesto en la Data API (2.4), registro público con CAPTCHA (2.5), `supabase/config.toml` y README (hecho) | 2.2–2.5 |
| Google Cloud / Microsoft Entra | Cliente OAuth y registro de app (gratuitos) | 2.4 |
| Resend | Verificar dominio y SMTP de Auth | 2.4 |
| Vercel y GitHub | Variables de entorno y *secrets* | 2–4 |
| `src/components/Header/` | Accesibilidad (8.1): el nombre accesible del logo `<AB/>` («Ir al inicio») no incluye su texto visible (WCAG 2.5.3); que empiece por él o quitar el `aria-label` | hecho el 2026-12-21 |
| `src/styles/globals.scss` | Accesibilidad (8.1): `a:hover` usa `--accent`, que en el tema claro da 3,3:1 sobre el fondo (WCAG 1.4.3); usar `--accent-text` | hecho el 2026-12-21 |
| `src/pages/Legal/PrivacyPolicyPage.tsx` | Sin teléfono del responsable (pedido por Andrés, D-036) | hecho el 2026-12-21 |
| Supabase: extensión `pg_cron` | Limpieza diaria de cuentas y pruebas de autorización (aprobado por Andrés, D-036) | hecho el 2026-12-21 |
| `src/styles/formControls.module.scss` (contacto, login del admin) | Accesibilidad (8.1): en el tema claro los campos blancos no tienen borde y se confunden con el fondo (1,1:1, WCAG 1.4.11); el mismo borde de `--muted` que ya usa la herramienta | hecho el 2026-12-21 |

Variables previstas (nombres, sin valores):

```
# Front (públicas): reutiliza VITE_SUPABASE_URL y VITE_SUPABASE_PUBLISHABLE_KEY de la web
# API (solo servidor). Apuntan al mismo proyecto; nombres propios por si un día se separa.
AGPE_SUPABASE_URL=
AGPE_SUPABASE_SECRET_KEY=
AGPE_RESEND_FROM=          # opcional; por defecto «Liquidación AGPE <liquidacion@andresbadillo.co>»
AGPE_RESEND_REPLY_TO=      # opcional; a dónde llegan las respuestas
AGPE_SITIO_URL=            # opcional; por defecto https://andresbadillo.co
RESEND_API_KEY=            # ya existe
AGPE_MODO=transicion_bolsa # transicion_bolsa | mcm
AGPE_HABILITAR_MCM=false
```

---

## 6. Registro de decisiones

| ID | Fecha | Decisión | Estado |
|---|---|---|---|
| D-001 | 2026-12-17 | El front vive en el SPA actual, en un chunk lazy bajo `/liquidacionagpe/*`, con tokens y componentes existentes. | aprobada |
| D-002 | 2026-12-17 | ~~Proyecto de Supabase separado~~ → **proyecto de la web con esquema `agpe`** (límite de 2 proyectos gratuitos). Registro público con CAPTCHA en 2.5; el admin sigue protegido por `app_metadata.role`. | aprobada (revisada) |
| D-003 | 2026-12-17 | API FastAPI como Vercel Python Function en el mismo proyecto (`/api/agpe/*`), en el **plan Hobby**. Alternativa: Cloud Run. Validada en 4.4: se queda en Vercel. | aprobada |
| D-004 | 2026-12-17 | Resend para el PDF y como SMTP de Supabase Auth; PDF con fpdf2. Se verifica el dominio `andresbadillo.co`. Resend no puede enviar desde una dirección de Gmail, así que el remitente será una dirección del dominio (propuesta: `liquidacion@andresbadillo.co`) con *responder a* el correo personal de Andrés. El reenvío de `contacto@andresbadillo.co` a su bandeja (Cloudflare Email Routing o ImprovMX, gratis) se decide en 2.4. | aprobada, detalle en 2.4 |
| D-005 | 2026-12-17 | ~~Job de XM en GitHub Actions~~ → reemplazado por D-023. API REST de XM directa; `pydataxm` solo para consultar el catálogo (falla en Python 3.14). | aprobada (revisada) |
| D-006 | 2026-12-17 | Asignación de Exc2 cronológica por defecto (Anexo 4, `hx`/EEHA); `prorrata` como alternativa configurable. | aprobada |
| D-007 | 2026-12-17 | Tope: solo si `PB_h > PEa_d`; entonces `min(PB_h, PTB_h)`, o `min(PB_h, PEp_d)` si no hay PTB. Opción `ponderado_siempre`. | **confirmada por Andrés** |
| D-008 | 2026-12-17 | `precios_escasez` diaria (XM los publica por día y pueden cambiar dentro del mes). | aprobada |
| D-009 | 2026-12-17 | Motor en kWh y COP/kWh. XM entrega COP/kWh en todas las métricas usadas; el cargador valida la unidad del catálogo y convierte si llega en COP/MWh. | aprobada |
| D-010 | 2026-12-17 | `liquidaciones` solo las escribe la API (clave de servicio); el usuario solo lee. Así el resultado guardado siempre sale del motor. | aprobada |
| D-011 | 2026-12-17 | Correo con código OTP de 6 dígitos y enlace mágico en el mismo mensaje. | aprobada |
| D-012 | 2026-12-17 | La herramienta va solo en español. | aprobada |
| D-013 | 2026-12-17 | Modo por defecto `transicion_bolsa`; `mcm` existe tras una bandera desactivada. | aprobada |
| D-014 | 2026-12-17 | Comercializadores y OR salen de la lista oficial de agentes de XM (`ListadoAgentes`: `COMERCIALIZACIÓN` y `DISTRIBUCIÓN`, en operación). | aprobada |
| D-015 | 2026-12-17 | Liquidar dos veces el mismo mes guarda historial; el panel muestra la última por mes. | aprobada |
| D-016 | 2026-12-17 | El NIU es único por (`operador_red`, `niu`), además de una frontera por cuenta. | revisada por D-029 y D-035 |
| D-017 | 2026-12-17 | El precio de bolsa del mes anterior en versión TXF (definitiva) sale entre el 5 y el 7 de cada mes. Hasta el día 8 la API vuelve a traer de XM el mes anterior (D-023), y una liquidación del mes *m* hecha antes del día 8 del mes *m+1* se marca **«preliminar»** (precios aún no definitivos). La API de XM no informa la versión, así que se deduce por la fecha de carga. | aprobada |
| D-018 | 2026-12-17 | Los commits y el push los hace Andrés; el agente entrega comandos y mensaje. El localhost queda abierto para revisar. | aprobada |
| D-019 | 2026-12-17 | Python 3.12 como versión fijada (`agpe/.python-version`), compatible con el runtime de Vercel. Tipos con Pydantic v2; matrices y precios como arreglos numpy de forma (días, 24). | aprobada (1.1) |
| D-020 | 2026-12-17 | Plantilla Excel general (versión 2): marca personal sin foto, año y mes editables, primero todo el mes de importada y luego todo el de entregada, rangos de pegado desbloqueados y el resto protegido, columna REVISIÓN. El lector reconoce la plantilla por una marca oculta y la lee por posición; también acepta un formato libre con encabezados. Se adelantó la subfase 1.5 y se hizo con 1.2. `defusedxml` para leer el XML de forma segura. | aprobada |
| D-021 | 2026-12-17 | Decimales: las celdas numéricas no son ambiguas; en celdas de texto se aceptan formas inequívocas y se rechazan `1.234` / `1,234` (ver §3.5). | aprobada |
| D-022 | 2026-12-17 | Cálculo (1.3): `liquidar(matriz, precios_bolsa, tope_escasez, tarifa, params, modo, *, mcm, config, fecha_precios)`. Horas con Exc2 sin precio de bolsa se valoran en $0, se listan y el resultado queda «provisional» (propuesta de P-7). Si falta el precio de escasez que decide el tope, se usa el precio sin tope con aviso `tope_sin_dato`. `hora_corte` = inicio de la primera hora con Exc2. «Preliminar» se decide con `fecha_precios` (fecha de carga de los precios) frente al día 8 del mes siguiente. Sin redondeos intermedios; `desglose()` redondea (kWh a 4, COP a 2). `modo=mcm` lanza `ModoNoDisponible` si la bandera está apagada. | aprobada (1.3) |
| D-023 | 2026-12-17 | Precios de XM sin job programado: carga inicial de 12 meses y luego bajo demanda desde la API (regla del día 8 para el mes anterior). Ventana móvil de 12 meses cerrados más el mes en curso; **el mes 13 se borra**, aunque tenga liquidaciones (decisión de Andrés). Fuera de la ventana se consulta a XM sin guardar. Cada liquidación guarda `precios_cargados_en`. | aprobada |
| D-024 | 2026-12-17 | Microsoft: app multiinquilino en el directorio personal de Andrés, sin editor verificado. Las cuentas personales entran; muchas cuentas de empresa quedarán bloqueadas hasta verificar el editor (programa de socios de Microsoft), que queda como mejora futura. El secreto vence el 2028-12-16 (renovar en nov-2028). Google queda en estado Prueba hasta 2.5. | aprobada |
| D-025 | 2026-12-17 | Si falta `PrecEscaAct`, el tope usa `max(PrecEsca, PrecEscaMarg, PrecEscaInf)`. XM no lo publicó de mar-2025 a abr-2026 (mes en que empezó a publicar `PrecEscaInf`), pero sí antes y después: de ene-2024 a feb-2025 es igual a `max(PrecEsca, PrecEscaMarg)` (Res. 140 de 2017) y de may a nov-2026 a `max` de los tres (Res. 101 097), todos los días. En el vacío, el inferior queda siempre al menos 494 COP/kWh por debajo, así que las dos definiciones dan lo mismo. Efecto en la ventana: 1 hora en mar-2026 y 5 en abr-2026. Se guardan los datos crudos; la derivación ocurre al liquidar. | **aprobada por Andrés** |
| D-026 | 2026-12-18 | La herramienta llega hasta el VE: no calcula contribución ni alumbrado público. El resultado cierra con el VE («Saldo a favor» si es positivo, «A pagar» si es negativo). El motor sigue devolviendo esos renglones y el total; el front no los muestra y en 5.5 el formulario deja de pedir los porcentajes (la API los toma como 0). | aprobada |
| D-027 | 2026-12-18 | El CU y el Cvm,i,j se escriben después de cargar el archivo, cuando ya se sabe qué mes se liquida. Cada campo explica qué es y dónde está en la factura. | aprobada, detalle en 5.5 |
| D-028 | 2026-12-18 | En todo lo que ve el usuario la frontera se llama «Cuenta/NIU» (registro, panel, errores, mensaje 409 de la API y política de datos); el usuario que ingresa es «usuario», no «cuenta», para no confundirlos. En el código y la base sigue siendo `frontera`/`fronteras`. La política cambió solo de nombre, no de contenido, así que no sube de versión. | aprobada |
| D-029 | 2026-12-18 | El registro pide solo «¿Quién factura tu energía?» (el comercializador) y ya no pregunta el operador de red ni de quién son los activos de conexión. El motor no usa D, el nivel de tensión, la propiedad de los activos ni el OR: el usuario escribe el CU ya calculado. Migración `20261218125502`: `operador_red` y `propiedad_activo` pasan a opcionales y la Cuenta/NIU es única por (comercializador, NIU) en vez de (OR, NIU). Se aplicó sin fronteras registradas; pgTAP (35 pruebas) pasó contra la base real en una transacción revertida antes de aplicarla. | aprobada |
| D-030 | 2026-12-18 | El registro tampoco pide el nivel de tensión: no entra en el cálculo. Migración `20261218125918`: `nivel_tension` opcional (si llega, sigue entre 1 y 4); pgTAP verificado contra la base real en una transacción revertida. La empresa que factura se busca escribiendo el nombre: buscador propio (`BuscadorEmpresa`, patrón combobox de WAI-ARIA, con teclado), sin librerías; el `datalist` nativo se descartó porque el navegador lo dibuja fuera del sistema de diseño. | aprobada |
| D-031 | 2026-12-18 | El registro no pide el código SIC: no aplica a estos usuarios. La columna ya era opcional; no hace falta migración. | aprobada |
| D-032 | 2026-12-18 | El panel saluda con el nombre y la foto. Nombre: el que el usuario escribe (`agpe.perfiles.nombre`, RLS: solo el suyo) o el que entrega Google o Microsoft; con código por correo se pide en el panel. Foto: solo la entrega Google (`avatar_url`); si no hay o no carga, iniciales. Componente `SaludoPanel`, `lib/perfil.ts`. La política de datos menciona la foto y el nombre escrito. La CSP de `vercel.ts` permite en `img-src` solo `https://lh3.googleusercontent.com` (aprobado por Andrés): aplica a toda la web porque es una SPA, solo afecta imágenes y se revierte con una línea. | aprobada |
| D-033 | 2026-12-18 | Google muestra el dominio de Supabase (`mudrtbopkpmvpzruvdip.supabase.co`) al iniciar sesión y en su correo de aviso. Por ahora basta con publicar la app de Google tras el merge con nombre «Liquidación AGPE», logo y `andresbadillo.co` (gratis). El dominio propio de Supabase (`auth.andresbadillo.co`, complemento de pago) queda para cuando la herramienta crezca. **Hecho el 2026-12-21:** dominio verificado en Search Console, app en producción y marca verificada al momento, sin problema por el callback en `supabase.co`. La pantalla de ingreso de Google muestra «Liquidación AGPE» y el logo. | aprobada |
| D-034 | 2026-12-18 | Volver a liquidar un mes guarda una liquidación nueva y conserva las anteriores (sirve para comparar el preliminar con el definitivo; nadie puede borrar). El historial muestra solo la más reciente de cada mes (`ultimaPorMes`, lee hasta 500 filas y deja 36 meses), sin contador de veces (quitado a pedido de Andrés); el resultado de una anterior enlaza a la más reciente. Descartados: listar todas marcando la vigente, y reemplazar (borraría el rastro y exigiría permitir borrar). | aprobada |
| D-035 | 2026-12-18 | La Cuenta/NIU se puede repetir entre usuarios, incluso con el mismo comercializador: un comercializador puede facturar en mercados de dos OR y esos OR pueden tener el mismo NIU (decisión de Andrés). Sigue habiendo una sola Cuenta/NIU por cuenta. De paso, nadie puede bloquear la Cuenta/NIU de otro registrándola primero. Migración `20261218210926_agpe_niu_repetible` (quita `fronteras_comercializador_niu_key`). | aprobada |
| D-036 | 2026-12-21 | Revisión de la política de datos contra la Ley 1581 de 2012 y el Decreto 1377 de 2013 (hecha con Claude, sin abogado). Plazos de Andrés: cuentas inactivas, 12 meses y sin aviso previo; prueba de la autorización, 2 años después de eliminar la cuenta. Durante esos 2 años se guarda **solo** la prueba (huella SHA-256 del correo, versión, fecha), no la cuenta ni las liquidaciones: conservarlas después de decir que se eliminaron iría contra el derecho de supresión. Cambios: la autorización se pide antes de ingresar (queda en `sessionStorage` y se registra al abrir la sesión); «Eliminar mi cuenta» en el panel, con un modal nativo (`<dialog>`) de confirmación (`agpe.eliminar_mi_cuenta()`, que rechaza al admin de la web); limpieza diaria con pg_cron (`agpe.purgar_datos()`); aviso con responsable y derechos junto a la casilla; fuera la casilla y la finalidad de «novedades», que nunca se usó; política con trámite, seguridad, conservación y cambios; sin teléfono del responsable, por decisión de Andrés, aunque lo piden la Ley 1581 (art. 12) y el Decreto 1377 (art. 13); Google y Microsoft como responsables de su propio inicio de sesión. Migración `20261222011715_agpe_eliminar_cuenta_y_conservacion` (aplicada en el proyecto real el 2026-12-21, con pg_cron), 20 pruebas pgTAP. Guía interna: [datos-personales.md](datos-personales.md). | aprobada |
| D-037 | 2026-12-22 | Uso de la herramienta en `/admin/agpe` (solo lectura): resumen, embudo, semanas, perfil de uso, fallas y lista de usuarios. Los datos salen de `agpe.admin_uso()`, que exige `app_metadata.role = admin` y no devuelve NIU, energía ni pesos; se descartó dar al admin lectura de las tablas por RLS. La política pasa a la versión `2026-12-22` (medir el uso, dar soporte y acceso del responsable) y todos vuelven a autorizar. No se registran cálculos fallidos ni descargas del PDF. | aprobada |

---

## 7. Preguntas abiertas

| ID | Pregunta | Propuesta mientras tanto |
|---|---|---|
| P-7 | Si faltan precios de bolsa (mes en curso), ¿bloquear o permitir con aviso? | Permitir con aviso y marcar «provisional». |
| P-9 | Llave y QR de Bre-B. | Cerrada (6.3): llave `@raul064` y QR de Bancolombia en `public/liquidacionagpe/breb-qr.png`. |
| P-11 | Modo `mcm`: ¿se usa el MC del mes liquidado o el del mes anterior (art. 6 de la Res. 119 de 2007)? | No bloquea: el modo está apagado. Se resuelve antes de encender la bandera. |
| P-10 | Recibir correo en `@andresbadillo.co` (reenvío de `contacto@`/`liquidacion@` con ImprovMX o similar). Enviar ya funciona: remitente `liquidacion@andresbadillo.co` (2.4). | No bloquea. |

Resueltas el 2026-12-17: P-1 (D-014), P-2 (D-002), P-3 (D-016), P-4 (D-004), P-5 (D-003), P-6 (D-015), P-8 (D-007), P-12 (D-025).

---

## 8. Definición de terminado

- Todas las pruebas pasan (pytest, pgTAP, vitest y punta a punta) y el caso calculado a mano coincide con el motor.
- Un usuario nuevo, con cada uno de los tres métodos de login, puede dar su consentimiento, registrar su frontera, liquidar un mes, ver el resultado, recibir el PDF y ver el bloque Bre-B.
- No se pueden registrar fronteras de más de 100 kW ni una segunda frontera por cuenta.
- Este roadmap está al día.
