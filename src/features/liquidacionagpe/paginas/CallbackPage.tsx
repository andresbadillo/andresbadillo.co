import { Seo } from "@/components/Seo/Seo";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { agpe } from "../lib/cliente";
import { mensajeErrorCallback } from "../lib/mensajes";
import { RUTAS, tomarDestino } from "../lib/rutas";
import estilos from "../estilos/Agpe.module.scss";

/**
 * Termina el ingreso. Llegan dos tipos de enlace:
 * - Google o Microsoft (PKCE): `?code=…` → `exchangeCodeForSession`.
 * - Enlace del correo: `?token_hash=…&type=email` → `verifyOtp` (sirve en otro dispositivo).
 * Si algo falla, el proveedor manda `?error=…&error_description=…` (o en el fragmento #).
 */
export function CallbackPage() {
  const navigate = useNavigate();
  const [error, setError] = useState("");
  const procesado = useRef(false);

  useEffect(() => {
    // React en desarrollo monta dos veces: el código solo se puede canjear una.
    if (procesado.current) return;
    procesado.current = true;

    const query = new URLSearchParams(window.location.search);
    const fragmento = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const errorCodigo = query.get("error") ?? fragmento.get("error");
    const errorTexto = query.get("error_description") ?? fragmento.get("error_description");
    const code = query.get("code");
    const tokenHash = query.get("token_hash");
    const tipo = query.get("type");

    // Limpia la URL: el código y el token no deben quedar en el historial.
    window.history.replaceState(null, "", RUTAS.callback);

    const terminar = async () => {
      if (errorCodigo || errorTexto) {
        setError(mensajeErrorCallback(errorCodigo, errorTexto));
        return;
      }
      let fallo: { message?: string; code?: string } | null = null;
      if (code) {
        ({ error: fallo } = await agpe.auth.exchangeCodeForSession(code));
      } else if (tokenHash && tipo === "email") {
        ({ error: fallo } = await agpe.auth.verifyOtp({ token_hash: tokenHash, type: "email" }));
      } else {
        setError("El enlace está incompleto. Pide un código nuevo.");
        return;
      }
      if (fallo) {
        setError(mensajeErrorCallback(fallo.code ?? null, fallo.message ?? null));
        return;
      }
      navigate(tomarDestino(), { replace: true });
    };
    void terminar();
  }, [navigate]);

  return (
    <section className={`container ${estilos.pagina}`}>
      <Seo title="Ingresando — Liquidación AGPE" description="Terminando el ingreso." noindex />
      <p className={estilos.eyebrow}>Liquidación AGPE / ingresar</p>
      {error ? (
        <>
          <h1 className={estilos.titulo}>No pudimos completar el ingreso</h1>
          <p className={`${estilos.error} ${estilos.bloque}`} role="alert">
            {error}
          </p>
          <p className={estilos.subtitulo}>
            <Link className={estilos.enlace} to={RUTAS.ingresar}>
              Volver a ingresar
            </Link>
          </p>
        </>
      ) : (
        <h1 className={estilos.titulo} aria-live="polite">
          Ingresando…
        </h1>
      )}
    </section>
  );
}
