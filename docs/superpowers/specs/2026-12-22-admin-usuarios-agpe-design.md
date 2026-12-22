# Usuarios AGPE en el admin

Aprobado por Andrés el 2026-12-22, con la lista de usuarios y el ajuste de la política.

**Para qué:** saber si la herramienta se usa, dónde se queda la gente y a quién darle soporte.

## Qué se ve en `/admin/agpe` (solo lectura)

- **Resumen:** usuarios, nuevos y activos en 30 días, liquidaciones (total y 30 días).
- **Embudo:** se registró → autorizó → registró su Cuenta/NIU → liquidó → liquidó 2 o más meses.
- **Tendencia:** registros y liquidaciones por semana (8 semanas, hora de Colombia).
- **Perfil de uso:** empresas que facturan, rangos de capacidad y método de ingreso.
- **Salud (30 días):** correos fallidos y liquidaciones con precios faltantes.
- **Lista:** correo, nombre, registro, última actividad, etapa y número de liquidaciones.

No salen de la base el NIU, la energía ni los valores en pesos. La cuenta admin no cuenta.
Las cuentas eliminadas desaparecen con su historial, así que los totales pueden bajar.

## Enfoques

1. **Función `agpe.admin_uso()` (elegido):** comprueba el rol admin y devuelve un JSON con solo esos datos.
2. Políticas RLS de lectura para el admin: más simple, pero abre las tablas completas (NIU, pesos).
3. Endpoint en la API de Python con la clave secreta: otra pieza que mantener, sin ventaja.

## Fuera de alcance

Registrar cálculos fallidos y descargas del PDF; exportar; acciones sobre usuarios.

## Política de datos

Nueva versión `2026-12-22`: agrega la finalidad de medir el uso y dar soporte, y aclara que el responsable
accede a los datos. Todos vuelven a autorizar al ingresar.

## Plan

1. Migración `agpe_admin_uso` y pruebas pgTAP (permisos, cifras, datos que no deben salir).
2. `src/lib/agpeUso.ts` (cálculos, con pruebas) y `AdminAgpePage.tsx`, ruta y enlaces.
3. Política: texto, versión en TypeScript y Python, pruebas y ROADMAP (D-037).
4. `npm run verify`, `pytest`, y revisión en el navegador contra el Supabase local.
