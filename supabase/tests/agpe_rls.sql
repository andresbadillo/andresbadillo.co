-- Pruebas de RLS y grants del esquema agpe (Liquidación AGPE).
-- Cada usuario solo ve y escribe lo suyo; precios de solo lectura; frontera inmutable;
-- un usuario de la herramienta no gana permisos sobre las tablas de la web.
begin;

create extension if not exists pgtap with schema extensions;
select plan(35);

-- Datos de prueba (como postgres). El trigger crea los perfiles.
insert into auth.users (id, email, raw_app_meta_data) values
  ('00000000-0000-0000-0000-00000000a6e1', 'ana@example.com', '{"provider":"email","providers":["email"]}'),
  ('00000000-0000-0000-0000-00000000a6e2', 'beto@example.com', '{"provider":"google","providers":["google"]}');

insert into agpe.fronteras (
  usuario_id, niu, operador_red, comercializador_codigo, comercializador_nombre,
  nivel_tension, capacidad_kw, propiedad_activo, sin_precio_pactado
) values (
  '00000000-0000-0000-0000-00000000a6e2', 'B-1', 'ORX', 'CMX', 'Comercializador X', 1, 10, 'OR', true
);

insert into agpe.liquidaciones (
  usuario_id, frontera_id, periodo, modo, asignacion, regla_tope, imp, exp, exc1, exc2, cu, cvm,
  contrib_pct, ap_pct, energia_neta_cu, cobro_cvm, valor_exc2, ve, base_contrib_ap, contribucion,
  ap, total, motor_version, precios_cargados_en
)
select '00000000-0000-0000-0000-00000000a6e2', id, '2026-11-01', 'transicion_bolsa', 'cronologica',
  'activacion', 1, 1, 1, 0, 800, 60, 0, 0, 0, -60, 0, -60, 0, 0, 0, 60, '0.1.0', '2026-12-08'
from agpe.fronteras where niu = 'B-1';

-- La base real ya tiene precios de XM: no se pisa la fila si existe.
insert into agpe.precios_bolsa (fecha, hora, precio_bolsa, fuente) values ('2026-11-01', 1, 300, 'PrecBolsNaci')
on conflict do nothing;

select is(
  (select count(*) from agpe.perfiles where id in (
    '00000000-0000-0000-0000-00000000a6e1', '00000000-0000-0000-0000-00000000a6e2')),
  2::bigint,
  'el trigger crea un perfil por usuario nuevo'
);
select is(
  (select proveedor from agpe.perfiles where id = '00000000-0000-0000-0000-00000000a6e2'),
  'google',
  'el perfil guarda el proveedor de entrada'
);
select is(
  (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'agpe' and c.relkind = 'r' and not c.relrowsecurity),
  0::bigint,
  'todas las tablas de agpe tienen RLS'
);

-- Anónimo -----------------------------------------------------------------------------
set local role anon;
select ok((select count(*) from agpe.precios_bolsa) > 0, 'anon lee precios');
select throws_ok($$select count(*) from agpe.perfiles$$, '42501', null, 'anon no lee perfiles');
select throws_ok($$select count(*) from agpe.liquidaciones$$, '42501', null, 'anon no lee liquidaciones');
select throws_ok(
  $$insert into agpe.precios_bolsa (fecha, hora, precio_bolsa, fuente) values ('2026-11-01', 2, 1, 'x')$$,
  '42501', null, 'anon no escribe precios'
);
reset role;

-- Ana (usuario autenticado sin frontera) ----------------------------------------------
select set_config(
  'request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-00000000a6e1","role":"authenticated","app_metadata":{"provider":"email"}}',
  true
);
set local role authenticated;

select is((select count(*) from agpe.perfiles), 1::bigint, 'Ana ve solo su perfil');
select is((select count(*) from agpe.fronteras), 0::bigint, 'Ana no ve la frontera de Beto');
select is((select count(*) from agpe.liquidaciones), 0::bigint, 'Ana no ve las liquidaciones de Beto');
select ok((select count(*) from agpe.precios_bolsa) > 0, 'Ana lee precios');

select lives_ok($$update agpe.perfiles set nombre = 'Ana'$$, 'Ana edita su nombre');
select is((select nombre from agpe.perfiles), 'Ana', 'el nombre quedó guardado');
select throws_ok($$update agpe.perfiles set correo = 'otro@example.com'$$, '42501', null, 'Ana no edita su correo');

