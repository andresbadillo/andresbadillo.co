/**
 * Acceso al Supabase local y a su buzón (Mailpit) para las pruebas e2e. Las URL y claves las pone
 * `playwright.config.ts` en el entorno; aquí se vuelve a comprobar que son locales.
 */

export const DOMINIO_PRUEBAS = "e2e.andresbadillo.co";

function local(nombre: "E2E_SUPABASE_URL" | "E2E_BUZON_URL"): string {
  const url = process.env[nombre] ?? "";
  if (!/^http:\/\/(127\.0\.0\.1|localhost)/.test(url)) {
    throw new Error(`${nombre} debe ser local y es «${url}».`);
  }
  return url.replace(/\/$/, "");
}

function cabecerasAdmin(): Record<string, string> {
  const clave = process.env.E2E_SUPABASE_SECRETA ?? "";
  return { apikey: clave, Authorization: `Bearer ${clave}`, "Content-Type": "application/json" };
}

/** Correo nuevo en cada corrida: el usuario se crea desde cero. */
export function correoDePrueba(): string {
  return `agpe-${Date.now()}@${DOMINIO_PRUEBAS}`;
}

/** Borra los usuarios de prueba que hayan quedado de corridas anteriores. */
export async function borrarUsuariosDePrueba(): Promise<number> {
  const base = local("E2E_SUPABASE_URL");
  const respuesta = await fetch(`${base}/auth/v1/admin/users?per_page=1000`, {
    headers: cabecerasAdmin(),
  });
  if (!respuesta.ok) throw new Error(`No se pudo listar usuarios: ${respuesta.status}`);
  const { users } = (await respuesta.json()) as { users: { id: string; email?: string }[] };
  const deprueba = users.filter((u) => u.email?.endsWith(`@${DOMINIO_PRUEBAS}`));
  for (const u of deprueba) {
    const borrado = await fetch(`${base}/auth/v1/admin/users/${u.id}`, {
      method: "DELETE",
      headers: cabecerasAdmin(),
    });
    if (!borrado.ok) throw new Error(`No se pudo borrar ${u.email}: ${borrado.status}`);
  }
  return deprueba.length;
}

export async function vaciarBuzon(): Promise<void> {
  const respuesta = await fetch(`${local("E2E_BUZON_URL")}/api/v1/messages`, { method: "DELETE" });
  if (!respuesta.ok) throw new Error(`No se pudo vaciar el buzón: ${respuesta.status}`);
}

/** Espera el correo de ingreso de `para` en el buzón local y devuelve el código de 6 dígitos. */
export async function codigoDelBuzon(para: string, esperaMs = 15_000): Promise<string> {
  const buzon = local("E2E_BUZON_URL");
  const limite = Date.now() + esperaMs;
  while (Date.now() < limite) {
    const busqueda = await fetch(
      `${buzon}/api/v1/search?query=${encodeURIComponent(`to:"${para}"`)}`,
    );
    if (busqueda.ok) {
      const { messages } = (await busqueda.json()) as { messages: { ID: string }[] };
      if (messages.length > 0) {
        const mensaje = await fetch(`${buzon}/api/v1/message/${messages[0].ID}`);
        const { Text, HTML } = (await mensaje.json()) as { Text?: string; HTML?: string };
        const codigo = `${Text ?? ""} ${HTML ?? ""}`.match(/\b(\d{6})\b/);
        if (codigo) return codigo[1];
      }
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`No llegó el código a ${para} en ${esperaMs / 1000} s.`);
}
