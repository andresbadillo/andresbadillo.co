import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TablaDesglose } from "../componentes/TablaDesglose";
import { EJEMPLO } from "./ejemplo";
import { formatoKwh, formatoPesos, formatoValor, nombreMes } from "./formato";

describe("formato colombiano", () => {
  it("kWh con punto de miles y coma decimal", () => {
    expect(formatoKwh(1234.5)).toBe("1.234,5 kWh");
    expect(formatoKwh(378)).toBe("378 kWh");
    expect(formatoKwh(-0)).toBe("0 kWh");
  });

  it("pesos sin centavos y con signo menos tipográfico", () => {
    expect(formatoPesos(-20356.86)).toBe("−$ 20.357");
    expect(formatoPesos(44926.86)).toBe("$ 44.927");
    expect(formatoPesos(-0.4)).toBe("$ 0");
  });

  it("elige el formato por unidad", () => {
    expect(formatoValor(850, "COP")).toBe("$ 850");
    expect(formatoValor(2.5, "kWh")).toBe("2,5 kWh");
  });

  it("nombre del mes", () => {
    expect(nombreMes("2026-11")).toBe("noviembre de 2026");
    expect(nombreMes("2026-13")).toBe("2026-13");
  });
});

describe("TablaDesglose", () => {
  it("respeta el orden y dice «Saldo a favor» en positivo", () => {
    const html = renderToStaticMarkup(
      <TablaDesglose renglones={EJEMPLO.desglose} titulo="Ejemplo" />,
    );
    const posiciones = [
      "Importación",
      "Exportación",
      "Exc1",
      "Exc2",
      "Energía neta",
      "Comercialización",
      "Valoración",
      "(VE)",
    ].map((texto) => html.indexOf(texto));
    expect(posiciones.every((p) => p >= 0)).toBe(true);
    expect([...posiciones].sort((a, b) => a - b)).toEqual(posiciones);
    expect(html).toContain("Saldo a favor");
    expect(html).toContain("$ 20.357");
    expect(html).not.toContain("Total a pagar");
  });

  it("termina en el VE: «A pagar» si es negativo y sin contribución, AP ni total", () => {
    const html = renderToStaticMarkup(
      <TablaDesglose
        titulo="x"
        renglones={[
          { clave: "ve", etiqueta: "Valor de los excedentes (VE)", valor: -15200.4, unidad: "COP" },
          { clave: "contribucion", etiqueta: "Contribución (20 %)", valor: 10, unidad: "COP" },
          { clave: "ap", etiqueta: "Alumbrado público (10 %)", valor: 5, unidad: "COP" },
          {
            clave: "total",
            etiqueta: "Total a pagar (negativo = saldo a favor)",
            valor: 1,
            unidad: "COP",
          },
        ]}
      />,
    );
    expect(html).toContain("A pagar");
    expect(html).toContain("$ 15.200");
    expect(html).not.toMatch(/Contribución|Alumbrado|Total a pagar/);
  });
});

describe("EJEMPLO", () => {
  it("cuadra: VE = valoración de Exc2 + comercialización + energía neta, y total = −VE", () => {
    const valor = (clave: string) => EJEMPLO.desglose.find((r) => r.clave === clave)?.valor ?? NaN;
    expect(valor("exc1") + valor("exc2")).toBeCloseTo(valor("exp"));
    expect(valor("valor_exc2") + valor("cobro_cvm") + valor("energia_neta_cu")).toBeCloseTo(
      valor("ve"),
    );
    expect(valor("total")).toBeCloseTo(-valor("ve"));
    expect(valor("cobro_cvm")).toBeCloseTo(-valor("exc1") * EJEMPLO.cvm);
  });
});
