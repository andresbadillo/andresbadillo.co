import { NavLink } from "react-router-dom";
import styles from "./AdminPage.module.scss";

const SECCIONES = [
  { to: "/admin/posts", nombre: "Publicaciones" },
  { to: "/admin/projects", nombre: "Proyectos" },
  { to: "/admin/agpe", nombre: "Usuarios AGPE" },
];

/** Secciones del admin. NavLink marca la actual con aria-current="page". */
export function AdminNav() {
  return (
    <nav className={styles.adminNav} aria-label="Secciones del admin">
      {SECCIONES.map(({ to, nombre }) => (
        <NavLink key={to} className={styles.adminNavLink} to={to}>{nombre}</NavLink>
      ))}
    </nav>
  );
}
