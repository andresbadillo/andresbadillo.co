import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/components/Seo/Seo", () => ({ Seo: () => null }));
vi.mock("./cliente", () => ({ agpe: {} }));

const { PoliticaDatosPage } = await import("../paginas/PoliticaDatosPage");
const { POLITICA_VERSION } = await import("./consentimiento");

function pagina(): string {
  return renderToStaticMarkup(
    <MemoryRouter>
      <PoliticaDatosPage />
    </MemoryRouter>,
  );
}

describe("política de datos (7.2)", () => {
  it("sigue marcada como provisional y muestra su versión", () => {
    const html = pagina();
    expect(POLITICA_VERSION).toBe("2026-12-18-provisional");
    expect(html).toContain("pendiente de revisión legal");
    expect(html).toContain(`Versión ${POLITICA_VERSION}`);
  });

  it("cubre lo que hace la herramienta hoy", () => {
    const html = pagina();
    for (const texto of [
      "Envíos de correo:",
      "El PDF se arma en el momento y no se guarda",
      "se conservan las anteriores",
      "Cloudflare",
      "A XM no se le envía ningún dato tuyo",
      "Almacenamiento en tu navegador",
      "Aportes voluntarios",
      "no recibe ni guarda datos de pago",
    ]) {
      expect(html).toContain(texto);
    }
    expect(html).not.toContain("contribución y");
  });

  it("enlaza la metodología", () => {
    expect(pagina()).toContain('href="/liquidacionagpe/metodologia"');
  });

  it("los títulos van numerados del 1 al 11, sin saltos", () => {
    const numeros = [...pagina().matchAll(/<h2>(\d+)\. /g)].map((m) => Number(m[1]));
    expect(numeros).toEqual(Array.from({ length: 11 }, (_, i) => i + 1));
  });
});
