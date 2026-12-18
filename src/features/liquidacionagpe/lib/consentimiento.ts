import { agpe } from "./cliente";
import type { TipoConsentimiento } from "./tipos";

/**
 * Versión vigente de la política de tratamiento de datos de la herramienta. Si cambia, cada
 * usuario vuelve a ver la pantalla de consentimiento (se compara con su último registro).
 */
// 2026-12-18: registro de envíos de correo, Cloudflare (anti-robots), estadísticas de visitas,
// almacenamiento en el navegador y aportes voluntarios por Bre-B (7.2).
export const POLITICA_VERSION = "2026-12-18-provisional";
export const POLITICA_FECHA = "18 de diciembre de 2026";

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

/**
 * Registra las dos casillas por separado: el tratamiento (obligatorio para usar la herramienta)
 * y las novedades por correo (opcional; se guarda también cuando no se marca).
 */
export async function registrarConsentimientos(novedades: boolean): Promise<void> {
  const { error } = await agpe.from("consentimientos").insert([
    { tipo: "tratamiento_datos", version_politica: POLITICA_VERSION, aceptado: true },
    { tipo: "novedades", version_politica: POLITICA_VERSION, aceptado: novedades },
  ]);
  if (error) throw error;
}
