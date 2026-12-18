import { createClient } from "@supabase/supabase-js";
import type { AgpeDatabase } from "./tipos";

/**
 * Cliente de Supabase propio de la herramienta (D-002):
 * - mismo proyecto que la web, esquema `agpe`;
 * - `storageKey` distinto, para no pisar la sesión del admin (`src/lib/supabaseClient.ts`);
 * - flujo PKCE; el callback hace el intercambio a mano (`detectSessionInUrl: false`).
 */
const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

if (!url || !key) {
  throw new Error(
    "Faltan VITE_SUPABASE_URL o VITE_SUPABASE_PUBLISHABLE_KEY en .env (copia .env.example).",
  );
}
if (key.startsWith("sb_secret_")) {
  throw new Error("VITE_SUPABASE_PUBLISHABLE_KEY no puede contener una clave secreta de Supabase.");
}

export const AGPE_STORAGE_KEY = "agpe-auth";

export const agpe = createClient<AgpeDatabase, "agpe">(url, key, {
  db: { schema: "agpe" },
  auth: {
    flowType: "pkce",
    storageKey: AGPE_STORAGE_KEY,
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
  },
});
