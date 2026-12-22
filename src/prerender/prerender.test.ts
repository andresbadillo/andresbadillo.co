import { describe, expect, it } from "vitest";
import { splitTagRow } from "@/data/postMapper";
import type { Post } from "@/data/posts";
import { linkedInPostUrl, serializeJsonLd } from "@/lib/structuredData";
import { buildPages, type SiteContent } from "./pages";
import { buildLlmsTxt, buildSitemap } from "./textFiles";

const post: Post = {
  slug: "github",
  title: "Contribuciones en GitHub",
  excerpt: "Resumen.",
  date: "2026-06-27",
  tags: [],
  coverImage: "",
  linkedinEmbed: {
    compact: { src: "https://www.linkedin.com/embed/feed/update/urn:li:share:123?collapsed=1" },
    full: { src: "https://www.linkedin.com/embed/feed/update/urn:li:share:123" },
  },
};
const content: SiteContent = {
  es: { posts: [post, { ...post, slug: "../fuera" }], projects: [] },
  en: { posts: [post], projects: [] },
};

describe("buildPages", () => {
  const pages = buildPages(content);
  const files = pages.map((page) => page.file);

  it("writes each page in both languages, and the AGPE tool only in Spanish", () => {
    expect(files).toContain("index.html");
    expect(files).toContain("en/index.html");
    expect(files).toContain("blog/github/index.html");
    expect(files).toContain("en/blog/github/index.html");
    expect(files).toContain("liquidacionagpe/index.html");
    expect(files).not.toContain("en/liquidacionagpe/index.html");
  });

  it("never writes outside dist", () => {
    expect(files.some((file) => file.includes(".."))).toBe(false);
  });

  it("still builds the fixed pages without database content", () => {
    expect(buildPages({ es: {}, en: {} }).map((page) => page.file)).toContain("about/index.html");
  });

  it("lists every page but the 404 in the sitemap, with its translations", () => {
    const xml = buildSitemap(pages);
    expect(xml.match(/<url>/g)).toHaveLength(pages.length - 1);
    expect(xml).not.toContain("404");
    expect(xml).toContain("<loc>https://andresbadillo.co/en/blog/github</loc>");
    expect(xml).toContain('hreflang="x-default" href="https://andresbadillo.co/blog/github"');
  });
});

describe("text for crawlers", () => {
  it("lists the articles in llms.txt", () => {
    expect(buildLlmsTxt(content)).toContain(
      "[Contribuciones en GitHub](https://andresbadillo.co/blog/github): Resumen. (2026-06-27)",
    );
  });

  it("does not let database text close the JSON-LD script", () => {
    expect(serializeJsonLd([{ "@type": "Thing", name: "</script>" }])).not.toContain("</script>");
  });

  it("links the public LinkedIn post", () => {
    expect(linkedInPostUrl(post)).toBe("https://www.linkedin.com/feed/update/urn:li:share:123/");
  });
});

describe("splitTagRow", () => {
  it("splits a comma-separated row into one tag per topic", () => {
    expect(splitTagRow({ slug: "creg, energía", es: "CREG, Energía", en: "CREG, Energy" })).toEqual([
      { slug: "creg", es: "CREG", en: "CREG" },
      { slug: "energía", es: "Energía", en: "Energy" },
    ]);
  });
});
