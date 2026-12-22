-- D-036: eliminar la cuenta, plazos de conservación y prueba de la autorización.
--
-- - El usuario elimina su cuenta desde la herramienta: se borra de Auth y, en cascada, todo lo
--   suyo en agpe (perfil, Cuenta/NIU, liquidaciones, envíos y autorizaciones).
-- - Antes de borrar un perfil, por la vía que sea, se copia la prueba de sus autorizaciones con
--   la huella SHA-256 del correo (sin el correo ni otros datos). Se conserva 2 años.
-- - Cada día se borran las cuentas sin actividad en 12 meses, las que nunca autorizaron el
--   tratamiento (a los 7 días) y las pruebas vencidas.
-- - La cuenta del admin de la web (app_metadata.role = 'admin') nunca se borra por aquí.

create table agpe.pruebas_autorizacion (
  id bigint generated always as identity primary key,
  correo_sha256 text not null check (correo_sha256 ~ '^[0-9a-f]{64}$'),
  tipo text not null,
  version_politica text not null,
  aceptado boolean not null,
  registrado_en timestamptz not null,
  cuenta_eliminada_en timestamptz not null default now()
);
create index pruebas_autorizacion_correo on agpe.pruebas_autorizacion (correo_sha256);
create index pruebas_autorizacion_eliminada on agpe.pruebas_autorizacion (cuenta_eliminada_en);
comment on table agpe.pruebas_autorizacion is
  'Prueba de las autorizaciones de cuentas ya eliminadas (Ley 1581 de 2012, arts. 8 y 17). Solo la huella del correo. Se borra a los 2 años.';

alter table agpe.pruebas_autorizacion enable row level security;
revoke all on agpe.pruebas_autorizacion from public, anon, authenticated, service_role;
grant select on agpe.pruebas_autorizacion to service_role;

-- Huella del correo, en minúsculas y sin espacios alrededor.
create function agpe.huella_correo(correo text)
returns text
language sql
immutable
set search_path = ''
as $$
  select encode(sha256(convert_to(lower(btrim(correo)), 'UTF8')), 'hex');
$$;
revoke all on function agpe.huella_correo(text) from public, anon, authenticated;

create function agpe.conservar_prueba_autorizacion()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into agpe.pruebas_autorizacion (correo_sha256, tipo, version_politica, aceptado, registrado_en)
  select agpe.huella_correo(old.correo), c.tipo, c.version_politica, c.aceptado, c.registrado_en
  from agpe.consentimientos c
  where c.usuario_id = old.id;
  return old;
end;
$$;
revoke all on function agpe.conservar_prueba_autorizacion() from public, anon, authenticated;

create trigger agpe_conservar_prueba
before delete on agpe.perfiles
for each row execute function agpe.conservar_prueba_autorizacion();

-- La llama el usuario con su sesión: solo puede borrar la suya.
create function agpe.eliminar_mi_cuenta()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  yo uuid := (select auth.uid());
begin
  if yo is null then
    raise exception 'Se necesita una sesión.' using errcode = '42501';
  end if;
  if exists (select 1 from auth.users u where u.id = yo and u.raw_app_meta_data ->> 'role' = 'admin') then
    raise exception 'La cuenta de administración no se elimina desde la herramienta.' using errcode = '42501';
  end if;
  delete from auth.users where id = yo;
end;
$$;
revoke all on function agpe.eliminar_mi_cuenta() from public, anon;
grant execute on function agpe.eliminar_mi_cuenta() to authenticated;

-- Limpieza diaria. Actividad: ingresar, tener la sesión en uso, liquidar o autorizar.
create function agpe.purgar_datos()
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  inactivas integer;
  sin_autorizar integer;
  pruebas integer;
begin
  delete from auth.users u
  where u.raw_app_meta_data ->> 'role' is distinct from 'admin'
    and greatest(
      u.created_at,
      u.last_sign_in_at,
      (select max(greatest(s.updated_at, s.refreshed_at at time zone 'utc')) from auth.sessions s where s.user_id = u.id),
      (select max(l.creado_en) from agpe.liquidaciones l where l.usuario_id = u.id),
      (select max(c.registrado_en) from agpe.consentimientos c where c.usuario_id = u.id)
    ) < now() - interval '12 months';
  get diagnostics inactivas = row_count;

  delete from auth.users u
  where u.raw_app_meta_data ->> 'role' is distinct from 'admin'
    and u.created_at < now() - interval '7 days'
    and not exists (
      select 1 from agpe.consentimientos c
      where c.usuario_id = u.id and c.tipo = 'tratamiento_datos' and c.aceptado
    );
  get diagnostics sin_autorizar = row_count;

  delete from agpe.pruebas_autorizacion where cuenta_eliminada_en < now() - interval '2 years';
  get diagnostics pruebas = row_count;

  return jsonb_build_object('inactivas', inactivas, 'sin_autorizar', sin_autorizar, 'pruebas', pruebas);
end;
$$;
revoke all on function agpe.purgar_datos() from public, anon, authenticated, service_role;

-- Todos los días a las 8:00 UTC (3:00 a. m. en Colombia).
create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule('agpe-purgar-datos', '0 8 * * *', 'select agpe.purgar_datos()');
