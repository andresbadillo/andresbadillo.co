import { Navigate, Outlet, useLocation } from "react-router-dom";
import { RUTAS } from "../lib/rutas";
import estilos from "../estilos/Agpe.module.scss";
import { useSesionAgpe } from "./SesionAgpe";

interface Props {
  /** Falso solo en el registro de la frontera, que es justo donde todavía no la hay. */
  exigeFrontera?: boolean;
}

/**
 * Guardián de las páginas con sesión: sesión → consentimiento vigente → frontera registrada.
 */
export function AgpeRoute({ exigeFrontera = true }: Props) {
  const {
    sesion,
    cargando,
    consentimiento,
    revisarConsentimiento,
    estadoFrontera,
    revisarFrontera,
  } = useSesionAgpe();
  const location = useLocation();
  const aqui = `${location.pathname}${location.search}`;

  const leyendoFrontera =
    exigeFrontera && consentimiento === "vigente" && estadoFrontera === "cargando";
  if (cargando || (sesion && consentimiento === "cargando") || leyendoFrontera) {
    return (
      <section className={`container ${estilos.pagina}`} aria-live="polite">
        Verificando tu sesión…
      </section>
    );
  }
  if (!sesion) {
    return <Navigate to={`${RUTAS.ingresar}?volver=${encodeURIComponent(aqui)}`} replace />;
  }
  if (consentimiento === "error" || (exigeFrontera && estadoFrontera === "error")) {
    return (
      <section className={`container ${estilos.pagina}`}>
        <p className={estilos.error} role="alert">
          No pudimos revisar tu cuenta. Revisa tu conexión.
        </p>
        <button
          className={estilos.enlace}
          type="button"
          onClick={() =>
            void (consentimiento === "error" ? revisarConsentimiento() : revisarFrontera())
          }
        >
          Reintentar
        </button>
      </section>
    );
  }
  if (consentimiento === "falta") {
    return <Navigate to={`${RUTAS.consentimiento}?volver=${encodeURIComponent(aqui)}`} replace />;
  }
  if (exigeFrontera && estadoFrontera === "falta") {
    return <Navigate to={RUTAS.registro} replace />;
  }
  return <Outlet />;
}
