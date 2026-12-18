import { Navigate, Route, Routes } from "react-router-dom";
import { FocoAlNavegar } from "./componentes/FocoAlNavegar";
import { CallbackPage } from "./paginas/CallbackPage";
import { ConsentimientoPage } from "./paginas/ConsentimientoPage";
import { IngresarPage } from "./paginas/IngresarPage";
import { NuevaPage } from "./paginas/NuevaPage";
import { InicioPage } from "./paginas/InicioPage";
import { MetodologiaPage } from "./paginas/MetodologiaPage";
import { PanelPage } from "./paginas/PanelPage";
import { PoliticaDatosPage } from "./paginas/PoliticaDatosPage";
import { RegistroPage } from "./paginas/RegistroPage";
import { ResultadoPage } from "./paginas/ResultadoPage";
import { RUTAS } from "./lib/rutas";
import { AgpeRoute } from "./sesion/AgpeRoute";
import { SesionAgpeProvider } from "./sesion/SesionAgpe";

/**
 * Entrada de la herramienta, montada en /liquidacionagpe/* con lazy() desde src/router.tsx.
 * Quien visita el resto del sitio no descarga este código ni crea el cliente de Supabase.
 */
export default function LiquidacionAgpe() {
  return (
    <SesionAgpeProvider>
      <FocoAlNavegar />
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
    </SesionAgpeProvider>
  );
}
