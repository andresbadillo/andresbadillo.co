-- Uso de la herramienta para /admin/agpe (D-037). Compara contra lo que ya haya en la base.
begin;

create extension if not exists pgtap with schema extensions;
select plan(14);

insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data, created_at, last_sign_in_at) values
  ('00000000-0000-0000-0000-00000000d001', 'admin-uso@example.com', '{"provider":"email","role":"admin"}', '{}', now(), now());

create function pg_temp.uso() returns jsonb language plpgsql as $$
declare r jsonb;
begin
  perform set_config('request.jwt.claims',
    '{"sub":"00000000-0000-0000-0000-00000000d001","role":"authenticated","app_metadata":{"role":"admin"}}', true);
  set local role authenticated;
  r := agpe.admin_uso();
  reset role;
  return r;
end $$;
create temp table antes as select pg_temp.uso() as uso;

insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data, created_at, last_sign_in_at) values
  ('00000000-0000-0000-0000-00000000d002', 'uso@example.com', '{"provider":"google"}', '{"full_name":"Ana Uso"}', now() - interval '40 days', now() - interval '35 days'),
  ('00000000-0000-0000-0000-00000000d003', 'nuevo@example.com', '{"provider":"email"}', '{}', now(), null);
insert into agpe.consentimientos (usuario_id, tipo, version_politica, aceptado, registrado_en) values
  ('00000000-0000-0000-0000-00000000d002', 'tratamiento_datos', 'v1', true, now() - interval '40 days');
insert into agpe.fronteras (usuario_id, niu, comercializador_codigo, comercializador_nombre, capacidad_kw, sin_precio_pactado)
values ('00000000-0000-0000-0000-00000000d002', 'SECRETO-77', 'ZZUSO', 'Empresa de Prueba Uso', 10, true);
insert into agpe.liquidaciones (
  usuario_id, frontera_id, periodo, modo, asignacion, regla_tope, imp, exp, exc1, exc2, cu, cvm,
  contrib_pct, ap_pct, energia_neta_cu, cobro_cvm, valor_exc2, ve, base_contrib_ap, contribucion,
  ap, total, motor_version, precios_cargados_en, horas_sin_precio
)
select '00000000-0000-0000-0000-00000000d002', f.id, m.periodo::date, 'transicion_bolsa', 'cronologica',
  'activacion', 1, 1, 1, 0, 800, 60, 0, 0, 0, -60, 0, -60, 0, 0, 0, 987654, '0.1.0', '2026-12-08', m.sin_precio
from agpe.fronteras f,
  (values ('2026-10-01', 0), ('2026-11-01', 0), ('2026-11-01', 3)) as m (periodo, sin_precio)
where f.niu = 'SECRETO-77';
insert into agpe.envios_correo (usuario_id, liquidacion_id, motivo, estado)
select usuario_id, min(id), 'liquidar', 'fallo' from agpe.liquidaciones
where usuario_id = '00000000-0000-0000-0000-00000000d002' group by usuario_id;

create temp table despues as select pg_temp.uso() as uso;
create temp table ana as
  select u from despues, jsonb_array_elements(uso -> 'usuarios') u where u ->> 'correo' = 'uso@example.com';

-- Permisos
select is(has_function_privilege('anon', 'agpe.admin_uso()', 'EXECUTE'), false, 'anon no la ejecuta');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000d002","role":"authenticated","user_metadata":{"role":"admin"}}', true);
set local role authenticated;
select throws_ok('select agpe.admin_uso()', '42501', null, 'un usuario no la ejecuta, aunque edite sus metadatos');
reset role;
select set_config('request.jwt.claims', '', true);
set local role authenticated;
select throws_ok('select agpe.admin_uso()', '42501', null, 'sin sesión no responde');
reset role;

-- Cifras
select is(
  (select jsonb_array_length(d.uso -> 'usuarios') - jsonb_array_length(a.uso -> 'usuarios') from antes a, despues d),
  2, 'suma los 2 usuarios nuevos');
select is(
  (select count(*) from despues, jsonb_array_elements(uso -> 'usuarios') u where u ->> 'correo' = 'admin-uso@example.com'),
  0::bigint, 'no cuenta al admin');
select is((select u ->> 'nombre' from ana), 'Ana Uso', 'usa el nombre de Google');
select is((select (u ->> 'liquidaciones')::int from ana), 3, 'cuenta las 3 liquidaciones');
select is((select (u ->> 'meses')::int from ana), 2, 'de 2 meses distintos');
select ok((select (u ->> 'ultima_actividad')::timestamptz = now() from ana), 'liquidar cuenta como actividad');
select is(
  (select (d.uso #>> '{semanas,7,liquidaciones}')::int - (a.uso #>> '{semanas,7,liquidaciones}')::int from antes a, despues d),
  3, 'las suma en la semana actual');
select is((select jsonb_array_length(uso -> 'semanas') from despues), 8, 'devuelve 8 semanas');
select is(
  (select (d.uso #>> '{capacidades,1,total}')::int - (a.uso #>> '{capacidades,1,total}')::int from antes a, despues d),
  1, '10 kW cae en el rango de 5 a 10');
select is(
  (select array[
    (d.uso #>> '{salud,correos_fallidos}')::int - (a.uso #>> '{salud,correos_fallidos}')::int,
    (d.uso #>> '{salud,sin_precio}')::int - (a.uso #>> '{salud,sin_precio}')::int] from antes a, despues d),
  array[1, 1], 'cuenta el correo fallido y la liquidación con horas sin precio');
select ok((select uso::text !~ 'SECRETO-77|987654' from despues), 'no salen el NIU ni los pesos');

select * from finish();
rollback;
