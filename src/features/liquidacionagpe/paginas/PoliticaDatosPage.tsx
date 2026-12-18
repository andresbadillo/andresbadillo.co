import { Seo } from "@/components/Seo/Seo";
import { siteUrl } from "@/data/site";
import { Link } from "react-router-dom";
import { POLITICA_FECHA, POLITICA_VERSION } from "../lib/consentimiento";
import { RUTAS } from "../lib/rutas";
import estilos from "../estilos/Agpe.module.scss";

/**
 * Política de tratamiento de datos de la herramienta. PROVISIONAL: pendiente de revisión legal.
 * Si cambia el contenido de fondo, sube POLITICA_VERSION para pedir de nuevo la autorización.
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
      <p className={estilos.provisional} role="note">
        <strong>Documento provisional, pendiente de revisión legal.</strong> Puede cambiar; si
        cambia, te pediremos de nuevo la autorización al ingresar.
      </p>

      <h2>1. Responsable del tratamiento</h2>
      <p>
        Raúl Andrés Badillo Jaimes, persona natural, con domicilio en Bucaramanga, Colombia. Los
        canales de contacto (correo y teléfono) son los mismos de la{" "}
        <Link className={estilos.enlace} to="/privacy-policy">
          política de privacidad del sitio
        </Link>
        . Sitio web: {siteUrl}.
      </p>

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
          puedes escribir tu nombre para el saludo del panel.
        </li>
        <li>
          <strong>Cuenta/NIU de autogeneración:</strong> número de cuenta (NIU), empresa que te
          factura la energía, capacidad instalada y los demás datos técnicos que registres.
        </li>
        <li>
          <strong>Liquidaciones:</strong> los totales de cada mes (energía importada y exportada,
          excedentes, valores en pesos) y los parámetros que ingreses (CU, Cvm, contribución y
          alumbrado público).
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
          dirección IP y navegador) que generan los proveedores de infraestructura.
        </li>
      </ul>
      <p>No se piden datos sensibles. La herramienta está dirigida a mayores de edad.</p>

      <h2>4. Finalidades</h2>
      <ol>
        <li>Crear y proteger tu cuenta, y verificar tu identidad al ingresar.</li>
        <li>Calcular la liquidación de referencia de tus excedentes y guardar tu historial.</li>
        <li>Enviarte por correo el resultado (PDF) de cada liquidación.</li>
        <li>Atender tus consultas y reclamos.</li>
        <li>Prevenir abusos y mantener la seguridad del servicio.</li>
        <li>Solo si lo autorizas aparte: enviarte novedades de la herramienta.</li>
      </ol>
      <p>
        Tus datos no se venden ni se ceden a terceros. El servicio es gratuito y no se usa con fines
        publicitarios.
      </p>

      <h2>5. Encargados y transferencia internacional</h2>
      <p>
        Para prestar el servicio, los datos se alojan y procesan con proveedores que actúan como
        encargados, con servidores fuera de Colombia (principalmente en Estados Unidos): Supabase
        (base de datos y autenticación), Vercel (alojamiento de la web y del cálculo), Resend (envío
        de correos), y Google o Microsoft si ingresas con ellos. Al autorizar esta política,
        autorizas esa transmisión internacional.
      </p>

      <h2>6. Tus derechos</h2>
      <p>Como titular puedes:</p>
      <ul>
        <li>Conocer, actualizar y rectificar tus datos.</li>
        <li>Pedir prueba de la autorización que diste.</li>
        <li>Saber qué uso se ha dado a tus datos.</li>
        <li>Revocar la autorización y pedir que se borren tu cuenta y tus datos.</li>
        <li>Presentar quejas ante la Superintendencia de Industria y Comercio.</li>
      </ul>

      <h2>7. Cómo ejercerlos</h2>
      <p>
        Escribe por los canales de contacto indicados en el punto 1. Las consultas se responden en
        máximo 10 días hábiles y los reclamos en máximo 15 días hábiles, según los artículos 14 y 15
        de la Ley 1581 de 2012.
      </p>

      <h2>8. Conservación</h2>
      <p>
        Los datos se conservan mientras tengas tu usuario. Si pides borrarlo, se eliminan tu perfil,
        tu Cuenta/NIU, tus liquidaciones y tus autorizaciones, salvo lo que una norma obligue a
        conservar.
      </p>

      <h2>9. Aviso sobre los resultados</h2>
      <p>
        La liquidación es un cálculo de referencia y no reemplaza la factura oficial de tu
        comercializador. Ver la{" "}
        {/* La metodología llega en la Fase 6; mientras tanto el enlace lleva al inicio de la herramienta. */}
        <Link className={estilos.enlace} to={RUTAS.inicio}>
          página de la herramienta
        </Link>
        .
      </p>
    </section>
  );
}
