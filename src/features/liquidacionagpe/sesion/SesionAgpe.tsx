import type { Session } from "@supabase/supabase-js";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { Frontera } from "../lib/api";
import { agpe } from "../lib/cliente";
import { consentimientoVigente, leerConsentimientos } from "../lib/consentimiento";
import { leerFrontera } from "../lib/frontera";

type EstadoConsentimiento = "cargando" | "vigente" | "falta" | "error";
export type EstadoFrontera = "cargando" | "registrada" | "falta" | "error";

interface SesionAgpeValor {
  sesion: Session | null;
  cargando: boolean;
  consentimiento: EstadoConsentimiento;
  /** Vuelve a leer el consentimiento (tras registrarlo). */
  revisarConsentimiento: () => Promise<EstadoConsentimiento>;
  /** Se lee cuando el consentimiento está vigente. */
  estadoFrontera: EstadoFrontera;
  frontera: Frontera | null;
  /** Vuelve a leer la frontera (tras registrarla). */
  revisarFrontera: () => Promise<EstadoFrontera>;
  salir: () => Promise<void>;
}

const SesionAgpeContexto = createContext<SesionAgpeValor | null>(null);

/** Sesión de la herramienta, independiente de la del admin de la web (otro `storageKey`). */
export function SesionAgpeProvider({ children }: { children: ReactNode }) {
  const [sesion, setSesion] = useState<Session | null>(null);
  const [cargando, setCargando] = useState(true);
  const [consentimiento, setConsentimiento] = useState<EstadoConsentimiento>("cargando");
  const [estadoFrontera, setEstadoFrontera] = useState<EstadoFrontera>("cargando");
  const [frontera, setFrontera] = useState<Frontera | null>(null);
  const usuarioId = sesion?.user.id ?? null;

  useEffect(() => {
    let activo = true;
    void agpe.auth.getSession().then(({ data }) => {
      if (!activo) return;
      setSesion(data.session);
      setCargando(false);
    });
    const { data: oyente } = agpe.auth.onAuthStateChange((_evento, nueva) => {
      if (!activo) return;
      setSesion(nueva);
      setCargando(false);
    });
    return () => {
      activo = false;
      oyente.subscription.unsubscribe();
    };
  }, []);

  const revisarConsentimiento = useCallback(async (): Promise<EstadoConsentimiento> => {
    try {
      const estado = consentimientoVigente(await leerConsentimientos()) ? "vigente" : "falta";
      setConsentimiento(estado);
      return estado;
    } catch {
      setConsentimiento("error");
      return "error";
    }
  }, []);

  useEffect(() => {
    if (!usuarioId) {
      setConsentimiento("cargando");
      return;
    }
    setConsentimiento("cargando");
    void revisarConsentimiento();
  }, [usuarioId, revisarConsentimiento]);

  const revisarFrontera = useCallback(async (): Promise<EstadoFrontera> => {
    try {
      const leida = await leerFrontera();
      const estado = leida ? "registrada" : "falta";
      setFrontera(leida);
      setEstadoFrontera(estado);
      return estado;
    } catch {
      setEstadoFrontera("error");
      return "error";
    }
  }, []);

  useEffect(() => {
    setFrontera(null);
    setEstadoFrontera("cargando");
    if (usuarioId && consentimiento === "vigente") void revisarFrontera();
  }, [usuarioId, consentimiento, revisarFrontera]);

  const salir = useCallback(async () => {
    await agpe.auth.signOut({ scope: "local" });
    setSesion(null);
  }, []);

  const valor = useMemo(
    () => ({
      sesion,
      cargando,
      consentimiento,
      revisarConsentimiento,
      estadoFrontera,
      frontera,
      revisarFrontera,
      salir,
    }),
    [
      sesion,
      cargando,
      consentimiento,
      revisarConsentimiento,
      estadoFrontera,
      frontera,
      revisarFrontera,
      salir,
    ],
  );

  return <SesionAgpeContexto.Provider value={valor}>{children}</SesionAgpeContexto.Provider>;
}

export function useSesionAgpe(): SesionAgpeValor {
  const valor = useContext(SesionAgpeContexto);
  if (!valor) throw new Error("useSesionAgpe debe usarse dentro de SesionAgpeProvider.");
  return valor;
}
