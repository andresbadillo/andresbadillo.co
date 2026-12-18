import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SelectorMes } from "../componentes/SelectorMes";

describe("selector de mes", () => {
  it("muestra el mes elegido como combobox, con la lista cerrada", () => {
    const html = renderToStaticMarkup(
      <SelectorMes
        meses={["2026-11", "2026-10"]}
        valor="2026-10"
        alCambiar={() => {}}
        etiquetadoPor="etiqueta-mes"
      />,
    );
    expect(html).toContain('role="combobox"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('aria-labelledby="etiqueta-mes"');
    expect(html).toContain("Octubre de 2026");
    expect(html).not.toContain('role="listbox"');
  });
});
