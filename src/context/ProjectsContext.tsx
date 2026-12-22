import { rowToProject } from "@/data/projectMapper";
import type { Project } from "@/data/projectModel";
import { useLocalizedRows } from "@/context/useLocalizedRows";
import type { Locale } from "@/i18n/locale";
import { supabase } from "@/lib/supabaseClient";
import type { ProjectRow } from "@/types/database";
import { createContext, useCallback, useContext, useMemo, type ReactNode } from "react";

const PROJECT_COLUMNS =
  "id, slug, date, display_order, featured, anonymized, hero, tags, screens, copy";

interface ProjectsContextValue {
  projects: Project[];
  loading: boolean;
  error: Error | null;
  getProjectBySlug: (slug: string) => Project | undefined;
  refetch: () => void;
}

const ProjectsContext = createContext<ProjectsContextValue | null>(null);

async function fetchProjectRows(): Promise<ProjectRow[]> {
  const { data, error } = await supabase
    .from("projects")
    .select(PROJECT_COLUMNS)
    .order("display_order", { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []) as ProjectRow[];
}

const rowsToProjects = (rows: ProjectRow[], locale: Locale): Project[] =>
  rows.flatMap((row) => rowToProject(row, locale) ?? []);

interface ProjectsProviderProps {
  /** Datos del HTML pregenerado: se muestran ya y se actualizan en segundo plano. */
  initialProjects?: Project[];
  children: ReactNode;
}

export function ProjectsProvider({ initialProjects, children }: ProjectsProviderProps) {
  const { items: projects, loading, error, refetch } = useLocalizedRows(fetchProjectRows, rowsToProjects, initialProjects);

  const getProjectBySlug = useCallback(
    (slug: string) => projects.find((project) => project.slug === slug),
    [projects],
  );

  const value = useMemo<ProjectsContextValue>(
    () => ({ projects, loading, error, getProjectBySlug, refetch }),
    [projects, loading, error, getProjectBySlug, refetch],
  );

  return <ProjectsContext.Provider value={value}>{children}</ProjectsContext.Provider>;
}

export function useProjects(): ProjectsContextValue {
  const context = useContext(ProjectsContext);
  if (!context) {
    throw new Error("useProjects debe usarse dentro de ProjectsProvider");
  }
  return context;
}
