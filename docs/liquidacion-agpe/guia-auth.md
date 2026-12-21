# Guía de autenticación (2.4 y 2.5)

Pasos que haces tú en los paneles de Supabase, Vercel (DNS), Resend, Google Cloud y Microsoft Entra. Ninguno tiene costo. Al terminar cada bloque, marca la casilla y avísame. Lo que se pueda verificar desde aquí (DNS, esquema expuesto) lo compruebo yo.

**Datos del proyecto**

| Dato | Valor |
|---|---|
| Proyecto de Supabase | `andresbadillo-web` (ref `mudrtbopkpmvpzruvdip`) |
| Callback de Supabase (para Google y Microsoft) | `https://mudrtbopkpmvpzruvdip.supabase.co/auth/v1/callback` |
| Callback de la herramienta | `https://andresbadillo.co/liquidacionagpe/auth/callback` |
| Remitente propuesto | `Liquidación AGPE <liquidacion@andresbadillo.co>` |
| DNS del dominio | Vercel (`ns1.vercel-dns.com`, `ns2.vercel-dns.com`) |

**Dos cosas que todavía NO se activan** (se hacen en 2.5, cuando exista el login de la herramienta):

1. **«Allow new users to sign up»** sigue apagado. Mientras esté apagado, nadie puede crear cuenta, ni por correo ni por Google o Microsoft. Por eso puedes configurar todo lo de esta guía sin exponer nada.
2. **CAPTCHA (Turnstile).** Según el código de Supabase Auth, al activarlo también lo exige el inicio de sesión con contraseña, es decir, **el login del admin de la web**. Antes de activarlo hay que poner el widget también en `/admin/login`, o te quedas sin entrar. Ya está hecho en 2.5: ver bloques 10 a 13.

**Secretos:** el secreto de Google, el de Microsoft y la clave de Resend van **solo en el panel de Supabase**. No los pegues en el chat, en el repo ni en `.env`.

---

## 1. Supabase: exponer el esquema `agpe`

- [ ] Panel de Supabase → proyecto `andresbadillo-web` → **Project Settings → Data API** (en algunas versiones: **Integrations → Data API → Settings**).
- [ ] En **Exposed schemas** agrega `agpe` (deja `public` y `graphql_public`). Guarda.

Sin esto, el navegador no puede leer las tablas de la herramienta. No cambia nada de la web: `agpe` tiene sus propias reglas de RLS.

## 2. Supabase: URLs

**Authentication → URL Configuration**

- [ ] **Site URL**: debe ser `https://andresbadillo.co`. Si tiene otro valor, anótalo y avísame antes de cambiarlo.
- [ ] **Redirect URLs**: agrega
  - `https://andresbadillo.co/liquidacionagpe/auth/callback`
  - `http://localhost:5173/liquidacionagpe/auth/callback`
  - Opcional, para probar en los previews de Vercel: el patrón de tus previews con `/liquidacionagpe/auth/callback` al final, por ejemplo `https://andresbadillo-*-TU-EQUIPO.vercel.app/liquidacionagpe/auth/callback`. No uses `https://*.vercel.app/**`: permitiría redirigir a cualquier sitio de Vercel.

## 3. Resend: verificar `andresbadillo.co`

Hoy el dominio no está verificado: el formulario de contacto envía desde `onboarding@resend.dev`.

- [ ] Resend → **Domains → Add domain** → `andresbadillo.co`, región **us-east-1**.
- [ ] Resend muestra 4 registros. Cópialos **tal cual** con el botón de copiar de cada fila (en pantalla aparecen recortados con `[…]`) en Vercel → **Domains → andresbadillo.co → DNS Records → Add**. No uses «Auto configure»: le daría a Resend permiso de escritura sobre el DNS de tu cuenta de Vercel.

  | Nombre (en Vercel) | Tipo | Valor | TTL |
  |---|---|---|---|
  | `resend._domainkey` | TXT | la clave `p=MIGfMA…QIDAQAB` completa | por defecto |
  | `rsend` | CNAME | `rsend.fo…mta.net` completo | 60 |
  | `send` | CNAME | `send.for…mta.net` completo | 60 |
  | `_dmarc` | TXT | `v=DMARC1; p=none;` | por defecto |

  En Vercel, el nombre se escribe **sin** `.andresbadillo.co` (Vercel lo agrega). Deja **Enable receiving** apagado en Resend.
