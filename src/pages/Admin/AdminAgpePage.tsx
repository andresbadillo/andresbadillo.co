import { Seo } from "@/components/Seo/Seo";
import { useAuth } from "@/context/AuthContext";
import {
  embudo,
  ETAPAS,
  etapaDe,
  formatoFecha,
  formatoSemana,
  metodosIngreso,
  porcentaje,
  principales,
  resumen,
  type AgpeUso,
  type Conteo,
} from "@/lib/agpeUso";
import { supabase } from "@/lib/supabaseClient";
import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AdminNav } from "./AdminNav";
import styles from "./AdminPage.module.scss";
import uso from "./AdminAgpePage.module.scss";

function Barra({ valor, maximo }: { valor: number; maximo: number }) {
  return (
    <span className={uso.riel} aria-hidden="true">
      {valor > 0 ? <span className={uso.barra} style={{ width: `${(valor / maximo) * 100}%` }} /> : null}
    </span>
  );
}

/** Barras con su número. `base`: total sobre el que se calcula el porcentaje. */
function Barras({ conteos, base }: { conteos: readonly Conteo[]; base: number }) {
  if (base === 0) return <p className={styles.empty}>Sin datos todavía.</p>;
  return (
    <ul className={uso.barras}>
      {conteos.map(({ nombre, total }) => (
        <li key={nombre}>
          <span className={uso.etiqueta}>
            <span>{nombre}</span>
            <span className={uso.numero}>{total} · {porcentaje(total, base)}</span>
          </span>
          <Barra valor={total} maximo={base} />
        </li>
      ))}
    </ul>
  );
}

