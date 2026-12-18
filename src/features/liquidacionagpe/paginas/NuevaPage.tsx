import { Seo } from "@/components/Seo/Seo";
import { Link } from "react-router-dom";
import { RUTAS } from "../lib/rutas";
import estilos from "../estilos/Agpe.module.scss";

/**
 * Nueva liquidación. Provisional (5.4) para que el botón del panel tenga destino; el flujo
 * completo (mes, plantilla, carga, CU y Cvm,i,j) llega en 5.5.
 */
export function NuevaPage() {
  return (
    <section className={`container ${estilos.pagina}`}>
      <Seo title="Nueva liquidación — Liquidación AGPE" description="Liquida un mes." noindex />
      <p className={estilos.eyebrow}>Liquidación AGPE / nueva</p>
      <h1 className={estilos.titulo}>Nueva liquidación</h1>
      <p className={estilos.subtitulo}>
        Muy pronto podrás descargar la plantilla del mes y liquidar desde aquí.
      </p>
      <div className={`${estilos.acciones} ${estilos.bloque}`}>
        <Link className={estilos.enlace} to={RUTAS.panel}>
          Volver al panel
        </Link>
      </div>
    </section>
  );
}
