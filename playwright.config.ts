import { defineConfig, devices } from "@playwright/test";
import { execSync } from "node:child_process";

/**
 * Pruebas de punta a punta de la herramienta AGPE (7.3): `npm run e2e`.
 *
 * Corren contra el Supabase **local** (Docker: `npx supabase start`), nunca contra el proyecto
 * real. Levantan su propia web (5174) y su propia API (8078) para no chocar con las de
 * desarrollo (5173 y 8077). La web es un build de producción servido con `vite preview` (Vite no
 * deja abrir un segundo servidor de desarrollo del mismo proyecto), con las variables VITE_* del
 * Supabase local; `vite preview` usa el mismo proxy de /api/agpe que `npm run dev`. La API arranca con `uvicorn` directo, así que solo ve las variables
 * de aquí: sin RESEND_API_KEY no envía correos reales.
 */

const PUERTO_WEB = 5174;
const PUERTO_API = 8078;

/** Lee las URL y claves del Supabase local una sola vez (los workers heredan el entorno). */
function supabaseLocal(): Record<string, string> {
  if (!process.env.E2E_SUPABASE_URL) {
    let salida: string;
    try {
      salida = execSync("npx --no-install supabase status -o env", { encoding: "utf8" });
    } catch {
      throw new Error("El Supabase local no está corriendo. Arráncalo con: npx supabase start");
    }
    const valores = Object.fromEntries(
      [...salida.matchAll(/^([A-Z_]+)="?([^"\r\n]*)"?$/gm)].map((m) => [m[1], m[2]]),
    );
    process.env.E2E_SUPABASE_URL = valores.API_URL;
    process.env.E2E_SUPABASE_PUBLICA = valores.PUBLISHABLE_KEY || valores.ANON_KEY;
    process.env.E2E_SUPABASE_SECRETA = valores.SECRET_KEY || valores.SERVICE_ROLE_KEY;
    process.env.E2E_BUZON_URL = valores.MAILPIT_URL || valores.INBUCKET_URL;
  }
  const url = process.env.E2E_SUPABASE_URL ?? "";
  if (!/^http:\/\/(127\.0\.0\.1|localhost)/.test(url)) {
    throw new Error(`Las pruebas e2e solo corren contra el Supabase local, no contra ${url}.`);
  }
  return {
    url,
    publica: process.env.E2E_SUPABASE_PUBLICA ?? "",
    secreta: process.env.E2E_SUPABASE_SECRETA ?? "",
  };
}

const supabase = supabaseLocal();

export default defineConfig({
  testDir: "./e2e",
  // *.e2e.ts y no *.spec.ts: así Vitest no las toma como pruebas unitarias.
  testMatch: "**/*.e2e.ts",
  globalSetup: "./e2e/liquidacionagpe/preparar.ts",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${PUERTO_WEB}`,
    locale: "es-CO",
    timezoneId: "America/Bogota",
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    {
      command: `uv run --project agpe python -m uvicorn agpe_api.servidor:app --host 127.0.0.1 --port ${PUERTO_API}`,
      url: `http://127.0.0.1:${PUERTO_API}/api/agpe/salud`,
      reuseExistingServer: false,
      timeout: 120_000,
      env: {
        AGPE_SUPABASE_URL: supabase.url,
        AGPE_SUPABASE_SECRET_KEY: supabase.secreta,
        AGPE_SITIO_URL: `http://localhost:${PUERTO_WEB}`,
        RESEND_API_KEY: "",
      },
    },
    {
      command: `npx --no-install vite build --outDir .e2e-dist --emptyOutDir && npx --no-install vite preview --outDir .e2e-dist --port ${PUERTO_WEB} --strictPort`,
      url: `http://localhost:${PUERTO_WEB}/liquidacionagpe`,
      reuseExistingServer: false,
      timeout: 240_000,
      env: {
        VITE_SUPABASE_URL: supabase.url,
        VITE_SUPABASE_PUBLISHABLE_KEY: supabase.publica,
        VITE_TURNSTILE_SITE_KEY: "",
        AGPE_API_PUERTO: String(PUERTO_API),
      },
    },
  ],
});
