import controls from "@/styles/formControls.module.scss";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import estilos from "../estilos/Agpe.module.scss";

const CONTACTO = "/contact";

/**
 * Campo de formulario de la herramienta: etiqueta, control, ayuda (`ayuda-<id>`) y error
 * (`error-<id>`), para que el control los enlace con `aria-describedby`.
 */
export function Campo({
  id,
  etiqueta,
  error,
  ayuda,
  ayudaEnlace,
  children,
}: {
  id: string;
  etiqueta: string;
  error?: string;
  ayuda?: string;
  ayudaEnlace?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={estilos.campo}>
      <label className={estilos.etiqueta} htmlFor={id}>
        {etiqueta}
      </label>
      {children}
      {ayuda ? (
        <p className={estilos.nota} id={`ayuda-${id}`}>
          {ayuda}
          {ayudaEnlace ? (
            <>
              <Link className={estilos.enlace} to={CONTACTO}>
                escríbeme
              </Link>
              .
            </>
          ) : null}
        </p>
      ) : null}
      <ErrorCampo id={`error-${id}`} texto={error} />
    </div>
  );
}

export function ErrorCampo({ id, texto }: { id: string; texto?: string }) {
  return texto ? (
    <p className={controls.fieldError} id={id}>
      {texto}
    </p>
  ) : null;
}
