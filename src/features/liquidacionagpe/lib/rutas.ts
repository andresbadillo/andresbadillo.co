/** Rutas de la herramienta. Todas viven bajo /liquidacionagpe (D-001). */
export const BASE = "/liquidacionagpe";

export const RUTAS = {
  inicio: BASE,
  ingresar: `${BASE}/ingresar`,
  callback: `${BASE}/auth/callback`,
  consentimiento: `${BASE}/consentimiento`,
  registro: `${BASE}/registro`,
  panel: `${BASE}/panel`,
  nueva: `${BASE}/nueva`,
  politica: `${BASE}/politica-datos`,
  metodologia: `${BASE}/metodologia`,
} as const;

/** Página del resultado de una liquidación guardada (5.6). */
export function rutaResultado(id: number): string {
  return `${BASE}/resultado/${id}`;
}

const CLAVE_VOLVER = "agpe-volver-a";

/**
 * Solo se acepta volver a una ruta interna de la herramienta: evita redirecciones abiertas
 * (`?volver=https://otro.sitio` o `//otro.sitio`).
 */
export function destinoSeguro(destino: string | null | undefined): string {
  if (!destino) return RUTAS.panel;
  if (!destino.startsWith(`${BASE}/`) || destino.startsWith("//") || destino.includes("\\")) {
    return RUTAS.panel;
  }
  const sinPublicas = [RUTAS.ingresar, RUTAS.callback, RUTAS.consentimiento];
  if (sinPublicas.some((ruta) => destino === ruta || destino.startsWith(`${ruta}?`))) {
    return RUTAS.panel;
  }
  return destino;
}

/** Guarda a dónde volver tras el login (sobrevive a la redirección de Google o Microsoft). */
export function recordarDestino(destino: string | null | undefined): void {
  sessionStorage.setItem(CLAVE_VOLVER, destinoSeguro(destino));
}

export function tomarDestino(): string {
  const destino = sessionStorage.getItem(CLAVE_VOLVER);
  sessionStorage.removeItem(CLAVE_VOLVER);
  return destinoSeguro(destino);
}
