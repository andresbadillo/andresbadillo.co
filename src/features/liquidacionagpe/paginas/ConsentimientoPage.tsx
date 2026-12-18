import { Seo } from "@/components/Seo/Seo";
import controls from "@/styles/formControls.module.scss";
import { useEffect, useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { POLITICA_VERSION, registrarConsentimientos } from "../lib/consentimiento";
import { destinoSeguro, RUTAS } from "../lib/rutas";
import { useSesionAgpe } from "../sesion/SesionAgpe";
import estilos from "../estilos/Agpe.module.scss";

/**
 * Dos casillas separadas, sin marcar (Ley 1581 de 2012: autorización previa, expresa e
 * informada). La primera es obligatoria para usar la herramienta; la segunda es opcional.
 * Se guardan las dos con la versión de la política, la fecha y la hora.
 */
export function ConsentimientoPage() {
  const { sesion, cargando, consentimiento, revisarConsentimiento, salir } = useSesionAgpe();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const destino = destinoSeguro(params.get("volver"));
  const [tratamiento, setTratamiento] = useState(false);
  const [novedades, setNovedades] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (consentimiento === "vigente") navigate(destino, { replace: true });
  }, [consentimiento, destino, navigate]);

  if (!cargando && !sesion) {
    return <Navigate to={`${RUTAS.ingresar}?volver=${encodeURIComponent(destino)}`} replace />;
  }

  const enviar = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!tratamiento) {
      setError("Para usar la herramienta necesitamos tu autorización para tratar tus datos.");
      return;
    }
    setGuardando(true);
    setError("");
    try {
      await registrarConsentimientos(novedades);
      await revisarConsentimiento(); // al quedar vigente, el efecto lleva al destino
    } catch {
      setError("No pudimos guardar tu autorización. Inténtalo de nuevo.");
    } finally {
      setGuardando(false);
    }
  };

  return (
    <section className={`container ${estilos.pagina}`}>
      <Seo
        title="Autorización de datos — Liquidación AGPE"
        description="Autorización de tratamiento de datos."
        noindex
      />
      <p className={estilos.eyebrow}>Liquidación AGPE / autorización</p>
      <h1 className={estilos.titulo}>Antes de empezar</h1>
      <p className={estilos.subtitulo}>
        Lee la{" "}
        <Link className={estilos.enlace} to={RUTAS.politica} target="_blank" rel="noopener">
          política de tratamiento de datos
        </Link>{" "}
        (versión {POLITICA_VERSION}). Ingresaste como <strong>{sesion?.user.email}</strong>.
      </p>

      <form className={estilos.formulario} onSubmit={(event) => void enviar(event)}>
        <label className={estilos.casilla}>
          <input
            className={controls.checkbox}
            type="checkbox"
            checked={tratamiento}
            onChange={(event) => setTratamiento(event.target.checked)}
          />
          <span>
            <strong>Autorizo</strong> el tratamiento de mis datos personales para calcular la
            liquidación de mis excedentes, guardar el historial y enviarme el resultado por correo,
            según la política de tratamiento de datos. <em>(Obligatoria)</em>
          </span>
        </label>
        <label className={estilos.casilla}>
          <input
            className={controls.checkbox}
            type="checkbox"
            checked={novedades}
            onChange={(event) => setNovedades(event.target.checked)}
          />
          <span>
            Quiero recibir por correo novedades de la herramienta, como cambios en la regulación o
            nuevas funciones. <em>(Opcional)</em>
          </span>
        </label>
        {error ? (
          <p className={estilos.error} role="alert">
            {error}
          </p>
        ) : null}
        <div className={estilos.acciones}>
          <button className={estilos.boton} type="submit" disabled={guardando}>
            {guardando ? "Guardando…" : "Continuar"}
          </button>
          <button className={estilos.enlace} type="button" onClick={() => void salir()}>
            No acepto, salir
          </button>
        </div>
        <p className={estilos.nota}>
          Puedes revocar estas autorizaciones cuando quieras, como explica la política.
        </p>
      </form>
    </section>
  );
}
