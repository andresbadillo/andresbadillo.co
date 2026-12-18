import { describe, expect, it, vi } from "vitest";

vi.mock("./cliente", () => ({ agpe: {} }));

const { errorDeRegistro, FORMULARIO_VACIO, leerCapacidad, validarFrontera } =
  await import("./frontera");

const AGENTES = {
  operadores: [{ codigo: "EPSD", nombre: "CELSIA COLOMBIA S.A. E.S.P." }],
  comercializadores: [{ codigo: "EPSC", nombre: "CELSIA COMERCIALIZADOR" }],
};

const VALIDO = {
  ...FORMULARIO_VACIO,
  niu: "123456-7",
  operadorRed: "EPSD",
  comercializador: "EPSC",
  nivelTension: "1",
  capacidadKw: "4,5",
  propiedadActivo: "OR" as const,
  precioPactado: "no" as const,
};

describe("leerCapacidad", () => {
  it("acepta coma o punto decimal", () => {
    expect(leerCapacidad("4,5")).toBe(4.5);
    expect(leerCapacidad(" 100 ")).toBe(100);
    expect(leerCapacidad("4.25")).toBe(4.25);
  });

  it("rechaza lo que no es un número simple", () => {
    for (const texto of ["", "abc", "1e3", "-5", "1.000,5", "5 kW"]) {
      expect(leerCapacidad(texto)).toBeNaN();
    }
  });
});

describe("validarFrontera", () => {
  it("un formulario completo no tiene errores", () => {
    expect(validarFrontera(VALIDO, AGENTES)).toEqual({});
  });

  it("solo deja seguir sin precio pactado", () => {
    expect(validarFrontera({ ...VALIDO, precioPactado: "si" }, AGENTES).precioPactado).toMatch(
      /precio pactado/,
    );
    expect(validarFrontera({ ...VALIDO, precioPactado: "" }, AGENTES).precioPactado).toBeTruthy();
  });

  it("capacidad entre 0 y 100 kW con hasta tres decimales", () => {
    expect(validarFrontera({ ...VALIDO, capacidadKw: "100" }, AGENTES)).toEqual({});
    expect(validarFrontera({ ...VALIDO, capacidadKw: "100,001" }, AGENTES).capacidadKw).toMatch(
      /100 kW/,
    );
    expect(validarFrontera({ ...VALIDO, capacidadKw: "0" }, AGENTES).capacidadKw).toBeTruthy();
    expect(validarFrontera({ ...VALIDO, capacidadKw: "4,1234" }, AGENTES).capacidadKw).toMatch(
      /decimales/,
    );
  });

  it("NIU y SIC con el patrón de la base", () => {
    expect(validarFrontera({ ...VALIDO, niu: "" }, AGENTES).niu).toBeTruthy();
    expect(validarFrontera({ ...VALIDO, niu: "12 34" }, AGENTES).niu).toBeTruthy();
    expect(validarFrontera({ ...VALIDO, niu: "x".repeat(31) }, AGENTES).niu).toBeTruthy();
    expect(validarFrontera({ ...VALIDO, codigoSic: "Frt-0001" }, AGENTES)).toEqual({});
    expect(validarFrontera({ ...VALIDO, codigoSic: "Frt 1" }, AGENTES).codigoSic).toBeTruthy();
  });

  it("OR y comercializador deben estar en la lista de XM", () => {
    const errores = validarFrontera(
      { ...VALIDO, operadorRed: "XXXX", comercializador: "" },
      AGENTES,
    );
    expect(errores.operadorRed).toBeTruthy();
    expect(errores.comercializador).toBeTruthy();
  });

  it("nivel de tensión 1 a 4 y propiedad obligatoria", () => {
    const errores = validarFrontera({ ...VALIDO, nivelTension: "5", propiedadActivo: "" }, AGENTES);
    expect(errores.nivelTension).toBeTruthy();
    expect(errores.propiedadActivo).toBeTruthy();
  });
});

describe("errorDeRegistro", () => {
  it("distingue la segunda frontera de la cuenta del NIU repetido", () => {
    const cuenta = errorDeRegistro({
      code: "23505",
      message: 'duplicate key value violates unique constraint "fronteras_usuario_id_key"',
    });
    expect(cuenta.message).toMatch(/ya tiene una frontera/);
    expect(cuenta.campo).toBeUndefined();

    const niu = errorDeRegistro({
      code: "23505",
      message: 'duplicate key value violates unique constraint "fronteras_operador_red_niu_key"',
    });
    expect(niu.campo).toBe("niu");
  });

  it("mensaje genérico para lo demás", () => {
    expect(errorDeRegistro({ code: "23514" }).message).toMatch(/reglas/);
    expect(errorDeRegistro({ code: "42501" }).message).toMatch(/No pudimos/);
  });
});
