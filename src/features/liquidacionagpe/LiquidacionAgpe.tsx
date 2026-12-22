import { lazy, Suspense, type ComponentType } from "react";
import { preloadable } from "@/lib/preloadable";
import { Navigate, Route, Routes } from "react-router-dom";
import { FocoAlNavegar } from "./componentes/FocoAlNavegar";
import { InicioPage } from "./paginas/InicioPage";
import { RUTAS } from "./lib/rutas";
import { AgpeRoute } from "./sesion/AgpeRoute";
import { SesionAgpeProvider } from "./sesion/SesionAgpe";
import estilos from "./estilos/Agpe.module.scss";

/** Página en su propio chunk; las páginas son exportaciones con nombre. */
function perezosa<M>(cargar: () => Promise<M>, nombre: keyof M) {
  return lazy(async () => ({ default: (await cargar())[nombre] as ComponentType }));
}

// La landing es la entrada pública e indexable: va en el chunk de la herramienta. El resto,
// cada página en el suyo (8.2), así quien solo mira la landing no descarga el panel, la nueva
// liquidación ni los textos largos de la metodología y la política.
const IngresarPage = perezosa(() => import("./paginas/IngresarPage"), "IngresarPage");
const CallbackPage = perezosa(() => import("./paginas/CallbackPage"), "CallbackPage");
const ConsentimientoPage = perezosa(
  () => import("./paginas/ConsentimientoPage"),
  "ConsentimientoPage",
);
const PoliticaDatosPage = perezosa(
  () => import("./paginas/PoliticaDatosPage"),
  "PoliticaDatosPage",
);
// Pregenerada en el build (scripts/prerender.mjs): tiene que poder cargarse antes de pintar.
const MetodologiaPage = preloadable(async () => ({
  default: (await import("./paginas/MetodologiaPage")).MetodologiaPage,
}));
const RegistroPage = perezosa(() => import("./paginas/RegistroPage"), "RegistroPage");
const PanelPage = perezosa(() => import("./paginas/PanelPage"), "PanelPage");
const NuevaPage = perezosa(() => import("./paginas/NuevaPage"), "NuevaPage");
const ResultadoPage = perezosa(() => import("./paginas/ResultadoPage"), "ResultadoPage");

/** Páginas pregeneradas con chunk propio: se piden antes del primer render. */
export async function precargarPagina(pathname: string): Promise<void> {
  if (pathname.replace(/\/+$/, "") === RUTAS.metodologia) await MetodologiaPage.preload();
}

/**
 * Entrada de la herramienta, montada en /liquidacionagpe/* con lazy() desde src/router.tsx.
 * Quien visita el resto del sitio no descarga este código ni crea el cliente de Supabase.
 */
export default function LiquidacionAgpe() {
  return (
    <SesionAgpeProvider>
      <FocoAlNavegar />
      {/* Mientras llega el chunk de la página: el mismo espacio arriba, sin texto que parpadee. */}
      <Suspense fallback={<section className={`container ${estilos.pagina}`} aria-busy="true" />}>
        <Routes>
          <Route index element={<InicioPage />} />
          <Route path="ingresar" element={<IngresarPage />} />
          <Route path="auth/callback" element={<CallbackPage />} />
          <Route path="consentimiento" element={<ConsentimientoPage />} />
          <Route path="politica-datos" element={<PoliticaDatosPage />} />
          <Route path="metodologia" element={<MetodologiaPage />} />
          <Route element={<AgpeRoute exigeFrontera={false} />}>
            <Route path="registro" element={<RegistroPage />} />
          </Route>
          <Route element={<AgpeRoute />}>
            <Route path="panel" element={<PanelPage />} />
            <Route path="nueva" element={<NuevaPage />} />
            <Route path="resultado/:id" element={<ResultadoPage />} />
          </Route>
          <Route path="*" element={<Navigate to={RUTAS.inicio} replace />} />
        </Routes>
      </Suspense>
    </SesionAgpeProvider>
  );
}
