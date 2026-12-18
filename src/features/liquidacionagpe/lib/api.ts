import { agpe } from "./cliente";
import type { EnvioCorreo } from "./correo";

/**
 * Cliente de la API de la herramienta (`/api/agpe/*`, mismo origen que la web).
 * En desarrollo, el proxy de Vite la manda a `uv run python -m agpe_api` (puerto 8077).
 * Cada llamada lleva el JWT de la sesión de la herramienta; la API filtra todo por ese usuario.
 */
export const API_AGPE = "/api/agpe";

// --- Tipos de las respuestas (espejo de agpe_api y agpe_core) ------------------------------

export interface Frontera {
  id: number;
  niu: string;
  codigo_frontera_sic: string | null;
  operador_red: string | null;
  mercado: string | null;
  comercializador_codigo: string;
  comercializador_nombre: string;
  nivel_tension: number | null;
  capacidad_kw: number;
  propiedad_activo: string | null;
}

export interface RespuestaSesion {
  usuario_id: string;
  correo: string | null;
  frontera: Frontera | null;
}

export interface Aviso {
  codigo: string;
  mensaje: string;
  detalle: string[];
}

export interface RenglonDesglose {
  clave: string;
  etiqueta: string;
  valor: number;
  unidad: "kWh" | "COP" | string;
}

export interface ResultadoLiquidacion {
  periodo: string;
  modo: string;
  asignacion: string;
  regla_tope: string;
  imp: number;
  exp: number;
  exc1: number;
  exc2: number;
  cu: number;
  cvm: number;
  contrib_pct: number;
  ap_pct: number;
  mcm: number | null;
  energia_neta_cu: number;
  cobro_cvm: number;
  valor_exc2: number;
  ve: number;
  base_contrib_ap: number;
  contribucion: number;
  ap: number;
  total: number;
  hora_corte: string | null;
  horas_con_tope: number;
  horas_sin_precio: string[];
  dias_faltantes: string[];
  provisional: boolean;
  preliminar: boolean;
  avisos: Aviso[];
  motor_version: string;
}

export interface RespuestaLiquidacion {
  id: number;
  /** Envío del PDF por correo (6.2). */
  correo: EnvioCorreo;
  resultado: ResultadoLiquidacion;
  desglose: RenglonDesglose[];
  precios: { origen: "copia" | "xm" | "copia_sin_xm"; cargados_en: string };
}

/** Lo que la API sabe del archivo antes de pedir el CU (D-027). */
export interface RespuestaRevision {
  /** Mes del archivo, `AAAA-MM`. */
  periodo: string;
  formato: "plantilla" | "libre" | string;
  importacion_kwh: number;
  exportacion_kwh: number;
  avisos: Aviso[];
}

export interface DatosLiquidacion {
  periodo: string;
  archivo: File;
  /** Números con punto decimal, tal como los manda el formulario. */
  cu: string;
  cvm: string;
  contribPct: string;
  apPct: string;
}

// --- Errores --------------------------------------------------------------------------------

/** Un problema de la lectura del archivo (lo que la API manda en `detalle` de `archivo_invalido`). */
export interface ProblemaArchivo {
  codigo: string;
  mensaje: string;
  detalle: string[];
}

export class ErrorApiAgpe extends Error {
  constructor(
    readonly estado: number,
    readonly codigo: string,
    mensaje: string,
    readonly detalle: Array<string | ProblemaArchivo> = [],
    /** Segundos para reintentar (429). */
    readonly reintentarEn: number | null = null,
  ) {
    super(mensaje);
    this.name = "ErrorApiAgpe";
  }
}

const MENSAJES_POR_ESTADO: Record<number, string> = {
  401: "Tu sesión venció. Vuelve a ingresar.",
  413: "El archivo pesa más de 1 MB. Usa la plantilla del mes.",
  429: "Hiciste muchas liquidaciones seguidas. Espera unos minutos.",
  502: "El servicio no respondió. Inténtalo de nuevo en unos minutos.",
  503: "El servicio no está disponible en este momento. Inténtalo de nuevo en unos minutos.",
  504: "El cálculo tardó demasiado. Inténtalo de nuevo en unos minutos.",
};

/**
 * Convierte una respuesta fallida en `ErrorApiAgpe`. La API siempre manda
 * `{"error": {codigo, mensaje, detalle}}`; si no (p. ej. un 413 o un 504 de Vercel), se usa un
 * mensaje según el estado.
 */
export async function errorDeRespuesta(respuesta: Response): Promise<ErrorApiAgpe> {
  const reintentar = Number(respuesta.headers.get("Retry-After"));
  const reintentarEn = Number.isFinite(reintentar) && reintentar > 0 ? reintentar : null;
  try {
    const cuerpo: unknown = await respuesta.json();
    const error = (cuerpo as { error?: Partial<ProblemaArchivo> } | null)?.error;
    if (error && typeof error.codigo === "string" && typeof error.mensaje === "string") {
      const detalle = Array.isArray(error.detalle)
        ? (error.detalle as Array<string | ProblemaArchivo>)
        : [];
      return new ErrorApiAgpe(respuesta.status, error.codigo, error.mensaje, detalle, reintentarEn);
    }
  } catch {
    // Cuerpo vacío o que no es JSON: se usa el mensaje genérico.
  }
  const mensaje =
    MENSAJES_POR_ESTADO[respuesta.status] ?? "Algo falló de nuestro lado. Inténtalo de nuevo.";
  return new ErrorApiAgpe(respuesta.status, `http_${respuesta.status}`, mensaje, [], reintentarEn);
}

