-- Eliminar la cuenta, plazos de conservación y prueba de la autorización (D-036).
begin;

create extension if not exists pgtap with schema extensions;
select plan(20);

insert into auth.users (id, email, raw_app_meta_data, created_at, last_sign_in_at) values
  ('00000000-0000-0000-0000-00000000b001', 'Elimina@example.com', '{"provider":"email"}', now(), now()),
  ('00000000-0000-0000-0000-00000000b002', 'inactiva@example.com', '{"provider":"email"}', now() - interval '20 months', now() - interval '13 months'),
  ('00000000-0000-0000-0000-00000000b003', 'activa@example.com', '{"provider":"email"}', now() - interval '20 months', now() - interval '11 months'),
  ('00000000-0000-0000-0000-00000000b004', 'consesion@example.com', '{"provider":"email"}', now() - interval '20 months', now() - interval '13 months'),
  ('00000000-0000-0000-0000-00000000b005', 'sinautorizar@example.com', '{"provider":"email"}', now() - interval '8 days', now() - interval '8 days'),
  ('00000000-0000-0000-0000-00000000b006', 'reciente@example.com', '{"provider":"email"}', now() - interval '2 days', now() - interval '2 days'),
  ('00000000-0000-0000-0000-00000000b007', 'admin@example.com', '{"provider":"email","role":"admin"}', now() - interval '30 months', now() - interval '20 months');

insert into auth.sessions (id, user_id, created_at, updated_at) values
  ('00000000-0000-0000-0000-00000000c004', '00000000-0000-0000-0000-00000000b004', now() - interval '13 months', now() - interval '1 day');

insert into agpe.consentimientos (usuario_id, tipo, version_politica, aceptado, registrado_en) values
  ('00000000-0000-0000-0000-00000000b001', 'tratamiento_datos', 'v1', true, now()),
  ('00000000-0000-0000-0000-00000000b002', 'tratamiento_datos', 'v1', true, now() - interval '20 months'),
  ('00000000-0000-0000-0000-00000000b003', 'tratamiento_datos', 'v1', true, now() - interval '20 months'),
  ('00000000-0000-0000-0000-00000000b004', 'tratamiento_datos', 'v1', true, now() - interval '20 months');

insert into agpe.fronteras (usuario_id, niu, comercializador_codigo, comercializador_nombre, capacidad_kw, sin_precio_pactado)
values ('00000000-0000-0000-0000-00000000b001', 'E-1', 'CMX', 'Comercializador X', 5, true);

-- Permisos -----------------------------------------------------------------------------
select is(has_function_privilege('anon', 'agpe.eliminar_mi_cuenta()', 'EXECUTE'), false, 'anon no elimina cuentas');
select is(has_function_privilege('authenticated', 'agpe.purgar_datos()', 'EXECUTE'), false, 'el usuario no ejecuta la limpieza');
select is(has_table_privilege('authenticated', 'agpe.pruebas_autorizacion', 'SELECT'), false, 'el usuario no lee las pruebas');
select is(has_table_privilege('service_role', 'agpe.pruebas_autorizacion', 'DELETE'), false, 'la API no borra pruebas');

-- El usuario elimina su cuenta -----------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000b001","role":"authenticated"}', true);
set local role authenticated;
select lives_ok('select agpe.eliminar_mi_cuenta()', 'el usuario elimina su cuenta');
reset role;

select is((select count(*) from auth.users where id = '00000000-0000-0000-0000-00000000b001'), 0::bigint, 'ya no existe en Auth');
select is((select count(*) from agpe.perfiles where id = '00000000-0000-0000-0000-00000000b001'), 0::bigint, 'ni su perfil');
select is((select count(*) from agpe.fronteras where niu = 'E-1'), 0::bigint, 'ni su Cuenta/NIU');
select is((select count(*) from agpe.consentimientos where usuario_id = '00000000-0000-0000-0000-00000000b001'), 0::bigint, 'ni sus autorizaciones');
select is((select count(*) from auth.users where id = '00000000-0000-0000-0000-00000000b003'), 1::bigint, 'las demás cuentas siguen');
select is(
  (select count(*) from agpe.pruebas_autorizacion
   where correo_sha256 = encode(sha256('elimina@example.com'::bytea), 'hex') and version_politica = 'v1' and aceptado),
  1::bigint,
  'queda la prueba, con la huella del correo en minúsculas'
);

-- El admin de la web no se puede eliminar por aquí ----------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000b007","role":"authenticated"}', true);
set local role authenticated;
select throws_ok('select agpe.eliminar_mi_cuenta()', '42501', null, 'el admin no elimina su cuenta desde la herramienta');
reset role;

-- Limpieza diaria ------------------------------------------------------------------------
insert into agpe.pruebas_autorizacion (correo_sha256, tipo, version_politica, aceptado, registrado_en, cuenta_eliminada_en) values
  (repeat('a', 64), 'tratamiento_datos', 'v0', true, now() - interval '3 years', now() - interval '25 months'),
  (repeat('b', 64), 'tratamiento_datos', 'v0', true, now() - interval '3 years', now() - interval '23 months');

select lives_ok('select agpe.purgar_datos()', 'la limpieza corre');
select is((select count(*) from auth.users where id = '00000000-0000-0000-0000-00000000b002'), 0::bigint, 'borra la cuenta con 13 meses sin actividad');
select is(
  (select count(*) from auth.users where id in ('00000000-0000-0000-0000-00000000b003', '00000000-0000-0000-0000-00000000b004')),
  2::bigint,
  'conserva la de 11 meses y la que tiene la sesión en uso'
);
select is((select count(*) from auth.users where id = '00000000-0000-0000-0000-00000000b005'), 0::bigint, 'borra la que nunca autorizó, a los 7 días');
select is((select count(*) from auth.users where id = '00000000-0000-0000-0000-00000000b006'), 1::bigint, 'conserva la recién creada');
select is((select count(*) from auth.users where id = '00000000-0000-0000-0000-00000000b007'), 1::bigint, 'nunca borra al admin');
select is(
  (select string_agg(left(correo_sha256, 1), '') from agpe.pruebas_autorizacion where version_politica = 'v0'),
  'b',
  'borra las pruebas de más de 2 años y conserva las demás'
);
select is((select count(*) from cron.job where jobname = 'agpe-purgar-datos'), 1::bigint, 'la limpieza está programada');

select * from finish();
rollback;
