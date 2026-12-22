import { siteUrl } from "@/data/site";
import { breadcrumbNode, personRef, websiteRef, type JsonLdNode } from "@/lib/structuredData";
import compartir from "./compartir.json";
import { PREGUNTAS } from "./preguntas";
import { RUTAS } from "./rutas";

const APP_ID = `${siteUrl}${RUTAS.inicio}#app`;

export function datosInicio(): JsonLdNode[] {
  const { descripcion } = compartir.paginas.inicio;
  return [
    {
      "@type": "WebApplication",
      "@id": APP_ID,
      name: "Liquidación AGPE",
      url: `${siteUrl}${RUTAS.inicio}`,
      description: descripcion,
      image: `${siteUrl}${compartir.imagen}`,
      applicationCategory: "UtilitiesApplication",
      operatingSystem: "Web",
      inLanguage: "es-CO",
      isAccessibleForFree: true,
      offers: { "@type": "Offer", price: 0, priceCurrency: "COP" },
      areaServed: { "@type": "Country", name: "Colombia" },
      author: personRef,
      isPartOf: websiteRef,
    },
    {
      "@type": "FAQPage",
      url: `${siteUrl}${RUTAS.inicio}`,
      inLanguage: "es-CO",
      mainEntity: PREGUNTAS.map(({ pregunta, respuesta }) => ({
        "@type": "Question",
        name: pregunta,
        acceptedAnswer: { "@type": "Answer", text: respuesta },
      })),
    },
  ];
}

export function datosMetodologia(): JsonLdNode[] {
  const { ruta, descripcion } = compartir.paginas.metodologia;
  return [
    {
      "@type": "TechArticle",
      headline: "Cómo se calcula la liquidación de excedentes AGPE",
      description: descripcion,
      url: `${siteUrl}${ruta}`,
      mainEntityOfPage: `${siteUrl}${ruta}`,
      image: `${siteUrl}${compartir.imagen}`,
      inLanguage: "es-CO",
      author: personRef,
      publisher: personRef,
      about: { "@id": APP_ID },
    },
    breadcrumbNode("es", [
      { name: "Liquidación AGPE", path: RUTAS.inicio },
      { name: "Metodología", path: ruta },
    ]),
  ];
}
