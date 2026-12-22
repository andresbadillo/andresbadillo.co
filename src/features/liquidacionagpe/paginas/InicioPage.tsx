import { Link, useLocation } from "react-router-dom";
import { Seo } from "@/components/Seo/Seo";
import { TablaDesglose } from "../componentes/TablaDesglose";
import { EJEMPLO } from "../lib/ejemplo";
import { formatoPesos, nombreMes } from "../lib/formato";
import compartir from "../lib/compartir.json";
import { datosInicio } from "../lib/datosEstructurados";
import { PREGUNTAS } from "../lib/preguntas";
import { RUTAS } from "../lib/rutas";
import { useSesionAgpe } from "../sesion/SesionAgpe";
import estilos from "../estilos/Agpe.module.scss";

/**
 * Landing pública de la herramienta (5.2): qué hace, para quién, cómo se usa y un ejemplo de
 * resultado calculado con el motor real. No pide sesión.
 */
export function InicioPage() {
  const { sesion } = useSesionAgpe();
  const cuentaEliminada = Boolean(
    (useLocation().state as { cuentaEliminada?: boolean } | null)?.cuentaEliminada,
  );
  const accion = sesion ? "Ir a mi panel" : "Liquidar mi energía";

  return (
    <section className={`container ${estilos.pagina}`}>
      <Seo
        title={compartir.paginas.inicio.titulo}
        description={compartir.paginas.inicio.descripcion}
        image={compartir.imagen}
        imageAlt={compartir.imagenAlt}
        jsonLd={datosInicio()}
      />

      {cuentaEliminada ? (
        <p className={`${estilos.exito} ${estilos.confirmada}`} role="status">
          Tu cuenta se eliminó.
        </p>
      ) : null}
      <p className={estilos.eyebrow}>Liquidación AGPE</p>
      <h1 className={estilos.titulo}>Calcula la liquidación de tus excedentes de energía</h1>
      <p className={estilos.subtitulo}>
        Si tienes paneles solares u otra fuente renovable y le vendes excedentes a tu
        comercializador, sube la energía horaria de tu medidor y obtén el desglose del mes, paso a
        paso, como lo pide la Res. CREG 174 de 2021. Es gratis.
      </p>
      <div className={`${estilos.acciones} ${estilos.bloque}`}>
        <Link className={estilos.boton} to={RUTAS.panel}>
          {accion}
        </Link>
        <Link className={estilos.botonNeutro} to={RUTAS.metodologia}>
          Cómo se calcula
        </Link>
      </div>

      <div className={`${estilos.columnas} ${estilos.seccion}`}>
        <div>
          <h2 className={estilos.tituloSeccion}>Es para ti si</h2>
          <ul className={estilos.lista}>
            <li>Eres autogenerador a pequeña escala (AGPE): hasta 100 kW instalados.</li>
            <li>Generas con fuentes renovables (FNCER), por ejemplo paneles solares.</li>
            <li>
              Entregas excedentes a la red y no tienes un precio pactado con tu comercializador: se
              liquidan con el precio de bolsa de XM.
            </li>
          </ul>

          <div className={estilos.seccion}>
            <h2 className={estilos.tituloSeccion}>Cómo funciona</h2>
            <ol className={estilos.lista}>
              <li>Ingresa con tu correo, Google o Microsoft y registra tu cuenta (NIU).</li>
              <li>Descarga la plantilla del mes y pega la energía horaria de tu medidor.</li>
              <li>
                Súbela y escribe el CU y el Cvm,i,j de tu factura de ese mes: te explicamos dónde
                encontrarlos.
              </li>
              <li>
                Recibe el desglose hasta el valor de tus excedentes (VE), en pantalla y en PDF por
                correo.
              </li>
            </ol>
          </div>
        </div>

        <div className={estilos.tarjeta}>
          <h2 className={estilos.tituloSeccion}>Ejemplo de resultado</h2>
          <p className={estilos.nota}>
            Casa con {EJEMPLO.capacidadKw} kW de paneles, {nombreMes(EJEMPLO.periodo)}. CU{" "}
            {formatoPesos(EJEMPLO.cu)}/kWh y Cvm,i,j {formatoPesos(EJEMPLO.cvm)}/kWh.
          </p>
          <div className={estilos.bloque}>
            <TablaDesglose renglones={EJEMPLO.desglose} titulo="Desglose del ejemplo" />
          </div>
          <p className={estilos.aviso}>
            Cálculo de referencia, no reemplaza la factura oficial de tu comercializador.{" "}
            <Link className={estilos.enlace} to={RUTAS.metodologia}>
              Ver la metodología
            </Link>
          </p>
        </div>
      </div>

      <section className={estilos.seccion} aria-labelledby="preguntas">
        <h2 id="preguntas" className={estilos.tituloSeccion}>
          Preguntas frecuentes
        </h2>
        <div className={estilos.preguntas}>
          {PREGUNTAS.map(({ pregunta, respuesta }) => (
            <div key={pregunta}>
              <h3>{pregunta}</h3>
              <p>{respuesta}</p>
            </div>
          ))}
        </div>
      </section>

      <p className={`${estilos.nota} ${estilos.seccion}`}>
        Para usarla necesitas una cuenta. Qué datos se guardan y para qué está en la{" "}
        <Link className={estilos.enlace} to={RUTAS.politica}>
          política de tratamiento de datos
        </Link>
        .
      </p>
    </section>
  );
}
