/**
 * Tras `vite build`, escribe el HTML completo de cada página pública en dist, en español y en inglés,
 * más sitemap.xml, llms.txt y 404.html. Los rastreadores de IA y las vistas previas de LinkedIn,
 * WhatsApp y X no ejecutan JavaScript: sin esto solo veían una página vacía.
 *
 * Los posts y proyectos se leen de Supabase con la clave pública (la misma que usa el navegador). Lo
 * publicado después del build se ve igual (dist/app.html lo carga con JavaScript), pero no entra en
 * el HTML ni en el sitemap hasta el siguiente despliegue.
 */
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { build, loadEnv } from "vite";

const root = path.resolve(import.meta.dirname, "..");
const dist = path.join(root, "dist");
const serverDir = path.join(root, "dist-ssr");
const env = { ...loadEnv("production", root, "VITE_"), ...process.env };

async function readRows(table) {
  const url = env.VITE_SUPABASE_URL;
  const key = env.VITE_SUPABASE_PUBLISHABLE_KEY;
  try {
    const response = await fetch(`${url}/rest/v1/${table}?select=*&order=display_order.asc`, {
      headers: { apikey: key },
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const rows = await response.json();
    if (!Array.isArray(rows)) throw new Error("respuesta inesperada");
    return rows;
  } catch (error) {
    const message = `[prerender] Sin filas de ${table} (${error instanceof Error ? error.message : error}).`;
    /* En Vercel es mejor que falle: queda en línea la versión anterior, no un sitio sin contenido. */
    if (process.env.VERCEL) throw new Error(message);
    console.warn(message);
    return null;
  }
}

await build({
  root,
  logLevel: "warn",
  build: { ssr: "src/prerender/entry.tsx", outDir: serverDir, emptyOutDir: true, copyPublicDir: false },
  ssr: { noExternal: ["react-helmet-async"] },
});

try {
  const site = await import(pathToFileURL(path.join(serverDir, "entry.js")).href);
  const [posts, projects] = await Promise.all([readRows("posts"), readRows("projects")]);
  const content = site.readContent(posts, projects);
  const pages = site.buildPages(content);

  const template = await readFile(path.join(dist, "index.html"), "utf8");
  /* El index.html sin contenido atiende las rutas que no se pregeneran (ver vercel.ts). */
  await writeFile(path.join(dist, "app.html"), template);
  for (const page of pages) {
    const file = path.join(dist, page.file);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, await site.renderPage(template, page, content));
  }
  await writeFile(path.join(dist, "sitemap.xml"), site.buildSitemap(pages));
  await writeFile(path.join(dist, "llms.txt"), site.buildLlmsTxt(content));
  console.log(`[prerender] ${pages.length} páginas, sitemap.xml y llms.txt → dist`);
} finally {
  await rm(serverDir, { recursive: true, force: true });
}
/* Los clientes de Supabase que importa la app dejan temporizadores abiertos. */
process.exit(0);
