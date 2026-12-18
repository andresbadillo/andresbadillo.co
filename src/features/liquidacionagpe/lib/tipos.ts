/**
 * Tipos del esquema `agpe` que usa el navegador. Solo las tablas que el usuario lee o escribe
 * con su sesión (y la lista pública de agentes); precios y liquidaciones los escribe la API con la clave de servicio.
 * Fuente: supabase/migrations/20261217165849_agpe_schema.sql.
 */

export type TipoConsentimiento = "tratamiento_datos" | "novedades";

/** Dueño de los activos de conexión de la frontera. */
export type PropiedadActivo = "OR" | "usuario";

export interface AgpeDatabase {
  __InternalSupabase: {
    PostgrestVersion: "14.17";
  };
  agpe: {
    Tables: {
      perfiles: {
        Row: {
          id: string;
          correo: string;
          nombre: string | null;
          proveedor: string | null;
          creado_en: string;
        };
        Insert: never;
        Update: { nombre?: string | null };
        Relationships: [];
      };
      consentimientos: {
        Row: {
          id: number;
          usuario_id: string;
          tipo: TipoConsentimiento;
          version_politica: string;
          aceptado: boolean;
          registrado_en: string;
        };
        Insert: {
          tipo: TipoConsentimiento;
          version_politica: string;
          aceptado: boolean;
        };
        Update: never;
        Relationships: [];
      };
      fronteras: {
        Row: {
          id: number;
          usuario_id: string;
          niu: string;
          codigo_frontera_sic: string | null;
          operador_red: string;
          mercado: string | null;
          comercializador_codigo: string;
          comercializador_nombre: string;
          nivel_tension: number;
          capacidad_kw: number;
          propiedad_activo: PropiedadActivo;
          sin_precio_pactado: boolean;
          creado_en: string;
        };
        Insert: {
          niu: string;
          codigo_frontera_sic?: string | null;
          operador_red: string;
          mercado?: string | null;
          comercializador_codigo: string;
          comercializador_nombre: string;
          nivel_tension: number;
          capacidad_kw: number;
          propiedad_activo: PropiedadActivo;
          sin_precio_pactado: boolean;
        };
        Update: never;
        Relationships: [];
      };
      agentes: {
        Row: {
          codigo: string;
          nombre: string;
          actividad: string;
          estado: string;
          fuente: string;
          cargado_en: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}
