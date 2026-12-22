import { useLocale } from "@/i18n/LocaleProvider";
import type { Locale } from "@/i18n/locale";
import { useCallback, useEffect, useMemo, useState } from "react";

interface LocalizedRows<Item> {
  items: Item[];
  loading: boolean;
  error: Error | null;
  refetch: () => void;
}

/**
 * Filas de Supabase adaptadas al idioma actual. Las filas traen los dos idiomas: se guardan sin
 * adaptar para que cambiar de idioma no las vuelva a pedir. `initial` es el contenido del HTML
 * pregenerado, que solo sirve en el idioma con el que se abrió la página.
 *
 * `fetchRows` y `toItems` deben ser estables (declaradas fuera del componente).
 */
export function useLocalizedRows<Row, Item>(
  fetchRows: () => Promise<Row[]>,
  toItems: (rows: Row[], locale: Locale) => Item[],
  initial: Item[] | undefined,
): LocalizedRows<Item> {
  const { locale } = useLocale();
  const [initialLocale] = useState(locale);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [fetching, setFetching] = useState(true);

  const load = useCallback(async () => {
    setFetching(true);
    setError(null);
    try {
      setRows(await fetchRows());
    } catch (reason) {
      setRows(null);
      setError(reason instanceof Error ? reason : new Error(String(reason)));
    }
    setFetching(false);
  }, [fetchRows]);

  useEffect(() => {
    void load();
  }, [load]);

  const items = useMemo(() => {
    if (rows) return toItems(rows, locale);
    return locale === initialLocale ? initial : undefined;
  }, [rows, toItems, locale, initialLocale, initial]);

  /* Con el contenido inicial en pantalla, ni la espera ni un fallo de red lo tapan. */
  const showsInitial = !rows && items !== undefined;
  const refetch = useCallback(() => void load(), [load]);
  return {
    items: useMemo(() => items ?? [], [items]),
    loading: fetching && !showsInitial,
    error: showsInitial ? null : error,
    refetch,
  };
}
