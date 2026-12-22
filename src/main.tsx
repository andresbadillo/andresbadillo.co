import React, { type ReactNode } from "react";
import ReactDOM from "react-dom/client";
import { Analytics } from "@vercel/analytics/react";
import { SpeedInsights } from "@vercel/speed-insights/react";
import { HelmetProvider } from "react-helmet-async";
import { BrowserRouter } from "react-router-dom";
import { AuthProvider } from "@/context/AuthContext";
import { EN_BASE, localeFromPath, type Locale } from "@/i18n/locale";
import { readInitialData } from "@/lib/initialData";
import { preloadRoute } from "@/router";
import { App } from "./App";
import "./styles/globals.scss";

const container = document.getElementById("root")!;
const initialLocale = localeFromPath(window.location.pathname);
const initialData = readInitialData();

/* key: con otro basename, el router se monta de nuevo y lee la URL que dejó switchLocale. */
function Router({ locale, children }: { locale: Locale; children: ReactNode }) {
  return <BrowserRouter key={locale} basename={locale === "en" ? EN_BASE : undefined}>{children}</BrowserRouter>;
}

/*
 * createRoot y no hydrateRoot: el HTML pregenerado no conoce el tema ni las preferencias de quien
 * visita, y al hidratar esas diferencias no se corrigen. El primer render pinta el mismo contenido
 * (initialData) y sustituye al HTML de una vez.
 */
function start() {
  ReactDOM.createRoot(container).render(
    <React.StrictMode>
      <HelmetProvider>
        <AuthProvider>
          <App initialLocale={initialLocale} initialData={initialData} Router={Router} />
          <Analytics />
          <SpeedInsights />
        </AuthProvider>
      </HelmetProvider>
    </React.StrictMode>,
  );
}

if (container.hasChildNodes()) {
  /* Si el chunk no llega, se arranca igual: Suspense lo vuelve a pedir. */
  void preloadRoute(window.location.pathname).catch(() => undefined).then(start);
} else {
  start();
}
