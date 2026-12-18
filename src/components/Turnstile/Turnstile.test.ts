import { describe, expect, it } from "vitest";
import { MENSAJE_CAPTCHA_CONFIGURACION, mensajeErrorTurnstile } from "./Turnstile";

describe("mensajeErrorTurnstile", () => {
  it.each(["110200", "110100", "110110", "400020", "400070"])(
    "%s es de configuración: no se reintenta",
    (codigo) => {
      expect(mensajeErrorTurnstile(codigo)).toBe(MENSAJE_CAPTCHA_CONFIGURACION);
    },
  );

  it.each(["300030", "600010", "200500", "11020", "1102000", "", undefined])(
    "%s se deja reintentar al widget",
    (codigo) => {
      expect(mensajeErrorTurnstile(codigo)).toBeNull();
    },
  );
});
