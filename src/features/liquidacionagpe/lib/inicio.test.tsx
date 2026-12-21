import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/components/Seo/Seo", () => ({ Seo: () => null }));
vi.mock("./cliente", () => ({ agpe: {} }));
vi.mock("../sesion/SesionAgpe", () => ({ useSesionAgpe: () => ({ sesion: null }) }));

const { InicioPage } = await import("../paginas/InicioPage");

describe("landing (5.2)", () => {
  // Google lo exige para verificar la marca de la app (guía de Auth, bloque 14).
  it("nombra la herramienta y enlaza la política de datos sin pedir sesión", () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <InicioPage />
      </MemoryRouter>,
    );
    expect(html).toContain("Liquidación AGPE");
    expect(html).toContain('href="/liquidacionagpe/politica-datos"');
  });
});
