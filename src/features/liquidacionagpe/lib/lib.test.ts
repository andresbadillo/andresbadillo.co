import { describe, expect, it, vi } from "vitest";

// consentimiento.ts importa el cliente; en las pruebas no hace falta Supabase.
vi.mock("./cliente", () => ({ agpe: {} }));

const { destinoSeguro, RUTAS } = await import("./rutas");
const { consentimientoVigente, POLITICA_VERSION } = await import("./consentimiento");
const { mensajeErrorAuth, mensajeErrorCallback } = await import("./mensajes");

describe("destinoSeguro", () => {
  it("acepta rutas internas de la herramienta", () => {
    expect(destinoSeguro("/liquidacionagpe/panel")).toBe("/liquidacionagpe/panel");
    expect(destinoSeguro("/liquidacionagpe/resultado/7?x=1")).toBe(
      "/liquidacionagpe/resultado/7?x=1",
    );
  });

  it.each([
    null,
    "",
    "https://otro.sitio",
    "//otro.sitio",
    "/\\otro.sitio",
    "/admin",
    "/liquidacionagpe",
    "/liquidacionagpeX/panel",
    "/liquidacionagpe/ingresar",
    "/liquidacionagpe/auth/callback?code=1",
    "/liquidacionagpe/consentimiento",
  ])("manda al panel lo que no es seguro o no sirve: %s", (destino) => {
    expect(destinoSeguro(destino)).toBe(RUTAS.panel);
  });
});

describe("consentimientoVigente", () => {
  const ok = {
    tipo: "tratamiento_datos" as const,
    version_politica: POLITICA_VERSION,
    aceptado: true,
  };

  it("vale con el último tratamiento aceptado en la versión vigente", () => {
    expect(consentimientoVigente([{ ...ok, tipo: "novedades", aceptado: false }, ok])).toBe(true);
  });

  it("no vale sin registros, con otra versión o si el último fue rechazado", () => {
    expect(consentimientoVigente([])).toBe(false);
    expect(consentimientoVigente([{ ...ok, version_politica: "vieja" }])).toBe(false);
    expect(consentimientoVigente([{ ...ok, aceptado: false }, ok])).toBe(false);
  });
});

describe("mensajes de error", () => {
  it("distingue código vencido, límite de envíos, registro cerrado y captcha", () => {
    expect(mensajeErrorAuth({ code: "otp_expired" })).toMatch(/venció/);
    expect(mensajeErrorAuth({ status: 429, message: "x" })).toMatch(/minuto/);
    expect(mensajeErrorAuth({ code: "signup_disabled" })).toMatch(/cuentas nuevas/);
    expect(mensajeErrorAuth({ code: "captcha_failed" })).toMatch(/robot/);
    expect(
      mensajeErrorAuth({ code: "email_address_invalid", message: "Email address is invalid" }),
    ).toMatch(/correo/);
    expect(mensajeErrorAuth(null)).toBe("");
  });

  it("traduce los errores del callback", () => {
    expect(mensajeErrorCallback("access_denied", null)).toMatch(/Cancelaste/);
    expect(mensajeErrorCallback("server_error", "Signups not allowed for this instance")).toMatch(
      /cuentas nuevas/,
    );
    expect(mensajeErrorCallback(null, "Error getting user email from external provider")).toMatch(
      /correo/,
    );
  });
});
