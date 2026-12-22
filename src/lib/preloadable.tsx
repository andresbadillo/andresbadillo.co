import { lazy, useState, type ComponentType, type LazyExoticComponent } from "react";

export interface Preloadable {
  (): JSX.Element;
  /** Descarga el chunk por adelantado: si ya llegó al montar, se pinta sin pasar por Suspense. */
  preload: () => Promise<void>;
}

/**
 * Como `lazy()`, pero permite tener el componente listo antes del primer render. Lo usan el
 * prerenderizado (renderToString no espera a Suspense) y el arranque en una página pregenerada,
 * para no cambiar el contenido visible por un «Cargando…».
 */
export function preloadable(load: () => Promise<{ default: ComponentType }>): Preloadable {
  let loaded: ComponentType | null = null;
  const Lazy: LazyExoticComponent<ComponentType> = lazy(load);

  function PreloadableComponent() {
    /* Se decide al montar: cambiar de tipo después desmontaría la página. */
    const [Component] = useState<ComponentType>(() => loaded ?? Lazy);
    return <Component />;
  }

  PreloadableComponent.preload = async () => {
    loaded = (await load()).default;
  };
  return PreloadableComponent;
}
