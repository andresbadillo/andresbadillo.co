/** Uso de Liquidación AGPE para /admin/agpe (D-037). Los datos los entrega `agpe.admin_uso()`. */

export interface UsuarioUso {
  id: string;
  correo: string;
  nombre: string | null;
  proveedor: string | null;
  registrado_en: string;
  ultima_actividad: string;
  autorizo: boolean;
  tiene_cuenta: boolean;
  liquidaciones: number;
  /** Meses distintos liquidados. */
  meses: number;
}

export interface Conteo {
  nombre: string;
  total: number;
}

export interface SemanaUso {
  /** Lunes de la semana, AAAA-MM-DD, en hora de Colombia. */
  semana: string;
  registros: number;
  liquidaciones: number;
}

export interface AgpeUso {
  generado_en: string;
  usuarios: UsuarioUso[];
  semanas: SemanaUso[];
  empresas: Conteo[];
  capacidades: Conteo[];
  /** Últimos 30 días. */
  salud: {
    liquidaciones: number;
    sin_precio: number;
    correos: number;
    correos_fallidos: number;
  };
}

/** Etapas en orden: cada una supone las anteriores. */
export const ETAPAS = [
  "Se registró",
  "Autorizó sus datos",
  "Registró su Cuenta/NIU",
  "Liquidó un mes",
  "Liquidó 2 o más meses",
] as const;

const DIAS_30_MS = 30 * 24 * 60 * 60 * 1000;

/** Posición en ETAPAS de la etapa más avanzada del usuario. */
export function etapaDe(usuario: UsuarioUso): number {
  if (usuario.meses >= 2) return 4;
  if (usuario.liquidaciones > 0) return 3;
  if (usuario.tiene_cuenta) return 2;
  return usuario.autorizo ? 1 : 0;
}

export type ColumnaUsuarios = "usuario" | "etapa" | "liquidaciones" | "registro" | "actividad";

export interface OrdenUsuarios {
  columna: ColumnaUsuarios;
  ascendente: boolean;
}

const alfabetico = new Intl.Collator("es", { sensitivity: "base", numeric: true });

const COMPARAR: Record<ColumnaUsuarios, (a: UsuarioUso, b: UsuarioUso) => number> = {
  /* Por lo que se ve en la celda: el nombre o, si no tiene, el correo. */
  usuario: (a, b) => alfabetico.compare(a.nombre ?? a.correo, b.nombre ?? b.correo),
  etapa: (a, b) => etapaDe(a) - etapaDe(b),
  liquidaciones: (a, b) => a.liquidaciones - b.liquidaciones,
  registro: (a, b) => Date.parse(a.registrado_en) - Date.parse(b.registrado_en),
  actividad: (a, b) => Date.parse(a.ultima_actividad) - Date.parse(b.ultima_actividad),
};

/** Copia ordenada; los empates conservan el orden en que llegaron. */
export function ordenar(
  usuarios: readonly UsuarioUso[],
  { columna, ascendente }: OrdenUsuarios,
): UsuarioUso[] {
  const signo = ascendente ? 1 : -1;
  return [...usuarios].sort((a, b) => signo * COMPARAR[columna](a, b));
}

/** Cuántos usuarios llegaron al menos a cada etapa. */
export function embudo(usuarios: readonly UsuarioUso[]): Conteo[] {
  return ETAPAS.map((nombre, i) => ({
    nombre,
    total: usuarios.filter((u) => etapaDe(u) >= i).length,
  }));
}

export function resumen({ usuarios, generado_en }: AgpeUso) {
  const desde = Date.parse(generado_en) - DIAS_30_MS;
  return {
    usuarios: usuarios.length,
    nuevos: usuarios.filter((u) => Date.parse(u.registrado_en) >= desde).length,
    activos: usuarios.filter((u) => Date.parse(u.ultima_actividad) >= desde).length,
    liquidaciones: usuarios.reduce((suma, u) => suma + u.liquidaciones, 0),
  };
}

const PROVEEDORES: Record<string, string> = {
  email: "Código por correo",
  google: "Google",
  azure: "Microsoft",
};

export function metodosIngreso(usuarios: readonly UsuarioUso[]): Conteo[] {
  const totales = new Map<string, number>();
  for (const { proveedor } of usuarios) {
    const nombre = PROVEEDORES[proveedor ?? ""] ?? proveedor ?? "Sin dato";
    totales.set(nombre, (totales.get(nombre) ?? 0) + 1);
  }
  return [...totales].map(([nombre, total]) => ({ nombre, total })).sort((a, b) => b.total - a.total);
}

/** Deja las primeras `maximo` y suma el resto en «Otras». */
export function principales(conteos: readonly Conteo[], maximo: number): Conteo[] {
  if (conteos.length <= maximo) return [...conteos];
  const resto = conteos.slice(maximo).reduce((suma, c) => suma + c.total, 0);
  return [...conteos.slice(0, maximo), { nombre: "Otras", total: resto }];
}

export function porcentaje(parte: number, total: number): string {
  return total > 0 ? `${Math.round((parte / total) * 100)} %` : "—";
}

const fecha = new Intl.DateTimeFormat("es-CO", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "America/Bogota",
});
const diaMes = new Intl.DateTimeFormat("es-CO", { day: "numeric", month: "short", timeZone: "UTC" });

export const formatoFecha = (iso: string): string => fecha.format(new Date(iso));
/** Para fechas sin hora (AAAA-MM-DD): no se corren de día por la zona horaria. */
export const formatoSemana = (dia: string): string => diaMes.format(new Date(`${dia}T00:00:00Z`));
