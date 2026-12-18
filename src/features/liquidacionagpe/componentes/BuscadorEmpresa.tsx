import controls from "@/styles/formControls.module.scss";
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { filtrarEmpresas, type Agente } from "../lib/frontera";
import estilos from "../estilos/Agpe.module.scss";

interface Props {
  id: string;
  opciones: readonly Agente[] | null;
  valor: string;
  alCambiar: (texto: string) => void;
  invalido: boolean;
  describidoPor: string;
}

/**
 * Campo con búsqueda para «¿Quién factura tu energía?». Reemplaza el `datalist` nativo, que cada
 * navegador dibuja a su manera y no respeta el sistema de diseño. Patrón combobox de WAI-ARIA:
 * flechas para moverse, Enter para elegir, Escape para cerrar.
 */
export function BuscadorEmpresa({
  id,
  opciones,
  valor,
  alCambiar,
  invalido,
  describidoPor,
}: Props) {
  const idLista = useId();
  const [abierto, setAbierto] = useState(false);
  const [activo, setActivo] = useState(0);
  const resultados = useMemo(() => filtrarEmpresas(valor, opciones ?? []), [valor, opciones]);
  const mostrar = abierto && opciones !== null;
  const lista = useRef<HTMLUListElement>(null);

  // Con las flechas, la opción activa siempre queda a la vista dentro de la lista.
  useEffect(() => {
    if (!mostrar) return;
    lista.current?.children[activo]?.scrollIntoView({ block: "nearest" });
  }, [activo, mostrar]);

  const elegir = (empresa: Agente) => {
    alCambiar(empresa.nombre);
    setAbierto(false);
  };

  const teclado = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!abierto) {
        setAbierto(true);
        return;
      }
      const paso = event.key === "ArrowDown" ? 1 : -1;
      setActivo((a) => Math.min(Math.max(a + paso, 0), Math.max(resultados.length - 1, 0)));
    } else if (event.key === "Enter" && mostrar && resultados[activo]) {
      event.preventDefault();
      elegir(resultados[activo]);
    } else if (event.key === "Escape" && abierto) {
      event.preventDefault();
      setAbierto(false);
    }
  };

  return (
    <div className={estilos.buscador}>
      <input
        id={id}
        className={controls.input}
        type="text"
        role="combobox"
        autoComplete="off"
        placeholder={opciones ? "Escribe para buscar, por ejemplo Celsia" : "Cargando empresas…"}
        value={valor}
        disabled={!opciones}
        aria-autocomplete="list"
        aria-expanded={mostrar}
        aria-controls={idLista}
        aria-activedescendant={mostrar && resultados[activo] ? `${idLista}-${activo}` : undefined}
        aria-invalid={invalido}
        aria-describedby={describidoPor}
        onChange={(event) => {
          alCambiar(event.target.value);
          setActivo(0);
          setAbierto(true);
        }}
        onFocus={() => setAbierto(true)}
        onClick={() => setAbierto(true)}
        onBlur={() => setAbierto(false)}
        onKeyDown={teclado}
      />
      {mostrar ? (
        <ul ref={lista} className={estilos.sugerencias} id={idLista} role="listbox">
          {resultados.length === 0 ? (
            <li className={estilos.sinResultados} role="presentation">
              No encontramos esa empresa. Revisa el nombre en tu factura.
            </li>
          ) : (
            resultados.map((empresa, i) => (
              <li
                key={empresa.codigo}
                id={`${idLista}-${i}`}
                role="option"
                aria-selected={i === activo}
                className={i === activo ? estilos.sugerenciaActiva : undefined}
                // mousedown: elige antes de que el blur del campo cierre la lista.
                onMouseDown={(event) => {
                  event.preventDefault();
                  elegir(empresa);
                }}
                onMouseEnter={() => setActivo(i)}
              >
                {empresa.nombre}
              </li>
            ))
          )}
        </ul>
      ) : null}
      {/* Cuántas empresas coinciden, para quien usa lector de pantalla (WCAG 4.1.3). */}
      <p className={controls.srOnly} aria-live="polite">
        {mostrar && valor.trim() ? resumenResultados(resultados.length) : ""}
      </p>
    </div>
  );
}

export function resumenResultados(cantidad: number): string {
  if (cantidad === 0) return "Sin resultados";
  return cantidad === 1 ? "1 empresa" : `${cantidad} empresas`;
}
