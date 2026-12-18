import { expect, type Page } from "@playwright/test";
import { createRequire } from "node:module";

/**
 * Revisión de accesibilidad (8.1) dentro de las pruebas de punta a punta: axe-core con las reglas
 * de WCAG 2.1 A y AA sobre el `<main>` de la página (el encabezado y el pie son del sitio, no de
 * la herramienta), en el tema oscuro y en el claro, y en un celular de 375 px (tema claro), donde
 * además la página no debe desbordarse de lado.
 */

const AXE = createRequire(import.meta.url).resolve("axe-core/axe.min.js");

interface Hallazgo {
  id: string;
  ayuda: string;
  nodos: string[];
}

async function revisarTema(pagina: Page, tema: "dark" | "light"): Promise<Hallazgo[]> {
  await pagina.evaluate((t) => {
    document.documentElement.dataset.theme = t;
  }, tema);
  if (!(await pagina.evaluate(() => "axe" in window))) await pagina.addScriptTag({ path: AXE });
  return pagina.evaluate(async () => {
    // Sin transiciones: axe mediría los colores a mitad del cambio de tema.
    const estilo = document.createElement("style");
    estilo.textContent = "*, *::before, *::after { transition: none !important; }";
    document.head.append(estilo);
    const axe = (window as unknown as { axe: typeof import("axe-core") }).axe;
    const r = await axe.run(
      { include: [["main"]] },
      { runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] },
    );
    estilo.remove();
    return r.violations.map((v) => ({
      id: v.id,
      ayuda: v.help,
      nodos: v.nodes.map((n) => `${n.target.join(" ")}: ${n.failureSummary ?? ""}`),
    }));
  });
}

export async function revisarAccesibilidad(pagina: Page, nombre: string): Promise<void> {
  const temaInicial = await pagina.evaluate(() => document.documentElement.dataset.theme ?? "");
  const hallazgos = {
    oscuro: await revisarTema(pagina, "dark"),
    claro: await revisarTema(pagina, "light"),
  };
  await pagina.evaluate((t) => {
    document.documentElement.dataset.theme = t;
  }, temaInicial);
  expect.soft(hallazgos, `Accesibilidad de ${nombre}`).toEqual({ oscuro: [], claro: [] });

  // En el celular: sin desborde lateral y otra pasada de axe, porque ahí aparecen las tablas y
  // fórmulas que se desplazan de lado (deben poder recibir el foco).
  const tamano = pagina.viewportSize();
  await pagina.setViewportSize({ width: 375, height: 812 });
  const desborde = await pagina.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  const celular = await revisarTema(pagina, "light");
  await pagina.evaluate((t) => {
    document.documentElement.dataset.theme = t;
  }, temaInicial);
  if (tamano) await pagina.setViewportSize(tamano);
  expect.soft(desborde, `${nombre} se desborda de lado en 375 px`).toBeLessThanOrEqual(0);
  expect.soft(celular, `Accesibilidad de ${nombre} en 375 px`).toEqual([]);
}