select lives_ok(
  $$insert into agpe.consentimientos (tipo, version_politica, aceptado) values ('tratamiento_datos', '2026-12', true)$$,
  'Ana registra su consentimiento'
);
select is(
  (select usuario_id::text from agpe.consentimientos),
  '00000000-0000-0000-0000-00000000a6e1',
  'el consentimiento queda a nombre de Ana'
);
select throws_ok(
  $$insert into agpe.consentimientos (usuario_id, tipo, version_politica, aceptado)
    values ('00000000-0000-0000-0000-00000000a6e2', 'novedades', '2026-12', true)$$,
  '42501', null, 'Ana no registra consentimientos a nombre de otro'
);
select throws_ok($$update agpe.consentimientos set aceptado = false$$, '42501', null, 'el consentimiento no se edita');
select throws_ok($$delete from agpe.consentimientos$$, '42501', null, 'el consentimiento no se borra');

select throws_ok(
  $$insert into agpe.fronteras (niu, comercializador_codigo, comercializador_nombre, nivel_tension, capacidad_kw,
      sin_precio_pactado)
    values ('A-1', 'CMX', 'Comercializador X', 1, 150, true)$$,
  '23514', null, 'la capacidad no puede superar 100 kW'
);
select throws_ok(
  $$insert into agpe.fronteras (niu, comercializador_codigo, comercializador_nombre, nivel_tension, capacidad_kw,
      sin_precio_pactado)
    values ('A-1', 'CMX', 'Comercializador X', 1, 5, false)$$,
  '23514', null, 'con precio libremente pactado no se registra'
);
select throws_ok(
  $$insert into agpe.fronteras (niu, comercializador_codigo, comercializador_nombre, nivel_tension, capacidad_kw,
      sin_precio_pactado)
    values ('B-1', 'CMX', 'Comercializador X', 1, 5, true)$$,
  '23505', null, 'la Cuenta/NIU es única por comercializador'
);
select lives_ok(
  $$insert into agpe.fronteras (niu, comercializador_codigo, comercializador_nombre, capacidad_kw,
      sin_precio_pactado)
    values ('B-1', 'CMY', 'Comercializador Y', 5, true)$$,
  'el mismo NIU con otro comercializador sí se registra (sin OR, activos ni nivel de tensión)'
);
select throws_ok(
  $$insert into agpe.fronteras (niu, comercializador_codigo, comercializador_nombre, nivel_tension, capacidad_kw,
      sin_precio_pactado)
    values ('A-2', 'CMX', 'Comercializador X', 1, 5, true)$$,
  '23505', null, 'una sola frontera por cuenta'
);
select is(
  (select operador_red is null and propiedad_activo is null and nivel_tension is null
     from agpe.fronteras where niu = 'B-1' and comercializador_codigo = 'CMY'),
  true,
  'Ana ve su frontera, guardada sin OR, activos ni nivel de tensión'
);
select throws_ok($$update agpe.fronteras set capacidad_kw = 50$$, '42501', null, 'la frontera no se edita');
select throws_ok($$delete from agpe.fronteras$$, '42501', null, 'la frontera no se borra');

select throws_ok(
  $$insert into agpe.liquidaciones (usuario_id, frontera_id, periodo, modo, asignacion, regla_tope, imp, exp,
      exc1, exc2, cu, cvm, contrib_pct, ap_pct, energia_neta_cu, cobro_cvm, valor_exc2, ve,
      base_contrib_ap, contribucion, ap, total, motor_version)
    select '00000000-0000-0000-0000-00000000a6e1', id, '2026-11-01', 'transicion_bolsa', 'cronologica',
      'activacion', 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, -1000000, 'falso'
    from agpe.fronteras$$,
  '42501', null, 'el usuario no inserta liquidaciones (solo la API)'
);
select throws_ok(
  $$insert into agpe.precios_bolsa (fecha, hora, precio_bolsa, fuente) values ('2026-11-01', 3, 1, 'x')$$,
  '42501', null, 'el usuario no escribe precios'
);
select throws_ok($$delete from agpe.precios_bolsa$$, '42501', null, 'el usuario no borra precios');

-- Aislamiento de la web: un usuario de la herramienta no es admin.
select throws_ok(
  $$insert into public.posts (slug, title_es, excerpt_es, published_at, display_order)
    values ('agpe-intruso', 'No', 'No', now(), 99999)$$,
  '42501', null, 'un usuario de la herramienta no escribe posts'
);
select throws_ok(
  $$insert into public.projects (slug) values ('agpe-intruso')$$,
  '42501', null, 'un usuario de la herramienta no escribe proyectos'
);
select is(
  has_function_privilege('agpe.crear_perfil()', 'EXECUTE'),
  false,
  'el usuario no ejecuta la función del trigger'
);
reset role;

-- Beto sigue viendo lo suyo -----------------------------------------------------------
select set_config(
  'request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-00000000a6e2","role":"authenticated","app_metadata":{"provider":"google"}}',
  true
);
set local role authenticated;
select is((select count(*) from agpe.liquidaciones), 1::bigint, 'Beto ve su liquidación');
select is((select count(*) from agpe.consentimientos), 0::bigint, 'Beto no ve los consentimientos de Ana');
reset role;

select * from finish();
rollback;
