import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { revisarAccesibilidad } from "./accesibilidad";
import { codigoDelBuzon, correoDePrueba } from "./local";

/**
 * Recorrido completo de un usuario nuevo (7.3), contra el Supabase local:
 * ingresar con código → autorizar → registrar la Cuenta/NIU → plantilla → subir el archivo →
 * CU y Cvm → resultado → PDF → historial.
 *
 * El archivo (`fixtures/energia-2026-11.xlsx`, de `semilla.py archivo`) da Imp = 180 kWh y
 * Exp = 300 kWh, así que Exc1 = 180 kWh y Exc2 = 120 kWh. Con Cvm = 65,1 la comercialización
 * es −180 × 65,1 = −$ 11.718. Exc1 se completa a las 14 h del día 18, así que Exc2 son las horas
 * 10 a 14 del 19 al 30: 2 kWh × la suma de esos precios de bolsa grabados = $ 65.527,94, sin
 * horas con tope. VE = 65.527,94 − 11.718 = $ 53.810 (saldo a favor).
 * Noviembre de 2026 sale en el selector de mes hasta octubre de 2027.
 */

const ARCHIVO = path.join(import.meta.dirname, "fixtures", "energia-2026-11.xlsx");

/** Renglón del desglose por su etiqueta: el valor va en la última celda de la fila. */
function renglon(pagina: Page, etiqueta: string) {
  return pagina.getByRole("row").filter({ hasText: etiqueta });
}

