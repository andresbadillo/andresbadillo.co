import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { RUTAS } from "./rutas";

vi.mock("@/components/Seo/Seo", () => ({ Seo: () => null }));

const { MetodologiaPage, SECCIONES } = await import("../paginas/MetodologiaPage");

function pagina(): string {
  return renderToStaticMarkup(
    <MemoryRouter initialEntries={[RUTAS.metodologia]}>
      <MetodologiaPage />
    </MemoryRouter>,
  );
}

describe("metodología (7.1)", () => {
  it("vive en /liquidacionagpe/metodologia", () => {
    expect(RUTAS.metodologia).toBe("/liquidacionagpe/metodologia");
  });

  it("el índice enlaza a cada sección y cada sección tiene su título", () => {
    const html = pagina();
    for (const s of SECCIONES) {
      expect(html).toContain(`href="#${s.id}"`);
      expect(html).toContain(`<h2 id="${s.id}">${s.titulo}</h2>`);
    }
  });

  it("usa la fórmula y las etiquetas del desglose", () => {
    const html = pagina();
    expect(html).toContain("VE = (Exc1 − Imp) × CU  −  Exc1 × Cvm,i,j  +  Σ Exc2ₕ × Pₕ");
    for (const etiqueta of [
      "Crédito de energía permutado (Exc1)",
      "Energía neta a CU: (Exc1 − Imp) × CU.",
      "Comercialización del crédito: −Exc1 × Cvm,i,j.",
      "Valoración horaria de Exc2 a precio de bolsa",
      "Valor de los excedentes (VE)",
    ]) {
      expect(html).toContain(etiqueta);
    }
  });

  it("explica la asignación cronológica, el tope y las normas", () => {
    const html = pagina();
    expect(html).toContain("desde la primera hora del mes");
    expect(html).toContain("precio de escasez de activación del día");
    for (const norma of [
      "Res. CREG 174 de 2021",
      "Res. CREG 101 072 de 2025",
      "Res. CREG 101 087 de 2025",
      "Res. CREG 101 097 de 2026",
    ]) {
      expect(html).toContain(norma);
    }
    expect(html).toContain("no reemplaza la factura oficial");
  });
});
