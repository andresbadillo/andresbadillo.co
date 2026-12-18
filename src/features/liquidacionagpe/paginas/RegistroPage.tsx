import { Seo } from "@/components/Seo/Seo";
import controls from "@/styles/formControls.module.scss";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import {
  CAPACIDAD_MAXIMA_KW,
  ErrorRegistro,
  FORMULARIO_VACIO,
  leerAgentes,
  registrarFrontera,
  validarFrontera,
  type Agentes,
  type ErroresFrontera,
  type FormularioFrontera,
} from "../lib/frontera";
import { RUTAS } from "../lib/rutas";
import { useSesionAgpe } from "../sesion/SesionAgpe";
import estilos from "../estilos/Agpe.module.scss";

const CONTACTO = "/contact";

/**
 * Registro de la frontera (5.3). Primero dos filtros (precio pactado y ≤ 100 kW): si no los
 * cumple, se le explica por qué y se ofrece el contacto. La frontera no se edita después.
 */
export function RegistroPage() {
  const { estadoFrontera, revisarFrontera } = useSesionAgpe();
  const navigate = useNavigate();
  const [agentes, setAgentes] = useState<Agentes | null>(null);
  const [errorAgentes, setErrorAgentes] = useState(false);
  const [f, setF] = useState<FormularioFrontera>(FORMULARIO_VACIO);
  const [errores, setErrores] = useState<ErroresFrontera>({});
  const [revisado, setRevisado] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let activo = true;
    leerAgentes()
      .then((a) => activo && setAgentes(a))
      .catch(() => activo && setErrorAgentes(true));
    return () => {
      activo = false;
    };
  }, []);

  if (estadoFrontera === "registrada") return <Navigate to={RUTAS.panel} replace />;

  const cambiar = <K extends keyof FormularioFrontera>(campo: K, valor: FormularioFrontera[K]) => {
    setF((previo) => ({ ...previo, [campo]: valor }));
    setErrores((previos) => ({ ...previos, [campo]: undefined }));
  };

  const enviar = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!agentes) return;
    const encontrados = validarFrontera(f, agentes);
    setErrores(encontrados);
    if (Object.keys(encontrados).length > 0) {
      setError("Revisa los campos marcados.");
      return;
    }
    if (!revisado) {
      setError("Confirma que revisaste los datos: la frontera no se puede cambiar después.");
      return;
    }
    setGuardando(true);
    setError("");
    try {
      await registrarFrontera(f, agentes);
      if ((await revisarFrontera()) === "registrada") navigate(RUTAS.panel, { replace: true });
    } catch (e) {
      const registro = e instanceof ErrorRegistro ? e : null;
      setError(registro?.message ?? "No pudimos registrar tu frontera. Inténtalo de nuevo.");
      if (registro?.campo) setErrores({ [registro.campo]: registro.message });
    } finally {
      setGuardando(false);
    }
  };

  const vendePactado = f.precioPactado === "si";

  return (
    <section className={`container ${estilos.pagina}`}>
      <Seo
        title="Registro de frontera — Liquidación AGPE"
        description="Registra tu frontera AGPE."
        noindex
      />
      <p className={estilos.eyebrow}>Liquidación AGPE / frontera</p>
      <h1 className={estilos.titulo}>Registra tu frontera</h1>
      <p className={estilos.subtitulo}>
        Los datos están en tu factura de energía. Cada cuenta registra una sola frontera y no se
        puede cambiar después. Si necesitas liquidar otra,{" "}
        <Link className={estilos.enlace} to={CONTACTO}>
          escríbeme
        </Link>
        .
      </p>

      <form className={estilos.formulario} noValidate onSubmit={(event) => void enviar(event)}>
        <fieldset className={estilos.grupo}>
          <legend className={estilos.etiqueta}>
            ¿Vendes tus excedentes a un precio pactado con tu comercializador?
          </legend>
          <div className={estilos.opciones}>
            <Opcion
              nombre="precio"
              valor="no"
              actual={f.precioPactado}
              alCambiar={(v) => cambiar("precioPactado", v)}
            >
              No, se liquidan a precio de bolsa
            </Opcion>
            <Opcion
              nombre="precio"
              valor="si"
              actual={f.precioPactado}
              alCambiar={(v) => cambiar("precioPactado", v)}
            >
              Sí, tengo un precio pactado
            </Opcion>
          </div>
          <ErrorCampo id="error-precio" texto={errores.precioPactado} />
        </fieldset>

        {vendePactado ? (
          <p className={estilos.provisional} role="status">
            Con un precio pactado, tus excedentes se liquidan con ese precio y no con el de bolsa,
            así que esta herramienta no te sirve. Si quieres que la amplíe a tu caso,{" "}
            <Link className={estilos.enlace} to={CONTACTO}>
              escríbeme
            </Link>
            .
          </p>
        ) : null}

        {errorAgentes ? (
          <p className={estilos.error} role="alert">
            No pudimos cargar la lista de operadores y comercializadores. Recarga la página.
          </p>
        ) : null}

        {!vendePactado && f.precioPactado === "no" ? (
          <>
            <Campo
              id="capacidad"
              etiqueta="Capacidad instalada (kW)"
              error={errores.capacidadKw}
              ayuda={`Hasta ${CAPACIDAD_MAXIMA_KW} kW. Para más, `}
              ayudaEnlace
            >
              <input
                id="capacidad"
                className={controls.input}
                inputMode="decimal"
                autoComplete="off"
                value={f.capacidadKw}
                onChange={(event) => cambiar("capacidadKw", event.target.value)}
                aria-invalid={Boolean(errores.capacidadKw)}
                aria-describedby="ayuda-capacidad error-capacidad"
              />
            </Campo>

            <Campo
              id="niu"
              etiqueta="NIU (número de identificación del usuario)"
              error={errores.niu}
            >
              <input
                id="niu"
                className={controls.input}
                autoComplete="off"
                maxLength={30}
                value={f.niu}
                onChange={(event) => cambiar("niu", event.target.value)}
                aria-invalid={Boolean(errores.niu)}
                aria-describedby="error-niu"
              />
            </Campo>

            <Campo id="sic" etiqueta="Código de frontera SIC (opcional)" error={errores.codigoSic}>
              <input
                id="sic"
                className={controls.input}
                autoComplete="off"
                maxLength={30}
                value={f.codigoSic}
                onChange={(event) => cambiar("codigoSic", event.target.value)}
                aria-invalid={Boolean(errores.codigoSic)}
                aria-describedby="error-sic"
              />
            </Campo>

            <Campo id="operador" etiqueta="Operador de red" error={errores.operadorRed}>
              <select
                id="operador"
                className={controls.input}
                value={f.operadorRed}
                disabled={!agentes}
                onChange={(event) => cambiar("operadorRed", event.target.value)}
                aria-invalid={Boolean(errores.operadorRed)}
                aria-describedby="error-operador"
              >
                <option value="">{agentes ? "Elige uno" : "Cargando…"}</option>
                {agentes?.operadores.map((a) => (
                  <option key={a.codigo} value={a.codigo}>
                    {a.nombre}
                  </option>
                ))}
              </select>
            </Campo>

            <Campo id="comercializador" etiqueta="Comercializador" error={errores.comercializador}>
              <select
                id="comercializador"
                className={controls.input}
                value={f.comercializador}
                disabled={!agentes}
                onChange={(event) => cambiar("comercializador", event.target.value)}
                aria-invalid={Boolean(errores.comercializador)}
                aria-describedby="error-comercializador"
              >
                <option value="">{agentes ? "Elige uno" : "Cargando…"}</option>
                {agentes?.comercializadores.map((a) => (
                  <option key={a.codigo} value={a.codigo}>
                    {a.nombre}
                  </option>
                ))}
              </select>
            </Campo>

            <Campo id="nivel" etiqueta="Nivel de tensión" error={errores.nivelTension}>
              <select
                id="nivel"
                className={controls.input}
                value={f.nivelTension}
                onChange={(event) => cambiar("nivelTension", event.target.value)}
                aria-invalid={Boolean(errores.nivelTension)}
                aria-describedby="error-nivel"
              >
                <option value="">Elige uno</option>
                <option value="1">Nivel 1 (menos de 1 kV, el de casas y locales)</option>
                <option value="2">Nivel 2 (de 1 a 30 kV)</option>
                <option value="3">Nivel 3 (de 30 a 57,5 kV)</option>
                <option value="4">Nivel 4 (57,5 kV o más)</option>
              </select>
            </Campo>

            <fieldset className={estilos.grupo}>
              <legend className={estilos.etiqueta}>¿De quién son los activos de conexión?</legend>
              <div className={estilos.opciones}>
                <Opcion
                  nombre="propiedad"
                  valor="OR"
                  actual={f.propiedadActivo}
                  alCambiar={(v) => cambiar("propiedadActivo", v)}
                >
                  Del operador de red
                </Opcion>
                <Opcion
                  nombre="propiedad"
                  valor="usuario"
                  actual={f.propiedadActivo}
                  alCambiar={(v) => cambiar("propiedadActivo", v)}
                >
                  Míos (del usuario)
                </Opcion>
              </div>
              <ErrorCampo id="error-propiedad" texto={errores.propiedadActivo} />
            </fieldset>

            <label className={estilos.casilla}>
              <input
                className={controls.checkbox}
                type="checkbox"
                checked={revisado}
                onChange={(event) => setRevisado(event.target.checked)}
              />
              <span>Revisé los datos. Entiendo que la frontera no se puede cambiar después.</span>
            </label>

            {error ? (
              <p className={estilos.error} role="alert">
                {error}
              </p>
            ) : null}
            <div className={estilos.acciones}>
              <button className={estilos.boton} type="submit" disabled={guardando || !agentes}>
                {guardando ? "Registrando…" : "Registrar frontera"}
              </button>
            </div>
          </>
        ) : null}
      </form>
    </section>
  );
}