function Panel({ datos }: { datos: AgpeUso }) {
  const { usuarios, semanas, empresas, capacidades, salud } = datos;
  const cifras = resumen(datos);
  const conCuenta = capacidades.reduce((suma, c) => suma + c.total, 0);
  const maximo = Math.max(1, ...semanas.flatMap((s) => [s.registros, s.liquidaciones]));

  return (
    <>
      <section className={uso.bloque} aria-labelledby="uso-resumen">
        <h2 className={uso.subtitulo} id="uso-resumen">Resumen</h2>
        <dl className={uso.cifras}>
          <div><dt>Usuarios</dt><dd>{cifras.usuarios}</dd></div>
          <div><dt>Nuevos, 30 días</dt><dd>{cifras.nuevos}</dd></div>
          <div><dt>Activos, 30 días</dt><dd>{cifras.activos}</dd></div>
          <div>
            <dt>Liquidaciones</dt>
            <dd>
              {cifras.liquidaciones}
              <span className={uso.detalle}>{salud.liquidaciones} en 30 días</span>
            </dd>
          </div>
        </dl>
      </section>

      <section className={uso.bloque} aria-labelledby="uso-embudo">
        <h2 className={uso.subtitulo} id="uso-embudo">Hasta dónde llegan</h2>
        <Barras conteos={embudo(usuarios)} base={usuarios.length} />
      </section>

      <section className={uso.bloque} aria-labelledby="uso-semanas">
        <h2 className={uso.subtitulo} id="uso-semanas">Por semana</h2>
        <table className={`${uso.tabla} ${uso.semanas}`}>
          <thead>
            <tr>
              <th scope="col">Desde el</th>
              <th scope="col">Registros</th>
              <th scope="col">Liquidaciones</th>
            </tr>
          </thead>
          <tbody>
            {semanas.map((s) => (
              <tr key={s.semana}>
                <th className={uso.fecha} scope="row">{formatoSemana(s.semana)}</th>
                {[s.registros, s.liquidaciones].map((valor, i) => (
                  <td key={i}>
                    <span className={uso.celdaBarra}>
                      <span className={uso.numero}>{valor}</span>
                      <Barra valor={valor} maximo={maximo} />
                    </span>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className={`${uso.bloque} ${uso.columnas}`} aria-label="Perfil de uso">
        <div>
          <h2 className={uso.subtitulo}>Empresa que les factura</h2>
          <Barras conteos={principales(empresas, 6)} base={conCuenta} />
        </div>
        <div>
          <h2 className={uso.subtitulo}>Capacidad instalada</h2>
          <Barras conteos={capacidades} base={conCuenta} />
        </div>
        <div>
          <h2 className={uso.subtitulo}>Método de ingreso</h2>
          <Barras conteos={metodosIngreso(usuarios)} base={usuarios.length} />
        </div>
        <div>
          <h2 className={uso.subtitulo}>Fallas, 30 días</h2>
          <ul className={uso.barras}>
            <li className={uso.etiqueta}>
              <span>Correos que no salieron</span>
              <span className={uso.numero}>{salud.correos_fallidos} de {salud.correos}</span>
            </li>
            <li className={uso.etiqueta}>
              <span>Liquidaciones con precios faltantes</span>
              <span className={uso.numero}>{salud.sin_precio} de {salud.liquidaciones}</span>
            </li>
          </ul>
        </div>
      </section>

      <section className={uso.bloque} aria-labelledby="uso-usuarios">
        <h2 className={uso.subtitulo} id="uso-usuarios">Usuarios</h2>
        {usuarios.length === 0 ? (
          <p className={styles.empty}>Nadie se ha registrado todavía.</p>
        ) : (
          <div className={uso.desplazable} role="region" aria-labelledby="uso-usuarios" tabIndex={0}>
            <table className={uso.tabla}>
              <thead>
                <tr>
                  <th scope="col">Usuario</th>
                  <th scope="col">Etapa</th>
                  <th scope="col">Liquidaciones</th>
                  <th scope="col">Registro</th>
                  <th scope="col">Última actividad</th>
                </tr>
              </thead>
              <tbody>
                {usuarios.map((u) => (
                  <tr key={u.id}>
                    <th scope="row">
                      {u.nombre ?? u.correo}
                      {u.nombre ? <span className={uso.detalle}>{u.correo}</span> : null}
                    </th>
                    <td>{ETAPAS[etapaDe(u)]}</td>
                    <td className={uso.numero}>{u.liquidaciones}</td>
                    <td className={uso.fecha}>{formatoFecha(u.registrado_en)}</td>
                    <td className={uso.fecha}>{formatoFecha(u.ultima_actividad)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}

export function AdminAgpePage() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const [datos, setDatos] = useState<AgpeUso | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const cargar = useCallback(async () => {
    setLoading(true);
    setError("");
    const { data, error: queryError } = await supabase.schema("agpe").rpc("admin_uso");
    if (queryError || !data) {
      setError("No se pudieron cargar los datos de uso. Verifica la sesión e inténtalo de nuevo.");
    } else {
      setDatos(data);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  const logout = async () => {
    await signOut();
    navigate("/admin/login", { replace: true });
  };

  return (
    <section className={`container ${styles.page}`}>
      <Seo title="Usuarios AGPE admin — Andres Badillo" description="Uso de la herramienta Liquidación AGPE." noindex />
      <div className={styles.headingRow}>
        <div>
          <p className={styles.eyebrow}>Consola editorial / usuarios AGPE</p>
          <h1 className={styles.title}>Usuarios AGPE</h1>
          <p className={styles.subtitle}>
            Quién usa Liquidación AGPE y hasta dónde llega. Las cuentas eliminadas no aparecen y la tuya no cuenta.
          </p>
        </div>
        <div className={styles.rowActions}>
          <button className={styles.button} type="button" disabled={loading} onClick={() => void cargar()}>
            {loading ? "Actualizando…" : "Actualizar"}
          </button>
        </div>
      </div>

      <AdminNav />

      <div className={styles.shell}>
        <div className={styles.panel}>
          {error ? <p className={styles.error} role="alert">{error}</p> : null}
          {loading && !datos ? <p aria-live="polite">Cargando datos de uso…</p> : null}
          {datos ? <Panel datos={datos} /> : null}
        </div>

        <aside className={styles.statusRail} aria-label="Estado de la sesión">
          <span className={styles.statusLabel}>Sesión</span>
          <span className={`${styles.statusValue} ${styles.statusOk}`}>Autorizada</span>
          <span className={styles.statusLabel}>Cuenta</span>
          <span className={styles.statusValue}>{user?.email ?? "—"}</span>
          <span className={styles.statusLabel}>Rol</span>
          <span className={styles.statusValue}>admin</span>
          <button className={styles.linkAction} type="button" onClick={() => void logout()}>Cerrar sesión</button>
        </aside>
      </div>
    </section>
  );
}
