import type { Frontera } from "./api";
import { agpe } from "./cliente";

/**
 * Registro de la Cuenta/NIU (5.3; en el código y la base, «frontera»). El navegador inserta con
 * su sesión: RLS deja insertar una sola fila propia y nunca editarla ni borrarla
 * (supabase/migrations/20261217165849_agpe_schema.sql).
 *
 * D-029 y D-030: se pide solo quién factura la energía (el comercializador). El operador de red,
 * la propiedad de los activos y el nivel de tensión no entran en el cálculo, así que no se preguntan.
 */

export const CAPACIDAD_MAXIMA_KW = 100;
const PATRON_CODIGO = /^[A-Za-z0-9-]{1,30}$/;

/** Empresa que factura la energía (comercializador en el ListadoAgentes de XM). */
export interface Agente {
  codigo: string;
  nombre: string;
}

/** Lo que escribe el usuario, tal cual sale del formulario. */
export interface FormularioFrontera {
  niu: string;
  /** Nombre de la empresa tal como lo escribe o elige el usuario (se busca en la lista). */
  comercializador: string;
  capacidadKw: string;
  /** «¿Vendes a un precio pactado?»: solo «no» deja seguir. */
  precioPactado: "si" | "no" | "";
}

export const FORMULARIO_VACIO: FormularioFrontera = {
  niu: "",
  comercializador: "",
  capacidadKw: "",
  precioPactado: "",
};

export type ErroresFrontera = Partial<Record<keyof FormularioFrontera, string>>;

/** Mayúsculas, sin tildes y con un solo espacio: «Celsia  Colombia» = «CELSIA COLOMBIA». */
function normalizar(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toUpperCase();
}

/**
 * Empresas cuyo nombre contiene el texto (sin importar mayúsculas, tildes ni espacios), por
 * orden: primero las que empiezan con el texto. Sin texto, todas.
 */
export function filtrarEmpresas(texto: string, lista: readonly Agente[]): Agente[] {
  const buscado = normalizar(texto);
  if (!buscado) return [...lista];
  const empiezan: Agente[] = [];
  const contienen: Agente[] = [];
  for (const empresa of lista) {
    const nombre = normalizar(empresa.nombre);
    if (nombre.startsWith(buscado)) empiezan.push(empresa);
    else if (nombre.includes(buscado)) contienen.push(empresa);
  }
  return [...empiezan, ...contienen];
}

/**
 * Busca la empresa por su nombre completo, sin importar mayúsculas, tildes ni espacios de más.
 * Un pedazo del nombre no basta: el usuario debe elegir una de las sugerencias.
 */
export function buscarEmpresa(texto: string, lista: readonly Agente[]): Agente | undefined {
  const buscado = normalizar(texto);
  return buscado ? lista.find((a) => normalizar(a.nombre) === buscado) : undefined;
}

/** Acepta coma o punto decimal: «4,5» y «4.5» son 4,5 kW. */
export function leerCapacidad(texto: string): number {
  const limpio = texto.trim().replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(limpio)) return Number.NaN;
  return Number(limpio);
}

/**
 * Valida el formulario con las mismas reglas que la base. Devuelve los errores por campo
 * (vacío = válido). `comercializadores` asegura que la empresa sea de la lista de XM.
 */
export function validarFrontera(
  f: FormularioFrontera,
  comercializadores: readonly Agente[],
): ErroresFrontera {
  const errores: ErroresFrontera = {};
  if (!PATRON_CODIGO.test(f.niu.trim())) {
    errores.niu = "Escribe la Cuenta/NIU como aparece en tu factura: letras, números o guiones.";
  }
  if (!f.comercializador.trim()) {
    errores.comercializador = "Escribe o elige la empresa que te factura la energía.";
  } else if (!buscarEmpresa(f.comercializador, comercializadores)) {
    errores.comercializador = "Elige la empresa de la lista de sugerencias.";
  }
  const capacidad = leerCapacidad(f.capacidadKw);
  if (!Number.isFinite(capacidad) || capacidad <= 0) {
    errores.capacidadKw = "Escribe la capacidad instalada en kW, por ejemplo 5 o 4,5.";
  } else if (capacidad > CAPACIDAD_MAXIMA_KW) {
    errores.capacidadKw = "La herramienta es solo para AGPE de hasta 100 kW.";
  } else if (Math.round(capacidad * 1000) !== capacidad * 1000) {
    errores.capacidadKw = "Usa como máximo tres decimales.";
  }
  if (f.precioPactado !== "no") {
    errores.precioPactado =
      f.precioPactado === "si"
        ? "La herramienta liquida a precio de bolsa: no sirve si vendes a un precio pactado."
        : "Responde si vendes tus excedentes a un precio pactado.";
  }
  return errores;
}

/** Lee la Cuenta/NIU del usuario (o `null` si aún no la registra). */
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

/** Comercializadores en operación según el ListadoAgentes de XM, por nombre. */
export async function leerComercializadores(): Promise<Agente[]> {
  const { data, error } = await agpe
    .from("agentes")
    .select("codigo, nombre")
    .eq("estado", "OPERACION")
    .eq("actividad", "COMERCIALIZACIÓN")
    .order("nombre");
  if (error) throw error;
  return data ?? [];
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
      return new ErrorRegistro("Ya tienes una Cuenta/NIU registrada.");
    }
    return new ErrorRegistro(
      "Esa Cuenta/NIU ya está registrada con esa empresa por otro usuario. Si es tuya, escríbeme.",
      "niu",
    );
  }
  if (error.code === "23514") {
    return new ErrorRegistro("Algún dato no cumple las reglas. Revísalos e inténtalo de nuevo.");
  }
  return new ErrorRegistro("No pudimos registrar tu Cuenta/NIU. Inténtalo de nuevo.");
}

/** Inserta la Cuenta/NIU (una sola vez). Lanza `ErrorRegistro` con un mensaje para el usuario. */
export async function registrarFrontera(
  f: FormularioFrontera,
  comercializadores: readonly Agente[],
): Promise<void> {
  const empresa = buscarEmpresa(f.comercializador, comercializadores);
  if (!empresa) {
    throw new ErrorRegistro("Elige la empresa que te factura la energía.", "comercializador");
  }
  const { error } = await agpe.from("fronteras").insert({
    niu: f.niu.trim().toUpperCase(),
    comercializador_codigo: empresa.codigo,
    comercializador_nombre: empresa.nombre,
    capacidad_kw: leerCapacidad(f.capacidadKw),
    sin_precio_pactado: true,
  });
  if (error) throw errorDeRegistro(error);
}
