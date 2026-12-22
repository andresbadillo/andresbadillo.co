export type Locale = "es" | "en";

/** El inglés vive bajo /en; el español, en la raíz. El mismo criterio está en public/locale-init.js. */
export const EN_BASE = "/en";

/** Secciones que solo existen en español: no tienen versión bajo /en. */
const SPANISH_ONLY = ["/liquidacionagpe", "/admin"];

/** El idioma sale de la URL, no del navegador: así cada idioma se puede enlazar e indexar. */
export function localeFromPath(pathname: string): Locale {
  return pathname === EN_BASE || pathname.startsWith(`${EN_BASE}/`) ? "en" : "es";
}

export function isSpanishOnly(path: string): boolean {
  return SPANISH_ONLY.some((base) => path === base || path.startsWith(`${base}/`));
}

/** Dirección pública de una ruta interna (sin /en) en cada idioma. */
export function localizedPath(locale: Locale, path: string): string {
  if (locale === "es" || isSpanishOnly(path)) return path;
  return path === "/" ? EN_BASE : `${EN_BASE}${path}`;
}

export function otherLocale(locale: Locale): Locale {
  return locale === "es" ? "en" : "es";
}

/** Un campo vacío usa el otro idioma. */
export function pickLocalized(
  locale: Locale,
  es: string | null | undefined,
  en: string | null | undefined,
): string {
  const primary = (locale === "es" ? es : en)?.trim() ?? "";
  const fallback = (locale === "es" ? en : es)?.trim() ?? "";
  return primary || fallback;
}
