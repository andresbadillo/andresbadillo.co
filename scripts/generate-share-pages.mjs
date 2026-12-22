/**
 * Escribe, tras `vite build`, un HTML propio para las páginas públicas de Liquidación AGPE.
 * WhatsApp, LinkedIn y X no ejecutan JavaScript: con el index.html común mostraban el título y la
 * imagen del portafolio. Es el mismo index.html con otros metadatos; Vercel sirve estos archivos
 * antes de aplicar la reescritura de la SPA. Los textos son los que usa Seo (compartir.json).
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
/* Mismo valor que siteUrl en src/data/site.ts. */
const SITE_URL = "https://andresbadillo.co";

const escapar = (texto) =>
  texto.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Cambia una sola aparición; si index.html cambió y ya no está, el build falla en vez de callar. */
function cambiar(html, patron, nuevo) {
  const veces = html.match(new RegExp(patron.source, "g"))?.length ?? 0;
  if (veces !== 1) throw new Error(`[compartir] ${patron} aparece ${veces} veces en index.html.`);
  return html.replace(patron, () => nuevo);
}

function paginaParaCompartir(html, pagina, compartir) {
  const url = `${SITE_URL}${pagina.ruta}`;
  const metas = [
    ["name", "description", pagina.descripcion],
    ["property", "og:title", pagina.titulo],
    ["property", "og:description", pagina.descripcion],
    ["property", "og:image", `${SITE_URL}${compartir.imagen}`],
    ["name", "twitter:title", pagina.titulo],
    ["name", "twitter:description", pagina.descripcion],
    ["name", "twitter:image", `${SITE_URL}${compartir.imagen}`],
  ];
  let salida = cambiar(html, /<title>[^<]*<\/title>/, `<title>${escapar(pagina.titulo)}</title>`);
  for (const [atributo, nombre, contenido] of metas) {
    salida = cambiar(
      salida,
      new RegExp(`<meta\\s+${atributo}="${nombre}"[^>]*>`),
      `<meta ${atributo}="${nombre}" content="${escapar(contenido)}" data-rh="true" />`,
    );
  }
  salida = cambiar(
    salida,
    /<meta\s+property="og:image:alt"[^>]*>/,
    `<meta property="og:image:alt" content="${escapar(compartir.imagenAlt)}" />`,
  );
  return cambiar(
    salida,
    /<\/head>/,
    `  <link rel="canonical" href="${url}" data-rh="true" />\n    <meta property="og:url" content="${url}" data-rh="true" />\n  </head>`,
  );
}

const compartir = JSON.parse(
  await readFile(path.join(root, "src/features/liquidacionagpe/lib/compartir.json"), "utf8"),
);
const html = await readFile(path.join(root, "dist/index.html"), "utf8");
for (const pagina of Object.values(compartir.paginas)) {
  const carpeta = path.join(root, "dist", pagina.ruta);
  await mkdir(carpeta, { recursive: true });
  await writeFile(path.join(carpeta, "index.html"), paginaParaCompartir(html, pagina, compartir));
  console.log(`[compartir] dist${pagina.ruta}/index.html`);
}
