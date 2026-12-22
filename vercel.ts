import { routes, type VercelConfig } from "@vercel/config/v1";

const supabaseUrl = process.env.VITE_SUPABASE_URL;
const supabasePublishableKey = process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
if (!supabaseUrl || !supabasePublishableKey) {
  throw new Error(
    "VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY are required for deployment.",
  );
}
if (supabasePublishableKey.startsWith("sb_secret_")) {
  throw new Error("A Supabase secret key must never be exposed to the frontend.");
}

const parsedSupabaseUrl = new URL(supabaseUrl);
if (parsedSupabaseUrl.protocol !== "https:") {
  throw new Error("VITE_SUPABASE_URL must use HTTPS for Vercel deployments.");
}

// CAPTCHA de Supabase Auth (Cloudflare Turnstile): su script y su iframe.
const turnstileOrigin = "https://challenges.cloudflare.com";
// Foto de perfil de Google en el panel de Liquidación AGPE (D-032). Solo imágenes, solo este
// dominio; se pide sin referrer y, si no carga, se muestran las iniciales.
const googleFotosOrigin = "https://lh3.googleusercontent.com";

const contentSecurityPolicy = [
  "default-src 'self'",
  "base-uri 'self'",
  `connect-src 'self' ${parsedSupabaseUrl.origin}`,
  "font-src 'self' data:",
  "form-action 'self'",
  "frame-ancestors 'none'",
  `frame-src https://www.linkedin.com ${turnstileOrigin}`,
  `img-src 'self' data: ${googleFotosOrigin}`,
  "manifest-src 'self'",
  "object-src 'none'",
  `script-src 'self' ${turnstileOrigin}`,
  "style-src 'self' 'unsafe-inline'",
  "upgrade-insecure-requests",
].join("; ");

// API de Liquidación AGPE (Python, api/agpe.py). Vercel incluye todo lo alcanzable en el
// build; se excluye lo que no es de la API para no inflar la función.
const agpeExcluidos = [
  "node_modules/**",
  "src/**",
  "public/**",
  "dist/**",
  "docs/**",
  "scripts/**",
  "supabase/**",
  "agpe/tests/**",
  "agpe/README.md",
  "api/*.ts",
].join(",");

const spa = (source: string) => routes.rewrite(source, "/app.html");

const config: VercelConfig = {
  framework: "vite",
  functions: {
    "api/agpe.py": { maxDuration: 60, excludeFiles: `{${agpeExcluidos}}` },
  },
  rewrites: [
    // Antes que la regla de la SPA: todo /api/agpe/* va a la función de Python.
    routes.rewrite("/api/agpe/(.*)", "/api/agpe"),
    // Las páginas públicas son archivos de dist (scripts/prerender.mjs) y Vercel los sirve antes de
    // mirar estas reglas. A app.html solo van las rutas que necesitan JavaScript: el panel, la
    // herramienta, las etiquetas y lo publicado después del último despliegue. El resto recibe
    // dist/404.html con estado 404.
    ...["/admin", "/admin/(.*)", "/liquidacionagpe/(.*)"].map(spa),
    ...["/blog/(.*)", "/portfolio/(.*)", "/en/blog/(.*)", "/en/portfolio/(.*)"].map(spa),
  ],
  redirects: [
    // Solo existen en español.
    routes.redirect("/en/liquidacionagpe", "/liquidacionagpe", { permanent: true }),
    routes.redirect("/en/liquidacionagpe/(.*)", "/liquidacionagpe/$1", { permanent: true }),
  ],
  trailingSlash: false,
  headers: [
    routes.header("/(.*)", [
      { key: "Content-Security-Policy", value: contentSecurityPolicy },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      {
        key: "Permissions-Policy",
        value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
      },
    ]),
  ],
};

export default config;
