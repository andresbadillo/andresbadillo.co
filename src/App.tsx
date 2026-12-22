import { useCallback, useEffect, useState, type ComponentType, type ReactNode } from "react";
import { AppRouter } from "@/router";
import { SiteLayout } from "@/layouts/SiteLayout";
import { CurtainProvider } from "@/components/CurtainTransition/CurtainTransition";
import { ScrollToTop } from "@/components/ScrollToTop/ScrollToTop";
import { PostsProvider } from "@/context/PostsContext";
import { ProjectsProvider } from "@/context/ProjectsContext";
import { LocaleProvider } from "@/i18n/LocaleProvider";
import { localeFromPath, type Locale } from "@/i18n/locale";
import type { InitialData } from "@/lib/initialData";

const THEME_KEY = "andres_badillo_theme";

const getInitialTheme = (): "dark" | "light" => {
  if (typeof window === "undefined") return "dark";
  const stored = localStorage.getItem(THEME_KEY);
  if (stored === "dark" || stored === "light") return stored;
  return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
};

interface AppProps {
  initialLocale: Locale;
  initialData: InitialData;
  /** BrowserRouter en el navegador, StaticRouter al generar el HTML; los dos con el basename del idioma. */
  Router: ComponentType<{ locale: Locale; children: ReactNode }>;
}

export function App({ initialLocale, initialData, Router }: AppProps) {
  const [theme, setTheme] = useState<"dark" | "light">(getInitialTheme);
  const [locale, setLocale] = useState(initialLocale);
  /* Vive aquí, fuera del router: al cambiar de idioma el router se monta de nuevo y el panel sigue abierto. */
  const [preferencesOpen, setPreferencesOpen] = useState(false);

  const switchLocale = useCallback((next: Locale, href: string) => {
    window.history.pushState(null, "", href);
    setLocale(next);
  }, []);

  /* Atrás y adelante también pueden cruzar de un idioma al otro. */
  useEffect(() => {
    const onPopState = () => setLocale(localeFromPath(window.location.pathname));
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    /* Barra del navegador en móvil: mismo color que el hero (public/theme-init.js hace lo mismo al cargar). */
    const themeColor = getComputedStyle(document.documentElement).getPropertyValue("--home-hero-bg").trim();
    if (themeColor) document.querySelector('meta[name="theme-color"]')?.setAttribute("content", themeColor);
    localStorage.setItem(THEME_KEY, theme);
  }, [theme]);

  return (
    <LocaleProvider locale={locale} switchLocale={switchLocale}>
      <PostsProvider initialPosts={initialData.posts}>
        <ProjectsProvider initialProjects={initialData.projects}>
          <Router locale={locale}>
            <ScrollToTop />
            <CurtainProvider>
              <SiteLayout
                theme={theme}
                onThemeChange={setTheme}
                preferencesOpen={preferencesOpen}
                onPreferencesOpenChange={setPreferencesOpen}
              >
                <AppRouter />
              </SiteLayout>
            </CurtainProvider>
          </Router>
        </ProjectsProvider>
      </PostsProvider>
    </LocaleProvider>
  );
}
