import type { RenglonDesglose } from "./api";

/**
 * Ejemplo de la landing, calculado con el motor real (agpe_core 0.1.0) y los precios de bolsa
 * de XM de noviembre de 2026, en modo de transición a precio de bolsa.
 *
 * Caso: casa con 5 kW de paneles. Cada día importa 0,7 kWh por hora fuera de 10:00–16:00
 * (18 h) y exporta 2,5 kWh por hora entre 10:00 y 16:00 (6 h). Tarifa: CU 850 $/kWh,
 * Cvm,i,j 65 $/kWh. La herramienta llega hasta el VE (D-026): el renglón «total» de la API se
 * guarda tal cual, pero `TablaDesglose` no lo muestra.
 *
 * Si cambia el motor o la forma del desglose, se regenera con los mismos datos.
 */
export const EJEMPLO = {
  periodo: "2026-11",
  capacidadKw: 5,
  cu: 850,
  cvm: 65,
  desglose: [
    { clave: "imp", etiqueta: "Importación del mes", valor: 378, unidad: "kWh" },
    { clave: "exp", etiqueta: "Exportación del mes", valor: 450, unidad: "kWh" },
    { clave: "exc1", etiqueta: "Crédito de energía permutado (Exc1)", valor: 378, unidad: "kWh" },
    { clave: "exc2", etiqueta: "Excedentes sobre la importación (Exc2)", valor: 72, unidad: "kWh" },
    {
      clave: "energia_neta_cu",
      etiqueta: "Energía neta a CU: (Exc1 − Imp) × CU",
      valor: 0,
      unidad: "COP",
    },
    {
      clave: "cobro_cvm",
      etiqueta: "Comercialización del crédito: −Exc1 × Cvm,i,j",
      valor: -24570,
      unidad: "COP",
    },
    {
      clave: "valor_exc2",
      etiqueta: "Valoración horaria de Exc2 a precio de bolsa",
      valor: 44926.86,
      unidad: "COP",
    },
    { clave: "ve", etiqueta: "Valor de los excedentes (VE)", valor: 20356.86, unidad: "COP" },
    {
      clave: "total",
      etiqueta: "Total a pagar (negativo = saldo a favor)",
      valor: -20356.86,
      unidad: "COP",
    },
  ] satisfies RenglonDesglose[],
} as const;
