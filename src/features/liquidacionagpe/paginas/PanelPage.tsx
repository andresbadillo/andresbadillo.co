import { Seo } from "@/components/Seo/Seo";
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { TablaHistorial } from "../componentes/TablaHistorial";
import { TarjetaFrontera } from "../componentes/TarjetaFrontera";
import { leerHistorial, type LiquidacionResumen } from "../lib/panel";
import { RUTAS } from "../lib/rutas";
import { useSesionAgpe } from "../sesion/SesionAgpe";
import estilos from "../estilos/Agpe.module.scss";

type Historial = LiquidacionResumen[] | "cargando" | "error";

/**
 * Panel (5.4): datos de la frontera, «Nueva liquidación» e historial. `AgpeRoute` garantiza que
 * hay sesión, consentimiento y frontera.
 */
export function PanelPage() {
  const { sesion, frontera, salir } = useSesionAgpe();
  const [historial, setHistorial] = useState<Historial>("cargando");

  const cargarHistorial = useCallback(() => {
    setHistorial("cargando");
    leerHistorial()
      .then(setHistorial)
      .catch(() => setHistorial("error"));
  }, []);

  useEffect(cargarHistorial, [cargarHistorial]);

  return (
    <section className={`container ${estilos.pagina}`}>
      <Seo title="Panel — Liquidación AGPE" description="Tu panel de liquidación AGPE." noindex />
      <p className={estilos.eyebrow}>Liquidación AGPE / panel</p>
      <h1 className={estilos.titulo}>Tu panel</h1>
      <p className={estilos.subtitulo}>
        Ingresaste como <strong>{sesion?.user.email}</strong>.{" "}
        <button className={estilos.enlace} type="button" onClick={() => void salir()}>
          Cerrar sesión
        </button>
      </p>
      <div className={`${estilos.acciones} ${estilos.bloque}`}>
        <Link className={estilos.boton} to={RUTAS.nueva}>
          Nueva liquidación
        </Link>
      </div>

      <div className={`${estilos.columnas} ${estilos.seccion}`}>
        <div>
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

        {frontera ? (
          <div className={estilos.tarjeta}>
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
      </div>
    </section>
  );
}
