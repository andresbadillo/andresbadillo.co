import { Seo } from "@/components/Seo/Seo";
import controls from "@/styles/formControls.module.scss";
import { useEffect, useMemo, useRef, useState, type DragEvent, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  descargarPlantilla,
  guardarArchivo,
  precalentarApi,
  liquidarMes,
  revisarArchivo,
  type RespuestaRevision,
} from "../lib/api";
import { Campo } from "../componentes/Campo";
import { Avisos } from "../componentes/Avisos";
import { SelectorMes } from "../componentes/SelectorMes";
import { formatoKwh, nombreMes } from "../lib/formato";
import {
  archivoSoltado,
  mesesDisponibles,
  mesPorDefecto,
  problemaDe,
  validarTarifa,
  type ErroresTarifa,
  type FormularioTarifa,
  type ProblemaMostrado,
} from "../lib/nueva";
import { RUTAS, rutaResultado } from "../lib/rutas";
import estilos from "../estilos/Agpe.module.scss";

const TARIFA_VACIA: FormularioTarifa = { cu: "", cvm: "" };

/**
 * Nueva liquidación (5.5): 1) descargar la plantilla del mes, 2) subir el archivo (la API dice
 * de qué mes es y cuánta energía trae, D-027) y 3) escribir el CU y el Cvm,i,j de la factura de
 * ese mes. Sin contribución ni alumbrado público (D-026). Al liquidar, lleva a la página del
 * resultado (5.6). El archivo no sale del navegador hasta
 * que se revisa y se liquida; la API lo descarta al terminar.
 */
export function NuevaPage() {
  const navigate = useNavigate();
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

  // Por si se llega directo a /nueva: la API arranca mientras se lee el paso 1 (8.2).
  useEffect(() => {
    precalentarApi();
  }, []);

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

  const [arrastrando, setArrastrando] = useState(false);
  const ocupado = revisando || liquidando;

  const elegirArchivo = async (elegido: File | null) => {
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

  /** Arrastrar y soltar el archivo sobre el paso 2 (además del botón). */
  const sobreZona = (event: DragEvent<HTMLDivElement>) => {
    if (!event.dataTransfer.types.includes("Files")) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = ocupado ? "none" : "copy";
    if (!ocupado) setArrastrando(true);
  };

  const salirDeZona = (event: DragEvent<HTMLDivElement>) => {
    // Solo al salir de la zona, no al pasar sobre sus hijos.
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setArrastrando(false);
  };

  const soltar = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setArrastrando(false);
    if (ocupado) return;
    const soltado = archivoSoltado(event.dataTransfer.files);
    if (soltado instanceof File) {
      if (entrada.current) entrada.current.value = "";
      void elegirArchivo(soltado);
    } else {
      setProblemaArchivo(soltado);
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
      navigate(rutaResultado(respuesta.id), {
        state: { recienLiquidada: true, correo: respuesta.correo },
      });
    } catch (error) {
      setProblemaLiquidar(problemaDe(error));
    } finally {
      setLiquidando(false);
    }
  };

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
            <span id="etiqueta-mes" className={controls.srOnly}>
              Mes de la plantilla
            </span>
            <SelectorMes
              meses={meses}
              valor={mes}
              alCambiar={setMes}
              etiquetadoPor="etiqueta-mes"
            />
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
          <div
            className={`${estilos.zonaArchivo} ${arrastrando ? estilos.zonaActiva : ""} ${estilos.bloque}`}
            onDragEnter={sobreZona}
            onDragOver={sobreZona}
            onDragLeave={salirDeZona}
            onDrop={soltar}
          >
            <span className={estilos.archivo}>
              <input
                ref={entrada}
                id="archivo"
                className={controls.srOnly}
                type="file"
                accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                disabled={ocupado}
                onChange={(event) => void elegirArchivo(event.target.files?.[0] ?? null)}
              />
              <label className={estilos.botonSecundario} htmlFor="archivo">
                {archivo ? "Cambiar archivo" : "Elegir archivo"}
              </label>
            </span>
            <span className={estilos.nota} aria-live="polite">
              {revisando
                ? `Revisando ${archivo?.name ?? "el archivo"}…`
                : (archivo?.name ?? (arrastrando ? "Suelta el archivo aquí" : "o arrástralo aquí"))}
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
