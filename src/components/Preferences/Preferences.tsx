import { useLocale } from "@/i18n/LocaleProvider";
import { isSpanishOnly, localizedPath, type Locale } from "@/i18n/locale";
import clsx from "clsx";
import { useEffect, useId, useRef } from "react";
import { useLocation } from "react-router-dom";
import styles from "./Preferences.module.scss";

type Theme = "dark" | "light";

interface PreferencesProps {
  theme: Theme;
  onThemeChange: (next: Theme) => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** El header se escondió al bajar: el panel se cierra con él. */
  headerHidden: boolean;
}

/* Cada idioma se escribe en su propia lengua: así lo reconoce quien no entiende la actual. */
const LANGUAGES: { locale: Locale; label: string }[] = [
  { locale: "es", label: "Español" },
  { locale: "en", label: "English" },
];

function SlidersIcon() {
  return (
    <svg className={styles.icon} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <g stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
        <path d="M4 8h8M18 8h2M4 16h2M12 16h8" />
        <circle cx="15" cy="8" r="3" />
        <circle cx="9" cy="16" r="3" />
      </g>
    </svg>
  );
}

function SunIcon() {
  return (
    <svg className={styles.optionIcon} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <g stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2M12 20v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M2 12h2M20 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4" />
      </g>
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg className={styles.optionIcon} viewBox="0 0 24 24" aria-hidden="true">
      <path fill="currentColor" d="M21 12.8A9 9 0 1111.2 3a7 7 0 009.8 9.8z" />
    </svg>
  );
}

/** Botón del header que abre un panel con el idioma y el tema. */
export function Preferences({ theme, onThemeChange, open, onOpenChange, headerHidden }: PreferencesProps) {
  const { locale, switchLocale, t } = useLocale();
  const { pathname } = useLocation();
  const id = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const activeLanguageRef = useRef<HTMLAnchorElement>(null);
  const openOnMount = useRef(open);

  /* Abierto al montar: se acaba de cambiar de idioma. El foco vuelve a la opción elegida. */
  useEffect(() => {
    if (openOnMount.current) activeLanguageRef.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    if (headerHidden) onOpenChange(false);
  }, [headerHidden, onOpenChange]);

  /* Se cierra con Escape (el foco vuelve al botón), al tocar fuera o al salir con Tab. */
  useEffect(() => {
    if (!open) return;
    const closeIfOutside = (event: Event) => {
      if (!rootRef.current?.contains(event.target as Node)) onOpenChange(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      onOpenChange(false);
      buttonRef.current?.focus();
    };
    document.addEventListener("pointerdown", closeIfOutside);
    document.addEventListener("focusin", closeIfOutside);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", closeIfOutside);
      document.removeEventListener("focusin", closeIfOutside);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onOpenChange]);

  const themes = [
    { value: "light", label: t("themeLight"), Icon: SunIcon },
    { value: "dark", label: t("themeDark"), Icon: MoonIcon },
  ] as const;

  return (
    <div ref={rootRef} className={styles.root}>
      <button
        ref={buttonRef}
        type="button"
        className={styles.button}
        aria-label={t("preferences")}
        aria-expanded={open}
        aria-controls={`${id}-panel`}
        onClick={() => onOpenChange(!open)}
      >
        <SlidersIcon />
      </button>
      {/* Siempre en el HTML (oculto): los buscadores siguen el enlace al otro idioma. */}
      <div id={`${id}-panel`} className={styles.panel} hidden={!open}>
        {/* Liquidación AGPE y el panel solo existen en español. */}
        {isSpanishOnly(pathname) ? null : (
          <div role="group" aria-labelledby={`${id}-language`}>
            <p id={`${id}-language`} className={styles.label}>
              {t("preferencesLanguage")}
            </p>
            <div className={styles.segmented}>
              {/* Enlaces de verdad: cada idioma es otra URL, que se puede abrir en otra pestaña o rastrear. */}
              {LANGUAGES.map((item) => (
                <a
                  key={item.locale}
                  ref={item.locale === locale ? activeLanguageRef : undefined}
                  href={localizedPath(item.locale, pathname)}
                  hrefLang={item.locale}
                  lang={item.locale}
                  className={clsx(styles.option, item.locale === locale && styles.optionActive)}
                  aria-current={item.locale === locale ? "true" : undefined}
                  onClick={(event) => {
                    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                    event.preventDefault();
                    if (item.locale !== locale) {
                      switchLocale(item.locale, localizedPath(item.locale, pathname));
                    }
                  }}
                >
                  {item.label}
                </a>
              ))}
            </div>
          </div>
        )}
        <div role="group" aria-labelledby={`${id}-theme`}>
          <p id={`${id}-theme`} className={styles.label}>
            {t("preferencesTheme")}
          </p>
          <div className={styles.segmented}>
            {themes.map(({ value, label, Icon }) => (
              <button
                key={value}
                type="button"
                className={clsx(styles.option, theme === value && styles.optionActive)}
                aria-pressed={theme === value}
                onClick={() => onThemeChange(value)}
              >
                <Icon />
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
