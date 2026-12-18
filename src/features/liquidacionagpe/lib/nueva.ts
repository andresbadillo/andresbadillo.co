import { ErrorApiAgpe, type ProblemaArchivo } from "./api";

/**
 * Lógica de «Nueva liquidación» (5.5), sin React para poder probarla.
 *
 * D-027: el mes sale del archivo (la API lo detecta en `/revisar`); el CU y el Cvm,i,j se piden
 * después, ya sabiendo el mes. D-026: no se piden contribución ni alumbrado público.
 */

/** Primer mes que liquida la API (Res. CREG 174 de 2021). */
export const PRIMER_MES = "2022-01";

/** Año y mes de hoy en Colombia, como `AAAA-MM`. */
export function mesActual(ahora: Date = new Date()): string {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Bogota",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(ahora);
  const parte = (tipo: string) => partes.find((p) => p.type === tipo)?.value ?? "";
  return `${parte("year")}-${parte("month")}`;
}

function mesMenos(periodo: string, meses: number): string {
  const [anio, mes] = periodo.split("-").map(Number);
  const indice = anio * 12 + (mes - 1) - meses;
  return `${Math.floor(indice / 12)}-${String((indice % 12) + 1).padStart(2, "0")}`;
}

/** Meses que se pueden liquidar, del más reciente (el mes en curso) a enero de 2022. */
export function mesesDisponibles(ahora: Date = new Date()): string[] {
  const meses: string[] = [];
  for (let m = mesActual(ahora); m >= PRIMER_MES; m = mesMenos(m, 1)) meses.push(m);
  return meses;
}

/** Por defecto, el mes anterior: el último que ya tiene factura. */
export function mesPorDefecto(ahora: Date = new Date()): string {
  return mesMenos(mesActual(ahora), 1);
}

// --- CU y Cvm,i,j ---------------------------------------------------------------------------

const SIMPLE = /^\d+([.,]\d+)?$/;
const MILES_PUNTO_DEC_COMA = /^\d{1,3}(\.\d{3})+,\d+$/;
const MILES_COMA_DEC_PUNTO = /^\d{1,3}(,\d{3})+\.\d+$/;

/**
 * Pesos por kWh como los escribe la gente: «812,45», «812.45» o «1.050,23». «1.050» o «1,050»
 * a secas son ambiguos (¿mil cincuenta o uno coma cero cinco?): se piden sin separador de miles.
 */
export function leerPesosKwh(texto: string): number | "ambiguo" | null {
  const limpio = texto.trim().replace(/\s/g, "");
  if (!limpio) return null;
  if (/^\d{1,3}[.,]\d{3}$/.test(limpio)) return "ambiguo";
  if (SIMPLE.test(limpio)) return Number(limpio.replace(",", "."));
  if (MILES_PUNTO_DEC_COMA.test(limpio)) return Number(limpio.replace(/\./g, "").replace(",", "."));
  if (MILES_COMA_DEC_PUNTO.test(limpio)) return Number(limpio.replace(/,/g, ""));
  return null;
}

export interface FormularioTarifa {
  cu: string;
  cvm: string;
}

export type ErroresTarifa = Partial<Record<keyof FormularioTarifa, string>>;

const AMBIGUO = "Escríbelo sin separador de miles, por ejemplo 1050 o 1050,5.";

/** Valida los dos valores; si están bien, los devuelve con punto decimal para la API. */
export function validarTarifa(f: FormularioTarifa): {
  errores: ErroresTarifa;
  valores?: { cu: string; cvm: string };
} {
  const errores: ErroresTarifa = {};
  const cu = leerPesosKwh(f.cu);
  const cvm = leerPesosKwh(f.cvm);

  if (cu === "ambiguo") errores.cu = AMBIGUO;
  else if (cu === null || !(cu > 0)) errores.cu = "Escribe el CU de tu factura, en pesos por kWh.";

  if (cvm === "ambiguo") errores.cvm = AMBIGUO;
  else if (cvm === null || !(cvm > 0)) {
    errores.cvm = "Escribe el Cvm,i,j de tu factura, en pesos por kWh.";
  } else if (typeof cu === "number" && cu > 0 && cvm >= cu) {
    errores.cvm = "El Cvm,i,j es una parte del CU: debe ser menor que el CU.";
  }

  if (Object.keys(errores).length > 0 || typeof cu !== "number" || typeof cvm !== "number") {
    return { errores };
  }
  return { errores, valores: { cu: String(cu), cvm: String(cvm) } };
}

// --- Errores de la API ----------------------------------------------------------------------

export interface ProblemaMostrado {
  mensaje: string;
  /** Problemas del archivo, con las celdas o filas afectadas. */
  problemas: ProblemaArchivo[];
}

/** Lo que se le muestra al usuario cuando falla la revisión o la liquidación. */
export function problemaDe(error: unknown): ProblemaMostrado {
  if (!(error instanceof ErrorApiAgpe)) {
    return { mensaje: "Algo falló de nuestro lado. Inténtalo de nuevo.", problemas: [] };
  }
  const problemas = error.detalle.filter(
    (d): d is ProblemaArchivo => typeof d === "object" && d !== null && "mensaje" in d,
  );
  const textos = error.detalle.filter((d): d is string => typeof d === "string");
  return {
    mensaje: error.message,
    problemas:
      problemas.length > 0 || textos.length === 0
        ? problemas
        : [{ codigo: error.codigo, mensaje: textos.join(" "), detalle: [] }],
  };
}
