import clsx from "clsx";
import type { LinkedInFrameSpec } from "@/data/posts";
import styles from "./LinkedInEmbed.module.scss";

const DEFAULT_HEIGHT: Record<"compact" | "full", number> = {
  compact: 420,
  full: 760,
};

export interface LinkedInEmbedProps {
  spec: LinkedInFrameSpec;
  variant: "compact" | "full";
  /** Texto accesible del iframe (p. ej. título del post). */
  title: string;
  loading?: "lazy" | "eager";
  /** Fondo blanco (p. ej. rejilla de tarjetas en blog / home). */
  surfaceWhite?: boolean;
}

export function LinkedInEmbed({ spec, variant, title, loading = "lazy", surfaceWhite = false }: LinkedInEmbedProps) {
  const height = spec.height ?? DEFAULT_HEIGHT[variant];
  const width = spec.width;

  return (
    <div
      className={clsx(styles.root, variant === "compact" ? styles.compact : styles.full, surfaceWhite && styles.surfaceWhite)}
    >
      <iframe
        className={styles.iframe}
        /* En el HTML pregenerado va sin src: React lo monta al arrancar y así no se carga dos veces. */
        src={import.meta.env.SSR ? undefined : spec.src}
        title={title}
        height={height}
        {...(variant === "compact" && width != null ? { width } : {})}
        loading={loading}
        sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
        referrerPolicy="strict-origin-when-cross-origin"
      />
    </div>
  );
}
