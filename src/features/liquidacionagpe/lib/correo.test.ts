import { describe, expect, it } from "vitest";
import { avisoDeCorreo, envioDeEstado, recienLiquidada } from "./correo";

describe("aviso del correo con el PDF (6.2)", () => {
  it("cuenta a qué correo se envió", () => {
    expect(avisoDeCorreo({ estado: "enviado", para: "ana@ejemplo.com" })).toEqual({
      tipo: "exito",
      texto: "Te enviamos el PDF a ana@ejemplo.com.",
    });
  });

  it("explica por qué no se envió y ofrece descargarlo", () => {
    expect(avisoDeCorreo({ estado: "limite", motivo: "usuario" })?.texto).toContain("10 correos");
    expect(avisoDeCorreo({ estado: "limite", motivo: "dia" })?.texto).toContain("límite");
    expect(avisoDeCorreo({ estado: "fallo" })?.texto).toContain("Descárgalo");
    expect(avisoDeCorreo({ estado: "sin_correo" })?.tipo).toBe("nota");
  });

  it("no dice nada si el correo está apagado o no hubo envío", () => {
    expect(avisoDeCorreo({ estado: "sin_configurar" })).toBeNull();
    expect(avisoDeCorreo(null)).toBeNull();
  });

  it("lee el envío del estado de la navegación", () => {
    expect(envioDeEstado({ correo: { estado: "fallo" } })).toEqual({ estado: "fallo" });
    expect(envioDeEstado(null)).toBeNull();
    expect(envioDeEstado({ otra: 1 })).toBeNull();
    expect(envioDeEstado({ correo: "x" })).toBeNull();
  });
});

describe("llegada desde «Liquidar»", () => {
  it("solo cuenta la marca que pone NuevaPage", () => {
    expect(recienLiquidada({ recienLiquidada: true, correo: { estado: "fallo" } })).toBe(true);
    expect(recienLiquidada({ correo: { estado: "fallo" } })).toBe(false);
    expect(recienLiquidada({ recienLiquidada: "sí" })).toBe(false);
    expect(recienLiquidada(null)).toBe(false);
  });
});
