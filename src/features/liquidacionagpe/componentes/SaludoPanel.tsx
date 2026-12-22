import controls from "@/styles/formControls.module.scss";
import type { User } from "@supabase/supabase-js";
import { useEffect, useState, type FormEvent } from "react";
import {
  errorDeNombre,
  fotoDelProveedor,
  guardarNombre,
  iniciales,
  leerNombreGuardado,
  NOMBRE_MAXIMO,
  nombreDelProveedor,
  primerNombre,
} from "../lib/perfil";
import estilos from "../estilos/Agpe.module.scss";

interface Props {
  usuario: User;
  alSalir: () => void;
  /** Pide la confirmación de «Eliminar mi cuenta». */
  alEliminar: () => void;
}

/**
 * Saludo del panel: foto (o iniciales) y «Hola, <nombre>». Si el proveedor no dio nombre (código
 * por correo), se le pide y se guarda en su perfil.
 */
export function SaludoPanel({ usuario, alSalir, alEliminar }: Props) {
  const [guardado, setGuardado] = useState<string | null | "cargando">("cargando");
  const [editando, setEditando] = useState(false);
  const [borrador, setBorrador] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    let vigente = true;
    leerNombreGuardado()
      .then((nombre) => vigente && setGuardado(nombre))
      .catch(() => vigente && setGuardado(null));
    return () => {
      vigente = false;
    };
  }, []);

  const nombre = (guardado === "cargando" ? null : guardado) ?? nombreDelProveedor(usuario);
  const pedirNombre = guardado !== "cargando" && (editando || !nombre);

  const guardar = async (event: FormEvent) => {
    event.preventDefault();
    const problema = errorDeNombre(borrador);
    setError(problema);
    if (problema) return;
    setGuardando(true);
    try {
      setGuardado(await guardarNombre(usuario.id, borrador));
      setEditando(false);
    } catch {
      setError("No pudimos guardar tu nombre. Inténtalo de nuevo.");
    } finally {
      setGuardando(false);
    }
  };

  return (
    <>
      <div className={estilos.saludo}>
        <Avatar foto={fotoDelProveedor(usuario)} letras={iniciales(nombre, usuario.email)} />
        <div>
          <p className={estilos.eyebrow}>Liquidación AGPE / panel</p>
          <h1 className={estilos.titulo}>{nombre ? `Hola, ${primerNombre(nombre)}` : "Hola"}</h1>
        </div>
      </div>
      <p className={estilos.subtitulo}>
        Te damos la bienvenida a tu panel. Ingresaste como <strong>{usuario.email}</strong>.{" "}
        <button className={estilos.enlace} type="button" onClick={alSalir}>
          Cerrar sesión
        </button>
        {nombre && !editando ? (
          <>
            {" · "}
            <button
              className={estilos.enlace}
              type="button"
              onClick={() => {
                setBorrador(nombre);
                setError(null);
                setEditando(true);
              }}
            >
              Cambiar nombre
            </button>
          </>
        ) : null}
        {" · "}
        <button className={estilos.enlace} type="button" onClick={alEliminar}>
          Eliminar mi cuenta
        </button>
      </p>

      {pedirNombre ? (
        <form className={estilos.formNombre} onSubmit={(event) => void guardar(event)}>
          <label className={estilos.etiqueta} htmlFor="nombre">
            {editando ? "Tu nombre" : "¿Cómo te llamamos?"}
          </label>
          <div className={estilos.filaNombre}>
            <input
              id="nombre"
              className={controls.input}
              autoComplete="name"
              maxLength={NOMBRE_MAXIMO}
              placeholder="Tu nombre"
              value={borrador}
              onChange={(event) => {
                setBorrador(event.target.value);
                setError(null);
              }}
              aria-invalid={Boolean(error)}
              aria-describedby="error-nombre"
            />
            <button className={estilos.boton} type="submit" disabled={guardando}>
              {guardando ? "Guardando…" : "Guardar"}
            </button>
            {editando ? (
              <button className={estilos.enlace} type="button" onClick={() => setEditando(false)}>
                Cancelar
              </button>
            ) : null}
          </div>
          {error ? (
            <p className={controls.fieldError} id="error-nombre">
              {error}
            </p>
          ) : null}
        </form>
      ) : null}
    </>
  );
}

/** Foto del proveedor o, si no hay o no carga, las iniciales. Decorativa: el nombre está en el h1. */
function Avatar({ foto, letras }: { foto: string | null; letras: string }) {
  const [fallo, setFallo] = useState(false);
  return (
    <span className={estilos.avatar} aria-hidden="true">
      {foto && !fallo ? (
        <img src={foto} alt="" referrerPolicy="no-referrer" onError={() => setFallo(true)} />
      ) : (
        letras
      )}
    </span>
  );
}
