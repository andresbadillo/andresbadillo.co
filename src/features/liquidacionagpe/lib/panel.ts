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
}

export const LIMITE_HISTORIAL = 36;

/** Liquidaciones del usuario, de la más reciente a la más antigua (RLS: solo las suyas). */
export async function leerHistorial(): Promise<LiquidacionResumen[]> {
  const { data, error } = await agpe
    .from("liquidaciones")
    .select("id, periodo, ve, imp, exp, exc1, exc2, provisional, preliminar, creado_en")
    .order("creado_en", { ascending: false })
    .order("id", { ascending: false })
    .limit(LIMITE_HISTORIAL);
  if (error) throw error;
  return (data ?? []).map((fila) => ({ ...fila, periodo: fila.periodo.slice(0, 7) }));
}
