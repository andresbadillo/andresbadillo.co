import type { RenglonDesglose } from "../lib/api";
import { formatoPesos, formatoValor } from "../lib/formato";
import controls from "@/styles/formControls.module.scss";
import estilos from "../estilos/Agpe.module.scss";

interface Props {
  renglones: readonly RenglonDesglose[];
  /** Título accesible de la tabla. */
  titulo: string;
}

/**
 * Desglose de una liquidación en el orden del art. 26 de la Res. CREG 174 de 2021, tal como lo
 * entrega la API. Se usa en la landing (ejemplo) y en el resultado (5.6).
 *
 * La herramienta llega hasta el VE (D-026): no muestra contribución, alumbrado público ni el
 * total de la API. El VE cierra la tabla en palabras y en positivo: «Saldo a favor» si es
 * positivo, «A pagar» si es negativo.
 */
export const CLAVES_OCULTAS: ReadonlySet<string> = new Set(["contribucion", "ap", "total"]);

export function TablaDesglose({ renglones, titulo }: Props) {
  const ve = renglones.find((r) => r.clave === "ve");
  const filas = renglones.filter((r) => r.clave !== "ve" && !CLAVES_OCULTAS.has(r.clave));
  return (
    <table className={estilos.tabla}>
      <caption className={controls.srOnly}>{titulo}</caption>
      <thead className={controls.srOnly}>
        <tr>
          <th scope="col">Concepto</th>
          <th scope="col">Valor</th>
        </tr>
      </thead>
      <tbody>
        {filas.map((renglon) => (
          <tr key={renglon.clave}>
            <th scope="row">{renglon.etiqueta}</th>
            <td>{formatoValor(renglon.valor, renglon.unidad)}</td>
          </tr>
        ))}
      </tbody>
      {ve && (
        <tfoot>
          <tr className={estilos.filaTotal}>
            <th scope="row">
              {Math.round(ve.valor) < 0 ? "A pagar" : "Saldo a favor"}
              <span className={estilos.subetiqueta}>Valor de los excedentes (VE)</span>
            </th>
            <td>{formatoPesos(Math.abs(ve.valor))}</td>
          </tr>
        </tfoot>
      )}
    </table>
  );
}
