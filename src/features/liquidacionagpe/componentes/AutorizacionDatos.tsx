import controls from "@/styles/formControls.module.scss";
import { Link } from "react-router-dom";
import { RESPONSABLE } from "../lib/responsable";
import { RUTAS } from "../lib/rutas";
import estilos from "../estilos/Agpe.module.scss";

export const FALTA_AUTORIZACION =
  "Para usar la herramienta necesitamos tu autorización para tratar tus datos.";

interface Props {
  id: string;
  marcada: boolean;
  alCambiar: (marcada: boolean) => void;
}

/**
 * Casilla de autorización, sin marcar, con lo que se debe informar al pedirla (Ley 1581 de 2012,
 * art. 12): tratamiento y finalidad, derechos, y nombre y contacto del responsable.
 */
export function AutorizacionDatos({ id, marcada, alCambiar }: Props) {
  return (
    <div className={estilos.autorizacion}>
      <label className={estilos.casilla} htmlFor={id}>
        <input
          id={id}
          className={controls.checkbox}
          type="checkbox"
          checked={marcada}
          onChange={(event) => alCambiar(event.target.checked)}
          aria-describedby={`${id}-aviso`}
        />
        <span>
          <strong>Autorizo</strong> el tratamiento de mis datos personales para crear mi cuenta,
          calcular la liquidación de mis excedentes, guardar mi historial, enviarme el resultado
          por correo y medir el uso de la herramienta para mejorarla y darme soporte.
        </span>
      </label>
      <p className={estilos.nota} id={`${id}-aviso`}>
        Responsable: {RESPONSABLE.nombre}, {RESPONSABLE.direccion}, {RESPONSABLE.correo}. Puedes
        conocer, actualizar, rectificar y suprimir tus datos, y revocar esta autorización cuando
        quieras. Si pasas 12 meses sin usar tu cuenta, se elimina sin aviso previo. Detalles en la{" "}
        <Link className={estilos.enlace} to={RUTAS.politica} target="_blank" rel="noopener">
          política de tratamiento de datos
        </Link>
        .
      </p>
    </div>
  );
}
