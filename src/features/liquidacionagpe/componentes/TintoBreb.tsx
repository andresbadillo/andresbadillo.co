import { useState } from "react";
import { LLAVE_BREB, RUTA_QR_BREB } from "../lib/breb";
import estilos from "../estilos/Agpe.module.scss";

/** Dos hojas superpuestas, con el trazo de los íconos del sitio (Preferences). */
function IconoCopiar() {
  return (
    <svg className={estilos.icono} viewBox="0 0 24 24" aria-hidden="true">
      <g
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <rect x="9" y="9" width="11" height="11" rx="2" />
        <path d="M5 15H4a1 1 0 01-1-1V5a1 1 0 011-1h9a1 1 0 011 1v1" />
      </g>
    </svg>
  );
}

function IconoListo() {
  return (
    <svg className={estilos.icono} viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M5 12.5l4.5 4.5L19 7.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

interface Props {
  llave?: string;
}

/**
 * «¿Te sirvió? Invítame un café☕» (6.3): aporte voluntario por Bre-B, siempre al final del
 * resultado. La llave se copia con un clic; el QR se oculta si la imagen no está.
 */
export function TintoBreb({ llave = LLAVE_BREB }: Props) {
  const [hayQr, setHayQr] = useState(true);
  const [copiada, setCopiada] = useState(false);

  if (!llave) return null;

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(llave);
      setCopiada(true);
      window.setTimeout(() => setCopiada(false), 2500);
    } catch {
      setCopiada(false);
    }
  };

  return (
    <aside className={`${estilos.tarjeta} ${estilos.tinto}`} aria-labelledby="titulo-tinto">
      <div>
        <h2 id="titulo-tinto" className={estilos.tituloSeccion}>
          ¿Te sirvió? Invítame un café☕
        </h2>
        <p className={estilos.nota}>
          La herramienta es gratis. Si te fue útil y te ahorró tiempo, puedes enviarme un aporte por
          Bre-B desde la app de tu banco. Es voluntario y no cambia nada de tu liquidación.
        </p>
        <div className={`${estilos.llaveBreb} ${estilos.bloque}`}>
          <span className={estilos.nota}>Llave Bre-B</span>
          <span className={estilos.llaveValor}>
            <strong>{llave}</strong>
            <button
              className={estilos.botonIcono}
              type="button"
              aria-label={`Copiar la llave ${llave}`}
              title="Copiar llave"
              onClick={() => void copiar()}
            >
              {copiada ? <IconoListo /> : <IconoCopiar />}
            </button>
          </span>
          <span className={estilos.exito} role="status">
            {copiada ? "Llave copiada" : ""}
          </span>
        </div>
      </div>
      {hayQr ? (
        <img
          className={estilos.qrBreb}
          src={RUTA_QR_BREB}
          width={200}
          height={200}
          alt={`Código QR de Bre-B para enviar un aporte a la llave ${llave}`}
          loading="lazy"
          onError={() => setHayQr(false)}
        />
      ) : null}
    </aside>
  );
}
