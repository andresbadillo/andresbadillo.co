import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TablaHistorial } from "../componentes/TablaHistorial";
import { TarjetaFrontera } from "../componentes/TarjetaFrontera";
import type { Frontera } from "./api";
import { formatoFecha, formatoKw, mesCorto, resumenVe } from "./formato";

const FRONTERA: Frontera = {
  id: 1,
  niu: "123456-7",
  codigo_frontera_sic: null,
  operador_red: null,
  mercado: null,
  comercializador_codigo: "EPSC",
  comercializador_nombre: "CELSIA COMERCIALIZADOR",
  nivel_tension: null,
  capacidad_kw: 4.5,
  propiedad_activo: null,
};

describe("formatos del panel", () => {
  it("resumenVe: positivo a favor, negativo a pagar, siempre en positivo", () => {
    expect(resumenVe(20356.86)).toEqual({
      etiqueta: "Saldo a favor",
      texto: "$ 20.357",
      aFavor: true,
    });
    expect(resumenVe(-1500.2)).toEqual({ etiqueta: "A pagar", texto: "$ 1.500", aFavor: false });
    expect(resumenVe(-0.4).etiqueta).toBe("Saldo a favor");
  });

  it("mesCorto: MM-AAAA", () => {
    expect(mesCorto("2026-06")).toBe("06-2026");
  });

  it("formatoKw y formatoFecha en hora de Colombia", () => {
    expect(formatoKw(4.5)).toBe("4,5 kW");
    // 02:00 UTC del 1 de diciembre aún es 30 de noviembre en Colombia (UTC−5).
    expect(formatoFecha("2026-12-01T02:00:00Z")).toBe("30 nov 2026");
    expect(formatoFecha("no-es-fecha")).toBe("no-es-fecha");
  });
});

describe("TarjetaFrontera", () => {
  it("muestra la Cuenta/NIU y quién factura, sin OR, activos, nivel ni SIC", () => {
    const html = renderToStaticMarkup(<TarjetaFrontera frontera={FRONTERA} />);
    expect(html).toContain("123456-7");
    expect(html).toContain("Quién factura tu energía");
    expect(html).toContain("CELSIA COMERCIALIZADOR");
    expect(html).toContain("4,5 kW");
    expect(html).not.toMatch(/Operador de red|Activos de conexión|Nivel de tensión|Código SIC/);
  });
});

describe("TablaHistorial", () => {
  it("una fila por liquidación con mes, VE en palabras y marca de provisional", () => {
    const html = renderToStaticMarkup(
      <TablaHistorial
        filas={[
          {
            id: 2,
            periodo: "2026-11",
            ve: 20356.86,
            imp: 378,
            exp: 450,
            exc1: 378,
            exc2: 72,
            provisional: false,
            preliminar: false,
            creado_en: "2026-12-18T15:00:00Z",
          },
          {
            id: 1,
            periodo: "2026-12",
            ve: -800,
            imp: 400,
            exp: 100,
            exc1: 100,
            exc2: 0,
            provisional: true,
            preliminar: false,
            creado_en: "2026-12-10T15:00:00Z",
          },
        ]}
      />,
    );
    expect(html.match(/<tr>/g)).toHaveLength(3); // encabezado + 2 filas
    expect(html).toContain(">11-2026<");
    expect(html).toContain('title="noviembre de 2026"');
    for (const kwh of ["378 kWh", "450 kWh", "72 kWh", "0 kWh"]) expect(html).toContain(kwh);
    expect(html).toMatch(/Importación.*Exportación.*Exc1.*Exc2.*VE.*Calculada/);
    expect(html).toContain("Saldo a favor");
    expect(html).toContain("A pagar");
    expect(html).toContain("Provisional");
    expect(html).toContain("18 dic 2026");
  });
});
