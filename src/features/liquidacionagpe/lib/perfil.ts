import type { User } from "@supabase/supabase-js";
import { agpe } from "./cliente";

/**
 * Nombre y foto para saludar en el panel.
 *
 * El nombre sale, en este orden, de `agpe.perfiles.nombre` (lo que el usuario escribió) o de lo
 * que entrega Google o Microsoft al ingresar. Quien entra con código por correo no trae nombre:
 * el panel se lo pide y lo guarda en su perfil (RLS: cada uno edita solo el suyo).
 * La foto solo la entrega Google; con Microsoft o correo se muestran las iniciales.
 */

export const NOMBRE_MAXIMO = 120;

function texto(valor: unknown): string | null {
  return typeof valor === "string" && valor.trim() ? valor.trim() : null;
}

/** Nombre que entregó el proveedor (Google: `full_name`/`name`; Microsoft: `full_name`/`name`). */
export function nombreDelProveedor(usuario: Pick<User, "user_metadata"> | null): string | null {
  const datos = usuario?.user_metadata ?? {};
  return texto(datos.full_name) ?? texto(datos.name) ?? null;
}

/** Foto del proveedor, solo si es una URL https. */
export function fotoDelProveedor(usuario: Pick<User, "user_metadata"> | null): string | null {
  const datos = usuario?.user_metadata ?? {};
  const url = texto(datos.avatar_url) ?? texto(datos.picture);
  if (!url) return null;
  try {
    return new URL(url).protocol === "https:" ? url : null;
  } catch {
    return null;
  }
}

/** «Andrés Badillo» → «Andrés»: para el saludo basta el primer nombre. */
export function primerNombre(nombre: string): string {
  return nombre.trim().split(/\s+/)[0] ?? "";
}

/** «Andrés Badillo» → «AB»; sin nombre, la primera letra del correo. */
export function iniciales(nombre: string | null, correo: string | null | undefined): string {
  const palabras = (nombre ?? "").trim().split(/\s+/).filter(Boolean);
  const letras =
    palabras.length > 0
      ? [palabras[0], palabras.length > 1 ? palabras[palabras.length - 1] : ""]
          .map((p) => p.charAt(0))
          .join("")
      : (correo ?? "").charAt(0);
  return letras.toLocaleUpperCase("es-CO") || "?";
}

/** Valida el nombre escrito; devuelve el mensaje de error o null. */
export function errorDeNombre(nombre: string): string | null {
  const limpio = nombre.trim();
  if (!limpio) return "Escribe tu nombre.";
  if (limpio.length > NOMBRE_MAXIMO) return `Máximo ${NOMBRE_MAXIMO} caracteres.`;
  return null;
}

/** Nombre guardado en el perfil, o null si no lo ha escrito. */
export async function leerNombreGuardado(): Promise<string | null> {
  const { data, error } = await agpe.from("perfiles").select("nombre").maybeSingle();
  if (error) throw error;
  return texto(data?.nombre);
}

export async function guardarNombre(usuarioId: string, nombre: string): Promise<string> {
  const limpio = nombre.trim().replace(/\s+/g, " ");
  const { error } = await agpe.from("perfiles").update({ nombre: limpio }).eq("id", usuarioId);
  if (error) throw error;
  return limpio;
}
