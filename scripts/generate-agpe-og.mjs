/**
 * Genera public/liquidacionagpe/og-image.png (1200×630): la imagen que muestran WhatsApp, LinkedIn
 * y X al compartir Liquidación AGPE. Se versiona; no se ejecuta en el build.
 *
 * Uso: npm run images (o solo esta: node scripts/generate-agpe-og.mjs)
 */
import path from "node:path";
import sharp from "sharp";

const root = path.resolve(import.meta.dirname, "..");
const archivo = path.join(root, "public/liquidacionagpe/og-image.png");
/* Inter estática en TTF, la misma del PDF: Pango no lee .woff2. */
const fuente = (peso) => path.join(root, `agpe/src/agpe_api/fuentes/Inter-${peso}.ttf`);

/* Colores de src/styles/theme.scss (tema oscuro). */
const BG = "#1a1a1a";
const FG = "#e2e4e8";
const MUTED = "#9ea5af";
const ACCENT = "#f2a36b";

const texto = (contenido, { color, tamano, peso = "Regular", ancho = 660 }) =>
  sharp({
    text: {
      text: `<span foreground="${color}" size="${tamano}pt">${contenido}</span>`,
      font: peso === "SemiBold" ? "Inter SemiBold" : "Inter",
      fontfile: fuente(peso),
      width: ancho,
      rgba: true,
      dpi: 72,
    },
  })
    .png()
    .toBuffer();

/* El sol con rayo de public/liquidacionagpe/logo.svg, sin el fondo. */
const icono = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="330" height="330" viewBox="11 11 98 98">
  <path stroke="${ACCENT}" stroke-width="7" stroke-linecap="round" d="M60 15v8M60 97v8M15 60h8M97 60h8M28.2 28.2l5.6 5.6M86.2 86.2l5.6 5.6M28.2 91.8l5.6-5.6M86.2 33.8l5.6-5.6"/>
  <circle cx="60" cy="60" r="28" fill="${ACCENT}"/>
  <path fill="${BG}" d="M64 40 47 64h11l-3 17 18-25H61z"/></svg>`);

const izquierda = 490;
await sharp({ create: { width: 1200, height: 630, channels: 4, background: BG } })
  .composite([
    { input: icono, left: 90, top: 150 },
    {
      input: await texto("Liquidación AGPE", { color: ACCENT, tamano: 34, peso: "SemiBold" }),
      left: izquierda,
      top: 125,
    },
    {
      input: await texto("Calcula la liquidación\nde tus excedentes\nde energía", {
        color: FG,
        tamano: 56,
        peso: "SemiBold",
      }),
      left: izquierda,
      top: 195,
    },
    {
      input: await texto("Gratis, según la Res. CREG 174 de 2021", { color: MUTED, tamano: 27 }),
      left: izquierda,
      top: 425,
    },
    {
      input: await texto("andresbadillo.co/liquidacionagpe", { color: ACCENT, tamano: 25 }),
      left: izquierda,
      top: 485,
    },
  ])
  .png({ compressionLevel: 9, palette: true, quality: 90 })
  .toFile(archivo);
console.log("Imagen generada: public/liquidacionagpe/og-image.png");
