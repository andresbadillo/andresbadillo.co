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

export function formatoValor(valor: number, unidad: string): string {
  if (unidad === "COP") return formatoPesos(valor);
  if (unidad === "kWh") return formatoKwh(valor);
  return `${KWH.format(sinCeroNegativo(valor))} ${unidad}`;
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
