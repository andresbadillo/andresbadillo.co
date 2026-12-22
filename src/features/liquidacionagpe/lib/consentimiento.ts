import { agpe } from "./cliente";
import type { TipoConsentimiento } from "./tipos";

/**
 * Versión vigente de la política de tratamiento de datos de la herramienta. Si cambia, cada
 * usuario vuelve a ver la pantalla de consentimiento (se compara con su último registro).
 */
// 2026-12-21: datos del responsable y trámite completos, plazos de conservación, eliminar la
// cuenta y sin la finalidad de novedades (D-036).
// 2026-12-22: medir el uso y dar soporte, y acceso del responsable a los datos (D-037).
export const POLITICA_VERSION = "2026-12-22";
export const POLITICA_FECHA = "22 de diciembre de 2026";

export interface RegistroConsentimiento {
  tipo: TipoConsentimiento;
  version_politica: string;
  aceptado: boolean;
}

/** El último registro por tipo gana. Sin registro de tratamiento vigente y aceptado, no hay acceso. */
export function consentimientoVigente(registros: RegistroConsentimiento[]): boolean {
  const ultimo = registros.find((r) => r.tipo === "tratamiento_datos");
  return Boolean(ultimo && ultimo.aceptado && ultimo.version_politica === POLITICA_VERSION);
}

/** Lee los registros del usuario, del más reciente al más antiguo. */
export async function leerConsentimientos(): Promise<RegistroConsentimiento[]> {
  const { data, error } = await agpe
    .from("consentimientos")
    .select("tipo, version_politica, aceptado")
    .order("registrado_en", { ascending: false })
    .order("id", { ascending: false })
    .limit(20);
  if (error) throw error;
  return data ?? [];
}

/** Registra que el usuario autoriza el tratamiento según la versión vigente de la política. */
export async function registrarAutorizacion(): Promise<void> {
  const { error } = await agpe
    .from("consentimientos")
    .insert([{ tipo: "tratamiento_datos", version_politica: POLITICA_VERSION, aceptado: true }]);
  if (error) throw error;
}

const CLAVE_AUTORIZO = "agpe-autorizo";

/**
 * La autorización se pide antes de ingresar (Decreto 1377 de 2013, art. 5), cuando aún no hay a
 * nombre de quién guardarla. Mientras tanto, en esta pestaña queda la versión que se aceptó.
 */
export function recordarAutorizacion(): void {
  sessionStorage.setItem(CLAVE_AUTORIZO, POLITICA_VERSION);
}

/**
 * Si el usuario tiene vigente su autorización. Si la acaba de dar al ingresar, la registra; si
 * ingresó sin darla (cambió la versión o abrió el enlace en otro equipo), falta.
 */
export async function asegurarAutorizacion(): Promise<boolean> {
  let vigente = consentimientoVigente(await leerConsentimientos());
  if (!vigente && sessionStorage.getItem(CLAVE_AUTORIZO) === POLITICA_VERSION) {
    await registrarAutorizacion();
    vigente = true;
  }
  sessionStorage.removeItem(CLAVE_AUTORIZO);
  return vigente;
}
