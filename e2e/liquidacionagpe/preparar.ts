import { execFileSync } from "node:child_process";
import { DOMINIO_PRUEBAS, borrarUsuariosDePrueba, vaciarBuzon } from "./local";

/**
 * Antes de las pruebas, en el Supabase local: borra los usuarios de prueba de corridas anteriores
 * (con ellos, en cascada, su Cuenta/NIU, liquidaciones y autorizaciones), vacía el buzón y carga
 * los precios grabados de noviembre de 2026 (`semilla.py precios`).
 */
export default async function preparar(): Promise<void> {
  const borrados = await borrarUsuariosDePrueba();
  await vaciarBuzon();
  execFileSync(
    "uv",
    ["run", "--project", "agpe", "python", "e2e/liquidacionagpe/semilla.py", "precios"],
    {
      stdio: "inherit",
      env: {
        ...process.env,
        PYTHONIOENCODING: "utf-8",
        AGPE_SUPABASE_URL: process.env.E2E_SUPABASE_URL,
        AGPE_SUPABASE_SECRET_KEY: process.env.E2E_SUPABASE_SECRETA,
      },
    },
  );
  console.log(`Usuarios de prueba (@${DOMINIO_PRUEBAS}) borrados: ${borrados}.`);
}
