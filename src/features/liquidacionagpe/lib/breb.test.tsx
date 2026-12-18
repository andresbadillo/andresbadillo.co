import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TintoBreb } from "../componentes/TintoBreb";
import { LLAVE_BREB, RUTA_QR_BREB } from "./breb";

describe("aporte por Bre-B (6.3)", () => {
  it("muestra la llave con el botón de copiar y el QR", () => {
    const html = renderToStaticMarkup(<TintoBreb />);
    expect(LLAVE_BREB).toBe("@raul064");
    expect(html).toContain("¿Te sirvió? Invítame un café☕");
    expect(html).toContain("<strong>@raul064</strong>");
    expect(html).toContain('aria-label="Copiar la llave @raul064"');
    expect(html).toContain(`src="${RUTA_QR_BREB}"`);
    expect(html).toContain("Si te fue útil y te ahorró tiempo");
    expect(html).toContain("Es voluntario");
    expect(html).not.toContain("Ahora no");
  });

  it("sin llave no se muestra", () => {
    expect(renderToStaticMarkup(<TintoBreb llave="" />)).toBe("");
  });
});
