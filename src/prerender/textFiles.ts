import { aboutEducation, aboutIntro, aboutStages } from "@/data/about";
import { siteUrl, socialLinks } from "@/data/site";
import { ui } from "@/data/ui";
import compartir from "@/features/liquidacionagpe/lib/compartir.json";
import { isSpanishOnly } from "@/i18n/locale";
import { pageUrl } from "@/lib/structuredData";
import type { PageEntry, SiteContent } from "./pages";

const escapeXml = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

export function buildSitemap(pages: PageEntry[]): string {
  const urls = pages
    .filter((page) => page.listed)
    .map(({ locale, path, lastmod }) => {
      const alternates = isSpanishOnly(path)
        ? []
        : ([["es", "es"], ["en", "en"], ["x-default", "es"]] as const).map(
            ([tag, target]) =>
              `    <xhtml:link rel="alternate" hreflang="${tag}" href="${escapeXml(encodeURI(pageUrl(target, path)))}" />`,
          );
      return [
        "  <url>",
        `    <loc>${escapeXml(encodeURI(pageUrl(locale, path)))}</loc>`,
        ...(lastmod ? [`    <lastmod>${lastmod}</lastmod>`] : []),
        ...alternates,
        "  </url>",
      ].join("\n");
    });
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urls.join("\n")}
</urlset>
`;
}

/** Resumen del sitio para asistentes de IA (https://llmstxt.org). Mismos textos que las páginas. */
export function buildLlmsTxt(content: SiteContent): string {
  const { posts = [], projects = [] } = content.es;
  const link = (name: string, path: string, note: string) => `- [${name}](${pageUrl("es", path)}): ${note}`;
  const { inicio, metodologia } = compartir.paginas;
  const section = (title: string, lines: string[]) => (lines.length > 0 ? ["", `## ${title}`, "", ...lines] : []);

  return [
    "# Andrés Badillo",
    "",
    `> ${ui.es.seoHomeDescription}`,
    "",
    ...aboutIntro.es.flatMap((paragraph) => [paragraph, ""]),
    "- Ubicación: Bucaramanga, Colombia",
    "- Correo: r.andres.badillo@gmail.com",
    `- Formación: ${aboutEducation.map((item) => `${item.title.es} (${item.place}, ${item.period.es})`).join("; ")}`,
    `- Herramientas: ${aboutStages.flatMap((stage) => stage.key).join(", ")}`,
    `- Idiomas del sitio: español en ${siteUrl}/ e inglés en ${siteUrl}/en`,
    ...section("Páginas", [
      link("Sobre mí", "/about", ui.es.seoAboutDescription),
      link("Portafolio", "/portfolio", ui.es.seoPortfolioDescription),
      link("Blog", "/blog", ui.es.seoBlogDescription),
      link("Contacto", "/contact", ui.es.seoContactDescription),
    ]),
    ...section("Liquidación AGPE (herramienta gratuita)", [
      link("Liquidación AGPE", inicio.ruta, inicio.descripcion),
      link("Metodología", metodologia.ruta, metodologia.descripcion),
    ]),
    ...section("Proyectos", projects.map((item) => link(item.title, `/portfolio/${item.slug}`, item.excerpt))),
    ...section("Artículos", posts.map((item) => link(item.title, `/blog/${item.slug}`, `${item.excerpt} (${item.date})`))),
    ...section("Perfiles", socialLinks.map((item) => `- [${item.label}](${item.href})`)),
    "",
  ].join("\n");
}
