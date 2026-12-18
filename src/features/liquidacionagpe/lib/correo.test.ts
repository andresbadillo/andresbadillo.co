import { describe, expect, it } from "vitest";
import { avisoDeCorreo, envioDeEstado } from "./correo";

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
