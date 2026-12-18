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
import { agpe } from "../lib/cliente";
import { consentimientoVigente, leerConsentimientos } from "../lib/consentimiento";

type EstadoConsentimiento = "cargando" | "vigente" | "falta" | "error";

interface SesionAgpeValor {
  sesion: Session | null;
  cargando: boolean;
  consentimiento: EstadoConsentimiento;
  /** Vuelve a leer el consentimiento (tras registrarlo). */
  revisarConsentimiento: () => Promise<EstadoConsentimiento>;
  salir: () => Promise<void>;
}

const SesionAgpeContexto = createContext<SesionAgpeValor | null>(null);

/** Sesión de la herramienta, independiente de la del admin de la web (otro `storageKey`). */
export function SesionAgpeProvider({ children }: { children: ReactNode }) {
  const [sesion, setSesion] = useState<Session | null>(null);
  const [cargando, setCargando] = useState(true);
  const [consentimiento, setConsentimiento] = useState<EstadoConsentimiento>("cargando");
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

  const salir = useCallback(async () => {
    await agpe.auth.signOut({ scope: "local" });
    setSesion(null);
  }, []);

  const valor = useMemo(
    () => ({ sesion, cargando, consentimiento, revisarConsentimiento, salir }),
    [sesion, cargando, consentimiento, revisarConsentimiento, salir],
  );

  return <SesionAgpeContexto.Provider value={valor}>{children}</SesionAgpeContexto.Provider>;
}

export function useSesionAgpe(): SesionAgpeValor {
  const valor = useContext(SesionAgpeContexto);
  if (!valor) throw new Error("useSesionAgpe debe usarse dentro de SesionAgpeProvider.");
  return valor;
}