export const ERROR_SIN_CONEXION =
  "No hay conexión con el servidor. Revisa tu internet e inténtalo de nuevo.";

// --- Llamadas -------------------------------------------------------------------------------

async function token(): Promise<string> {
  // getSession renueva el token si está por vencer.
  const { data } = await agpe.auth.getSession();
  const acceso = data.session?.access_token;
  if (!acceso) throw new ErrorApiAgpe(401, "sin_sesion", MENSAJES_POR_ESTADO[401]);
  return acceso;
}

async function pedir(ruta: string, init: RequestInit = {}): Promise<Response> {
  const cabeceras = new Headers(init.headers);
  cabeceras.set("Authorization", `Bearer ${await token()}`);
  let respuesta: Response;
  try {
    respuesta = await fetch(`${API_AGPE}${ruta}`, {
      ...init,
      headers: cabeceras,
      cache: "no-store",
    });
  } catch {
    throw new ErrorApiAgpe(0, "sin_conexion", ERROR_SIN_CONEXION);
  }
  if (!respuesta.ok) throw await errorDeRespuesta(respuesta);
  return respuesta;
}

/** Cada cuánto vale la pena volver a despertar la API (8.2). */
export const PRECALENTAR_CADA_MS = 5 * 60 * 1000;
let ultimaPrecalentada = Number.NEGATIVE_INFINITY;

/**
 * Despierta la función de la API sin esperar la respuesta (8.2). En frío, Vercel tarda unos
 * segundos en arrancar Python e importar el motor; si eso pasa mientras la persona mira el panel
 * o el paso 1, la plantilla, la revisión del archivo y la liquidación ya no lo esperan. `/salud`
 * no pide sesión ni consulta nada. Como mucho una vez cada cinco minutos; los errores se ignoran.
 */
export function precalentarApi(ahora: number = Date.now()): boolean {
  if (ahora - ultimaPrecalentada < PRECALENTAR_CADA_MS) return false;
  ultimaPrecalentada = ahora;
  void fetch(`${API_AGPE}/salud`, { cache: "no-store" }).catch(() => undefined);
  return true;
}

/** Quién es el usuario y si ya registró su frontera. */
export async function leerSesionApi(): Promise<RespuestaSesion> {
  return (await pedir("/sesion")).json() as Promise<RespuestaSesion>;
}

/** Plantilla Excel del mes (`AAAA-MM`), con el nombre de archivo que propone la API. */
export async function descargarPlantilla(
  periodo: string,
): Promise<{ archivo: Blob; nombre: string }> {
  const respuesta = await pedir(`/plantilla?periodo=${encodeURIComponent(periodo)}`);
  return {
    archivo: await respuesta.blob(),
    nombre: nombreArchivo(respuesta, `plantilla-agpe-${periodo}.xlsx`),
  };
}

/** Vuelve a enviar el PDF al correo de la cuenta (6.2). Devuelve a qué dirección. */
export async function enviarPorCorreo(id: number): Promise<{ para: string }> {
  const respuesta = await pedir(`/liquidaciones/${encodeURIComponent(String(id))}/enviar`, {
    method: "POST",
  });
  return (await respuesta.json()) as { para: string };
}

/** PDF de una liquidación del usuario (6.1), con el nombre de archivo que propone la API. */
export async function descargarPdf(id: number): Promise<{ archivo: Blob; nombre: string }> {
  const respuesta = await pedir(`/liquidaciones/${encodeURIComponent(String(id))}/pdf`);
  return {
    archivo: await respuesta.blob(),
    nombre: nombreArchivo(respuesta, `liquidacion-agpe-${id}.pdf`),
  };
}

/** Detecta el mes del archivo y lo valida, sin consultar XM ni guardar nada. */
export async function revisarArchivo(archivo: File): Promise<RespuestaRevision> {
  const formulario = new FormData();
  formulario.append("archivo", archivo, archivo.name);
  return (
    await pedir("/revisar", { method: "POST", body: formulario })
  ).json() as Promise<RespuestaRevision>;
}

export async function liquidarMes(datos: DatosLiquidacion): Promise<RespuestaLiquidacion> {
  const formulario = new FormData();
  formulario.append("archivo", datos.archivo, datos.archivo.name);
  formulario.append("periodo", datos.periodo);
  formulario.append("cu", datos.cu);
  formulario.append("cvm", datos.cvm);
  formulario.append("contrib_pct", datos.contribPct);
  formulario.append("ap_pct", datos.apPct);
  return (
    await pedir("/liquidar", { method: "POST", body: formulario })
  ).json() as Promise<RespuestaLiquidacion>;
}

export function nombreArchivo(respuesta: Response, porDefecto: string): string {
  const disposicion = respuesta.headers.get("Content-Disposition") ?? "";
  const nombre = /filename="([^"]+)"/.exec(disposicion)?.[1];
  // Solo un nombre simple: nada de rutas.
  return nombre && /^[\w.-]+$/.test(nombre) ? nombre : porDefecto;
}

/** Ofrece un Blob como descarga sin dejar URLs colgando. */
export function guardarArchivo(archivo: Blob, nombre: string): void {
  const url = URL.createObjectURL(archivo);
  const enlace = document.createElement("a");
  enlace.href = url;
  enlace.download = nombre;
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
