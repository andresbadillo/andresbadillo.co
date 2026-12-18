import controls from "@/styles/formControls.module.scss";
import { formatoFecha, formatoKwh, mesCorto, nombreMes, resumenVe } from "../lib/formato";
import type { LiquidacionResumen } from "../lib/panel";
import { rutaResultado } from "../lib/rutas";
import { Link } from "react-router-dom";
import estilos from "../estilos/Agpe.module.scss";

interface Props {
  filas: readonly LiquidacionResumen[];
}

/**
 * Historial de liquidaciones: mes (MM-AAAA), energía (importación, exportación, Exc1 y Exc2),
 * VE en palabras y fecha del cálculo. Una fila por mes, la liquidación más reciente (D-034); el
 * mes abre la página del resultado (5.6). Un mes puede
 * liquidarse más de una vez (por ejemplo, con precios definitivos); se listan todas.
 */
export function TablaHistorial({ filas }: Props) {
  return (
    // Con foco (tabIndex) se desplaza de lado con el teclado en pantallas angostas.
    <div className={estilos.desplazable} role="region" aria-label="Tus liquidaciones" tabIndex={0}>
      <table className={`${estilos.tabla} ${estilos.historial}`}>
        <caption className={controls.srOnly}>Tus liquidaciones</caption>
        <thead>
          <tr>
            <th scope="col">Mes</th>
            <th scope="col">Importación</th>
            <th scope="col">Exportación</th>
            <th scope="col">
              <abbr title="Crédito de energía permutado">Exc1</abbr>
            </th>
            <th scope="col">
              <abbr title="Excedentes sobre la importación">Exc2</abbr>
            </th>
            <th scope="col">
              <abbr title="Valor de los excedentes">VE</abbr>
            </th>
            <th scope="col">Calculada</th>
          </tr>
        </thead>
        <tbody>
          {filas.map((fila) => {
            const ve = resumenVe(fila.ve);
            return (
              <tr key={fila.id}>
                <th scope="row">
                  <Link
                    className={estilos.enlaceMes}
                    to={rutaResultado(fila.id)}
                    // Empieza por el texto visible (WCAG 2.5.3): quien usa control por voz dice
                    // «11-2026».
                    aria-label={`${mesCorto(fila.periodo)}: ver la liquidación de ${nombreMes(fila.periodo)}`}
                    title={nombreMes(fila.periodo)}
                  >
                    <time dateTime={fila.periodo}>{mesCorto(fila.periodo)}</time>
                  </Link>
                  {fila.provisional || fila.preliminar ? (
                    <span className={estilos.subetiqueta}>
                      {fila.provisional ? "Provisional" : "Preliminar"}
                    </span>
                  ) : null}
                </th>
                <td>{formatoKwh(fila.imp)}</td>
                <td>{formatoKwh(fila.exp)}</td>
                <td>{formatoKwh(fila.exc1)}</td>
                <td>{formatoKwh(fila.exc2)}</td>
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
