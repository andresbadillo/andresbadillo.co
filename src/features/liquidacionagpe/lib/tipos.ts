/**
 * Tipos del esquema `agpe` que usa el navegador. Solo las tablas que el usuario lee o escribe
 * con su sesión; precios y liquidaciones los escribe la API con la clave de servicio.
 * Fuente: supabase/migrations/20261217165849_agpe_schema.sql.
 */

export type TipoConsentimiento = "tratamiento_datos" | "novedades";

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
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}
