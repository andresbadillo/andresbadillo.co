import controls from "@/styles/formControls.module.scss";
import { formatoFecha, formatoKwh, nombreMes, resumenVe } from "../lib/formato";
import type { LiquidacionResumen } from "../lib/panel";
import estilos from "../estilos/Agpe.module.scss";

interface Props {
  filas: readonly LiquidacionResumen[];
}

/**
 * Historial de liquidaciones: mes, exportación, VE en palabras y fecha del cálculo. Un mes puede
 * liquidarse más de una vez (por ejemplo, con precios definitivos); se listan todas.
 */
export function TablaHistorial({ filas }: Props) {
  return (
    <div className={estilos.desplazable}>
      <table className={`${estilos.tabla} ${estilos.historial}`}>
        <caption className={controls.srOnly}>Tus liquidaciones</caption>
        <thead>
          <tr>
            <th scope="col">Mes</th>
            <th scope="col">Exportación</th>
            <th scope="col">Valor de los excedentes (VE)</th>
            <th scope="col">Calculada</th>
          </tr>
        </thead>
        <tbody>
          {filas.map((fila) => {
            const ve = resumenVe(fila.ve);
            return (
              <tr key={fila.id}>
                <th scope="row">
                  {nombreMes(fila.periodo)}
                  {fila.provisional || fila.preliminar ? (
                    <span className={estilos.subetiqueta}>
                      {fila.provisional ? "Provisional" : "Preliminar"}
                    </span>
                  ) : null}
                </th>
                <td>{formatoKwh(fila.exp)}</td>
                <td>
                  {ve.texto}
                  <span className={estilos.subetiqueta}>{ve.etiqueta}</span>
                </td>
                <td>{formatoFecha(fila.creado_en)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
