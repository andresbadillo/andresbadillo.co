import avatarWebp from "@/assets/avatar/avatar-600.webp";
import { aboutEducation, aboutLanguages, aboutStages } from "@/data/about";
import type { Post } from "@/data/posts";
import type { Project } from "@/data/projectModel";
import { siteName, siteOgImage, siteUrl, socialLinks } from "@/data/site";
import { ui } from "@/data/ui";
import { localizedPath, pickLocalized, type Locale } from "@/i18n/locale";

/**
 * Datos estructurados (schema.org). Todo sale de lo que ya se ve en la página: si un dato no está
 * publicado en el sitio, no va aquí. Los nodos se enlazan por @id para que buscadores y motores de
 * respuesta entiendan que autor, sitio y proyectos son de la misma persona.
 */
export type JsonLdNode = { "@type": string | string[]; [key: string]: unknown };

const PERSON_ID = `${siteUrl}/#person`;
const WEBSITE_ID = `${siteUrl}/#website`;
const person = { "@id": PERSON_ID };
const website = { "@id": WEBSITE_ID };

const languageTag = (locale: Locale) => (locale === "es" ? "es-CO" : "en");

export function pageUrl(locale: Locale, path: string): string {
  return `${siteUrl}${localizedPath(locale, path)}`;
}

export function personNode(locale: Locale): JsonLdNode {
  return {
    "@type": "Person",
    "@id": PERSON_ID,
    name: "Andrés Badillo",
    alternateName: ["Andres Badillo", "Raúl Andrés Badillo Jaimes"],
    url: `${siteUrl}/`,
    image: `${siteUrl}${avatarWebp}`,
    jobTitle: "Product Manager",
    description: ui[locale].seoAboutDescription,
    email: "mailto:r.andres.badillo@gmail.com",
    address: { "@type": "PostalAddress", addressLocality: "Bucaramanga", addressCountry: "CO" },
    knowsAbout: [
      ...(locale === "es"
        ? ["Gestión de producto", "Análisis de datos", "Automatización de procesos", "Mercado eléctrico colombiano", "Regulación CREG"]
        : ["Product management", "Data analysis", "Process automation", "Colombian electricity market", "CREG regulation"]),
      ...aboutStages.flatMap((stage) => stage.key),
    ],
    knowsLanguage: aboutLanguages.map((language) => pickLocalized(locale, language.value.es, language.value.en)),
    /* El MBA está en curso: solo los estudios terminados son alumniOf. */
    alumniOf: [...new Set(aboutEducation.slice(1).map((item) => item.place))].map((name) => ({
      "@type": "CollegeOrUniversity",
      name,
    })),
    sameAs: socialLinks.map((link) => link.href),
  };
}

export function websiteNode(): JsonLdNode {
  return {
    "@type": "WebSite",
    "@id": WEBSITE_ID,
    name: siteName,
    url: `${siteUrl}/`,
    inLanguage: ["es-CO", "en"],
    author: person,
    publisher: person,
  };
}

export function profileNode(locale: Locale, path: string, name: string): JsonLdNode {
  return {
    "@type": "ProfilePage",
    url: pageUrl(locale, path),
    name,
    inLanguage: languageTag(locale),
    isPartOf: website,
    mainEntity: person,
  };
}

export function breadcrumbNode(locale: Locale, items: { name: string; path: string }[]): JsonLdNode {
  return {
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: pageUrl(locale, item.path),
    })),
  };
}

export function listNode(
  locale: Locale,
  path: string,
  name: string,
  items: { name: string; path: string }[],
): JsonLdNode {
  return {
    "@type": "CollectionPage",
    url: pageUrl(locale, path),
    name,
    inLanguage: languageTag(locale),
    isPartOf: website,
    about: person,
    mainEntity: {
      "@type": "ItemList",
      itemListElement: items.map((item, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: item.name,
        url: pageUrl(locale, item.path),
      })),
    },
  };
}

/** Dirección pública de la publicación a partir de la del iframe incrustado. */
export function linkedInPostUrl(post: Post): string | undefined {
  const urn = post.linkedinEmbed?.full.src.match(/urn:li:\w+:\d+/)?.[0];
  return urn ? `https://www.linkedin.com/feed/update/${urn}/` : undefined;
}

export function postNode(locale: Locale, post: Post): JsonLdNode {
  const url = pageUrl(locale, `/blog/${post.slug}`);
  const original = linkedInPostUrl(post);
  return {
    "@type": "BlogPosting",
    "@id": `${url}#article`,
    headline: post.title,
    description: post.excerpt,
    datePublished: post.date,
    inLanguage: languageTag(locale),
    url,
    mainEntityOfPage: url,
    image: siteOgImage,
    author: person,
    publisher: person,
    isPartOf: website,
    ...(post.tags.length > 0 ? { keywords: post.tags.map((tag) => tag.label) } : {}),
    ...(original ? { sameAs: original } : {}),
  };
}

export function projectNode(locale: Locale, project: Project): JsonLdNode {
  const url = pageUrl(locale, `/portfolio/${project.slug}`);
  return {
    "@type": "CreativeWork",
    "@id": `${url}#project`,
    name: project.title,
    headline: project.title,
    description: project.excerpt,
    abstract: project.lead,
    dateCreated: project.date,
    inLanguage: languageTag(locale),
    url,
    mainEntityOfPage: url,
    image: siteOgImage,
    creator: person,
    isPartOf: website,
    keywords: project.tags,
  };
}

/** `<` escapado: el texto viene de la base de datos y no puede cerrar la etiqueta <script>. */
export function serializeJsonLd(nodes: JsonLdNode[]): string {
  return JSON.stringify({ "@context": "https://schema.org", "@graph": nodes }).replace(/</g, "\\u003c");
}

export { person as personRef, website as websiteRef };
