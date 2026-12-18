import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";

/**
 * CAPTCHA de Cloudflare Turnstile para los formularios que Supabase Auth protege
 * (signInWithOtp y signInWithPassword). La clave del sitio es pública; la secreta vive solo
 * en Supabase (Authentication > Attack Protection).
 *
 * Sin VITE_TURNSTILE_SITE_KEY el componente no pinta nada y `CAPTCHA_ACTIVO` es false: así el
 * desarrollo sigue funcionando mientras el CAPTCHA esté apagado en Supabase.
 */
export const TURNSTILE_SITE_KEY: string = import.meta.env.VITE_TURNSTILE_SITE_KEY ?? "";
export const CAPTCHA_ACTIVO = TURNSTILE_SITE_KEY.length > 0;

const SCRIPT_URL = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

interface OpcionesTurnstile {
  sitekey: string;
  callback: (token: string) => void;
  "expired-callback": () => void;
  "error-callback": (codigo: string) => boolean | void;
  theme: "light" | "dark";
  language: string;
  appearance: "always" | "execute" | "interaction-only";
  size: "normal" | "flexible" | "compact";
}

interface ApiTurnstile {
  render: (contenedor: HTMLElement, opciones: OpcionesTurnstile) => string;
  reset: (id: string) => void;
  remove: (id: string) => void;
}

declare global {
  interface Window {
    turnstile?: ApiTurnstile;
  }
}

let carga: Promise<ApiTurnstile> | null = null;

/** Carga el script una sola vez para todo el sitio. */
function cargarTurnstile(): Promise<ApiTurnstile> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  carga ??= new Promise<ApiTurnstile>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SCRIPT_URL;
    script.async = true;
    script.onload = () =>
      window.turnstile ? resolve(window.turnstile) : reject(new Error("Turnstile no cargó."));
    script.onerror = () => {
      carga = null;
      script.remove();
      reject(new Error("No se pudo cargar Turnstile."));
    };
    document.head.appendChild(script);
  });
  return carga;
}

export interface TurnstileHandle {
  /** El token sirve una sola vez: se reinicia después de cada intento de ingreso. */
  reiniciar: () => void;
}

interface TurnstileProps {
  /** Recibe el token nuevo, o null cuando vence o falla. */
  onToken: (token: string | null) => void;
  /**
   * Avisa, con el mensaje para la persona, cuando la verificación no puede funcionar: el script
   * no carga (bloqueador, sin conexión) o Cloudflare rechaza la configuración (p. ej. un dominio
   * no autorizado). En esos casos no sirve esperar ni reintentar.
   */
  onFalla?: (mensaje: string) => void;
}

export const Turnstile = forwardRef<TurnstileHandle, TurnstileProps>(function Turnstile(
  { onToken, onFalla },
  ref,
) {
  const contenedor = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string | null>(null);
  const alToken = useRef(onToken);
  const alFallar = useRef(onFalla);
  alToken.current = onToken;
  alFallar.current = onFalla;

  useImperativeHandle(ref, () => ({
    reiniciar: () => {
      alToken.current(null);
      if (widgetId.current && window.turnstile) window.turnstile.reset(widgetId.current);
    },
  }));

  useEffect(() => {
    if (!CAPTCHA_ACTIVO) return;
    let activo = true;
    cargarTurnstile()
      .then((api) => {
        if (!activo || !contenedor.current) return;
        widgetId.current = api.render(contenedor.current, {
          sitekey: TURNSTILE_SITE_KEY,
          callback: (token) => alToken.current(token),
          "expired-callback": () => alToken.current(null),
          "error-callback": (codigo) => {
            alToken.current(null);
            const mensaje = mensajeErrorTurnstile(codigo);
            if (mensaje) {
              alFallar.current?.(mensaje);
              // true: error atendido; Turnstile no lo reintenta.
              return true;
            }
            // false: error pasajero; Turnstile reintenta solo.
            return false;
          },
          theme: document.documentElement.dataset.theme === "light" ? "light" : "dark",
          language: "es",
          // Solo se ve si Cloudflare necesita que la persona haga clic.
          appearance: "interaction-only",
          size: "flexible",
        });
      })
      .catch(() => {
        if (activo) alFallar.current?.(MENSAJE_CAPTCHA_FALLA);
      });
    return () => {
      activo = false;
      if (widgetId.current && window.turnstile) window.turnstile.remove(widgetId.current);
      widgetId.current = null;
    };
  }, []);

  if (!CAPTCHA_ACTIVO) return null;
  return <div ref={contenedor} />;
});

export const MENSAJE_CAPTCHA_PENDIENTE =
  "Estamos comprobando que no eres un robot. Espera unos segundos e inténtalo de nuevo.";
export const MENSAJE_CAPTCHA_FALLA =
  "No cargó la verificación anti-robots. Revisa tu conexión o desactiva el bloqueador para este sitio y recarga.";
export const MENSAJE_CAPTCHA_CONFIGURACION =
  "La verificación anti-robots no está disponible en esta dirección. Ingresa desde andresbadillo.co.";

/**
 * Errores de Turnstile que no se arreglan reintentando: 110xxx (clave del sitio, dominio no
 * autorizado, parámetros) y 400xxx (configuración inválida). Los demás (desafío fallido, red,
 * tiempo agotado) los reintenta el propio widget.
 * https://developers.cloudflare.com/turnstile/troubleshooting/client-side-errors/error-codes/
 */
export function mensajeErrorTurnstile(codigo: string | undefined): string | null {
  return codigo && /^(110|400)\d{3}$/.test(codigo) ? MENSAJE_CAPTCHA_CONFIGURACION : null;
}