- [ ] Vuelve a Resend y pulsa **Verify**. Puede tardar de minutos a unas horas.
- [ ] Resend → **API Keys → Create API key**: nombre `supabase-smtp`, permiso **Sending access**, dominio `andresbadillo.co`. Copia la clave **solo** para el paso 4: Resend no la vuelve a mostrar.

Efecto adicional: con el dominio verificado, el formulario de contacto puede enviar desde una dirección tuya (variable `CONTACT_FROM_EMAIL`). Es opcional y no es parte de esta guía.

**Recibir correo (P-10).** Estos registros solo sirven para **enviar**. Hoy el dominio no tiene MX propio, así que nadie puede escribirle a `liquidacion@` ni a `contacto@`. Los correos de la herramienta saldrán con *responder a* tu correo personal (configurado en la API, nunca en el repo). Si quieres recibir en `@andresbadillo.co`, se puede agregar después un reenvío gratuito (por ejemplo, ImprovMX); lo decidimos aparte.

## 4. Supabase: SMTP propio con Resend

Sin SMTP propio, Supabase solo envía 2 correos por hora y solo a los miembros del equipo.

**Authentication → Emails → SMTP Settings** → activar **Enable custom SMTP**:

| Campo | Valor |
|---|---|
| Sender email | `liquidacion@andresbadillo.co` |
| Sender name | `Liquidación AGPE` |
| Host | `smtp.resend.com` |
| Port | `465` |
| Username | `resend` |
| Password | la clave `supabase-smtp` del paso 3 |
| Minimum interval between emails | `60` segundos |

- [ ] Guarda. El límite pasa a 30 correos por hora (**Authentication → Rate Limits**); por ahora déjalo así. Resend gratis permite 100 al día, compartidos con el formulario de contacto.

El SMTP es de todo el proyecto. El admin entra con contraseña, así que solo le afecta si algún día usa «olvidé mi contraseña»: ese correo también saldrá por Resend.

## 5. Supabase: código por correo

**Authentication → Sign In / Providers → Email**

- [ ] **Email** activado (ya lo está para el admin).
- [ ] **Email OTP expiration**: `900` segundos (15 minutos).
- [ ] **Email OTP length**: `6`, si el campo aparece.

**Authentication → Emails → Templates.** Cambia **dos** plantillas: **Magic link** (usuarios que ya existen) y **Confirm sign up** (usuarios nuevos). Las dos llevan el código y un enlace de respaldo. El enlace usa `token_hash`, así que también funciona si el correo se abre en otro dispositivo.

- [ ] **Magic link** → asunto: `Tu código para Liquidación AGPE: {{ .Token }}`
- [ ] **Confirm sign up** → asunto: `Bienvenido a Liquidación AGPE: tu código es {{ .Token }}`
- [ ] Cuerpo de **las dos** (el mismo):

```html
<div lang="es" style="font-family:Inter,Arial,sans-serif;max-width:480px;margin:0 auto;color:#1F2329">
  <p style="font-size:20px;font-weight:700;color:#C86F3A;margin:0 0 4px">&lt;AB/&gt;</p>
  <p style="font-size:14px;color:#5D6670;margin:0 0 24px">Liquidación AGPE · andresbadillo.co</p>
  <p style="font-size:16px;margin:0 0 8px">Tu código para entrar es:</p>
  <p style="font-size:32px;font-weight:700;letter-spacing:6px;margin:0 0 24px">{{ .Token }}</p>
  <p style="font-size:14px;margin:0 0 24px">
    O entra con este enlace:
    <a href="{{ .SiteURL }}/liquidacionagpe/auth/callback?token_hash={{ .TokenHash }}&amp;type=email" style="color:#A34F1F">entrar a Liquidación AGPE</a>
  </p>
  <p style="font-size:12px;color:#5D6670;margin:0">
    El código vence en 15 minutos. Si no pediste este correo, ignóralo: nadie puede entrar sin el código.
  </p>
</div>
```