test("un usuario nuevo liquida noviembre de punta a punta", async ({ page }) => {
  const correo = correoDePrueba();

  // Landing pública → pide ingresar.
  await page.goto("/liquidacionagpe");
  await expect(
    page.getByRole("heading", { name: "Calcula la liquidación de tus excedentes de energía" }),
  ).toBeVisible();
  await revisarAccesibilidad(page, "la landing");
  await page.getByRole("link", { name: "Liquidar mi energía" }).click();
  await expect(page).toHaveURL(/\/liquidacionagpe\/ingresar/);
  await revisarAccesibilidad(page, "el ingreso");

  // La autorización de datos va antes de enviar el correo: sin ella no avanza.
  await page.getByLabel("Correo electrónico").fill(correo);
  await page.getByRole("button", { name: "Enviarme un código" }).click();
  await expect(page.getByText("necesitamos tu autorización para tratar tus datos")).toBeVisible();
  await page.getByRole("checkbox", { name: /Autorizo el tratamiento/ }).check();

  // Código de 6 dígitos, leído del buzón local.
  await page.getByRole("button", { name: "Enviarme un código" }).click();
  await expect(page.getByText(`Te enviamos un código de 6 dígitos a ${correo}`)).toBeVisible();
  await revisarAccesibilidad(page, "el ingreso con código");
  await page.getByLabel("Código de 6 dígitos").fill(await codigoDelBuzon(correo));
  await page.getByRole("button", { name: "Entrar" }).click();

  // Registro de la Cuenta/NIU: la autorización ya quedó guardada y no se vuelve a pedir.
  await expect(page.getByRole("heading", { name: "Registra tu Cuenta/NIU" })).toBeVisible();
  await page.getByRole("radio", { name: "No, se liquidan a precio de bolsa" }).check();
  await revisarAccesibilidad(page, "el registro");
  await page.getByLabel("Capacidad instalada (kW)").fill("20");
  await page.getByLabel(/^Cuenta\/NIU/).fill("E2E-123456");
  await page.getByRole("combobox", { name: "¿Quién factura tu energía?" }).fill("Biolumina");
  await page.getByRole("option", { name: /BIOLUMINA/ }).click();
  await page.getByRole("checkbox", { name: /Revisé los datos/ }).check();
  await page.getByRole("button", { name: "Registrar Cuenta/NIU" }).click();

  // Panel vacío → nueva liquidación.
  await expect(page).toHaveURL(/\/liquidacionagpe\/panel/);
  await revisarAccesibilidad(page, "el panel vacío");
  await page.getByRole("link", { name: "Nueva liquidación" }).first().click();
  await expect(page.getByRole("heading", { name: "Nueva liquidación" })).toBeVisible();

  // Paso 1: el selector propio de mes y la plantilla de noviembre.
  await page.getByRole("combobox", { name: "Mes de la plantilla" }).click();
  await page.getByRole("option", { name: "Noviembre de 2026" }).click();
  const descarga = page.waitForEvent("download");
  await page.getByRole("button", { name: "Descargar plantilla" }).click();
  expect((await descarga).suggestedFilename()).toBe("plantilla-agpe-2026-11.xlsx");

  // Paso 2: subir el archivo.
  await page.locator("#archivo").setInputFiles(ARCHIVO);
  await expect(page.getByText("Archivo listo: noviembre de 2026.")).toBeVisible();
  await expect(page.getByText("180 kWh", { exact: true })).toBeVisible();
  await expect(page.getByText("300 kWh", { exact: true })).toBeVisible();
  await revisarAccesibilidad(page, "la nueva liquidación");

  // Paso 3: CU y Cvm de la factura, con coma decimal.
  await page.getByLabel(/^CU/).fill("850,25");
  await page.getByLabel(/^Cvm,i,j/).fill("65,1");
  await page.getByRole("button", { name: "Liquidar" }).click();

  // Resultado.
  await expect(page).toHaveURL(/\/liquidacionagpe\/resultado\/\d+$/);
  await expect(page.getByText("Tu liquidación de noviembre de 2026 está lista")).toBeVisible();
  await expect(renglon(page, "Crédito de energía permutado (Exc1)")).toContainText("180 kWh");
  await expect(renglon(page, "Excedentes sobre la importación (Exc2)")).toContainText("120 kWh");
  await expect(renglon(page, "Energía neta a CU")).toContainText("$ 0");
  await expect(renglon(page, "Comercialización del crédito")).toContainText("−$ 11.718");
  const ve = renglon(page, "Valor de los excedentes (VE)");
  await expect(ve).toContainText("Saldo a favor");
  await expect(ve).toContainText("$ 53.810");
  await expect(page.getByText("@raul064")).toBeVisible();
  await revisarAccesibilidad(page, "el resultado");

  // PDF.
  const pdf = page.waitForEvent("download");
  await page.getByRole("button", { name: "Descargar PDF" }).click();
  const archivoPdf = await pdf;
  expect(archivoPdf.suggestedFilename()).toBe("liquidacion-agpe-2026-11.pdf");
  const bytes = await readFile(await archivoPdf.path());
  expect(bytes.subarray(0, 5).toString()).toBe("%PDF-");

  // Sin Resend configurado (a propósito), el reenvío lo dice y no envía nada.
  await page.getByRole("button", { name: "Enviármelo por correo" }).click();
  await expect(page.getByText("El envío por correo no está disponible ahora.")).toBeVisible();

  // Historial del panel: el mes liquidado, enlazado a su resultado.
  await page.getByRole("link", { name: "Volver al panel" }).last().click();
  await expect(page.getByRole("heading", { name: "Historial" })).toBeVisible();
  const enlace = page.getByRole("link", {
    name: "11-2026: ver la liquidación de noviembre de 2026",
  });
  const fila = page.getByRole("row").filter({ has: enlace });
  await expect(fila).toContainText("120 kWh");
  await expect(fila).toContainText("$ 53.810");
  await revisarAccesibilidad(page, "el panel con historial");
  await enlace.click();
  await expect(page).toHaveURL(/\/liquidacionagpe\/resultado\/\d+$/);
  // Abierta desde el historial no es una liquidación recién hecha: sin el aviso de «está lista».
  await expect(page.getByText("Tu liquidación de noviembre de 2026 está lista")).toHaveCount(0);

  // Eliminar la cuenta: el modal se cancela de tres formas, se confirma y la sesión se cierra.
  await page.goto("/liquidacionagpe/panel");
  await page.getByRole("button", { name: "Eliminar mi cuenta" }).click();
  await expect(page.getByRole("heading", { name: "¿Eliminar tu cuenta?" })).toBeFocused();
  await revisarAccesibilidad(page, "la confirmación de eliminar la cuenta");
  await page.getByRole("button", { name: "Cancelar" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Eliminar mi cuenta" })).toBeFocused();
  await page.getByRole("button", { name: "Eliminar mi cuenta" }).click();
  await expect(page.getByRole("dialog", { name: "¿Eliminar tu cuenta?" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("button", { name: "Eliminar mi cuenta" }).click();
  await page.mouse.click(5, 5); // el fondo
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("button", { name: "Eliminar mi cuenta" }).click();
  await page.getByRole("button", { name: "Sí, eliminar mi cuenta" }).click();
  await expect(page.getByText("Tu cuenta se eliminó")).toBeVisible();
  await expect(page.getByRole("link", { name: "Liquidar mi energía" })).toBeVisible();
  await page.goto("/liquidacionagpe/panel");
  await expect(page).toHaveURL(/\/liquidacionagpe\/ingresar/);
});

test("quien ingresa sin autorizar puede no aceptar y eliminar su cuenta", async ({ page }) => {
  const correo = correoDePrueba();
  await page.goto("/liquidacionagpe/ingresar");
  await page.getByLabel("Correo electrónico").fill(correo);
  await page.getByRole("checkbox", { name: /Autorizo el tratamiento/ }).check();
  await page.getByRole("button", { name: "Enviarme un código" }).click();
  await page.getByLabel("Código de 6 dígitos").fill(await codigoDelBuzon(correo));
  // Como si abriera el enlace del correo en otro equipo: ahí no quedó la autorización.
  await page.evaluate(() => sessionStorage.removeItem("agpe-autorizo"));
  await page.getByRole("button", { name: "Entrar" }).click();

  await expect(page.getByRole("heading", { name: "Autoriza el uso de tus datos" })).toBeVisible();
  await revisarAccesibilidad(page, "el consentimiento");
  await page.getByRole("button", { name: "Continuar" }).click();
  await expect(page.getByText("necesitamos tu autorización para tratar tus datos")).toBeVisible();
  await page.getByRole("button", { name: "No acepto, eliminar mi cuenta" }).click();
  await page.getByRole("button", { name: "Sí, eliminar mi cuenta" }).click();
  await expect(page.getByText("Tu cuenta se eliminó")).toBeVisible();
});

test("las páginas públicas enlazan la metodología y la política", async ({ page }) => {
  await page.goto("/liquidacionagpe");
  await page.getByRole("link", { name: "Cómo se calcula" }).click();
  await expect(page.getByRole("heading", { name: "Cómo se calcula", level: 1 })).toBeVisible();
  await revisarAccesibilidad(page, "la metodología");
  await page.getByRole("link", { name: "Tope por precio de escasez" }).click();
  await expect(page).toHaveURL(/#tope$/);

  await page.goto("/liquidacionagpe/politica-datos");
  await expect(
    page.getByRole("heading", { name: "Política de tratamiento de datos" }),
  ).toBeVisible();
  await revisarAccesibilidad(page, "la política de datos");
  await page.getByRole("link", { name: "metodología" }).click();
  await expect(page).toHaveURL(/\/liquidacionagpe\/metodologia$/);
});
