/** Formato colombiano de cantidades: punto de miles y coma decimal. */

const KWH = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 2 });
const PESOS = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 0 });

/** 1234.5 → «1.234,5 kWh». */
export function formatoKwh(valor: number): string {
  return `${KWH.format(sinCeroNegativo(valor))} kWh`;
}

/** −20356.86 → «−$ 20.357». Los pesos se muestran sin centavos. */
export function formatoPesos(valor: number): string {
  const redondeado = sinCeroNegativo(Math.round(valor));
  const signo = redondeado < 0 ? "−" : "";
  return `${signo}$ ${PESOS.format(Math.abs(redondeado))}`;
}

/** 4.5 → «4,5 kW». */
export function formatoKw(valor: number): string {
  return `${KWH.format(sinCeroNegativo(valor))} kW`;
}

export function formatoValor(valor: number, unidad: string): string {
  if (unidad === "COP") return formatoPesos(valor);
  if (unidad === "kWh") return formatoKwh(valor);
  return `${KWH.format(sinCeroNegativo(valor))} ${unidad}`;
}

/**
 * El VE en palabras y en positivo (D-026): «Saldo a favor» si es positivo, «A pagar» si es
 * negativo. Se decide con el valor ya redondeado a pesos, como se muestra.
 */
export function resumenVe(valor: number): { etiqueta: string; texto: string; aFavor: boolean } {
  const aFavor = Math.round(valor) >= 0;
  return {
    etiqueta: aFavor ? "Saldo a favor" : "A pagar",
    texto: formatoPesos(Math.abs(valor)),
    aFavor,
  };
}

const FECHA = new Intl.DateTimeFormat("es-CO", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "America/Bogota",
});

/** Fecha y hora ISO → «18 dic 2026» en hora de Colombia. */
export function formatoFecha(iso: string): string {
  const fecha = new Date(iso);
  if (Number.isNaN(fecha.getTime())) return iso;
  const partes = FECHA.formatToParts(fecha);
  const parte = (tipo: Intl.DateTimeFormatPartTypes) =>
    partes.find((p) => p.type === tipo)?.value.replace(".", "") ?? "";
  return `${parte("day")} ${parte("month")} ${parte("year")}`;
}

/** «noviembre de 2026» → «Noviembre de 2026». */
export function capitalizar(texto: string): string {
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

/** «2026-11» → «11-2026», para tablas. */
export function mesCorto(periodo: string): string {
  const [anio, mes] = periodo.split("-");
  return anio && mes ? `${mes}-${anio}` : periodo;
}

/** «2026-11» → «noviembre de 2026». */
export function nombreMes(periodo: string): string {
  const [anio, mes] = periodo.split("-").map(Number);
  if (!anio || !mes || mes < 1 || mes > 12) return periodo;
  const nombre = new Date(Date.UTC(anio, mes - 1, 1)).toLocaleDateString("es-CO", {
    month: "long",
    timeZone: "UTC",
  });
  return `${nombre} de ${anio}`;
}

function sinCeroNegativo(valor: number): number {
  return Object.is(valor, -0) ? 0 : valor;
}
