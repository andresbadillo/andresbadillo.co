import { describe, expect, it, vi } from "vitest";

vi.mock("./cliente", () => ({ agpe: {} }));

const { ErrorApiAgpe } = await import("./api");
const {
  archivoSoltado,
  leerPesosKwh,
  mesActual,
  mesesDisponibles,
  mesPorDefecto,
  problemaDe,
  validarTarifa,
} = await import("./nueva");

describe("meses", () => {
  it("el mes en curso es el de Colombia, no el de UTC", () => {
    // 1 de diciembre a las 02:00 UTC = 30 de noviembre a las 21:00 en Bogotá.
    expect(mesActual(new Date("2026-12-01T02:00:00Z"))).toBe("2026-11");
    expect(mesPorDefecto(new Date("2026-12-18T15:00:00Z"))).toBe("2026-11");
    expect(mesPorDefecto(new Date("2027-01-10T15:00:00Z"))).toBe("2026-12");
  });

  it("del mes en curso a enero de 2022", () => {
    const meses = mesesDisponibles(new Date("2026-12-18T15:00:00Z"));
    expect(meses[0]).toBe("2026-12");
    expect(meses[1]).toBe("2026-11");
    expect(meses.at(-1)).toBe("2026-01");
    expect(meses).toHaveLength(12);
    // Cerca del inicio no baja de enero de 2022.
    expect(mesesDisponibles(new Date("2022-03-10T15:00:00Z"))).toEqual([
      "2022-03",
      "2022-02",
      "2022-01",
    ]);
  });
});

describe("leerPesosKwh", () => {
  it.each([
    ["850", 850],
    ["850,25", 850.25],
    ["850.25", 850.25],
    [" 1050,5 ", 1050.5],
    ["1.050,23", 1050.23],
    ["1,050.23", 1050.23],
  ])("%s → %s", (texto, valor) => {
    expect(leerPesosKwh(texto)).toBe(valor);
  });

  it("los miles a secas son ambiguos y lo demás no se entiende", () => {
    expect(leerPesosKwh("1.050")).toBe("ambiguo");
    expect(leerPesosKwh("1,050")).toBe("ambiguo");
    expect(leerPesosKwh("")).toBeNull();
    expect(leerPesosKwh("abc")).toBeNull();
    expect(leerPesosKwh("-5")).toBeNull();
  });
});

describe("validarTarifa", () => {
  it("devuelve los valores con punto decimal", () => {
    expect(validarTarifa({ cu: "850,25", cvm: "65,1" })).toEqual({
      errores: {},
      valores: { cu: "850.25", cvm: "65.1" },
    });
  });

  it("pide los dos y el Cvm menor que el CU", () => {
    const vacio = validarTarifa({ cu: "", cvm: "" });
    expect(vacio.valores).toBeUndefined();
    expect(vacio.errores.cu).toMatch(/CU/);
    expect(vacio.errores.cvm).toMatch(/Cvm/);
    expect(validarTarifa({ cu: "60", cvm: "65" }).errores.cvm).toMatch(/menor que el CU/);
    expect(validarTarifa({ cu: "0", cvm: "1" }).errores.cu).toBeTruthy();
    expect(validarTarifa({ cu: "1.050", cvm: "60" }).errores.cu).toMatch(/sin separador/);
  });
});

describe("problemaDe", () => {
  it("separa los problemas del archivo", () => {
    const error = new ErrorApiAgpe(422, "archivo_invalido", "El archivo tiene problemas.", [
      { codigo: "dia_duplicado", mensaje: "Hay días repetidos.", detalle: ["Fila 4"] },
    ]);
    expect(problemaDe(error)).toEqual({
      mensaje: "El archivo tiene problemas.",
      problemas: [{ codigo: "dia_duplicado", mensaje: "Hay días repetidos.", detalle: ["Fila 4"] }],
    });
  });

  it("los detalles de texto se muestran juntos y los errores ajenos con un mensaje genérico", () => {
    const error = new ErrorApiAgpe(422, "tarifa_invalida", "Revisa los valores.", ["CU no."]);
    expect(problemaDe(error).problemas).toEqual([
      { codigo: "tarifa_invalida", mensaje: "CU no.", detalle: [] },
    ]);
    expect(problemaDe(new Error("x")).mensaje).toMatch(/nuestro lado/);
  });
});

describe("archivo soltado (arrastrar y soltar)", () => {
  const lista = (...archivos: File[]) => archivos as unknown as FileList;
  const xlsx = new File(["x"], "plantilla-agpe-2026-10.xlsx");

  it("acepta un solo .xlsx", () => {
    expect(archivoSoltado(lista(xlsx))).toBe(xlsx);
    const mayusculas = new File(["x"], "ENERGIA.XLSX");
    expect(archivoSoltado(lista(mayusculas))).toBe(mayusculas);
  });

  it("rechaza otro tipo, varios archivos o ninguno", () => {
    expect(archivoSoltado(lista(new File(["x"], "factura.pdf")))).toMatchObject({
      mensaje: "El archivo debe ser un Excel .xlsx, como la plantilla.",
    });
    expect(archivoSoltado(lista(xlsx, xlsx))).toMatchObject({
      mensaje: "Suelta un solo archivo: el del mes que vas a liquidar.",
    });
    expect(archivoSoltado(lista())).toMatchObject({ problemas: [] });
    expect(archivoSoltado(null)).toMatchObject({ problemas: [] });
  });
});
