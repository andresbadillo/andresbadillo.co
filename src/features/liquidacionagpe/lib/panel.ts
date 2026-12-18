import { agpe } from "./cliente";

/** Una fila del historial del panel (5.4). Solo totales: la matriz horaria nunca se guarda. */
export interface LiquidacionResumen {
  id: number;
  /** «AAAA-MM». */
  periodo: string;
  ve: number;
  imp: number;
  exp: number;
  exc1: number;
  exc2: number;
  provisional: boolean;
  preliminar: boolean;
  creado_en: string;
  /** Cuántas veces se liquidó ese mes (esta es la más reciente). */
  veces: number;
}

/** Meses que muestra el historial. */
export const LIMITE_HISTORIAL = 36;

/**
 * Filas que se leen para armar el historial. Con un mes liquidado varias veces hacen falta más
 * filas que meses; 500 cubre de sobra 36 meses (el límite es 10 liquidaciones por hora).
 */
export const FILAS_LEIDAS = 500;

/**
 * Deja la liquidación más reciente de cada mes (D-034) y cuenta cuántas hubo. Las anteriores
 * siguen guardadas y se ven desde el resultado. `filas` llega de la más reciente a la más
 * antigua; el historial queda del mes más reciente al más antiguo.
 */
export function ultimaPorMes(
  filas: readonly Omit<LiquidacionResumen, "veces">[],
): LiquidacionResumen[] {
  const porMes = new Map<string, LiquidacionResumen>();
  for (const fila of filas) {
    const vista = porMes.get(fila.periodo);
    if (vista) vista.veces += 1;
    else porMes.set(fila.periodo, { ...fila, veces: 1 });
  }
  return [...porMes.values()]
    .sort((a, b) => (a.periodo < b.periodo ? 1 : a.periodo > b.periodo ? -1 : 0))
    .slice(0, LIMITE_HISTORIAL);
}

/** Historial del usuario: la última liquidación de cada mes (RLS: solo las suyas). */
export async function leerHistorial(): Promise<LiquidacionResumen[]> {
  const { data, error } = await agpe
    .from("liquidaciones")
    .select("id, periodo, ve, imp, exp, exc1, exc2, provisional, preliminar, creado_en")
    .order("creado_en", { ascending: false })
    .order("id", { ascending: false })
    .limit(FILAS_LEIDAS);
  if (error) throw error;
  return ultimaPorMes((data ?? []).map((fila) => ({ ...fila, periodo: fila.periodo.slice(0, 7) })));
}
