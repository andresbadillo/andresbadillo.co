import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { eliminarMiCuenta, ErrorEliminarCuenta } from "../lib/cuenta";
import { RUTAS } from "../lib/rutas";
import { useSesionAgpe } from "../sesion/SesionAgpe";
import estilos from "../estilos/Agpe.module.scss";

interface Props {
  correo: string | undefined;
  /** Se cerró sin eliminar: «Cancelar», Escape o un clic fuera. */
  alCerrar: () => void;
}

/**
 * Modal que confirma «Eliminar mi cuenta»: qué se borra, qué se conserva y que no se puede deshacer.
 * Al terminar, cierra la sesión y lleva a la landing, que lo confirma. Es un `<dialog>` nativo:
 * atrapa el foco, se cierra con Escape y devuelve el foco al botón que lo abrió.
 */
export function EliminarCuenta({ correo, alCerrar }: Props) {
  const { salir } = useSesionAgpe();
  const navigate = useNavigate();
  const [eliminando, setEliminando] = useState(false);
  const [error, setError] = useState("");
  const modal = useRef<HTMLDialogElement>(null);
  const titulo = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (!modal.current?.open) modal.current?.showModal();
    // El foco va a la pregunta y no al botón que elimina.
    titulo.current?.focus();
  }, []);

  const cerrar = () => {
    if (!eliminando) modal.current?.close();
  };

  const eliminar = async () => {
    setEliminando(true);
    setError("");
    try {
      await eliminarMiCuenta();
    } catch (e) {
      setError(
        e instanceof ErrorEliminarCuenta
          ? e.message
          : "No pudimos eliminar tu cuenta. Inténtalo de nuevo.",
      );
      setEliminando(false);
      return;
    }
    navigate(RUTAS.inicio, { replace: true, state: { cuentaEliminada: true } });
    await salir();
  };

  return (
    <dialog
      ref={modal}
      className={estilos.modal}
      aria-labelledby="eliminar-titulo"
      onClose={alCerrar}
      onCancel={(event) => {
        if (eliminando) event.preventDefault();
      }}
      onClick={(event) => {
        // El contenido cubre todo el modal: un clic en el <dialog> mismo es en el fondo.
        if (event.target === event.currentTarget) cerrar();
      }}
    >
      <div className={estilos.modalContenido}>
        <h2 className={estilos.tituloSeccion} id="eliminar-titulo" ref={titulo} tabIndex={-1}>
          ¿Eliminar tu cuenta?
        </h2>
        <p>
          Se borran {correo ? <strong>{correo}</strong> : "tu correo"}, tu nombre, tu Cuenta/NIU y
          todas tus liquidaciones. <strong>No se puede deshacer.</strong> Los PDF que ya recibiste
          quedan en tu correo.
        </p>
        <p className={estilos.nota}>
          Durante 2 años conservamos solo la prueba de que autorizaste el tratamiento de tus datos:
          una huella del correo (sin el correo mismo), la versión de la política y la fecha.
        </p>
        {error ? (
          <p className={estilos.error} role="alert">
            {error}
          </p>
        ) : null}
        <div className={estilos.acciones}>
          <button
            className={estilos.botonPeligro}
            type="button"
            disabled={eliminando}
            onClick={() => void eliminar()}
          >
            {eliminando ? "Eliminando…" : "Sí, eliminar mi cuenta"}
          </button>
          <button className={estilos.enlace} type="button" disabled={eliminando} onClick={cerrar}>
            Cancelar
          </button>
        </div>
      </div>
    </dialog>
  );
}
