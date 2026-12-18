import type { Frontera } from "../lib/api";
import { formatoKw } from "../lib/formato";
import estilos from "../estilos/Agpe.module.scss";

interface Props {
  frontera: Frontera;
}

/** Datos de la Cuenta/NIU registrada (5.3), solo lectura: no se edita. */
export function TarjetaFrontera({ frontera }: Props) {
  const datos: [string, string][] = [
    ["Cuenta/NIU", frontera.niu],
    ["Quién factura tu energía", frontera.comercializador_nombre],
    ["Capacidad instalada", formatoKw(frontera.capacidad_kw)],
  ];
  return (
    <dl className={estilos.datos}>
      {datos.map(([etiqueta, valor]) => (
        <div key={etiqueta}>
          <dt>{etiqueta}</dt>
          <dd>{valor}</dd>
        </div>
      ))}
    </dl>
  );
}
