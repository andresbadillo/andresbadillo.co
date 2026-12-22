export const siteBrandShort = "AB";

/** Dominio canónico (sin www): canonical, og:url, sitemap y robots.txt apuntan aquí. */
export const siteUrl = "https://andresbadillo.co";
export const siteName = "Andres Badillo";
/** Imagen de previsualización (1200×630), generada con `npm run images`. */
export const siteOgImage = `${siteUrl}/og-image.png`;

export const navItems = [
  { to: "/" },
  { to: "/about" },
  { to: "/portfolio" },
  { to: "/blog" },
  { to: "/contact" },
] as const;

/** Herramienta del sitio: botón aparte en el header, no un enlace más del menú. */
export const toolPath = "/liquidacionagpe";

/** Proyectos del portafolio que se pueden usar en este mismo sitio: slug → ruta. */
export const projectAppPaths: Record<string, string | undefined> = {
  "liquidacion-agpe-web": toolPath,
};

export const socialLinks = [
  { label: "GitHub", href: "https://github.com/andresbadillo" },
  { label: "LinkedIn", href: "https://www.linkedin.com/in/raul-andres-badillo-jaimes/" },
  { label: "Instagram", href: "https://www.instagram.com/andresbadillo.co" },
  { label: "TikTok", href: "https://www.tiktok.com/@andresbadillo.co" },
];
