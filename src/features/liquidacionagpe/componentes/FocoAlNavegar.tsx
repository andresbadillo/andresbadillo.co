import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";

/** Cuánto esperar a que la página nueva pinte su título (las privadas esperan la sesión). */
const ESPERA_MS = 3000;
const PASO_MS = 100;

/**
 * Al pasar de una página de la herramienta a otra, lleva el foco al `<h1>` de la nueva. Sin esto,
 * quien usa lector de pantalla o teclado se queda en el botón o enlace que ya no existe (por
 * ejemplo, tras «Liquidar») y no se entera de que cambió la página. En la primera carga no hace
 * nada: ahí el navegador ya empieza desde arriba. Los saltos a un ancla (#tope) tampoco cambian
 * la ruta, así que no se tocan.
 */
export function FocoAlNavegar() {
  const { pathname } = useLocation();
  const primera = useRef(true);

  useEffect(() => {
    if (primera.current) {
      primera.current = false;
      return;
    }
    let espera = 0;
    let enfocado: HTMLElement | null = null;
    // Sigue mirando un rato: si la página cambia su estado de carga por el contenido (otro
    // `<h1>`), el foco se pierde con el título viejo y pasa al nuevo. Solo se mueve si el foco
    // no está en nada (el control que se pulsó desapareció): si la persona ya está usando un
    // campo o una lista de la página nueva, no se le quita (8.3: cerraba el selector de mes).
    const intento = window.setInterval(() => {
      espera += PASO_MS;
      const titulo = document.querySelector<HTMLElement>("main h1");
      const libre = document.activeElement === null || document.activeElement === document.body;
      if (titulo && titulo !== enfocado && libre) {
        if (!titulo.hasAttribute("tabindex")) titulo.setAttribute("tabindex", "-1");
        titulo.focus({ preventScroll: true });
        enfocado = titulo;
      }
      if (espera >= ESPERA_MS) window.clearInterval(intento);
    }, PASO_MS);
    return () => window.clearInterval(intento);
  }, [pathname]);

  return null;
}
