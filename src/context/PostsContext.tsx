import { supabase } from "@/lib/supabaseClient";
import type { Post } from "@/data/posts";
import { buildAvailableTags, rowToPost, type TagLink } from "@/data/postMapper";
import { useLocalizedRows } from "@/context/useLocalizedRows";
import type { Locale } from "@/i18n/locale";
import type { PostRow } from "@/types/database";
import { createContext, useCallback, useContext, useMemo, type ReactNode } from "react";

interface PostsContextValue {
  posts: Post[];
  availableTags: TagLink[];
  loading: boolean;
  error: Error | null;
  getPostBySlug: (slug: string) => Post | undefined;
  refetch: () => void;
}

const PostsContext = createContext<PostsContextValue | null>(null);

/**
 * Provider que centraliza el acceso a posts desde Supabase.
 *
 * Flujo:
 * 1) Consulta la tabla `posts`.
 * 2) Mapea filas SQL (`PostRow`) al modelo de UI (`Post`).
 * 3) Expone estado de carga/error y helpers de consumo.
 */
const POST_COLUMNS =
  "id, slug, title_es, title_en, excerpt_es, excerpt_en, published_at, featured, tags, cover_key, linkedin_embed, display_order";

async function fetchPostRows(): Promise<PostRow[]> {
  const { data, error } = await supabase
    .from("posts")
    .select(POST_COLUMNS)
    // Orden estable para controlar el listado desde DB.
    .order("display_order", { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []) as PostRow[];
}

const rowsToPosts = (rows: PostRow[], locale: Locale): Post[] =>
  rows.map((row) => rowToPost(row, locale));

interface PostsProviderProps {
  /** Datos del HTML pregenerado: se muestran ya y se actualizan en segundo plano. */
  initialPosts?: Post[];
  children: ReactNode;
}

export function PostsProvider({ initialPosts, children }: PostsProviderProps) {
  const { items: posts, loading, error, refetch } = useLocalizedRows(fetchPostRows, rowsToPosts, initialPosts);

  const availableTags = useMemo(() => buildAvailableTags(posts), [posts]);

  const getPostBySlug = useCallback(
    (slug: string) => posts.find((p) => p.slug === slug),
    [posts],
  );

  const value = useMemo<PostsContextValue>(
    () => ({
      posts,
      availableTags,
      loading,
      error,
      getPostBySlug,
      refetch,
    }),
    [posts, availableTags, loading, error, getPostBySlug, refetch],
  );

  return <PostsContext.Provider value={value}>{children}</PostsContext.Provider>;
}

/**
 * Hook de consumo del contexto de posts.
 * Obliga el uso dentro de `PostsProvider` para evitar estado nulo.
 */
export function usePosts(): PostsContextValue {
  const ctx = useContext(PostsContext);
  if (!ctx) {
    throw new Error("usePosts debe usarse dentro de PostsProvider");
  }
  return ctx;
}
