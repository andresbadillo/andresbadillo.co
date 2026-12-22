import { lazy, Suspense, useEffect, type ReactNode } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { toolPath } from "@/data/site";
import { useLocale } from "@/i18n/LocaleProvider";
import { isSpanishOnly } from "@/i18n/locale";
import { preloadable } from "@/lib/preloadable";
import { HomePage } from "@/pages/Home/HomePage";
import { PortfolioPage } from "@/pages/Portfolio/PortfolioPage";
import { ProjectDetailPage } from "@/pages/Portfolio/ProjectDetailPage";
import { BlogPage } from "@/pages/Blog/BlogPage";
import { BlogPostDetailPage } from "@/pages/Blog/BlogPostDetailPage";
import { BlogTagPage } from "@/pages/Blog/BlogTagPage";
import { AboutPage } from "@/pages/About/AboutPage";
import { ContactPage } from "@/pages/Contact/ContactPage";
import { PrivacyPolicyPage } from "@/pages/Legal/PrivacyPolicyPage";
import { NotFoundPage } from "@/pages/NotFound/NotFoundPage";
import { AdminRoute } from "@/components/AdminRoute/AdminRoute";
import adminStyles from "@/pages/Admin/AdminPage.module.scss";

/* El admin se descarga aparte: quien visita el sitio público no carga su código. */
const AdminLoginPage = lazy(() =>
  import("@/pages/Admin/AdminLoginPage").then((m) => ({ default: m.AdminLoginPage })),
);
const AdminPostsPage = lazy(() =>
  import("@/pages/Admin/AdminPostsPage").then((m) => ({ default: m.AdminPostsPage })),
);
const AdminPostEditorPage = lazy(() =>
  import("@/pages/Admin/AdminPostEditorPage").then((m) => ({ default: m.AdminPostEditorPage })),
);
const AdminProjectsPage = lazy(() =>
  import("@/pages/Admin/AdminProjectsPage").then((m) => ({ default: m.AdminProjectsPage })),
);
const AdminProjectEditorPage = lazy(() =>
  import("@/pages/Admin/AdminProjectEditorPage").then((m) => ({ default: m.AdminProjectEditorPage })),
);
const AdminAgpePage = lazy(() =>
  import("@/pages/Admin/AdminAgpePage").then((m) => ({ default: m.AdminAgpePage })),
);

/* Liquidación AGPE: chunk propio; su cliente de Supabase solo se crea al entrar a la herramienta. */
const loadAgpe = () => import("@/features/liquidacionagpe/LiquidacionAgpe");
const LiquidacionAgpe = preloadable(loadAgpe);

/** Deja listos los chunks de la ruta antes del primer render (ver src/lib/preloadable.tsx). */
export async function preloadRoute(pathname: string): Promise<void> {
  if (pathname !== toolPath && !pathname.startsWith(`${toolPath}/`)) return;
  await Promise.all([LiquidacionAgpe.preload(), loadAgpe().then((m) => m.precargarPagina(pathname))]);
}

/** /en/liquidacionagpe y /en/admin no existen: se va a la dirección sin /en (en Vercel ya redirige). */
function SpanishOnlyRedirect() {
  const { pathname, search, hash } = useLocation();
  useEffect(() => {
    window.location.replace(`${pathname}${search}${hash}`);
  }, [pathname, search, hash]);
  return null;
}

function AdminChunk({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <section className={`container ${adminStyles.page}`} aria-live="polite">
          Cargando consola…
        </section>
      }
    >
      {children}
    </Suspense>
  );
}

export function AppRouter() {
  const { pathname } = useLocation();
  const { locale } = useLocale();
  if (locale === "en" && isSpanishOnly(pathname)) return <SpanishOnlyRedirect />;

  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/portfolio" element={<PortfolioPage />} />
      <Route path="/portfolio/:slug" element={<ProjectDetailPage />} />
      <Route path="/blog" element={<BlogPage />} />
      <Route path="/blog/tag/:tag" element={<BlogTagPage />} />
      <Route path="/blog/:slug" element={<BlogPostDetailPage />} />
      <Route path="/about" element={<AboutPage />} />
      <Route path="/contact" element={<ContactPage />} />
      <Route path="/privacy-policy" element={<PrivacyPolicyPage />} />
      <Route path="/admin/login" element={<AdminChunk><AdminLoginPage /></AdminChunk>} />
      <Route element={<AdminRoute />}>
        <Route path="/admin" element={<Navigate to="/admin/posts" replace />} />
        <Route path="/admin/posts" element={<AdminChunk><AdminPostsPage /></AdminChunk>} />
        <Route path="/admin/posts/new" element={<AdminChunk><AdminPostEditorPage mode="create" /></AdminChunk>} />
        <Route path="/admin/posts/:id/edit" element={<AdminChunk><AdminPostEditorPage mode="edit" /></AdminChunk>} />
        <Route path="/admin/agpe" element={<AdminChunk><AdminAgpePage /></AdminChunk>} />
        <Route path="/admin/projects" element={<AdminChunk><AdminProjectsPage /></AdminChunk>} />
        <Route path="/admin/projects/new" element={<AdminChunk><AdminProjectEditorPage mode="create" /></AdminChunk>} />
        <Route path="/admin/projects/:id/edit" element={<AdminChunk><AdminProjectEditorPage mode="edit" /></AdminChunk>} />
      </Route>
      <Route path="/liquidacionagpe/*" element={<AdminChunk><LiquidacionAgpe /></AdminChunk>} />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
