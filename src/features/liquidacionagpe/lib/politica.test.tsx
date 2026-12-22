import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import politicaDelSitio from "@/pages/Legal/PrivacyPolicyPage.tsx?raw";

vi.mock("@/components/Seo/Seo", () => ({ Seo: () => null }));
vi.mock("./cliente", () => ({ agpe: {} }));

const { PoliticaDatosPage } = await import("../paginas/PoliticaDatosPage");
const { AutorizacionDatos } = await import("../componentes/AutorizacionDatos");
const { POLITICA_VERSION } = await import("./consentimiento");
const { RESPONSABLE } = await import("./responsable");

function pagina(): string {
  return renderToStaticMarkup(
    <MemoryRouter>
      <PoliticaDatosPage />
    </MemoryRouter>,
  );
}

describe("política de datos (7.2, D-036)", () => {
  it("muestra su versión y ya no es provisional", () => {
    const html = pagina();
    expect(POLITICA_VERSION).toBe("2026-12-22");
    expect(html).not.toMatch(/provisional/i);
    expect(html).toContain(`Versión ${POLITICA_VERSION}`);
  });

  it("cubre lo que hace la herramienta hoy", () => {
    const html = pagina();
    for (const texto of [
      "Envíos de correo:",
      "se conservan las anteriores",
      "Cloudflare",
      "A XM no se le envía ningún dato tuyo",
      "Almacenamiento en tu navegador",
      "Aportes voluntarios",
      "no recibe ni guarda datos de pago",
      "Medir el uso de la herramienta",
      "el responsable accede a ellos solo para las finalidades",
    ]) {
      expect(html).toContain(texto);
    }
    expect(html).not.toContain("contribución y");
    expect(html).not.toMatch(/novedades/i);
  });

  it("trae el responsable, el trámite y los plazos (Decreto 1377 de 2013, art. 13)", () => {
    const html = pagina();
    for (const texto of [
      ...Object.values(RESPONSABLE),
      "diez (10) días hábiles",
      "quince (15) días hábiles",
      "«Eliminar mi cuenta»",
      "doce (12) meses",
      "sin aviso previo",
      "durante dos (2) años solo la prueba",
    ]) {
      expect(html).toContain(texto);
    }
  });

  it("el responsable es el mismo de la política del sitio", () => {
    for (const dato of [RESPONSABLE.nombre, RESPONSABLE.correo]) {
      expect(politicaDelSitio).toContain(dato);
    }
  });

  it("no publica el teléfono (decisión de Andrés, D-036)", () => {
    expect(pagina()).not.toMatch(/\+57|Teléfono/);
  });

  it("enlaza la metodología", () => {
    expect(pagina()).toContain('href="/liquidacionagpe/metodologia"');
  });

  it("los títulos van numerados del 1 al 13, sin saltos", () => {
    const numeros = [...pagina().matchAll(/<h2>(\d+)\. /g)].map((m) => Number(m[1]));
    expect(numeros).toEqual(Array.from({ length: 13 }, (_, i) => i + 1));
  });
});

describe("casilla de autorización (Ley 1581 de 2012, art. 12)", () => {
  const html = renderToStaticMarkup(
    <MemoryRouter>
      <AutorizacionDatos id="x" marcada={false} alCambiar={() => undefined} />
    </MemoryRouter>,
  );

  it("no viene marcada e informa el responsable, los derechos y los 12 meses", () => {
    expect(html).not.toContain("checked");
    for (const texto of [...Object.values(RESPONSABLE), "suprimir", "revocar", "12 meses"]) {
      expect(html).toContain(texto);
    }
    expect(html).toContain('href="/liquidacionagpe/politica-datos"');
  });
});
