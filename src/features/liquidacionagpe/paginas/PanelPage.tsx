import { Seo } from "@/components/Seo/Seo";
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { EliminarCuenta } from "../componentes/EliminarCuenta";
import { SaludoPanel } from "../componentes/SaludoPanel";
import { TablaHistorial } from "../componentes/TablaHistorial";
import { TarjetaFrontera } from "../componentes/TarjetaFrontera";
import { precalentarApi } from "../lib/api";
import { leerHistorial, type LiquidacionResumen } from "../lib/panel";
import { RUTAS } from "../lib/rutas";
import { useSesionAgpe } from "../sesion/SesionAgpe";
import estilos from "../estilos/Agpe.module.scss";

type Historial = LiquidacionResumen[] | "cargando" | "error";

/**
 * Panel (5.4): saludo con nombre y foto (`SaludoPanel`), la tarjeta de la Cuenta/NIU a la derecha (en móvil, entre el saludo
 * y «Nueva liquidación») y el historial a lo ancho. `AgpeRoute` garantiza que
 * hay sesión, consentimiento y frontera.
 */
export function PanelPage() {
  const { sesion, frontera, salir } = useSesionAgpe();
  const [eliminando, setEliminando] = useState(false);
  const [historial, setHistorial] = useState<Historial>("cargando");

  const cargarHistorial = useCallback(() => {
    setHistorial("cargando");
    leerHistorial()
      .then(setHistorial)
      .catch(() => setHistorial("error"));
  }, []);

  useEffect(cargarHistorial, [cargarHistorial]);
  // Desde el panel se suele ir a «Nueva liquidación»: la API arranca mientras tanto (8.2).
  useEffect(() => {
    precalentarApi();
  }, []);

  return (
    <section className={`container ${estilos.pagina}`}>
      <Seo title="Panel — Liquidación AGPE" description="Tu panel de liquidación AGPE." noindex />
      <div className={estilos.cabeceraPanel}>
        <div className={estilos.introPanel}>
          {sesion ? (
            <SaludoPanel
              usuario={sesion.user}
              alSalir={() => void salir()}
              alEliminar={() => setEliminando(true)}
            />
          ) : null}
          {eliminando ? (
            <EliminarCuenta correo={sesion?.user.email} alCerrar={() => setEliminando(false)} />
          ) : null}
        </div>

        {frontera ? (
          <div className={`${estilos.tarjeta} ${estilos.tarjetaPanel}`}>
            <h2 className={estilos.tituloSeccion}>Tu Cuenta/NIU</h2>
            <TarjetaFrontera frontera={frontera} />
            <p className={estilos.aviso}>
              La Cuenta/NIU no se puede cambiar. Si necesitas liquidar otra,{" "}
              <Link className={estilos.enlace} to="/contact">
                escríbeme
              </Link>
              .
            </p>
          </div>
        ) : null}

        <div className={`${estilos.acciones} ${estilos.accionPanel}`}>
          <Link className={estilos.boton} to={RUTAS.nueva}>
            Nueva liquidación
          </Link>
        </div>
      </div>

      <div className={estilos.seccion}>
        <h2 className={estilos.tituloSeccion}>Historial</h2>
        {historial === "cargando" ? (
          <p className={estilos.nota} aria-live="polite">
            Cargando tus liquidaciones…
          </p>
        ) : historial === "error" ? (
          <div className={estilos.acciones}>
            <p className={estilos.error} role="alert">
              No pudimos cargar tus liquidaciones.
            </p>
            <button className={estilos.enlace} type="button" onClick={cargarHistorial}>
              Reintentar
            </button>
          </div>
        ) : historial.length === 0 ? (
          <p className={estilos.nota}>
            Aún no has liquidado ningún mes. Empieza con «Nueva liquidación».
          </p>
        ) : (
          <TablaHistorial filas={historial} />
        )}
      </div>
    </section>
  );
}
