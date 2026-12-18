import { Seo } from "@/components/Seo/Seo";
import controls from "@/styles/formControls.module.scss";
import { useMemo, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { Link } from "react-router-dom";
import {
  descargarPlantilla,
  guardarArchivo,
  liquidarMes,
  revisarArchivo,
  type Aviso,
  type RespuestaLiquidacion,
  type RespuestaRevision,
} from "../lib/api";
import { Campo } from "../componentes/Campo";
import { TablaDesglose } from "../componentes/TablaDesglose";
import { formatoKwh, nombreMes } from "../lib/formato";
import {
  mesesDisponibles,
  mesPorDefecto,
  problemaDe,
  validarTarifa,
  type ErroresTarifa,
  type FormularioTarifa,
  type ProblemaMostrado,
} from "../lib/nueva";
import { RUTAS } from "../lib/rutas";
import estilos from "../estilos/Agpe.module.scss";

const TARIFA_VACIA: FormularioTarifa = { cu: "", cvm: "" };

/**
 * Nueva liquidación (5.5): 1) descargar la plantilla del mes, 2) subir el archivo (la API dice
 * de qué mes es y cuánta energía trae, D-027) y 3) escribir el CU y el Cvm,i,j de la factura de
 * ese mes. Sin contribución ni alumbrado público (D-026). El archivo no sale del navegador hasta
 * que se revisa y se liquida; la API lo descarta al terminar.
 */
export function NuevaPage() {
  const meses = useMemo(() => mesesDisponibles(), []);
  const [mes, setMes] = useState(() => mesPorDefecto());
  const [descargando, setDescargando] = useState(false);
  const [errorPlantilla, setErrorPlantilla] = useState<string | null>(null);

  const entrada = useRef<HTMLInputElement>(null);
  const [archivo, setArchivo] = useState<File | null>(null);
  const [revisando, setRevisando] = useState(false);
  const [revision, setRevision] = useState<RespuestaRevision | null>(null);
  const [problemaArchivo, setProblemaArchivo] = useState<ProblemaMostrado | null>(null);

  const [tarifa, setTarifa] = useState<FormularioTarifa>(TARIFA_VACIA);
  const [errores, setErrores] = useState<ErroresTarifa>({});
  const [liquidando, setLiquidando] = useState(false);
  const [problemaLiquidar, setProblemaLiquidar] = useState<ProblemaMostrado | null>(null);
  const [resultado, setResultado] = useState<RespuestaLiquidacion | null>(null);

  const bajarPlantilla = async () => {
    setDescargando(true);
    setErrorPlantilla(null);
    try {
      const { archivo: libro, nombre } = await descargarPlantilla(mes);
      guardarArchivo(libro, nombre);
    } catch (error) {
      setErrorPlantilla(problemaDe(error).mensaje);
    } finally {
      setDescargando(false);
    }
  };

  const elegirArchivo = async (event: ChangeEvent<HTMLInputElement>) => {
    const elegido = event.target.files?.[0] ?? null;
    setArchivo(elegido);
    setRevision(null);
    setProblemaArchivo(null);
    setProblemaLiquidar(null);
    setErrores({});
    if (!elegido) return;
    setRevisando(true);
    try {
      setRevision(await revisarArchivo(elegido));
    } catch (error) {
      setProblemaArchivo(problemaDe(error));
    } finally {
      setRevisando(false);
    }
  };

  const cambiar = (campo: keyof FormularioTarifa, valor: string) => {
    setTarifa((t) => ({ ...t, [campo]: valor }));
    setErrores((e) => ({ ...e, [campo]: undefined }));
  };

  const liquidar = async (event: FormEvent) => {
    event.preventDefault();
    if (!archivo || !revision) return;
    const { errores: nuevos, valores } = validarTarifa(tarifa);
    setErrores(nuevos);
    if (!valores) {
      document.getElementById(nuevos.cu ? "cu" : "cvm")?.focus();
      return;
    }
    setLiquidando(true);
    setProblemaLiquidar(null);
    try {
      const respuesta = await liquidarMes({
        periodo: revision.periodo,
        archivo,
        cu: valores.cu,
        cvm: valores.cvm,
        contribPct: "0",
        apPct: "0",
      });
      setResultado(respuesta);
      window.scrollTo({ top: 0 });
    } catch (error) {
      setProblemaLiquidar(problemaDe(error));
    } finally {
      setLiquidando(false);
    }
  };

  const otraVez = () => {
    setArchivo(null);
    setRevision(null);
    setTarifa(TARIFA_VACIA);
    setResultado(null);
    if (entrada.current) entrada.current.value = "";
    window.scrollTo({ top: 0 });
  };

  if (resultado) {
    return (
      <section className={`container ${estilos.pagina}`}>
        <Seo title="Resultado — Liquidación AGPE" description="Resultado del mes." noindex />
        <p className={estilos.eyebrow}>Liquidación AGPE / resultado</p>
        <h1 className={estilos.titulo}>{capitalizar(nombreMes(resultado.resultado.periodo))}</h1>
        <p className={estilos.subtitulo}>
          Quedó guardada en tu historial. Así se calcula el valor de tus excedentes.
        </p>
        <Avisos avisos={resultado.resultado.avisos} />
        <div className={estilos.bloque}>
          <TablaDesglose renglones={resultado.desglose} titulo="Desglose de la liquidación" />
        </div>
        <p className={estilos.aviso}>
          Cálculo de referencia, no reemplaza la factura oficial de tu comercializador.
        </p>
        <div className={`${estilos.acciones} ${estilos.bloque}`}>
          <Link className={estilos.boton} to={RUTAS.panel}>
            Ir al panel
          </Link>
          <button className={estilos.enlace} type="button" onClick={otraVez}>
            Liquidar otro mes
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className={`container ${estilos.pagina}`}>
      <Seo title="Nueva liquidación — Liquidación AGPE" description="Liquida un mes." noindex />
      <p className={estilos.eyebrow}>Liquidación AGPE / nueva</p>
      <h1 className={estilos.titulo}>Nueva liquidación</h1>
      <p className={estilos.subtitulo}>
        Tres pasos: la plantilla del mes, tu archivo con la energía hora a hora y dos valores de tu
        factura.{" "}
        <Link className={estilos.enlace} to={RUTAS.panel}>
          Volver al panel
        </Link>
      </p>

      <ol className={estilos.pasos}>
        <li className={estilos.paso}>
          <h2 className={estilos.tituloPaso}>Descarga la plantilla del mes</h2>
          <p className={estilos.nota}>
            Pega en ella la energía que importaste y la que entregaste a la red, hora a hora. Si ya
            tienes el archivo lleno, sigue al paso 2.
          </p>
          <div className={`${estilos.acciones} ${estilos.bloque}`}>
            <label className={controls.srOnly} htmlFor="mes">
              Mes de la plantilla
            </label>
            <select
              id="mes"
              className={`${controls.input} ${estilos.selectorMes}`}
              value={mes}
              onChange={(event) => setMes(event.target.value)}
            >
              {meses.map((m) => (
                <option key={m} value={m}>
                  {capitalizar(nombreMes(m))}
                </option>
              ))}
            </select>
            <button
              className={estilos.boton}
              type="button"
              disabled={descargando}
              onClick={() => void bajarPlantilla()}
            >
              {descargando ? "Descargando…" : "Descargar plantilla"}
            </button>
          </div>
          {errorPlantilla ? (
            <p className={`${estilos.error} ${estilos.bloque}`} role="alert">
              {errorPlantilla}
            </p>
          ) : null}
        </li>

        <li className={estilos.paso}>
          <h2 className={estilos.tituloPaso}>Sube el archivo</h2>
          <p className={estilos.nota}>
            La plantilla llena o un Excel con las columnas FECHA, ENERGIA y 1 a 24. Máximo 1 MB.
            Tomamos el mes del archivo.
          </p>
          <div className={`${estilos.acciones} ${estilos.bloque}`}>
            <span className={estilos.archivo}>
              <input
                ref={entrada}
                id="archivo"
                className={controls.srOnly}
                type="file"
                accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                disabled={revisando || liquidando}
                onChange={(event) => void elegirArchivo(event)}
              />
              <label className={estilos.botonSecundario} htmlFor="archivo">
                {archivo ? "Cambiar archivo" : "Elegir archivo"}
              </label>
            </span>
            <span className={estilos.nota} aria-live="polite">
              {revisando ? `Revisando ${archivo?.name ?? "el archivo"}…` : (archivo?.name ?? "")}
            </span>
          </div>
          {problemaArchivo ? <Problema problema={problemaArchivo} /> : null}
          {revision ? (
            <div className={`${estilos.provisional} ${estilos.resumenArchivo}`}>
              <p className={estilos.exito}>
                Archivo listo: <strong>{nombreMes(revision.periodo)}</strong>.
              </p>
              <dl className={estilos.datos}>
                <div>
                  <dt>Energía importada</dt>
                  <dd>{formatoKwh(revision.importacion_kwh)}</dd>
                </div>
                <div>
                  <dt>Energía entregada a la red</dt>
                  <dd>{formatoKwh(revision.exportacion_kwh)}</dd>
                </div>
              </dl>
              <Avisos avisos={revision.avisos} />
            </div>
          ) : null}
        </li>

        <li className={estilos.paso}>
          <h2 className={estilos.tituloPaso}>
            {revision
              ? `Escribe el CU y el Cvm,i,j de ${nombreMes(revision.periodo)}`
              : "Escribe el CU y el Cvm,i,j de tu factura"}
          </h2>
          {revision ? (
            <form className={estilos.formulario} onSubmit={(event) => void liquidar(event)}>
              <p className={estilos.nota}>
                Búscalos en la factura de ese mes: los dos cambian cada mes. Escribe los valores en
                pesos por kWh, con coma o punto decimal.
              </p>
              <Campo
                id="cu"
                etiqueta="CU: costo unitario ($/kWh)"
                ayuda="Es lo que te cobran por cada kWh que tomas de la red. En la factura aparece como «Costo unitario», «CU» o «Valor kWh», cerca del consumo del mes."
                error={errores.cu}
              >
                <input
                  id="cu"
                  className={controls.input}
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder="Por ejemplo, 850,25"
                  value={tarifa.cu}
                  onChange={(event) => cambiar("cu", event.target.value)}
                  aria-invalid={Boolean(errores.cu)}
                  aria-describedby="ayuda-cu error-cu"
                />
              </Campo>
              <Campo
                id="cvm"
                etiqueta="Cvm,i,j: costo de comercialización ($/kWh)"
                ayuda="Es la parte del CU que cobra la empresa por comercializar la energía. En la factura está en el detalle de la tarifa, junto a generación (G), transmisión (T), distribución (D), pérdidas (PR) y restricciones (R): es la comercialización (C o Cv)."
                error={errores.cvm}
              >
                <input
                  id="cvm"
                  className={controls.input}
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder="Por ejemplo, 65,10"
                  value={tarifa.cvm}
                  onChange={(event) => cambiar("cvm", event.target.value)}
                  aria-invalid={Boolean(errores.cvm)}
                  aria-describedby="ayuda-cvm error-cvm"
                />
              </Campo>
              {problemaLiquidar ? <Problema problema={problemaLiquidar} /> : null}
              <div className={estilos.acciones}>
                <button className={estilos.boton} type="submit" disabled={liquidando}>
                  {liquidando ? "Liquidando…" : "Liquidar"}
                </button>
              </div>
            </form>
          ) : (
            <p className={estilos.nota}>Primero sube el archivo: así sabemos qué mes liquidas.</p>
          )}
        </li>
      </ol>
    </section>
  );
}

function capitalizar(texto: string): string {
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

function Problema({ problema }: { problema: ProblemaMostrado }) {
  return (
    <div className={estilos.bloque} role="alert">
      <p className={estilos.error}>{problema.mensaje}</p>
      {problema.problemas.length > 0 ? (
        <ul className={estilos.problemas}>
          {problema.problemas.map((p, i) => (
            <li key={`${p.codigo}-${i}`}>
              {p.mensaje}
              {p.detalle.length > 0 ? (
                <ul>
                  {p.detalle.map((d) => (
                    <li key={d}>{d}</li>
                  ))}
                </ul>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function Avisos({ avisos }: { avisos: Aviso[] }) {
  if (avisos.length === 0) return null;
  return (
    <ul className={`${estilos.problemas} ${estilos.bloque}`}>
      {avisos.map((a) => (
        <li key={a.codigo}>
          {a.mensaje}
          {a.detalle.length > 0 ? ` (${a.detalle.join(", ")})` : null}
        </li>
      ))}
    </ul>
  );
}
