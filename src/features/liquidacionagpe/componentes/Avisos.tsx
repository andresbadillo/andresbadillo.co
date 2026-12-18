import type { Aviso } from "../lib/api";
import estilos from "../estilos/Agpe.module.scss";

/** Avisos del motor o de la lectura del archivo (días faltantes, precios preliminares…). */
export function Avisos({ avisos }: { avisos: readonly Aviso[] }) {
  if (avisos.length === 0) return null;
  return (
    <ul className={`${estilos.problemas} ${estilos.bloque}`}>
      {avisos.map((a) => (
        <li key={a.codigo}>
          {a.mensaje}
          {a.detalle.length > 0 ? ` (${a.detalle.join(", ")})` : null}
        </li>
      ))}
    </ul>
  );
}
