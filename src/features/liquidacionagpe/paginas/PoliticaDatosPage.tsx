import { Seo } from "@/components/Seo/Seo";
import { siteUrl } from "@/data/site";
import { Link } from "react-router-dom";
import { POLITICA_FECHA, POLITICA_VERSION } from "../lib/consentimiento";
import { RESPONSABLE } from "../lib/responsable";
import { RUTAS } from "../lib/rutas";
import estilos from "../estilos/Agpe.module.scss";

/**
 * Política de tratamiento de datos de la herramienta, aprobada por Andrés el 2026-12-22. Si cambia el contenido de fondo, sube POLITICA_VERSION (también en
 * agpe/src/agpe_api/datos.py) para pedir de nuevo la autorización.
 */
export function PoliticaDatosPage() {
  return (
    <section className={`container ${estilos.pagina} ${estilos.documento}`}>
      <Seo
        title="Política de tratamiento de datos — Liquidación AGPE"
        description="Cómo se tratan los datos personales en la herramienta de liquidación AGPE."
      />
      <p className={estilos.eyebrow}>Liquidación AGPE / política de datos</p>
      <h1 className={estilos.titulo}>Política de tratamiento de datos</h1>
      <p className={estilos.meta}>
        Versión {POLITICA_VERSION} · vigente desde el {POLITICA_FECHA}
      </p>

      <h2>1. Responsable del tratamiento</h2>
      <ul>
        <li>Nombre: {RESPONSABLE.nombre}, persona natural</li>
        <li>Domicilio y dirección: {RESPONSABLE.direccion}</li>
        <li>Correo: {RESPONSABLE.correo}</li>
        <li>Sitio web: {siteUrl}</li>
      </ul>

      <h2>2. Marco legal</h2>
      <p>
        Ley 1581 de 2012, Decreto 1377 de 2013 (compilado en el Decreto 1074 de 2015) y demás normas
        colombianas sobre protección de datos personales.
      </p>

      <h2>3. Datos que se tratan</h2>
      <ul>
        <li>
          <strong>Cuenta:</strong> correo electrónico y el método de ingreso (código por correo,
          Google o Microsoft). Si ingresas con Google o Microsoft, solo se recibe tu correo, tu
          nombre y, con Google, la dirección de tu foto de perfil, que solo se muestra en tu panel;
          no se accede a tus archivos, contactos ni correos. Si ingresas con código por correo,
          puedes escribir tu nombre para el saludo del panel. También quedan la fecha de registro
          y la de tu última actividad.
        </li>
        <li>
          <strong>Cuenta/NIU de autogeneración:</strong> número de cuenta (NIU), empresa que te
          factura la energía, capacidad instalada y los demás datos técnicos que registres.
        </li>
        <li>
          <strong>Liquidaciones:</strong> los totales de cada mes (energía importada y exportada,
          excedentes y valores en pesos), el CU y el Cvm,i,j que escribes, la fecha de los precios
          de XM usados y la fecha del cálculo. Si liquidas un mes otra vez, se guarda una
          liquidación nueva y se conservan las anteriores.
        </li>
        <li>
          <strong>Envíos de correo:</strong> la fecha de cada envío del PDF, la liquidación a la que
          corresponde, si fue automático o lo pediste, y si salió bien. El PDF se arma en el momento
          y la herramienta no lo guarda; el proveedor de correo sí conserva por un tiempo los
          mensajes enviados (punto 9).
        </li>
        <li>
          <strong>Medidas horarias:</strong> la matriz de energía hora a hora que cargas en la
          plantilla se usa solo para calcular y <strong>se descarta</strong>; no se guarda.
        </li>
        <li>
          <strong>Autorizaciones:</strong> qué aceptaste, la versión de esta política, la fecha y la
          hora.
        </li>
        <li>
          <strong>Datos técnicos:</strong> registros de acceso y de seguridad (por ejemplo,
          dirección IP y navegador) que generan los proveedores de infraestructura, la verificación
          anti-robots al ingresar y estadísticas de visitas agregadas y sin cookies del sitio.
        </li>
      </ul>
      <p>No se piden datos sensibles. La herramienta está dirigida a mayores de edad.</p>

      <h2>4. Finalidades</h2>
      <ol>
        <li>Crear y proteger tu cuenta, y verificar tu identidad al ingresar.</li>
        <li>Calcular la liquidación de referencia de tus excedentes y guardar tu historial.</li>
        <li>Enviarte por correo el resultado (PDF) de cada liquidación.</li>
        <li>Atender tus consultas y reclamos.</li>
        <li>
          Prevenir abusos y mantener la seguridad del servicio, por ejemplo con límites de
          liquidaciones por hora y de correos por día.
        </li>
        <li>
          Medir el uso de la herramienta para mejorarla y darte soporte: cuántas personas la usan,
          hasta qué paso llegan, qué empresas les facturan y qué capacidad tienen. Para esto, el
          responsable consulta una lista con tu correo, tu nombre, las fechas de registro y de
          última actividad, el paso al que llegaste y cuántas liquidaciones has hecho. Esa lista no
          muestra tu NIU, tu energía ni valores en pesos.
        </li>
        <li>Conservar la prueba de tu autorización, como lo exige la ley.</li>
      </ol>
      <p>
        No se usan para enviarte publicidad ni boletines, y no se venden ni se ceden a terceros. El
        servicio es gratuito.
      </p>

      <h2>5. Encargados y transmisión internacional</h2>
      <p>
        Para prestar el servicio, los datos se alojan y procesan con estos proveedores, que actúan
        como encargados del tratamiento, con servidores principalmente en Estados Unidos:
      </p>
      <ul>
        <li>Supabase: base de datos y autenticación.</li>
        <li>Vercel: alojamiento de la web y del cálculo, y estadísticas de visitas.</li>
        <li>Resend: envío de los correos.</li>
        <li>Cloudflare: verificación anti-robots al ingresar.</li>
        <li>Google (Gmail): buzón donde se reciben tus consultas y reclamos.</li>
      </ul>
      <p>
        Estados Unidos figura entre los países con nivel adecuado de protección según la Circular
        Externa 005 de 2017 de la Superintendencia de Industria y Comercio. Al autorizar esta
        política, autorizas esa transmisión internacional.
      </p>
      <p>
        Si eliges ingresar con Google o Microsoft, esa empresa verifica tu identidad como
        responsable de los datos de la cuenta que tienes con ella, según su propia política de
        privacidad.
      </p>
      <p>
        Los precios de bolsa se consultan en los datos públicos de XM. A XM no se le envía ningún
        dato tuyo.
      </p>

      <h2>6. Almacenamiento en tu navegador</h2>
      <p>
        La herramienta guarda en tu navegador la sesión iniciada, para que no tengas que ingresar en
        cada visita, y, mientras ingresas, la página a la que volver y que aceptaste esta política.
        No usa cookies de publicidad ni de rastreo. Al cerrar sesión, la sesión guardada se borra.
      </p>

      <h2>7. Tus derechos</h2>
      <p>Como titular tienes derecho a (art. 8, Ley 1581 de 2012):</p>
      <ol>
        <li>Conocer, actualizar y rectificar tus datos.</li>
        <li>Pedir prueba de la autorización que diste.</li>
        <li>Saber qué uso se ha dado a tus datos.</li>
        <li>Presentar quejas ante la Superintendencia de Industria y Comercio (SIC).</li>
        <li>Revocar la autorización y pedir la supresión de tus datos.</li>
        <li>Acceder gratuitamente a tus datos.</li>
      </ol>

      <h2>8. Cómo ejercerlos</h2>
      <p>
        <strong>Eliminar tu cuenta:</strong> lo haces tú, en cualquier momento, con «Eliminar mi
        cuenta» en tu panel. Se borra de inmediato y equivale a revocar la autorización. También
        puedes pedirlo por correo.
      </p>
      <p>
        <strong>Lo demás:</strong> escribe a {RESPONSABLE.correo} con el asunto «Datos personales»,
        desde el correo de tu cuenta, e indica tu nombre, qué solicitas y los hechos o documentos
        que lo apoyen. Responde directamente el responsable, {RESPONSABLE.nombre}.
      </p>
      <ul>
        <li>
          Consultas: se responden en máximo diez (10) días hábiles. Si no es posible en ese plazo,
          te informaré el motivo y la respuesta llegará en máximo cinco (5) días hábiles más.
        </li>
        <li>
          Reclamos (corrección, actualización, supresión o incumplimiento): se responden en máximo
          quince (15) días hábiles, prorrogables ocho (8) días hábiles más avisándote el motivo. Si
          el reclamo está incompleto, te pediré completarlo en los cinco (5) días siguientes; si
          pasan dos (2) meses sin respuesta, se entenderá que desististe. Si no me corresponde
          resolverlo, lo trasladaré a quien corresponda en máximo dos (2) días hábiles y te avisaré.
        </li>
      </ul>
      <p>
        Antes de acudir a la SIC por una queja debes haber agotado este trámite (art. 16, Ley 1581
        de 2012).
      </p>

      <h2>9. Conservación</h2>
      <ul>
        <li>
          <strong>Mientras uses tu cuenta:</strong> se conservan tu perfil, tu Cuenta/NIU, tus
          liquidaciones, el registro de envíos y tus autorizaciones.
        </li>
        <li>
          <strong>Cuentas inactivas:</strong> si pasan doce (12) meses sin que uses la herramienta,
          tu cuenta y todos esos datos se eliminan <strong>sin aviso previo</strong>. Descarga antes
          los PDF que quieras conservar.
        </li>
        <li>
          <strong>Si eliminas tu cuenta:</strong> todos esos datos se borran de inmediato y no se
          pueden recuperar.
        </li>
        <li>
          <strong>Cuentas sin autorización:</strong> si una cuenta se crea y no se autoriza el
          tratamiento, se elimina después de siete (7) días.
        </li>
        <li>
          <strong>Prueba de la autorización:</strong> al eliminarse una cuenta, por cualquiera de
          estos motivos, se conserva durante dos (2) años solo la prueba de tus autorizaciones: una
          huella del correo (no el correo), la versión de la política, qué aceptaste y las fechas.
          No se usa para nada más y después se borra.
        </li>
        <li>
          <strong>Copias de los proveedores:</strong> sus copias de respaldo y registros técnicos se
          borran en sus propios plazos. El proveedor de correo conserva los mensajes enviados
          durante unos treinta (30) días.
        </li>
        <li>
          <strong>Consultas y reclamos por correo:</strong> hasta dos (2) años después del último
          contacto.
        </li>
      </ul>
      <p>
        Los PDF que ya recibiste quedan en tu correo. La base de datos estará vigente mientras la
        herramienta esté en servicio.
      </p>

      <h2>10. Seguridad</h2>
      <p>
        La conexión va cifrada (HTTPS), se ingresa sin contraseña de la herramienta, cada usuario
        solo puede ver sus propios datos, el responsable accede a ellos solo para las finalidades
        del punto 4 y las claves de administración no están en el navegador. Si
        ocurre un incidente que ponga en riesgo tus datos, se informará a la SIC y a los usuarios
        afectados.
      </p>

      <h2>11. Aportes voluntarios</h2>
      <p>
        Debajo de cada resultado puedes enviar un aporte voluntario por Bre-B. Se hace desde la app
        de tu banco: la herramienta no recibe ni guarda datos de pago, y aportar o no aportar no
        cambia nada de tu liquidación ni de tu cuenta. Lo que tu banco le muestre al receptor sobre
        la transferencia queda en los bancos, no en la herramienta.
      </p>

      <h2>12. Aviso sobre los resultados</h2>
      <p>
        La liquidación es un cálculo de referencia y no reemplaza la factura oficial de tu
        comercializador. Puedes ver cómo se calcula en la{" "}
        <Link className={estilos.enlace} to={RUTAS.metodologia}>
          metodología
        </Link>
        .
      </p>

      <h2>13. Cambios</h2>
      <p>
        Si esta política cambia de forma sustancial, la nueva versión se publicará aquí con su fecha
        y te pediremos autorizarla antes de seguir usando la herramienta.
      </p>
    </section>
  );
}
