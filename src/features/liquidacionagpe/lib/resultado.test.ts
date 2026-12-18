import { describe, expect, it, vi } from "vitest";

vi.mock("./cliente", () => ({ agpe: {} }));

const { desgloseDe, estadoDe, idDeRuta } = await import("./resultado");
const { EJEMPLO } = await import("./ejemplo");
const { rutaResultado } = await import("./rutas");

const valor = (clave: string) => EJEMPLO.desglose.find((r) => r.clave === clave)?.valor ?? NaN;

const GUARDADA = {
  id: 7,
  periodo: "2026-11",
  modo: "transicion_bolsa",
  imp: valor("imp"),
  exp: valor("exp"),
  exc1: valor("exc1"),
  exc2: valor("exc2"),
  cu: 850,
  cvm: 65,
  energia_neta_cu: valor("energia_neta_cu"),
  cobro_cvm: valor("cobro_cvm"),
  valor_exc2: valor("valor_exc2"),
  ve: valor("ve"),
  provisional: false,
  preliminar: false,
  avisos: [],
  creado_en: "2026-12-18T15:00:00Z",
  precios_cargados_en: "2026-12-10T12:00:00Z",
  motor_version: "0.1.0",
};

describe("resultado", () => {
  it("el desglose es el del motor de Python hasta el VE (D-026)", () => {
    // EJEMPLO.desglose salió de agpe_core.desglose: mismas claves, etiquetas, orden y valores.
    expect(desgloseDe(GUARDADA)).toEqual(EJEMPLO.desglose.filter((r) => r.clave !== "total"));
  });

  it("con MCm cambia la etiqueta de la valoración de Exc2", () => {
    const fila = desgloseDe({ ...GUARDADA, modo: "mcm" }).find((r) => r.clave === "valor_exc2");
    expect(fila?.etiqueta).toBe("Valoración de Exc2 al MCm");
  });

  it("idDeRuta solo acepta enteros positivos", () => {
    expect(idDeRuta("12")).toBe(12);
    expect(idDeRuta("0")).toBeNull();
    expect(idDeRuta("-1")).toBeNull();
    expect(idDeRuta("1.5")).toBeNull();
    expect(idDeRuta("abc")).toBeNull();
    expect(idDeRuta(undefined)).toBeNull();
    expect(rutaResultado(12)).toBe("/liquidacionagpe/resultado/12");
  });

  it("marca provisional antes que preliminar", () => {
    expect(estadoDe({ provisional: false, preliminar: false })).toBeNull();
    expect(estadoDe({ provisional: true, preliminar: true })?.etiqueta).toBe("Provisional");
    expect(estadoDe({ provisional: false, preliminar: true })?.etiqueta).toBe("Preliminar");
  });
});