Las otras plantillas (Reset password, Invite, Change email) no se tocan.

## 6. Google

En [Google Cloud Console](https://console.cloud.google.com/), con tu cuenta personal, no con una de trabajo.

- [ ] Crea un proyecto: `andresbadillo-auth`.
- [ ] **Google Auth Platform → Branding**:
  - nombre de la app: `Liquidación AGPE`;
  - correo de soporte: el tuyo;
  - dominio autorizado: `andresbadillo.co`;
  - página principal y política de privacidad: **vacías por ahora**; se llenan en el bloque 14;
  - condiciones del servicio: vacío.

  Sin logo por ahora: subir un logo obliga a la verificación de marca, que tarda días.
- [ ] **Audience** (Público): tipo **External**. Queda en estado **Prueba** y te agregas como usuario de prueba (**Add users**). Google exige página principal y política de privacidad para publicar, así que **Publish app** se hace en 2.5, cuando existan. Con solo `openid`, `email` y `profile` no hace falta verificación.
- [ ] **Data Access → Add or remove scopes**: `openid`, `.../auth/userinfo.email` y `.../auth/userinfo.profile`. Nada más.
- [ ] **Clients → Create client** → tipo **Web application**, nombre `Supabase`:
  - **Authorized JavaScript origins**: `https://andresbadillo.co` y `http://localhost:5173`;
  - **Authorized redirect URIs**: `https://mudrtbopkpmvpzruvdip.supabase.co/auth/v1/callback`.
- [ ] Copia el **Client ID** y el **Client secret** **solo** al paso 8.

La pantalla de Google dirá «continuar a mudrtbopkpmvpzruvdip.supabase.co». Para que diga `andresbadillo.co` hace falta un dominio personalizado de Supabase, que es de pago. Lo dejamos así.

## 7. Microsoft

En el [centro de administración de Microsoft Entra](https://entra.microsoft.com/), con un directorio **personal**. **No uses el directorio de tu trabajo**: la app quedaría a nombre de tu empleador. Si tu cuenta personal de Microsoft no tiene un directorio, se crea uno al abrir una cuenta gratuita de Azure.

- [ ] **Applications → App registrations → New registration**:
  - nombre: `Liquidación AGPE`;
  - tipos de cuenta: **Cuentas en cualquier directorio organizativo y cuentas personales de Microsoft**;
  - URI de redirección: plataforma **Web**, `https://mudrtbopkpmvpzruvdip.supabase.co/auth/v1/callback`.
- [ ] Anota el **Application (client) ID**.
- [ ] **Certificates & secrets → New client secret**: descripción `supabase`, vencimiento de 24 meses. Copia la columna **Value** (no el *Secret ID*) **solo** al paso 8. Pon un recordatorio en tu calendario un mes antes del vencimiento: cuando venza, el botón de Microsoft deja de funcionar.
- [ ] **Manifest**: guarda una copia del JSON y, dentro de `optionalClaims`, deja:

```json
"optionalClaims": {
  "idToken": [
    { "name": "email", "essential": false },
    { "name": "xms_edov", "essential": false }
  ],
  "accessToken": [
    { "name": "xms_edov", "essential": false }
  ],
  "saml2Token": []
}
```

  `xms_edov` le dice a Supabase si Microsoft verificó el dominio del correo, y evita que alguien se haga pasar por otro con un correo no verificado. Guarda.
- [ ] **API permissions**: deja `User.Read` (Microsoft Graph, delegado), que viene por defecto. No agregues más.

**Limitación conocida:** una app multiinquilino sin *editor verificado* puede quedar bloqueada para usuarios de empresas cuyo administrador no permite que los empleados autoricen apps de terceros. Con cuentas personales (Outlook, Hotmail) funciona. Verificar el editor exige inscribirse en el programa de socios de Microsoft. Lo dejamos para después, si hace falta.

## 8. Supabase: proveedores

**Authentication → Sign In / Providers**

- [ ] **Google**: activar, pegar el Client ID y el Client secret del paso 6. Guardar.
- [ ] **Azure**: activar, pegar el Application (client) ID y el secret (*Value*) del paso 7. En **Azure Tenant URL**: `https://login.microsoftonline.com/common`. Guardar.
- [ ] Confirma que **Allow new users to sign up** sigue **apagado**.

## 9. Avísame

Cuando termines, escríbeme qué bloques quedaron listos. Yo verifico:

- el esquema `agpe` expuesto (una consulta de lectura de precios con la clave pública);
- los registros DNS de Resend (consulta pública de DNS).

El resto (SMTP, plantillas, proveedores) se prueba de punta a punta en 2.5, con el login de la herramienta.

---

# Guía 2.5 — CAPTCHA, registro público y app de Google

El código ya está listo: el widget de Turnstile aparece en `/liquidacionagpe/ingresar` y en `/admin/login`, y la CSP de `vercel.ts` permite `https://challenges.cloudflare.com`. Sin `VITE_TURNSTILE_SITE_KEY` el widget no se muestra, así que nada cambia hasta que hagas estos pasos. Ninguno tiene costo.

**Orden importante.** Cuando actives el CAPTCHA en Supabase (bloque 12), **todo** inicio de sesión del proyecto lo exige, también el del admin. La web en producción todavía no envía el token hasta que hagas el merge, así que desde ese momento **no podrás entrar a `andresbadillo.co/admin` hasta el merge** (en el localhost sí). Las páginas públicas y el blog no se afectan. Si lo necesitas antes, apagas el CAPTCHA y vuelves a entrar.

## 10. Cloudflare: crear el widget de Turnstile

En [dash.cloudflare.com](https://dash.cloudflare.com) (si no tienes cuenta, crea una gratis; no hace falta pasar el dominio a Cloudflare) → **Turnstile** → **Add widget**:

- [ ] **Widget name**: `andresbadillo.co auth`.
- [ ] **Hostnames**: `andresbadillo.co` (cubre también `www`) y `localhost`. Si Cloudflare no acepta `localhost`, avísame: probaremos en local de otra forma.
- [ ] **Widget Mode**: **Managed**.
- [ ] **Pre-clearance**: **No**.
- [ ] Crea el widget. Quedan dos claves:
  - **Site Key** (pública): va en el bloque 11;
  - **Secret Key**: va **solo** en Supabase (bloque 12). No la pegues en el chat, en el repo ni en `.env`.

## 11. La clave pública en `.env` y en Vercel

- [ ] En tu `.env` local agrega `VITE_TURNSTILE_SITE_KEY=<Site Key>` y reinicia el localhost (o avísame y lo reinicio yo).
- [ ] En **Vercel → Project → Settings → Environment Variables** crea `VITE_TURNSTILE_SITE_KEY` con la misma Site Key, en **Production** y **Preview**.

Los previews de Vercel (`*.vercel.app`) no están en la lista de hostnames del widget: allí el CAPTCHA fallará y no se podrá iniciar sesión. Es a propósito; se prueba en el localhost y en producción.

## 12. Supabase: activar el CAPTCHA

**Authentication → Attack Protection**

- [ ] **Enable CAPTCHA protection**: activar.
- [ ] **Choose CAPTCHA Provider**: **Turnstile by Cloudflare**.
- [ ] **CAPTCHA secret**: la Secret Key del bloque 10. Guardar.

Avísame y lo pruebo contigo en el localhost: pedir un código en `/liquidacionagpe/ingresar` y entrar al admin en `/admin/login`.

## 13. Supabase: abrir el registro

Solo después de comprobar el bloque 12.

**Authentication → Sign In / Providers**

- [ ] **Allow new users to sign up**: activar.
- [ ] **Allow anonymous sign-ins**: debe seguir **apagado**.
- [ ] **Allow manual linking**: debe seguir **apagado**.

Una cuenta nueva no tiene permisos sobre la web: el admin depende de `app_metadata.role = 'admin'`, que un usuario no puede modificar, y las políticas RLS solo le dejan ver lo suyo en el esquema `agpe`.

## 14. Google: publicar la app y verificar la marca

**Hecho el 2026-12-21.** La app está en producción y Google muestra «Liquidación AGPE» con el logo. Se deja el paso a paso por si hay que repetirlo. Son dos cosas distintas: **publicar** abre el ingreso a cualquier cuenta; **verificar la marca** hace que Google muestre el nombre y el logo.

No borres el TXT `google-site-verification` del DNS (Vercel) ni cambies nombre, logo o enlaces sin necesidad: puede exigir otra verificación.

**A. Verificar el dominio** en [Google Search Console](https://search.google.com/search-console), con la misma cuenta dueña del proyecto de Google Cloud:

- [x] **Agregar propiedad → Dominio** → `andresbadillo.co`.
- [x] Copia el registro **TXT** en el DNS del dominio (Vercel → Domains de la cuenta, no del proyecto → `andresbadillo.co` → DNS Records), sin borrar los que ya existen (SPF, DKIM y DMARC de Resend), y pulsa **Verificar**. Deja el registro puesto.

**B. Google Auth Platform → Branding:**

- [x] Nombre: `Liquidación AGPE`; correo de soporte y de contacto: el tuyo.
- [x] Página principal: `https://andresbadillo.co/liquidacionagpe`. No uses `/ingresar`: Google no acepta una página que solo sea de ingreso.
- [x] Política de privacidad: `https://andresbadillo.co/liquidacionagpe/politica-datos`.
- [x] Dominio autorizado: `andresbadillo.co`. Si aparece también el de Supabase, no lo borres: sale del callback.
- [x] Guardar, **sin logo todavía**.

**C. Audience → Publish app.**

- [x] Publicar. Con solo `openid`, `email` y `profile` no hace falta la revisión de permisos.
- [x] Probar el ingreso completo con otra cuenta de Google: entró y autorizó el tratamiento de datos el 2026-12-21.

**D. Verificar la marca:**

- [x] En **Branding**, sube el logo `public/liquidacionagpe/logo-120.png` (120 × 120 px).
- [x] Verifica la marca en esa misma página. Google habla de 2 a 3 días hábiles; aquí se aprobó al momento.
- [x] Pulsa **Publicar desarrollo de la marca** antes de 7 días. Sin esto, el nombre y el logo no se muestran.
- [x] Pantalla de ingreso de Google: muestra «Liquidación AGPE» y el logo.
- [ ] Correo de aviso de Google («Has usado Iniciar sesión con Google…»): falta comprobar qué nombre muestra con una cuenta que entre por primera vez. No es la «Alerta de seguridad», que no nombra la app.

**Si se repite y la rechazan:** el callback está en `supabase.co`, un dominio que no puedes verificar. Hay desarrolladores que reportan [verificaciones rechazadas por eso](https://discuss.google.dev/t/oauth-branding-verification-stuck-name-mismatch-due-to-supabase-callback-domain-no-trust-safety-email-received/389007). Si pasa, la app publicada sigue sirviendo (con el dominio de Supabase a la vista) y quedan dos salidas:

1. **Ingresar con el botón de Google en la propia página** (Google Identity Services y `signInWithIdToken` de Supabase): gratis, sin callback en `supabase.co`. Exige cambiar el ingreso y la CSP.
2. **Dominio propio de Supabase** (`auth.andresbadillo.co`): complemento de pago, sobre un plan de pago.
