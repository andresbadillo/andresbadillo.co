import type { Post } from "@/data/posts";
import type { Project } from "@/data/projectModel";

/**
 * Datos con los que se generó el HTML de la página (scripts/prerender.mjs). Van incrustados para que
 * el primer render del navegador muestre lo mismo que ya se ve, sin pasar por «Cargando…».
 */
export interface InitialData {
  posts?: Post[];
  projects?: Project[];
}

export const INITIAL_DATA_ID = "initial-data";

export function readInitialData(): InitialData {
  const text = document.getElementById(INITIAL_DATA_ID)?.textContent;
  if (!text) return {};
  try {
    return JSON.parse(text) as InitialData;
  } catch {
    return {};
  }
}
