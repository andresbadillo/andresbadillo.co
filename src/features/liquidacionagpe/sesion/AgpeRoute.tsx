import { Navigate, Outlet, useLocation } from "react-router-dom";
import { RUTAS } from "../lib/rutas";
import estilos from "../estilos/Agpe.module.scss";
import { useSesionAgpe } from "./SesionAgpe";

/**
 * Guardián de las páginas con sesión: sesión → consentimiento vigente.
 * La frontera registrada se agrega como tercer paso en la Fase 5.
 */
export function AgpeRoute() {
  const { sesion, cargando, consentimiento, revisarConsentimiento } = useSesionAgpe();
  const location = useLocation();
  const aqui = `${location.pathname}${location.search}`;

  if (cargando || (sesion && consentimiento === "cargando")) {
    return (
      <section className={`container ${estilos.pagina}`} aria-live="polite">
        Verificando tu sesión…
      </section>
    );
  }
  if (!sesion) {
    return <Navigate to={`${RUTAS.ingresar}?volver=${encodeURIComponent(aqui)}`} replace />;
  }
  if (consentimiento === "error") {
    return (
      <section className={`container ${estilos.pagina}`}>
        <p className={estilos.error} role="alert">
          No pudimos revisar tu cuenta. Revisa tu conexión.
        </p>
        <button
          className={estilos.enlace}
          type="button"
          onClick={() => void revisarConsentimiento()}
        >
          Reintentar
        </button>
      </section>
    );
  }
  if (consentimiento === "falta") {
    return <Navigate to={`${RUTAS.consentimiento}?volver=${encodeURIComponent(aqui)}`} replace />;
  }
  return <Outlet />;
}
