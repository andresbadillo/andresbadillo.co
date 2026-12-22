import type { Post } from "@/data/posts";
import type { Project } from "@/data/projectModel";
import { isSpanishOnly, localizedPath, type Locale } from "@/i18n/locale";

export type SiteContent = Record<Locale, { posts?: Post[]; projects?: Project[] }>;

export interface PageEntry {
  locale: Locale;
  /** Ruta interna, sin /en. */
  path: string;
  /** Archivo dentro de dist. */
  file: string;
  /** Datos que la página muestra: se incrustan en su HTML. */
  needs: ("posts" | "projects")[];
  /** Fecha de publicación (AAAA-MM-DD), para el sitemap. */
  lastmod?: string;
  /** La 404 se genera, pero no va en el sitemap. */
  listed: boolean;
}

type Source = Pick<PageEntry, "path" | "needs" | "lastmod">;

const FIXED: Source[] = [
  { path: "/", needs: ["posts", "projects"] },
  { path: "/about", needs: ["projects"] },
  { path: "/portfolio", needs: ["projects"] },
  { path: "/blog", needs: ["posts"] },
  { path: "/contact", needs: [] },
  { path: "/privacy-policy", needs: [] },
  { path: "/liquidacionagpe", needs: [] },
  { path: "/liquidacionagpe/metodologia", needs: [] },
];

/** Slugs que son una sola carpeta segura; otro no se pregenera y lo atiende la SPA. */
const isSafeSlug = (slug: string) => /^[\p{L}\p{N}][\p{L}\p{N}._-]*$/u.test(slug);

/** Todas las páginas públicas, en los idiomas en que existen. */
export function buildPages(content: SiteContent): PageEntry[] {
  const { posts = [], projects = [] } = content.es;
  const sources: Source[] = [
    ...FIXED,
    ...projects
      .filter((project) => isSafeSlug(project.slug))
      .map((project): Source => ({ path: `/portfolio/${project.slug}`, needs: ["projects"] })),
    ...posts
      .filter((post) => isSafeSlug(post.slug))
      .map((post): Source => ({ path: `/blog/${post.slug}`, needs: ["posts"], lastmod: post.date })),
  ];
  const pages = sources.flatMap((source) =>
    (isSpanishOnly(source.path) ? (["es"] as const) : (["es", "en"] as const)).map((locale): PageEntry => {
      const publicPath = localizedPath(locale, source.path);
      return { ...source, locale, file: `${publicPath === "/" ? "" : `${publicPath.slice(1)}/`}index.html`, listed: true };
    }),
  );
  return [...pages, { locale: "es", path: "/404", file: "404.html", needs: [], listed: false }];
}
