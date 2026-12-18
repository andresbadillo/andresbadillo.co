import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { resumenResultados } from "../componentes/BuscadorEmpresa";
import { RUTAS } from "./rutas";

vi.mock("@/components/Seo/Seo", () => ({ Seo: () => null }));

const { MetodologiaPage } = await import("../paginas/MetodologiaPage");

describe("accesibilidad (8.1)", () => {
  it("el buscador de empresas anuncia cuántas coinciden", () => {
    expect(resumenResultados(0)).toBe("Sin resultados");
    expect(resumenResultados(1)).toBe("1 empresa");
    expect(resumenResultados(12)).toBe("12 empresas");
  });

  it("las fórmulas de la metodología se pueden desplazar con el teclado", () => {
    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={[RUTAS.metodologia]}>
        <MetodologiaPage />
      </MemoryRouter>,
    );
    expect(html.match(/<pre[^>]*role="region"[^>]*tabindex="0"/g)).toHaveLength(2);
    expect(html).toContain('aria-label="Fórmula del VE"');
    expect(html).toContain('aria-label="Regla del tope por hora"');
  });
});
