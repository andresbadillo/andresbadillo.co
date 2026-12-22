import { Seo } from "@/components/Seo/Seo";
import { Link } from "react-router-dom";
import compartir from "../lib/compartir.json";
import { datosMetodologia } from "../lib/datosEstructurados";
import { RUTAS } from "../lib/rutas";
import estilos from "../estilos/Agpe.module.scss";

/** Fecha en que se revisó el texto vigente de las normas (ROADMAP §3.1). */
export const METODOLOGIA_REVISADA = "17 de diciembre de 2026";

/** Secciones, en orden: el índice y los títulos salen de aquí. */
export const SECCIONES = [
  { id: "que-calcula", titulo: "Qué calcula" },
  { id: "datos", titulo: "Datos que usa" },
  { id: "formula", titulo: "La fórmula, paso a paso" },
  { id: "asignacion", titulo: "Qué horas son Exc2" },
  { id: "tope", titulo: "Tope por precio de escasez" },
  { id: "estados", titulo: "Preliminar y provisional" },
  { id: "normas", titulo: "Normas" },
  { id: "limites", titulo: "Lo que no hace" },
] as const;

function Titulo({ id }: { id: (typeof SECCIONES)[number]["id"] }) {
  const seccion = SECCIONES.find((s) => s.id === id);
  return <h2 id={id}>{seccion?.titulo}</h2>;
}

/**
 * Metodología (7.1): cómo se calcula la liquidación, con las mismas fórmulas, etiquetas y
 * supuestos que el motor (`agpe_core.calculo`), el desglose en pantalla y el PDF. Pública.
 */
