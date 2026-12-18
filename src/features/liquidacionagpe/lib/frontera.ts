import type { Frontera } from "./api";
import { agpe } from "./cliente";
import type { PropiedadActivo } from "./tipos";

/**
 * Registro de la frontera (5.3). El navegador inserta con su sesión: RLS deja insertar una sola
 * fila propia y nunca editarla ni borrarla (supabase/migrations/20261217165849_agpe_schema.sql).
 */

export const CAPACIDAD_MAXIMA_KW = 100;
const PATRON_CODIGO = /^[A-Za-z0-9-]{1,30}$/;

export interface Agente {
  codigo: string;
  nombre: string;
}

export interface Agentes {
  operadores: Agente[];
  comercializadores: Agente[];
}

/** Lo que escribe el usuario, tal cual sale del formulario. */
export interface FormularioFrontera {
  niu: string;
  codigoSic: string;
  operadorRed: string;
  comercializador: string;
  nivelTension: string;
  capacidadKw: string;
  propiedadActivo: PropiedadActivo | "";
  /** «¿Vendes a un precio pactado?»: solo «no» deja seguir. */
  precioPactado: "si" | "no" | "";
}

export const FORMULARIO_VACIO: FormularioFrontera = {
  niu: "",
  codigoSic: "",
  operadorRed: "",
  comercializador: "",
  nivelTension: "",
  capacidadKw: "",
  propiedadActivo: "",
  precioPactado: "",
};

export type ErroresFrontera = Partial<Record<keyof FormularioFrontera, string>>;

/** Acepta coma o punto decimal: «4,5» y «4.5» son 4,5 kW. */
export function leerCapacidad(texto: string): number {
  const limpio = texto.trim().replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(limpio)) return Number.NaN;
  return Number(limpio);
}

/**
 * Valida el formulario con las mismas reglas que la base. Devuelve los errores por campo
 * (vacío = válido). `agentes` asegura que el OR y el comercializador sean de la lista.
 */
export function validarFrontera(f: FormularioFrontera, agentes: Agentes): ErroresFrontera {
  const errores: ErroresFrontera = {};
  if (!PATRON_CODIGO.test(f.niu.trim())) {
    errores.niu = "Escribe el NIU como aparece en tu factura: letras, números o guiones.";
  }
  if (f.codigoSic.trim() && !PATRON_CODIGO.test(f.codigoSic.trim())) {
    errores.codigoSic = "El código SIC solo lleva letras, números o guiones.";
  }
  if (!agentes.operadores.some((a) => a.codigo === f.operadorRed)) {
    errores.operadorRed = "Elige tu operador de red.";
  }
  if (!agentes.comercializadores.some((a) => a.codigo === f.comercializador)) {
    errores.comercializador = "Elige tu comercializador.";
  }
  if (!["1", "2", "3", "4"].includes(f.nivelTension)) {
    errores.nivelTension = "Elige el nivel de tensión.";
  }
  const capacidad = leerCapacidad(f.capacidadKw);
  if (!Number.isFinite(capacidad) || capacidad <= 0) {
    errores.capacidadKw = "Escribe la capacidad instalada en kW, por ejemplo 5 o 4,5.";
  } else if (capacidad > CAPACIDAD_MAXIMA_KW) {
    errores.capacidadKw = "La herramienta es solo para AGPE de hasta 100 kW.";
  } else if (Math.round(capacidad * 1000) !== capacidad * 1000) {
    errores.capacidadKw = "Usa como máximo tres decimales.";
  }
  if (f.propiedadActivo !== "OR" && f.propiedadActivo !== "usuario") {
    errores.propiedadActivo = "Indica de quién son los activos de conexión.";
  }
  if (f.precioPactado !== "no") {
    errores.precioPactado =
      f.precioPactado === "si"
        ? "La herramienta liquida a precio de bolsa: no sirve si vendes a un precio pactado."
        : "Responde si vendes tus excedentes a un precio pactado.";
  }
  return errores;
}

/** Lee la frontera del usuario (o `null` si aún no la registra). */
export async function leerFrontera(): Promise<Frontera | null> {
  const { data, error } = await agpe
    .from("fronteras")
    .select(
      "id, niu, codigo_frontera_sic, operador_red, mercado, comercializador_codigo, comercializador_nombre, nivel_tension, capacidad_kw, propiedad_activo",
    )
    .maybeSingle();
  if (error) throw error;
  return data ? { ...data, capacidad_kw: Number(data.capacidad_kw) } : null;
}

/** Operadores de red y comercializadores en operación, según el ListadoAgentes de XM. */
export async function leerAgentes(): Promise<Agentes> {
  const { data, error } = await agpe
    .from("agentes")
    .select("codigo, nombre, actividad")
    .eq("estado", "OPERACION")
    .in("actividad", ["DISTRIBUCIÓN", "COMERCIALIZACIÓN"])
    .order("nombre");
  if (error) throw error;
  const filas = data ?? [];
  const de = (actividad: string) =>
    filas
      .filter((f) => f.actividad === actividad)
      .map(({ codigo, nombre }) => ({ codigo, nombre }));
  return { operadores: de("DISTRIBUCIÓN"), comercializadores: de("COMERCIALIZACIÓN") };
}

export class ErrorRegistro extends Error {
  constructor(
    mensaje: string,
    readonly campo?: keyof FormularioFrontera,
  ) {
    super(mensaje);
    this.name = "ErrorRegistro";
  }
}

/** Traduce el error de Postgres al registrar. 23505 = único violado. */
export function errorDeRegistro(error: { code?: string; message?: string }): ErrorRegistro {
  if (error.code === "23505") {
    if ((error.message ?? "").includes("usuario_id")) {
      return new ErrorRegistro("Tu cuenta ya tiene una frontera registrada.");
    }
    return new ErrorRegistro(
      "Ese NIU ya está registrado con este operador de red en otra cuenta. Si es tuyo, escríbeme.",
      "niu",
    );
  }
  if (error.code === "23514") {
    return new ErrorRegistro("Algún dato no cumple las reglas. Revísalos e inténtalo de nuevo.");
  }
  return new ErrorRegistro("No pudimos registrar tu frontera. Inténtalo de nuevo.");
}

/** Inserta la frontera (una sola vez). Lanza `ErrorRegistro` con un mensaje para el usuario. */
export async function registrarFrontera(f: FormularioFrontera, agentes: Agentes): Promise<void> {
  const comercializador = agentes.comercializadores.find((a) => a.codigo === f.comercializador);
  if (!comercializador) throw new ErrorRegistro("Elige tu comercializador.", "comercializador");
  const { error } = await agpe.from("fronteras").insert({
    niu: f.niu.trim().toUpperCase(),
    codigo_frontera_sic: f.codigoSic.trim().toUpperCase() || null,
    operador_red: f.operadorRed,
    comercializador_codigo: comercializador.codigo,
    comercializador_nombre: comercializador.nombre,
    nivel_tension: Number(f.nivelTension),
    capacidad_kw: leerCapacidad(f.capacidadKw),
    propiedad_activo: f.propiedadActivo as PropiedadActivo,
    sin_precio_pactado: true,
  });
  if (error) throw errorDeRegistro(error);
}
