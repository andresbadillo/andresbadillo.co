import { siteName, siteOgImage, siteUrl } from "@/data/site";
import { useLocale } from "@/i18n/LocaleProvider";
import { isSpanishOnly } from "@/i18n/locale";
import { pageUrl, personNode, serializeJsonLd, websiteNode, type JsonLdNode } from "@/lib/structuredData";
import { Helmet } from "react-helmet-async";
import { useLocation } from "react-router-dom";

interface SeoProps {
  title: string;
  description: string;
  /** Páginas privadas, de error o vacías: que no las indexen los buscadores. */
  noindex?: boolean;
  type?: "website" | "article" | "profile";
  /** Imagen propia al compartir (ruta desde la raíz del sitio, 1200×630). */
  image?: string;
  imageAlt?: string;
  /** Fecha de publicación (AAAA-MM-DD), en los artículos. */
  publishedAt?: string;
  /** Datos estructurados propios de la página; la persona y el sitio van siempre. */
  jsonLd?: JsonLdNode[];
}

const DEFAULT_IMAGE_ALT = "Andrés Badillo, Product Manager";

/**
 * Metadatos de cada página. En el build se escriben en el HTML de cada ruta (scripts/prerender.mjs),
 * que es lo único que leen LinkedIn, WhatsApp, X y la mayoría de los rastreadores de IA: no ejecutan
 * JavaScript. En el navegador sustituyen a los que ya estaban (llevan data-rh).
 */
export function Seo({
  title,
  description,
  noindex = false,
  type = "website",
  image,
  imageAlt = DEFAULT_IMAGE_ALT,
  publishedAt,
  jsonLd = [],
}: SeoProps) {
  const { pathname } = useLocation();
  const { locale } = useLocale();
  const path = pathname === "/" ? "/" : pathname.replace(/\/+$/, "");
  const url = pageUrl(locale, path);
  const ogImage = image ? `${siteUrl}${image}` : siteOgImage;
  const translated = !noindex && !isSpanishOnly(path);

  return (
    /* defer={false}: se aplica en el mismo render, sin esperar a un requestAnimationFrame
       (que no llega en pestañas en segundo plano ni en capturas rápidas de rastreadores). */
    <Helmet defer={false}>
      <title>{title}</title>
      <meta name="description" content={description} />
      {noindex ? <meta name="robots" content="noindex" /> : <link rel="canonical" href={url} />}
      {translated ? <link rel="alternate" hrefLang="es" href={pageUrl("es", path)} /> : null}
      {translated ? <link rel="alternate" hrefLang="en" href={pageUrl("en", path)} /> : null}
      {translated ? <link rel="alternate" hrefLang="x-default" href={pageUrl("es", path)} /> : null}
      <meta property="og:type" content={type} />
      <meta property="og:locale" content={locale === "es" ? "es_CO" : "en_US"} />
      {translated ? (
        <meta property="og:locale:alternate" content={locale === "es" ? "en_US" : "es_CO"} />
      ) : null}
      <meta property="og:site_name" content={siteName} />
      <meta property="og:title" content={title} />
      <meta property="og:description" content={description} />
      <meta property="og:url" content={url} />
      <meta property="og:image" content={ogImage} />
      <meta property="og:image:alt" content={imageAlt} />
      {publishedAt ? <meta property="article:published_time" content={publishedAt} /> : null}
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={title} />
      <meta name="twitter:description" content={description} />
      <meta name="twitter:image" content={ogImage} />
      {noindex ? null : (
        <script type="application/ld+json">
          {serializeJsonLd([websiteNode(), personNode(locale), ...jsonLd])}
        </script>
      )}
    </Helmet>
  );
}
