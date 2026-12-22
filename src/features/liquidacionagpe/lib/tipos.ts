/**
 * Tipos del esquema `agpe` que usa el navegador. Solo las tablas que el usuario lee o escribe
 * con su sesión (y la lista pública de agentes); precios y liquidaciones los escribe la API con la clave de servicio.
 * Fuente: supabase/migrations/20261217165849_agpe_schema.sql.
 */

/** `novedades` ya no se pide (D-036); queda en los registros anteriores. */
export type TipoConsentimiento = "tratamiento_datos" | "novedades";

/** Dueño de los activos de conexión. Opcional y ya no se pide en el registro (D-029). */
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
          operador_red: string | null;
          mercado: string | null;
          comercializador_codigo: string;
          comercializador_nombre: string;
          nivel_tension: number | null;
          capacidad_kw: number;
          propiedad_activo: PropiedadActivo | null;
          sin_precio_pactado: boolean;
          creado_en: string;
        };
        Insert: {
          niu: string;
          codigo_frontera_sic?: string | null;
          operador_red?: string | null;
          mercado?: string | null;
          comercializador_codigo: string;
          comercializador_nombre: string;
          nivel_tension?: number | null;
          capacidad_kw: number;
          propiedad_activo?: PropiedadActivo | null;
          sin_precio_pactado: boolean;
        };
        Update: never;
        Relationships: [];
      };
      /** Solo lectura para el dueño; la API inserta. Solo las columnas que lee el navegador. */
      liquidaciones: {
        Row: {
          id: number;
          usuario_id: string;
          periodo: string;
          modo: string;
          imp: number;
          exp: number;
          exc1: number;
          exc2: number;
          cu: number;
          cvm: number;
          energia_neta_cu: number;
          cobro_cvm: number;
          valor_exc2: number;
          ve: number;
          provisional: boolean;
          preliminar: boolean;
          avisos: unknown;
          creado_en: string;
          precios_cargados_en: string | null;
          motor_version: string;
        };
        Insert: never;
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
    Functions: {
      /** Elimina la cuenta de la sesión (D-036). */
      eliminar_mi_cuenta: { Args: never; Returns: undefined };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}
