import { describe, expect, it, vi } from "vitest";

vi.mock("./cliente", () => ({ agpe: {} }));

const {
  buscarEmpresa,
  errorDeRegistro,
  filtrarEmpresas,
  FORMULARIO_VACIO,
  leerCapacidad,
  validarFrontera,
} = await import("./frontera");

const AGENTES = [{ codigo: "EPSC", nombre: "CELSIA COMERCIALIZADOR" }];

const VALIDO = {
  ...FORMULARIO_VACIO,
  niu: "123456-7",
  comercializador: "CELSIA COMERCIALIZADOR",
  capacidadKw: "4,5",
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

  it("Cuenta/NIU con el patrón de la base", () => {
    expect(validarFrontera({ ...VALIDO, niu: "" }, AGENTES).niu).toBeTruthy();
    expect(validarFrontera({ ...VALIDO, niu: "12 34" }, AGENTES).niu).toBeTruthy();
    expect(validarFrontera({ ...VALIDO, niu: "x".repeat(31) }, AGENTES).niu).toBeTruthy();
  });

  it("la empresa que factura debe estar en la lista de XM", () => {
    expect(
      validarFrontera({ ...VALIDO, comercializador: "" }, AGENTES).comercializador,
    ).toBeTruthy();
    expect(
      validarFrontera({ ...VALIDO, comercializador: "XXXX" }, AGENTES).comercializador,
    ).toBeTruthy();
  });
});

describe("buscarEmpresa", () => {
  it("encuentra el nombre completo sin importar mayúsculas, tildes ni espacios", () => {
    expect(buscarEmpresa("celsia  comercializador ", AGENTES)?.codigo).toBe("EPSC");
    expect(buscarEmpresa("CELSÍA COMERCIALIZADOR", AGENTES)?.codigo).toBe("EPSC");
  });

  it("un pedazo del nombre no basta", () => {
    expect(buscarEmpresa("celsia", AGENTES)).toBeUndefined();
    expect(buscarEmpresa("", AGENTES)).toBeUndefined();
    expect(
      validarFrontera({ ...VALIDO, comercializador: "celsia" }, AGENTES).comercializador,
    ).toMatch(/sugerencias/);
  });
});

describe("filtrarEmpresas", () => {
  const LISTA = [
    { codigo: "A", nombre: "EMPRESAS PÚBLICAS DE MEDELLÍN E.S.P." },
    { codigo: "B", nombre: "CELSIA COLOMBIA S.A. E.S.P." },
    { codigo: "C", nombre: "ENERGÍA DE PEREIRA S.A. E.S.P." },
  ];

  it("filtra por cualquier parte del nombre, sin tildes ni mayúsculas", () => {
    expect(filtrarEmpresas("medellin", LISTA).map((e) => e.codigo)).toEqual(["A"]);
    expect(filtrarEmpresas("  celsia ", LISTA).map((e) => e.codigo)).toEqual(["B"]);
  });

  it("primero las que empiezan con el texto", () => {
    expect(filtrarEmpresas("ener", LISTA).map((e) => e.codigo)).toEqual(["C"]);
    expect(filtrarEmpresas("e", LISTA).map((e) => e.codigo)).toEqual(["A", "C", "B"]);
  });

  it("sin texto devuelve todas y sin coincidencias ninguna", () => {
    expect(filtrarEmpresas("", LISTA)).toHaveLength(3);
    expect(filtrarEmpresas("xyz", LISTA)).toEqual([]);
  });
});

describe("errorDeRegistro", () => {
  it("distingue la segunda frontera de la cuenta del NIU repetido", () => {
    const cuenta = errorDeRegistro({
      code: "23505",
      message: 'duplicate key value violates unique constraint "fronteras_usuario_id_key"',
    });
    expect(cuenta.message).toMatch(/Ya tienes una Cuenta\/NIU/);
    expect(cuenta.campo).toBeUndefined();

    const niu = errorDeRegistro({
      code: "23505",
      message: 'duplicate key value violates unique constraint "fronteras_comercializador_niu_key"',
    });
    expect(niu.campo).toBe("niu");
  });

  it("mensaje genérico para lo demás", () => {
    expect(errorDeRegistro({ code: "23514" }).message).toMatch(/reglas/);
    expect(errorDeRegistro({ code: "42501" }).message).toMatch(/No pudimos/);
  });
});
