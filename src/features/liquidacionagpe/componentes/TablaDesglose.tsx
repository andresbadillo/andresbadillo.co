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
 * El total se lee en palabras: «Total a pagar» o «Saldo a favor», siempre en positivo.
 */
export function TablaDesglose({ renglones, titulo }: Props) {
  const total = renglones.find((r) => r.clave === "total");
  const filas = renglones.filter((r) => r.clave !== "total");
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
          <tr
            key={renglon.clave}
            className={renglon.clave === "ve" ? estilos.filaDestacada : undefined}
          >
            <th scope="row">{renglon.etiqueta}</th>
            <td>{formatoValor(renglon.valor, renglon.unidad)}</td>
          </tr>
        ))}
      </tbody>
      {total && (
        <tfoot>
          <tr className={estilos.filaTotal}>
            <th scope="row">{Math.round(total.valor) < 0 ? "Saldo a favor" : "Total a pagar"}</th>
            <td>{formatoPesos(Math.abs(total.valor))}</td>
          </tr>
        </tfoot>
      )}
    </table>
  );
}
