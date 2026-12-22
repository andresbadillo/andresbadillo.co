import { Seo } from "@/components/Seo/Seo";
import controls from "@/styles/formControls.module.scss";
import {
  CAPTCHA_ACTIVO,
  MENSAJE_CAPTCHA_PENDIENTE,
  Turnstile,
  type TurnstileHandle,
} from "@/components/Turnstile/Turnstile";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { AutorizacionDatos, FALTA_AUTORIZACION } from "../componentes/AutorizacionDatos";
import { agpe } from "../lib/cliente";
import { recordarAutorizacion } from "../lib/consentimiento";
import { mensajeErrorAuth } from "../lib/mensajes";
import { destinoSeguro, recordarDestino, RUTAS } from "../lib/rutas";
import { useSesionAgpe } from "../sesion/SesionAgpe";
import estilos from "../estilos/Agpe.module.scss";

const ESPERA_REENVIO_S = 60;
const CODIGO_RE = /^\d{6}$/;

type Proveedor = "google" | "azure";

function LogoGoogle() {
  return (
    <svg className={estilos.icono} viewBox="0 0 48 48" aria-hidden="true">
      <path
        fill="#FFC107"
        d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"
      />
      <path
        fill="#FF3D00"
        d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"
      />
      <path
        fill="#4CAF50"
        d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"
      />
      <path
        fill="#1976D2"
        d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"
      />
    </svg>
  );
}

function LogoMicrosoft() {
  return (
    <svg className={estilos.icono} viewBox="0 0 21 21" aria-hidden="true">
      <rect x="1" y="1" width="9" height="9" fill="#F25022" />
      <rect x="11" y="1" width="9" height="9" fill="#7FBA00" />
      <rect x="1" y="11" width="9" height="9" fill="#00A4EF" />
      <rect x="11" y="11" width="9" height="9" fill="#FFB900" />
    </svg>
  );
}

/**
 * Ingreso con código, Google o Microsoft. La autorización de datos se pide antes de los tres,
 * porque el correo se recoge al enviarlo; se registra a nombre del usuario al abrir la sesión.
 */
