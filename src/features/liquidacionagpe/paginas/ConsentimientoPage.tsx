import { Seo } from "@/components/Seo/Seo";
import { useEffect, useState, type FormEvent } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { AutorizacionDatos, FALTA_AUTORIZACION } from "../componentes/AutorizacionDatos";
import { EliminarCuenta } from "../componentes/EliminarCuenta";
import { registrarAutorizacion } from "../lib/consentimiento";
import { destinoSeguro, RUTAS } from "../lib/rutas";
import { useSesionAgpe } from "../sesion/SesionAgpe";
import estilos from "../estilos/Agpe.module.scss";

/**
 * La autorización se pide en /ingresar, antes de crear la cuenta. Aquí llega quien ya tiene
 * sesión y no la ha dado: porque cambió la versión de la política o porque abrió el enlace del
 * correo en otro equipo. Quien no acepta puede eliminar su cuenta.
 */
export function ConsentimientoPage() {
  const { sesion, cargando, consentimiento, revisarConsentimiento, salir } = useSesionAgpe();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const destino = destinoSeguro(params.get("volver"));
  const [autoriza, setAutoriza] = useState(false);
  const [noAcepta, setNoAcepta] = useState(false);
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
    if (!autoriza) {
      setError(FALTA_AUTORIZACION);
      return;
    }
    setGuardando(true);
    setError("");
    try {
      await registrarAutorizacion();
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
      <h1 className={estilos.titulo}>Autoriza el uso de tus datos</h1>
      <p className={estilos.subtitulo}>
        Necesitamos tu autorización según la versión vigente de la política. Ingresaste como{" "}
        <strong>{sesion?.user.email}</strong>.
      </p>

      {noAcepta ? (
        <EliminarCuenta correo={sesion?.user.email} alCerrar={() => setNoAcepta(false)} />
      ) : null}
      <form className={estilos.formulario} onSubmit={(event) => void enviar(event)}>
        <AutorizacionDatos id="autorizo" marcada={autoriza} alCambiar={setAutoriza} />
        {error ? (
          <p className={estilos.error} role="alert">
            {error}
          </p>
        ) : null}
        <div className={estilos.acciones}>
          <button className={estilos.boton} type="submit" disabled={guardando}>
            {guardando ? "Guardando…" : "Continuar"}
          </button>
          <button className={estilos.enlace} type="button" onClick={() => setNoAcepta(true)}>
            No acepto, eliminar mi cuenta
          </button>
          <button className={estilos.enlace} type="button" onClick={() => void salir()}>
            Decidir después y salir
          </button>
        </div>
      </form>
    </section>
  );
}
