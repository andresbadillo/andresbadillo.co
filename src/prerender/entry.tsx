import { renderToString } from "react-dom/server";
import { HelmetProvider, type HelmetServerState } from "react-helmet-async";
import { StaticRouter } from "react-router-dom";
import type { ReactNode } from "react";
import { App } from "@/App";
import { rowToPost } from "@/data/postMapper";
import { rowToProject } from "@/data/projectMapper";
import { EN_BASE, localizedPath, type Locale } from "@/i18n/locale";
import { INITIAL_DATA_ID, type InitialData } from "@/lib/initialData";
import { preloadRoute } from "@/router";
import type { PostRow, ProjectRow } from "@/types/database";
import { buildPages, type PageEntry, type SiteContent } from "./pages";

export { buildLlmsTxt, buildSitemap } from "./textFiles";

/** null: Supabase no respondió. Sin datos, las páginas que los usan salen con «Cargando…». */
export function readContent(posts: PostRow[] | null, projects: ProjectRow[] | null): SiteContent {
  const read = (locale: Locale) => ({
    posts: posts?.map((row) => rowToPost(row, locale)),
    projects: projects?.flatMap((row) => rowToProject(row, locale) ?? []),
  });
  return { es: read("es"), en: read("en") };
}

export { buildPages };

const escapeJson = (value: unknown) => JSON.stringify(value).replace(/</g, "\\u003c");

/** Escribe la página completa a partir del index.html que compiló Vite. */
export async function renderPage(template: string, page: PageEntry, content: SiteContent): Promise<string> {
  const { locale, path } = page;
  const location = localizedPath(locale, path);
  const data: InitialData = {
    ...(page.needs.includes("posts") ? { posts: content[locale].posts } : {}),
    ...(page.needs.includes("projects") ? { projects: content[locale].projects } : {}),
  };
  const Router = ({ children }: { children: ReactNode }) => (
    <StaticRouter location={location} basename={locale === "en" ? EN_BASE : undefined}>
      {children}
    </StaticRouter>
  );

  await preloadRoute(location);
  const context: { helmet?: HelmetServerState } = {};
  const body = renderToString(
    <HelmetProvider context={context}>
      <App initialLocale={locale} initialData={data} Router={Router} />
    </HelmetProvider>,
  );
  const { helmet } = context;
  if (!helmet) throw new Error(`[prerender] ${location} no tiene metadatos.`);
  const head = [helmet.title, helmet.meta, helmet.link, helmet.script].map(String).join("\n    ");

  const once = (html: string, pattern: string | RegExp, replacement: string) => {
    if (html.split(pattern).length !== 2) {
      throw new Error(`[prerender] ${pattern} debe aparecer una vez en index.html.`);
    }
    return html.replace(pattern, () => replacement);
  };
  let html = template.replace(/\s*<meta\s[^>]*data-rh="true"[^>]*>/g, "");
  html = once(html, /<html lang="es">/, `<html lang="${locale}" data-locale="${locale}">`);
  html = once(html, /<title>[^<]*<\/title>/, head);
  const json = Object.values(data).some(Boolean)
    ? `\n    <script type="application/json" id="${INITIAL_DATA_ID}">${escapeJson(data)}</script>`
    : "";
  return once(html, '<div id="root"></div>', `<div id="root">${body}</div>${json}`);
}
