# Pruebas de punta a punta de la herramienta AGPE (7.3)

## Pruebas automáticas

Corren en un Chromium real contra el **Supabase local** (Docker), nunca contra el proyecto real, y no envían correos reales.

```powershell
npx supabase start -x studio,imgproxy,storage-api,realtime,edge-runtime,logflare,vector,supavisor,postgres-meta
npm run e2e
npx supabase stop
```

- La primera vez: `npx playwright install chromium` (unos 150 MB) y `npx supabase start` descarga las imágenes de Docker.
- `playwright.config.ts` lee las URL y claves locales con `npx supabase status` y se niega a correr si la URL no es local.
- Levanta su propia web en el puerto 5174 (un build de producción servido con `vite preview`, con las claves del Supabase local) y su propia API en el 8078, así que no choca con el `npm run dev` de siempre (5173 y 8077).
- La API arranca sin `RESEND_API_KEY`: el reenvío por correo responde «no disponible» y no sale ningún correo.
- Antes de correr, `e2e/liquidacionagpe/preparar.ts`:
  - borra los usuarios de prueba de corridas anteriores (`@e2e.andresbadillo.co`);
  - vacía el buzón local;
  - carga los precios grabados de noviembre de 2026 (`semilla.py precios`).

| Prueba                                                    | Qué recorre                                                                                                                                                                                                                                                                                 |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Un usuario nuevo liquida noviembre de punta a punta       | Landing → autorización → ingresar con código (leído del buzón local) → registro de la Cuenta/NIU → selector de mes y plantilla → subir el archivo → CU y Cvm → resultado («está lista», desglose, tarjeta del café) → PDF → reenvío sin correo configurado → historial → eliminar la cuenta |
| Quien ingresa sin autorizar puede no aceptar              | Ingresar sin la autorización guardada (como en otro equipo) → autorización → «No acepto» → cuenta eliminada                                                                                                                                                                                 |
| Las páginas públicas enlazan la metodología y la política | Landing → metodología → índice; política → metodología                                                                                                                                                                                                                                      |

El archivo de energía (`e2e/liquidacionagpe/fixtures/energia-2026-11.xlsx`) se genera con `uv run --project agpe python e2e/liquidacionagpe/semilla.py archivo`. Da Imp = 180 kWh, Exp = 300 kWh, Exc1 = 180 kWh y Exc2 = 120 kWh, para revisar el desglose a mano.

## Lista manual: Google y Microsoft

No se automatizan porque necesitan cuentas reales. Se revisan en la vista previa de Vercel (o en producción después del merge), con una cuenta que no haya usado la herramienta y otra que ya la haya usado. Las casillas quedan sin marcar para volver a usar la lista tras un cambio en el ingreso.

Última prueba: 2026-12-21, en producción. Andrés ingresó con Google y con Microsoft sin problemas, con la autorización previa (D-036).

### Google

- [ ] «Continuar con Google» abre la pantalla de Google con el nombre de la app y el dominio `andresbadillo.co`.
- [ ] Mientras la app de Google esté en estado «Prueba», solo entran las cuentas agregadas como usuarios de prueba (D-033). Tras publicarla, entra cualquier cuenta.
- [ ] Vuelve a `/liquidacionagpe/auth/callback` y luego al registro de la Cuenta/NIU (cuenta nueva) o al panel (cuenta conocida), sin volver a pedir la autorización.
- [ ] El panel saluda con el nombre y muestra la foto de perfil.
- [ ] Al cancelar en Google, la herramienta vuelve a «Ingresar» con un mensaje claro, sin pantalla en blanco.

### Microsoft

- [ ] «Continuar con Microsoft» entra con una cuenta personal (Outlook o Hotmail) y con una de trabajo o estudio.
- [ ] Vuelve al callback y luego al registro o al panel, igual que con Google.
- [ ] El panel saluda con el nombre (Microsoft no entrega foto: se ven las iniciales).
- [ ] Al cancelar en Microsoft, vuelve a «Ingresar» con un mensaje claro.

### Las dos

- [ ] Con el mismo correo por código y por proveedor se llega a la misma cuenta (mismo historial).
- [ ] Sin marcar la autorización, ningún método de ingreso avanza.
- [ ] «Eliminar mi cuenta» (con una cuenta de prueba) la borra y vuelve a la landing con el aviso.
- [ ] «Cerrar sesión» saca de la herramienta y no deja la sesión guardada.
- [ ] El correo con el PDF llega a la dirección de la cuenta del proveedor.
