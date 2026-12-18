import { Seo } from "@/components/Seo/Seo";
import { useSesionAgpe } from "../sesion/SesionAgpe";
import estilos from "../estilos/Agpe.module.scss";

/**
 * Panel provisional (2.5): confirma que la sesión y el consentimiento funcionan.
 * El panel completo (frontera, historial, «Nueva liquidación») llega en la Fase 5.
 */
export function PanelPage() {
  const { sesion, salir } = useSesionAgpe();
  return (
    <section className={`container ${estilos.pagina}`}>
      <Seo title="Panel — Liquidación AGPE" description="Tu panel de liquidación AGPE." noindex />
      <p className={estilos.eyebrow}>Liquidación AGPE / panel</p>
      <h1 className={estilos.titulo}>Hola</h1>
      <p className={estilos.subtitulo}>
        Ingresaste como <strong>{sesion?.user.email}</strong>. Pronto podrás registrar tu frontera y
        liquidar tus excedentes desde aquí.
      </p>
      <div className={`${estilos.acciones} ${estilos.bloque}`}>
        <button className={estilos.enlace} type="button" onClick={() => void salir()}>
          Cerrar sesión
        </button>
      </div>
    </section>
  );
}