function Campo({
  id,
  etiqueta,
  error,
  ayuda,
  ayudaEnlace,
  children,
}: {
  id: string;
  etiqueta: string;
  error?: string;
  ayuda?: string;
  ayudaEnlace?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={estilos.campo}>
      <label className={estilos.etiqueta} htmlFor={id}>
        {etiqueta}
      </label>
      {children}
      {ayuda ? (
        <p className={estilos.nota} id={`ayuda-${id}`}>
          {ayuda}
          {ayudaEnlace ? (
            <>
              <Link className={estilos.enlace} to={CONTACTO}>
                escríbeme
              </Link>
              .
            </>
          ) : null}
        </p>
      ) : null}
      <ErrorCampo id={`error-${id}`} texto={error} />
    </div>
  );
}

function ErrorCampo({ id, texto }: { id: string; texto?: string }) {
  return texto ? (
    <p className={controls.fieldError} id={id}>
      {texto}
    </p>
  ) : null;
}

function Opcion<V extends string>({
  nombre,
  valor,
  actual,
  alCambiar,
  children,
}: {
  nombre: string;
  valor: V;
  actual: string;
  alCambiar: (valor: V) => void;
  children: ReactNode;
}) {
  return (
    <label className={estilos.casilla}>
      <input
        className={controls.checkbox}
        type="radio"
        name={nombre}
        value={valor}
        checked={actual === valor}
        onChange={() => alCambiar(valor)}
      />
      <span>{children}</span>
    </label>
  );
}