export function MetodologiaPage() {
  return (
    <section className={`container ${estilos.pagina} ${estilos.documento}`}>
      <Seo
        title={compartir.paginas.metodologia.titulo}
        description={compartir.paginas.metodologia.descripcion}
        image={compartir.imagen}
        imageAlt={compartir.imagenAlt}
        type="article"
        jsonLd={datosMetodologia()}
      />
      <p className={estilos.eyebrow}>Liquidación AGPE / metodología</p>
      <h1 className={estilos.titulo}>Cómo se calcula</h1>
      <p className={estilos.subtitulo}>
        Las fórmulas, los datos y las decisiones de interpretación detrás de cada liquidación. Es el
        mismo cálculo que ves en pantalla y en el PDF.
      </p>
      <p className={estilos.meta}>Normas revisadas el {METODOLOGIA_REVISADA}</p>

      <nav className={estilos.indice} aria-label="Contenido">
        <ol>
          {SECCIONES.map((s) => (
            <li key={s.id}>
              <a className={estilos.enlace} href={`#${s.id}`}>
                {s.titulo}
              </a>
            </li>
          ))}
        </ol>
      </nav>

      <Titulo id="que-calcula" />
      <p>
        La liquidación mensual de los excedentes de un autogenerador a pequeña escala (AGPE, hasta
        100 kW) con fuentes renovables (FNCER) que no tiene un precio pactado con su
        comercializador, según el art. 26 de la Res. CREG 174 de 2021, modificado por el art. 29 de
        la Res. CREG 101 072 de 2025.
      </p>
      <p>
        El resultado llega hasta el <strong>valor de los excedentes (VE)</strong>. Si el VE es
        positivo, es un saldo a tu favor; si es negativo, es un valor a pagar por la energía.
      </p>

      <Titulo id="datos" />
      <ul>
        <li>
          <strong>Tu archivo:</strong> la energía hora a hora del mes, la que tomaste de la red
          (kWhR, importación) y la que entregaste (kWhD, exportación). Se usa para calcular y se
          descarta: solo se guardan los totales del mes.
        </li>
        <li>
          <strong>Tu factura del mismo mes:</strong> el costo unitario (CU) y el costo de
          comercialización (Cvm,i,j), en pesos por kWh. Los dos cambian cada mes.
        </li>
        <li>
          <strong>XM:</strong> el precio de bolsa de cada hora y, para el tope, el precio de escasez
          de activación y el ponderado de cada día, y el precio de transacción en bolsa de las horas
          en que lo publica.
        </li>
      </ul>

      <Titulo id="formula" />
      <p>Con la energía de todo el mes:</p>
      <pre className={estilos.formula} role="region" aria-label="Fórmula del VE" tabIndex={0}>
        {`Imp  = Σ kWhR del mes          (importación)
Exp  = Σ kWhD del mes          (exportación)
Exc1 = mín(Exp, Imp)           (crédito de energía)
Exc2 = máx(0, Exp − Imp)       (excedentes sobre la importación)

VE = (Exc1 − Imp) × CU  −  Exc1 × Cvm,i,j  +  Σ Exc2ₕ × Pₕ`}
      </pre>
      <p>Cada término es un renglón del desglose, en el mismo orden:</p>
      <ol>
        <li>
          <strong>Crédito de energía permutado (Exc1):</strong> lo que entregaste hasta igualar lo
          que importaste. Se cruza kWh por kWh con tu consumo de la red.
        </li>
        <li>
          <strong>Energía neta a CU: (Exc1 − Imp) × CU.</strong> La importación que el crédito no
          alcanzó a cubrir, al CU de tu factura. Es cero cuando entregaste al menos lo que
          importaste.
        </li>
        <li>
          <strong>Comercialización del crédito: −Exc1 × Cvm,i,j.</strong> Por cada kWh permutado se
          cobra el costo de comercialización.
        </li>
        <li>
          <strong>Valoración horaria de Exc2 a precio de bolsa:</strong> cada kWh de Exc2 se paga al
          precio de bolsa de la hora en que se entregó (Pₕ), con el tope que se explica abajo.
        </li>
        <li>
          <strong>Valor de los excedentes (VE):</strong> la suma de los tres valores anteriores.
        </li>
      </ol>
      <p>
        Las horas van de 1 a 24: la hora 1 es de 00:00 a 01:00, como en los datos de XM. El cálculo
        no redondea en los pasos intermedios; solo se redondea al mostrar (energía en kWh, valores
        en pesos).
      </p>

      <Titulo id="asignacion" />
      <p>
        Como Exc2 se valora hora a hora, hay que decidir qué kWh entregados son Exc1 y cuáles son
        Exc2. El Anexo 4 de la Res. 101 072 de 2025 lo fija: se acumula la energía entregada{" "}
        <strong>desde la primera hora del mes</strong> y, en la hora en que el acumulado iguala o
        supera la importación del mes, empieza Exc2. En esa hora es Exc2 solo lo que pasa de la
        importación; en las horas siguientes, todo lo entregado.
      </p>
      <p>
        <strong>Ejemplo:</strong> importaste 500 kWh en el mes. El día 12, al empezar la hora 13,
        llevabas 480 kWh entregados, y en esa hora entregaste 30 kWh más. De esos 30 kWh, 20 kWh
        completan el crédito (Exc1) y 10 kWh son Exc2, valorados al precio de bolsa de esa hora.
        Desde la hora 14 del día 12 hasta el final del mes, todo lo que entregues es Exc2.
      </p>
      <p>
        Una alternativa sería repartir Exc2 entre todas las horas en proporción a lo entregado en
        cada una (a prorrata). La norma no la usa, así que la herramienta tampoco; queda en el
        código solo para comparar.
      </p>

      <Titulo id="tope" />
      <p>
        El parágrafo 1 del art. 25 de la Res. 174, modificado por la Res. CREG 101 097 de 2026,
        limita el precio en las horas de escasez. Con los datos diarios de XM, la herramienta lo
        aplica así en cada hora:
      </p>
      <pre
        className={estilos.formula}
        role="region"
        aria-label="Regla del tope por hora"
        tabIndex={0}
      >
        {`si precio de bolsa ≤ precio de escasez de activación del día:
    Pₕ = precio de bolsa
si precio de bolsa > precio de escasez de activación del día:
    Pₕ = mín(precio de bolsa, precio de transacción en bolsa)
    (si XM no publicó el de transacción: mín(precio de bolsa, escasez ponderado del día))`}
      </pre>
      <p>
        Una consecuencia que conviene conocer: el pago no siempre sube con el precio. En noviembre
        de 2026 la activación fue de $ 1.426,56/kWh. Una hora con precio de bolsa de $ 1.450,91, por
        encima, se valoró a $ 1.058,21, el precio de transacción de esa hora. En cambio, una hora a
        $ 1.400, por debajo de la activación, se habría valorado a $ 1.400.
      </p>
      <p>
        La definición del Anexo 4 también admite otra lectura: limitar siempre al precio de escasez
        ponderado, aunque el precio de bolsa no supere la activación. La herramienta usa la regla de
        arriba porque es la que dice el parágrafo y la que usa XM para liquidar la bolsa.
      </p>

      <Titulo id="estados" />
      <ul>
        <li>
          <strong>Preliminar:</strong> XM publica los precios de bolsa definitivos de un mes entre
          el 5 y el 7 del mes siguiente. Una liquidación hecha antes del día 8 usa precios que aún
          pueden cambiar. Vuelve a liquidar desde el día 8 para tener el valor con precios
          definitivos.
        </li>
        <li>
          <strong>Provisional:</strong> si alguna hora con Exc2 todavía no tiene precio de bolsa
          publicado (por ejemplo, al liquidar el mes en curso), esa hora se valora en $ 0 y se avisa
          cuáles son.
        </li>
      </ul>

      <Titulo id="normas" />
      <ul>
        <li>
          <strong>Res. CREG 174 de 2021</strong>, arts. 25 y 26: división de los excedentes y
          fórmula de liquidación de los AGPE.
        </li>
        <li>
          <strong>Res. CREG 101 072 de 2025</strong>, arts. 28 y 29 y anexos 3 y 4: modifican los
          arts. 25 y 26, y fijan el régimen de transición con precio de bolsa y la acumulación desde
          la primera hora del mes.
        </li>
        <li>
          <strong>Res. CREG 101 087 de 2025</strong>, art. 4: mantiene el precio de bolsa hasta que
          la CREG regule el traslado al precio promedio de contratos (MCm). A la fecha de revisión
          esa regulación no se ha expedido, por eso Exc2 se valora a precio de bolsa.
        </li>
        <li>
          <strong>Res. CREG 101 097 de 2026</strong>: precio de escasez de activación y tope en las
          horas de escasez.
        </li>
        <li>
          <strong>XM</strong>: precios de bolsa horarios, precios de escasez diarios y precio de
          transacción en bolsa, consultados en sus datos públicos.
        </li>
      </ul>

      <Titulo id="limites" />
      <ul>
        <li>
          Es un cálculo de referencia: no reemplaza la factura oficial de tu comercializador ni es
          asesoría legal o financiera.
        </li>
        <li>
          Llega hasta el VE. No calcula contribución, alumbrado público, otros cargos ni el total de
          la factura.
        </li>
        <li>
          Usa el CU y el Cvm,i,j que escribes. Si tu comercializador factura con otros valores, el
          resultado cambia en la misma proporción.
        </li>
        <li>
          Aplica a AGPE con FNCER sin precio pactado. Si vendes tus excedentes con un contrato a
          precio pactado, ese precio reemplaza el de bolsa y esta liquidación no aplica.
        </li>
      </ul>

      <div className={`${estilos.acciones} ${estilos.seccion}`}>
        <Link className={estilos.boton} to={RUTAS.panel}>
          Liquidar mi energía
        </Link>
        <Link className={estilos.botonNeutro} to={RUTAS.inicio}>
          Volver al inicio
        </Link>
      </div>
    </section>
  );
}
