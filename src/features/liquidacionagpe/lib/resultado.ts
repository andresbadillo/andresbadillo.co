import type { Aviso, RenglonDesglose } from "./api";
import { agpe } from "./cliente";

/**
 * Resultado de una liquidación guardada (5.6). Se lee de `agpe.liquidaciones` con RLS: cada
 * usuario solo ve las suyas. La matriz horaria nunca se guarda; con los totales basta para
 * rehacer el desglose.
 */
export interface LiquidacionGuardada {
  id: number;
  /** «AAAA-MM». */
  periodo: string;
  modo: string;
  imp: number;
  exp: number;
  exc1: number;
  exc2: number;
  cu: number;
  cvm: number;
  energia_neta_cu: number;
  cobro_cvm: number;
  valor_exc2: number;
  ve: number;
  provisional: boolean;
  preliminar: boolean;
  avisos: Aviso[];
  creado_en: string;
  precios_cargados_en: string | null;
  motor_version: string;
}

const COLUMNAS =
  "id, periodo, modo, imp, exp, exc1, exc2, cu, cvm, energia_neta_cu, cobro_cvm, valor_exc2, ve, provisional, preliminar, avisos, creado_en, precios_cargados_en, motor_version";

/** Id de la ruta: entero positivo, o null si la URL trae otra cosa. */
export function idDeRuta(texto: string | undefined): number | null {
  if (!texto || !/^\d{1,15}$/.test(texto)) return null;
  const id = Number(texto);
  return id > 0 ? id : null;
}

function avisosValidos(valor: unknown): Aviso[] {
  if (!Array.isArray(valor)) return [];
  return valor
    .filter(
      (a): a is { codigo: string; mensaje: string; detalle?: unknown } =>
        typeof a === "object" &&
        a !== null &&
        typeof (a as { codigo?: unknown }).codigo === "string" &&
        typeof (a as { mensaje?: unknown }).mensaje === "string",
    )
    .map((a) => ({
      codigo: a.codigo,
      mensaje: a.mensaje,
      detalle: Array.isArray(a.detalle)
        ? a.detalle.filter((d): d is string => typeof d === "string")
        : [],
    }));
}

/**
 * Si el mes se volvió a liquidar después de esta, la más reciente (D-034): el historial solo
 * muestra esa, y desde una anterior se ofrece ir a ella.
 */
export async function leerMasReciente(
  l: Pick<LiquidacionGuardada, "id" | "periodo" | "creado_en">,
): Promise<{ id: number; creado_en: string } | null> {
  const { data, error } = await agpe
    .from("liquidaciones")
    .select("id, creado_en")
    .eq("periodo", `${l.periodo}-01`)
    .neq("id", l.id)
    .gt("creado_en", l.creado_en)
    .order("creado_en", { ascending: false })
    .order("id", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data;
}

/** La liquidación del usuario con ese id, o null si no existe o no es suya. */
export async function leerLiquidacion(id: number): Promise<LiquidacionGuardada | null> {
  const { data, error } = await agpe
    .from("liquidaciones")
    .select(COLUMNAS)
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return { ...data, periodo: data.periodo.slice(0, 7), avisos: avisosValidos(data.avisos) };
}

/**
 * Renglones del desglose en el orden del art. 26, con las mismas etiquetas que
 * `agpe_core.desglose`. Llega hasta el VE (D-026): sin contribución, AP ni total.
 */
export function desgloseDe(l: LiquidacionGuardada): RenglonDesglose[] {
  const kwh = (clave: string, etiqueta: string, valor: number): RenglonDesglose => ({
    clave,
    etiqueta,
    valor: Math.round(valor * 10_000) / 10_000,
    unidad: "kWh",
  });
  const cop = (clave: string, etiqueta: string, valor: number): RenglonDesglose => ({
    clave,
    etiqueta,
    valor: Math.round(valor * 100) / 100,
    unidad: "COP",
  });
  return [
    kwh("imp", "Importación del mes", l.imp),
    kwh("exp", "Exportación del mes", l.exp),
    kwh("exc1", "Crédito de energía permutado (Exc1)", l.exc1),
    kwh("exc2", "Excedentes sobre la importación (Exc2)", l.exc2),
    cop("energia_neta_cu", "Energía neta a CU: (Exc1 − Imp) × CU", l.energia_neta_cu),
    cop("cobro_cvm", "Comercialización del crédito: −Exc1 × Cvm,i,j", l.cobro_cvm),
    cop(
      "valor_exc2",
      l.modo === "mcm"
        ? "Valoración de Exc2 al MCm"
        : "Valoración horaria de Exc2 a precio de bolsa",
      l.valor_exc2,
    ),
    cop("ve", "Valor de los excedentes (VE)", l.ve),
  ];
}

/** Explicación corta de las marcas del resultado. */
export function estadoDe(l: Pick<LiquidacionGuardada, "provisional" | "preliminar">): {
  etiqueta: string;
  texto: string;
} | null {
  if (l.provisional) {
    return {
      etiqueta: "Provisional",
      texto:
        "Algunas horas con excedentes aún no tienen precio de bolsa publicado y se valoraron en $0.",
    };
  }
  if (l.preliminar) {
    return {
      etiqueta: "Preliminar",
      texto:
        "Se calculó con precios de bolsa que aún no son los definitivos. Vuelve a liquidar desde el día 8 del mes siguiente.",
    };
  }
  return null;
}
