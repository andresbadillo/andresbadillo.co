import controls from "@/styles/formControls.module.scss";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { capitalizar, nombreMes } from "../lib/formato";
import estilos from "../estilos/Agpe.module.scss";

interface Props {
  /** Meses `AAAA-MM`, del más reciente al más antiguo. */
  meses: readonly string[];
  valor: string;
  alCambiar: (mes: string) => void;
  /** Id del texto que nombra el campo. */
  etiquetadoPor: string;
}

/**
 * Selector del mes de la plantilla. Reemplaza el `select` nativo, cuya lista abierta dibuja el
 * navegador sin el sistema de diseño; usa la misma lista que `BuscadorEmpresa`. Patrón
 * «select-only combobox» de WAI-ARIA: Enter, espacio o flechas abren; flechas, Inicio y Fin se
 * mueven; Enter elige; Escape cierra.
 */
export function SelectorMes({ meses, valor, alCambiar, etiquetadoPor }: Props) {
  const idLista = useId();
  const [abierto, setAbierto] = useState(false);
  const [activo, setActivo] = useState(() => Math.max(meses.indexOf(valor), 0));
  const lista = useRef<HTMLUListElement>(null);

  useEffect(() => {
    if (!abierto) return;
    lista.current?.children[activo]?.scrollIntoView({ block: "nearest" });
  }, [activo, abierto]);

  const abrir = () => {
    setActivo(Math.max(meses.indexOf(valor), 0));
    setAbierto(true);
  };

  const elegir = (i: number) => {
    const mes = meses[i];
    if (mes) alCambiar(mes);
    setAbierto(false);
  };

  const teclado = (event: KeyboardEvent<HTMLDivElement>) => {
    const ultimo = meses.length - 1;
    if (!abierto) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(event.key)) {
        event.preventDefault();
        abrir();
      }
      return;
    }
    const mover: Record<string, number> = {
      ArrowDown: Math.min(activo + 1, ultimo),
      ArrowUp: Math.max(activo - 1, 0),
      Home: 0,
      End: ultimo,
      PageDown: Math.min(activo + 10, ultimo),
      PageUp: Math.max(activo - 10, 0),
    };
    if (event.key in mover) {
      event.preventDefault();
      setActivo(mover[event.key]);
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      elegir(activo);
    } else if (event.key === "Escape") {
      event.preventDefault();
      setAbierto(false);
    } else if (event.key === "Tab") {
      elegir(activo);
    }
  };

  return (
    <div className={`${estilos.buscador} ${estilos.selectorMes}`}>
      <div
        className={`${controls.input} ${estilos.campoSelector}`}
        role="combobox"
        tabIndex={0}
        aria-labelledby={etiquetadoPor}
        aria-haspopup="listbox"
        aria-expanded={abierto}
        aria-controls={idLista}
        aria-activedescendant={abierto ? `${idLista}-${activo}` : undefined}
        onClick={() => (abierto ? setAbierto(false) : abrir())}
        onBlur={() => setAbierto(false)}
        onKeyDown={teclado}
      >
        <span>{capitalizar(nombreMes(valor))}</span>
        <svg className={estilos.chevron} viewBox="0 0 24 24" aria-hidden="true">
          <path
            d="M6 9l6 6 6-6"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
      {abierto ? (
        <ul
          ref={lista}
          className={`${estilos.sugerencias} ${estilos.listaMeses}`}
          id={idLista}
          role="listbox"
        >
          {meses.map((m, i) => (
            <li
              key={m}
              id={`${idLista}-${i}`}
              role="option"
              aria-selected={m === valor}
              className={i === activo ? estilos.sugerenciaActiva : undefined}
              // mousedown: elige antes de que el blur del campo cierre la lista.
              onMouseDown={(event) => {
                event.preventDefault();
                elegir(i);
              }}
              onMouseEnter={() => setActivo(i)}
            >
              {capitalizar(nombreMes(m))}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
