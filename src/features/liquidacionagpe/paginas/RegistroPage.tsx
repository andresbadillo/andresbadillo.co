import { Seo } from "@/components/Seo/Seo";
import controls from "@/styles/formControls.module.scss";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import {
  CAPACIDAD_MAXIMA_KW,
  ErrorRegistro,
  FORMULARIO_VACIO,
  leerComercializadores,
  registrarFrontera,
  validarFrontera,
  type Agente,
  type ErroresFrontera,
  type FormularioFrontera,
} from "../lib/frontera";
import { BuscadorEmpresa } from "../componentes/BuscadorEmpresa";
import { RUTAS } from "../lib/rutas";
import { useSesionAgpe } from "../sesion/SesionAgpe";
import estilos from "../estilos/Agpe.module.scss";

const CONTACTO = "/contact";

/**
 * Registro de la Cuenta/NIU (5.3; «frontera» en el código). Primero dos filtros (precio pactado
 * y ≤ 100 kW): si no los cumple, se le explica por qué y se ofrece el contacto. No se edita
 * después. D-029: de la empresa solo se pide quién factura la energía.
 */
export function RegistroPage() {
  const { estadoFrontera, revisarFrontera } = useSesionAgpe();
  const navigate = useNavigate();
  const [agentes, setAgentes] = useState<Agente[] | null>(null);
  const [errorAgentes, setErrorAgentes] = useState(false);
  const [f, setF] = useState<FormularioFrontera>(FORMULARIO_VACIO);
  const [errores, setErrores] = useState<ErroresFrontera>({});
  const [revisado, setRevisado] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let activo = true;
    leerComercializadores()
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
      setError("Confirma que revisaste los datos: la Cuenta/NIU no se puede cambiar después.");
      return;
    }
    setGuardando(true);
    setError("");
    try {
      await registrarFrontera(f, agentes);
      if ((await revisarFrontera()) === "registrada") navigate(RUTAS.panel, { replace: true });
    } catch (e) {
      const registro = e instanceof ErrorRegistro ? e : null;
      setError(registro?.message ?? "No pudimos registrar tu Cuenta/NIU. Inténtalo de nuevo.");
      if (registro?.campo) setErrores({ [registro.campo]: registro.message });
    } finally {
      setGuardando(false);
    }
  };

  const vendePactado = f.precioPactado === "si";

  return (
    <section className={`container ${estilos.pagina}`}>
      <Seo
        title="Registro de Cuenta/NIU — Liquidación AGPE"
        description="Registra tu Cuenta/NIU de autogeneración."
        noindex
      />
      <p className={estilos.eyebrow}>Liquidación AGPE / Cuenta/NIU</p>
      <h1 className={estilos.titulo}>Registra tu Cuenta/NIU</h1>
      <p className={estilos.subtitulo}>
        Los datos están en tu factura de energía. Cada usuario registra una sola Cuenta/NIU y no se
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
            No pudimos cargar la lista de empresas de energía. Recarga la página.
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
              etiqueta="Cuenta/NIU (el número de cuenta de tu factura)"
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

            <Campo
              id="comercializador"
              etiqueta="¿Quién factura tu energía?"
              ayuda="La empresa que te envía la factura. Escribe parte del nombre y elígela de la lista."
              error={errores.comercializador}
            >
              <BuscadorEmpresa
                id="comercializador"
                opciones={agentes}
                valor={f.comercializador}
                alCambiar={(texto) => cambiar("comercializador", texto)}
                invalido={Boolean(errores.comercializador)}
                describidoPor="ayuda-comercializador error-comercializador"
              />
            </Campo>

            <label className={estilos.casilla}>
              <input
                className={controls.checkbox}
                type="checkbox"
                checked={revisado}
                onChange={(event) => setRevisado(event.target.checked)}
              />
              <span>Revisé los datos. Entiendo que la Cuenta/NIU no se puede cambiar después.</span>
            </label>

            {error ? (
              <p className={estilos.error} role="alert">
                {error}
              </p>
            ) : null}
            <div className={estilos.acciones}>
              <button className={estilos.boton} type="submit" disabled={guardando || !agentes}>
                {guardando ? "Registrando…" : "Registrar Cuenta/NIU"}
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
