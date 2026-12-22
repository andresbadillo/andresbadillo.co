import {
  ETAPAS,
  etapaDe,
  formatoFecha,
  ordenar,
  type ColumnaUsuarios,
  type OrdenUsuarios,
  type UsuarioUso,
} from "@/lib/agpeUso";
import { useMemo, useState } from "react";
import uso from "./AdminAgpePage.module.scss";

const COLUMNAS: readonly { id: ColumnaUsuarios; titulo: string }[] = [
  { id: "usuario", titulo: "Usuario" },
  { id: "etapa", titulo: "Etapa" },
  { id: "liquidaciones", titulo: "Liquidaciones" },
  { id: "registro", titulo: "Registro" },
  { id: "actividad", titulo: "Última actividad" },
];

export function TablaUsuarios({ usuarios }: { usuarios: readonly UsuarioUso[] }) {
  /* El mismo orden en que los entrega la base. */
  const [orden, setOrden] = useState<OrdenUsuarios>({ columna: "actividad", ascendente: false });
  const filas = useMemo(() => ordenar(usuarios, orden), [usuarios, orden]);

  /* Otra columna: los nombres empiezan por la A; lo demás, por lo mayor o más reciente. */
  const ordenarPor = (columna: ColumnaUsuarios) =>
    setOrden((actual) => ({
      columna,
      ascendente: actual.columna === columna ? !actual.ascendente : columna === "usuario",
    }));

  return (
    <table className={uso.tabla}>
      <thead>
        <tr>
          {COLUMNAS.map(({ id, titulo }) => {
            const sentido =
              orden.columna === id ? (orden.ascendente ? "ascending" : "descending") : undefined;
            return (
              <th key={id} scope="col" aria-sort={sentido}>
                <button className={uso.ordenar} type="button" onClick={() => ordenarPor(id)}>
                  {titulo}
                  <svg className={uso.flechas} viewBox="0 0 8 12" aria-hidden="true">
                    <path d="M4 0 8 5H0z" />
                    <path d="M4 12 0 7h8z" />
                  </svg>
                </button>
              </th>
            );
          })}
        </tr>
      </thead>
      <tbody>
        {filas.map((u) => (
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
  );
}