export function IngresarPage() {
  const { sesion, cargando } = useSesionAgpe();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const destino = destinoSeguro(params.get("volver"));

  const [paso, setPaso] = useState<"correo" | "codigo">("correo");
  const [correo, setCorreo] = useState("");
  const [codigo, setCodigo] = useState("");
  const [autoriza, setAutoriza] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState("");
  const [espera, setEspera] = useState(0);
  const [captcha, setCaptcha] = useState<string | null>(null);
  const [fallaCaptcha, setFallaCaptcha] = useState("");
  const turnstile = useRef<TurnstileHandle>(null);
  const alFallarCaptcha = (mensaje: string) => {
    setFallaCaptcha(mensaje);
    setError(mensaje);
  };

  useEffect(() => {
    if (!cargando && sesion) navigate(destino, { replace: true });
  }, [cargando, sesion, destino, navigate]);

  useEffect(() => {
    if (espera <= 0) return;
    const reloj = window.setTimeout(() => setEspera((s) => s - 1), 1000);
    return () => window.clearTimeout(reloj);
  }, [espera]);

  const cambiarAutorizacion = (marcada: boolean) => {
    setAutoriza(marcada);
    if (marcada) setError((actual) => (actual === FALTA_AUTORIZACION ? "" : actual));
  };

  const pedirCodigo = async () => {
    if (!autoriza) {
      setError(FALTA_AUTORIZACION);
      return;
    }
    if (CAPTCHA_ACTIVO && !captcha) {
      // Si la verificación no puede funcionar, no tiene sentido pedir que espere.
      setError(fallaCaptcha || MENSAJE_CAPTCHA_PENDIENTE);
      return;
    }
    setEnviando(true);
    setError("");
    recordarAutorizacion();
    const { error: fallo } = await agpe.auth.signInWithOtp({
      email: correo.trim(),
      options: { shouldCreateUser: true, captchaToken: captcha ?? undefined },
    });
    setEnviando(false);
    // El token del CAPTCHA sirve una sola vez.
    turnstile.current?.reiniciar();
    if (fallo) {
      setError(mensajeErrorAuth(fallo));
      return;
    }
    setPaso("codigo");
    setCodigo("");
    setEspera(ESPERA_REENVIO_S);
  };

  const enviarCorreo = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void pedirCodigo();
  };

  const verificar = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!CODIGO_RE.test(codigo)) {
      setError("El código tiene 6 dígitos.");
      return;
    }
    setEnviando(true);
    setError("");
    const { error: fallo } = await agpe.auth.verifyOtp({
      email: correo.trim(),
      token: codigo,
      type: "email",
    });
    setEnviando(false);
    if (fallo) setError(mensajeErrorAuth(fallo));
    // Con sesión, el efecto de arriba lleva al destino.
  };

  const conProveedor = async (proveedor: Proveedor) => {
    if (!autoriza) {
      setError(FALTA_AUTORIZACION);
      return;
    }
    setEnviando(true);
    setError("");
    recordarAutorizacion();
    recordarDestino(destino);
    const { error: fallo } = await agpe.auth.signInWithOAuth({
      provider: proveedor,
      options: {
        redirectTo: `${window.location.origin}${RUTAS.callback}`,
        // Microsoft debe devolver el correo (D-024); Google lo da con los permisos básicos.
        scopes: proveedor === "azure" ? "email" : undefined,
      },
    });
    if (fallo) {
      setEnviando(false);
      setError(mensajeErrorAuth(fallo));
    }
  };

  return (
    <section className={`container ${estilos.pagina}`}>
      <Seo
        title="Ingresar — Liquidación AGPE"
        description="Ingresa con tu correo, Google o Microsoft para liquidar tus excedentes AGPE."
        noindex
      />
      <p className={estilos.eyebrow}>Liquidación AGPE / ingresar</p>
      <h1 className={estilos.titulo}>Ingresa a la herramienta</h1>
      <p className={estilos.subtitulo}>
        Es gratis. Usamos tu correo para enviarte el PDF de cada liquidación.
      </p>

      {paso === "correo" ? (
        <>
          <div className={estilos.formulario}>
            <AutorizacionDatos
              id="agpe-autorizo"
              marcada={autoriza}
              alCambiar={cambiarAutorizacion}
            />
            {error ? (
              <p className={estilos.error} role="alert">
                {error}
              </p>
            ) : null}
          </div>

          <form className={estilos.formulario} onSubmit={enviarCorreo}>
            <div>
              <label className={controls.srOnly} htmlFor="agpe-correo">
                Correo electrónico
              </label>
              <input
                id="agpe-correo"
                className={controls.input}
                type="email"
                inputMode="email"
                autoComplete="email"
                placeholder="Tu correo"
                value={correo}
                onChange={(event) => setCorreo(event.target.value)}
                required
              />
            </div>
            <Turnstile ref={turnstile} onToken={setCaptcha} onFalla={alFallarCaptcha} />
            <div className={estilos.acciones}>
              <button className={estilos.boton} type="submit" disabled={enviando}>
                {enviando ? "Enviando…" : "Enviarme un código"}
              </button>
            </div>
          </form>

          <div className={estilos.formulario}>
            <p className={estilos.separador}>o continúa con</p>
            <div className={estilos.proveedores}>
              <button
                className={estilos.botonProveedor}
                type="button"
                disabled={enviando}
                onClick={() => void conProveedor("google")}
              >
                <LogoGoogle />
                Continuar con Google
              </button>
              <button
                className={estilos.botonProveedor}
                type="button"
                disabled={enviando}
                onClick={() => void conProveedor("azure")}
              >
                <LogoMicrosoft />
                Continuar con Microsoft
              </button>
            </div>
          </div>
        </>
      ) : (
        <form className={estilos.formulario} onSubmit={(event) => void verificar(event)}>
          <p className={estilos.nota} role="status">
            Te enviamos un código de 6 dígitos a <strong>{correo.trim()}</strong>. Vence en 15
            minutos. Si no llega, revisa la carpeta de spam.
          </p>
          <div>
            <label className={controls.srOnly} htmlFor="agpe-codigo">
              Código de 6 dígitos
            </label>
            <input
              id="agpe-codigo"
              className={`${controls.input} ${estilos.codigo}`}
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="\d{6}"
              maxLength={6}
              placeholder="000000"
              value={codigo}
              onChange={(event) => setCodigo(event.target.value.replace(/\D/g, "").slice(0, 6))}
              required
              autoFocus
            />
          </div>
          {/* Para «Reenviar código», que vuelve a pedir un código con un token nuevo. */}
          <Turnstile ref={turnstile} onToken={setCaptcha} onFalla={alFallarCaptcha} />
          {error ? (
            <p className={estilos.error} role="alert">
              {error}
            </p>
          ) : null}
          <div className={estilos.acciones}>
            <button className={estilos.boton} type="submit" disabled={enviando}>
              {enviando ? "Verificando…" : "Entrar"}
            </button>
            <button
              className={estilos.enlace}
              type="button"
              disabled={enviando || espera > 0}
              onClick={() => void pedirCodigo()}
            >
              {espera > 0 ? `Reenviar código (${espera} s)` : "Reenviar código"}
            </button>
            <button
              className={estilos.enlace}
              type="button"
              onClick={() => {
                setPaso("correo");
                setError("");
              }}
            >
              Usar otro correo
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
