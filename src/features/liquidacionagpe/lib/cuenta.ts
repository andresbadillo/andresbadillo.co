import { agpe } from "./cliente";

/** La cuenta que administra la web comparte Supabase con la herramienta y no se elimina aquí. */
const SIN_PERMISO = "42501";

export class ErrorEliminarCuenta extends Error {}

/**
 * Elimina la cuenta de la sesión con todo lo suyo (D-036). La base conserva 2 años la prueba de
 * la autorización, con la huella del correo.
 */
export async function eliminarMiCuenta(): Promise<void> {
  const { error } = await agpe.rpc("eliminar_mi_cuenta");
  if (!error) return;
  throw new ErrorEliminarCuenta(
    error.code === SIN_PERMISO
      ? "Esta cuenta no se puede eliminar desde la herramienta. Escríbeme y lo reviso."
      : "No pudimos eliminar tu cuenta. Inténtalo de nuevo.",
  );
}
