# Datos personales: qué hacer (D-036)

Guía interna para cumplir la política publicada en `/liquidacionagpe/politica-datos`. Responde Andrés, como responsable del tratamiento.

## Plazos que cumple la base sola

`agpe.purgar_datos()` corre todos los días a las 3:00 a. m. (pg_cron, tarea `agpe-purgar-datos`):

| Qué                                                        | Cuándo se borra |
| ---------------------------------------------------------- | --------------- |
| Cuenta sin actividad (ingreso, sesión en uso, liquidación) | 12 meses        |
| Cuenta que nunca autorizó el tratamiento                   | 7 días          |
| Prueba de autorización de una cuenta eliminada             | 2 años          |

La cuenta del admin de la web nunca se borra por esta vía. Para revisar las últimas corridas:

```sql
select start_time, status, return_message from cron.job_run_details order by start_time desc limit 10;
```

## Solicitudes de los titulares

Llegan al correo publicado, con el asunto «Datos personales».

1. Comprueba que escriben desde el correo de la cuenta. Si no, pide que lo hagan.
2. Anota la fecha de recibo. Consultas: 10 días hábiles (más 5 si avisas el motivo). Reclamos: 15 días hábiles (más 8 si avisas el motivo).
3. Si el reclamo está incompleto, pide lo que falta dentro de los 5 días siguientes. A los 2 meses sin respuesta se entiende que desistió.
4. Si piden eliminar la cuenta, pueden hacerlo en el panel; si no pueden entrar, bórrala en Supabase > Authentication > Users. La prueba de la autorización se guarda sola.
5. Si piden prueba de una autorización de una cuenta ya eliminada:

```sql
select tipo, version_politica, aceptado, registrado_en, cuenta_eliminada_en
from agpe.pruebas_autorizacion
where correo_sha256 = agpe.huella_correo('correo@ejemplo.com');
```

6. Guarda el correo y la respuesta hasta 2 años después del último contacto.

## Si hay un incidente de seguridad

Un incidente es cualquier acceso, pérdida o divulgación no autorizada de datos: una clave filtrada, alguien que ve datos de otro, una base expuesta.

1. **Contener:** cambia la clave afectada (Supabase, Vercel, Resend), cierra el registro o apaga la herramienta si hace falta.
2. **Anotar:** cuándo pasó y cuándo se detectó, qué datos, cuántas personas y qué se hizo. No borres registros.
3. **Informar a la SIC:** la Ley 1581 de 2012 (art. 17, literal n) obliga a reportarlo. El plazo que ha fijado la SIC es de 15 días hábiles desde que se detecta; confirma el canal y el plazo vigentes en [sic.gov.co](https://www.sic.gov.co) antes de reportar.
4. **Avisar a los afectados:** qué pasó, qué datos y qué pueden hacer.
5. **Corregir:** arregla la causa y deja una decisión en el [ROADMAP](ROADMAP.md).

## Si cambia la política

1. Cambia el texto en `PoliticaDatosPage.tsx`.
2. Si el cambio es de fondo (datos, finalidades, encargados, plazos), sube `POLITICA_VERSION` en `src/features/liquidacionagpe/lib/consentimiento.ts` y en `agpe/src/agpe_api/datos.py`. Cada usuario vuelve a autorizar al ingresar.
