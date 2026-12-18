import { Seo } from "@/components/Seo/Seo";
import { useCallback, useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { Avisos } from "../componentes/Avisos";
import { TablaDesglose } from "../componentes/TablaDesglose";
import { TintoBreb } from "../componentes/TintoBreb";
import { descargarPdf, enviarPorCorreo, guardarArchivo } from "../lib/api";
import { type AvisoCorreo, avisoDeCorreo, envioDeEstado, recienLiquidada } from "../lib/correo";
import { capitalizar, formatoFecha, nombreMes } from "../lib/formato";
import { problemaDe } from "../lib/nueva";
import {
  desgloseDe,
  estadoDe,
  idDeRuta,
  leerLiquidacion,
  leerMasReciente,
  type LiquidacionGuardada,
} from "../lib/resultado";
import { RUTAS, rutaResultado } from "../lib/rutas";
import estilos from "../estilos/Agpe.module.scss";

type Estado = LiquidacionGuardada | "cargando" | "no_existe" | "error";

/** Avisos que ya explica la marca «Provisional» o «Preliminar» de arriba. */
const AVISOS_DE_LA_MARCA = new Set(["precios_preliminares", "horas_sin_precio"]);

/** Pesos por kWh con dos decimales: «$ 850,25/kWh». */
function pesosKwh(valor: number): string {
  const texto = new Intl.NumberFormat("es-CO", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(valor);
  return `$ ${texto}/kWh`;
}

/**
 * Resultado de una liquidación guardada (5.6): `/liquidacionagpe/resultado/:id`. Se llega al
 * liquidar o desde el historial. RLS: si el id no es del usuario, se ve como «no existe».
 */
export function ResultadoPage() {
  const id = idDeRuta(useParams().id);
  const [estado, setEstado] = useState<Estado>(id ? "cargando" : "no_existe");
  const [masReciente, setMasReciente] = useState<{ id: number; creado_en: string } | null>(null);
  const [descargando, setDescargando] = useState(false);
  const ubicacion = useLocation();
  const navigate = useNavigate();
  // Al llegar desde «Liquidar»: «Tu liquidación está lista» y lo que pasó con el correo
  // automático, una sola vez (el estado de la navegación se limpia abajo).
  const [llegada] = useState(() => ({
    lista: recienLiquidada(ubicacion.state),
    correo: avisoDeCorreo(envioDeEstado(ubicacion.state)),
  }));
  // Solo para «Enviármelo por correo».
  const [avisoCorreo, setAvisoCorreo] = useState<AvisoCorreo | null>(null);
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    if (ubicacion.state) navigate(ubicacion.pathname, { replace: true, state: null });
  }, [ubicacion.state, ubicacion.pathname, navigate]);

  const reenviar = async () => {
    if (!id) return;
    setEnviando(true);
    setAvisoCorreo(null);
    try {
      const { para } = await enviarPorCorreo(id);
      setAvisoCorreo({ tipo: "exito", texto: `Te enviamos el PDF a ${para}.` });
    } catch (error) {
      setAvisoCorreo({ tipo: "nota", texto: problemaDe(error).mensaje });
    } finally {
      setEnviando(false);
    }
  };
  const [errorPdf, setErrorPdf] = useState<string | null>(null);

  const bajarPdf = async () => {
    if (!id) return;
    setDescargando(true);
    setErrorPdf(null);
    try {
      const { archivo, nombre } = await descargarPdf(id);
      guardarArchivo(archivo, nombre);
    } catch (error) {
      setErrorPdf(problemaDe(error).mensaje);
    } finally {
      setDescargando(false);
    }
  };

  const cargar = useCallback(() => {
    if (!id) return;
    setEstado("cargando");
    setMasReciente(null);
    leerLiquidacion(id)
      .then((l) => {
        setEstado(l ?? "no_existe");
        // Si falla, solo se pierde el aviso: el resultado se muestra igual.
        if (l) leerMasReciente(l).then(setMasReciente, () => undefined);
      })
      .catch(() => setEstado("error"));
  }, [id]);

  useEffect(cargar, [cargar]);

  const volver = (
    <Link className={estilos.enlace} to={RUTAS.panel}>
      Volver al panel
    </Link>
  );

  if (estado === "cargando" || estado === "no_existe" || estado === "error") {
    return (
      <section className={`container ${estilos.pagina}`}>
        <Seo title="Resultado — Liquidación AGPE" description="Resultado del mes." noindex />
        <p className={estilos.eyebrow}>Liquidación AGPE / resultado</p>
        <h1 className={estilos.titulo}>Resultado</h1>
        {estado === "cargando" ? (
          <p className={estilos.subtitulo} aria-live="polite">
            Cargando la liquidación…
          </p>
        ) : estado === "no_existe" ? (
          <p className={estilos.subtitulo}>No encontramos esa liquidación en tu cuenta. {volver}</p>
        ) : (
          <div className={`${estilos.acciones} ${estilos.bloque}`}>
            <p className={estilos.error} role="alert">
              No pudimos cargar la liquidación.
            </p>
            <button className={estilos.enlace} type="button" onClick={cargar}>
              Reintentar
            </button>
          </div>
        )}
      </section>
    );
  }

  const l = estado;
  const marca = estadoDe(l);
  const mes = capitalizar(nombreMes(l.periodo));

  return (
    <section className={`container ${estilos.pagina}`}>
      <Seo title={`${mes} — Liquidación AGPE`} description="Resultado del mes." noindex />
      <p className={estilos.eyebrow}>Liquidación AGPE / resultado</p>
      <h1 className={estilos.titulo}>{mes}</h1>
      <p className={estilos.subtitulo}>
        Así se calcula el valor de tus excedentes del mes. {volver}
      </p>
      {llegada.lista ? (
        // Mismo grid que el resultado: el aviso ocupa el ancho de la columna del desglose.
        <div className={`${estilos.columnas} ${estilos.bloque}`}>
          <div className={estilos.liquidacionLista} role="status">
            <p className={estilos.liquidacionListaTitulo}>
              Tu liquidación de {nombreMes(l.periodo)} está lista
            </p>
            {llegada.correo ? <p className={estilos.nota}>{llegada.correo.texto}</p> : null}
          </div>
        </div>
      ) : null}

      <div className={`${estilos.columnas} ${estilos.seccion}`}>
        <div>
          {masReciente ? (
            <p className={estilos.provisional}>
              <strong>Hay una liquidación más reciente de este mes</strong>, calculada el{" "}
              {formatoFecha(masReciente.creado_en)}. Esta es una versión anterior.{" "}
              <Link className={estilos.enlace} to={rutaResultado(masReciente.id)}>
                Ver la más reciente
              </Link>
            </p>
          ) : null}
          {marca ? (
            <p className={estilos.provisional}>
              <strong>{marca.etiqueta}.</strong> {marca.texto}
            </p>
          ) : null}
          <div className={estilos.bloque}>
            <TablaDesglose
              renglones={desgloseDe(l)}
              titulo={`Desglose de ${nombreMes(l.periodo)}`}
            />
          </div>
          <Avisos avisos={l.avisos.filter((a) => !AVISOS_DE_LA_MARCA.has(a.codigo))} />
          <p className={estilos.aviso}>
            Cálculo de referencia, no reemplaza la factura oficial de tu comercializador.{" "}
            <Link className={estilos.enlace} to={RUTAS.metodologia}>
              Cómo se calcula
            </Link>
          </p>
        </div>

        <div className={estilos.tarjeta}>
          <h2 className={estilos.tituloSeccion}>Datos usados</h2>
          <dl className={estilos.datos}>
            <div>
              <dt>CU de la factura</dt>
              <dd>{pesosKwh(l.cu)}</dd>
            </div>
            <div>
              <dt>Cvm,i,j de la factura</dt>
              <dd>{pesosKwh(l.cvm)}</dd>
            </div>
            <div>
              <dt>Precios de bolsa de XM</dt>
              <dd>
                {l.precios_cargados_en
                  ? `Consultados el ${formatoFecha(l.precios_cargados_en)}`
                  : "Sin fecha"}
              </dd>
            </div>
            <div>
              <dt>Calculada</dt>
              <dd>{formatoFecha(l.creado_en)}</dd>
            </div>
          </dl>
          <p className={estilos.aviso}>Versión del motor de cálculo: {l.motor_version}.</p>
        </div>
      </div>

      <div className={`${estilos.acciones} ${estilos.bloque}`}>
        <button
          className={estilos.boton}
          type="button"
          disabled={descargando}
          onClick={() => void bajarPdf()}
        >
          {descargando ? "Preparando el PDF…" : "Descargar PDF"}
        </button>
        <button
          className={estilos.botonSecundario}
          type="button"
          disabled={enviando}
          onClick={() => void reenviar()}
        >
          {enviando ? "Enviando…" : "Enviármelo por correo"}
        </button>
        <Link className={estilos.botonNeutro} to={RUTAS.nueva}>
          Nueva liquidación
        </Link>
        <Link className={estilos.botonNeutro} to={RUTAS.panel}>
          Volver al panel
        </Link>
      </div>
      {/* El margen va en el contenedor: .exito, .nota y .error lo ponen en 0. */}
      {avisoCorreo || errorPdf ? (
        <div className={estilos.bloque}>
          {avisoCorreo ? (
            <p
              className={avisoCorreo.tipo === "exito" ? estilos.exito : estilos.nota}
              role="status"
            >
              {avisoCorreo.texto}
            </p>
          ) : null}
          {errorPdf ? (
            <p className={estilos.error} role="alert">
              {errorPdf}
            </p>
          ) : null}
        </div>
      ) : null}
      <TintoBreb />
    </section>
  );
}
