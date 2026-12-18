-- Liquidación AGPE (/liquidacionagpe): esquema propio `agpe` en el proyecto de la web.
--
-- Aislado de `public` (posts, projects). Reglas:
-- - RLS en todas las tablas. Cada usuario lee y escribe solo lo suyo.
-- - Precios y agentes: lectura pública; escribe solo service_role (job de XM).
-- - Liquidaciones: el dueño solo lee; inserta la API con service_role.
-- - Frontera: el dueño la registra una vez; sin update ni delete.
-- - Consentimientos: historial; el dueño inserta y lee, sin editar ni borrar.
-- Nada aquí concede permisos sobre `public`: el admin de la web sigue dependiendo de
-- app_metadata.role = 'admin', que un usuario no puede modificar.

create schema if not exists agpe;
comment on schema agpe is 'Liquidación AGPE (/liquidacionagpe). Datos de usuarios de la herramienta y precios de XM.';

revoke all on schema agpe from public;
grant usage on schema agpe to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------------------
-- Perfiles: uno por usuario de Auth, creado por trigger al registrarse.
-- ---------------------------------------------------------------------------------------
create table agpe.perfiles (
  id uuid primary key references auth.users (id) on delete cascade,
  correo text not null,
  nombre text check (nombre is null or char_length(nombre) between 1 and 120),
  proveedor text,
  creado_en timestamptz not null default now()
);
comment on table agpe.perfiles is 'Un perfil por usuario de Auth. El dueño lee y edita su nombre.';

create function agpe.crear_perfil()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into agpe.perfiles (id, correo, proveedor)
  values (new.id, coalesce(new.email, ''), new.raw_app_meta_data ->> 'provider')
  on conflict (id) do nothing;
  return new;
end;
$$;
revoke all on function agpe.crear_perfil() from public, anon, authenticated;

create trigger agpe_crear_perfil
after insert on auth.users
for each row execute function agpe.crear_perfil();

-- ---------------------------------------------------------------------------------------
-- Consentimientos: registro histórico; gana el último por tipo.
-- ---------------------------------------------------------------------------------------
create table agpe.consentimientos (
  id bigint generated always as identity primary key,
  usuario_id uuid not null default auth.uid() references agpe.perfiles (id) on delete cascade,
  tipo text not null check (tipo in ('tratamiento_datos', 'novedades')),
  version_politica text not null check (char_length(version_politica) between 1 and 40),
  aceptado boolean not null,
  registrado_en timestamptz not null default now()
);
create index consentimientos_usuario_tipo on agpe.consentimientos (usuario_id, tipo, registrado_en desc);
comment on table agpe.consentimientos is 'Historial de consentimientos con versión de la política. Sin update ni delete.';

-- ---------------------------------------------------------------------------------------
-- Fronteras: una por cuenta, inmutable tras el registro.
-- ---------------------------------------------------------------------------------------
create table agpe.fronteras (
  id bigint generated always as identity primary key,
  usuario_id uuid not null unique default auth.uid() references agpe.perfiles (id) on delete cascade,
  niu text not null check (niu ~ '^[A-Za-z0-9-]{1,30}$'),
  codigo_frontera_sic text check (codigo_frontera_sic is null or codigo_frontera_sic ~ '^[A-Za-z0-9-]{1,30}$'),
  operador_red text not null check (char_length(operador_red) between 1 and 20),
  mercado text check (mercado is null or char_length(mercado) between 1 and 80),
  comercializador_codigo text not null check (char_length(comercializador_codigo) between 1 and 20),
  comercializador_nombre text not null check (char_length(comercializador_nombre) between 1 and 160),
  nivel_tension smallint not null check (nivel_tension between 1 and 4),
  capacidad_kw numeric(7, 3) not null check (capacidad_kw > 0 and capacidad_kw <= 100),
  propiedad_activo text not null check (propiedad_activo in ('OR', 'usuario')),
  sin_precio_pactado boolean not null check (sin_precio_pactado),
  creado_en timestamptz not null default now(),
  unique (operador_red, niu)
);
comment on table agpe.fronteras is 'Frontera AGPE (≤ 100 kW). Una por cuenta; el dueño la registra una vez y no la edita.';
comment on column agpe.fronteras.sin_precio_pactado is 'El usuario declaró que no vende a un precio libremente pactado (condición para usar la herramienta).';

-- ---------------------------------------------------------------------------------------
-- Liquidaciones: solo totales; la matriz horaria nunca se guarda.
-- ---------------------------------------------------------------------------------------
create table agpe.liquidaciones (
  id bigint generated always as identity primary key,
  usuario_id uuid not null references agpe.perfiles (id) on delete cascade,
  frontera_id bigint not null references agpe.fronteras (id) on delete cascade,
  periodo date not null check (extract(day from periodo) = 1),
  modo text not null check (modo in ('transicion_bolsa', 'mcm')),
  asignacion text not null check (asignacion in ('cronologica', 'prorrata')),
  regla_tope text not null check (regla_tope in ('activacion', 'ponderado_siempre')),
  imp double precision not null check (imp >= 0),
  exp double precision not null check (exp >= 0),
  exc1 double precision not null check (exc1 >= 0),
  exc2 double precision not null check (exc2 >= 0),
  cu double precision not null check (cu >= 0),
  cvm double precision not null check (cvm >= 0),
  contrib_pct double precision not null check (contrib_pct between 0 and 100),
  ap_pct double precision not null check (ap_pct between 0 and 100),
  mcm double precision check (mcm is null or mcm >= 0),
  energia_neta_cu double precision not null,
  cobro_cvm double precision not null,
  valor_exc2 double precision not null,
  ve double precision not null,
  base_contrib_ap double precision not null,
  contribucion double precision not null,
  ap double precision not null,
  total double precision not null,
  hora_corte timestamp,
  horas_con_tope integer not null default 0 check (horas_con_tope >= 0),
  horas_sin_precio integer not null default 0 check (horas_sin_precio >= 0),
  dias_faltantes date[] not null default '{}',
  provisional boolean not null default false,
  preliminar boolean not null default false,
  avisos jsonb not null default '[]'::jsonb,
  motor_version text not null,
  creado_en timestamptz not null default now()
);
create index liquidaciones_usuario_periodo on agpe.liquidaciones (usuario_id, periodo desc, creado_en desc);
create index liquidaciones_frontera on agpe.liquidaciones (frontera_id);
comment on table agpe.liquidaciones is 'Totales de cada liquidación (historial). Escribe la API; el dueño solo lee.';

-- ---------------------------------------------------------------------------------------
-- Precios y catálogos de XM: lectura pública; escribe solo service_role.
-- ---------------------------------------------------------------------------------------
create table agpe.precios_bolsa (
  fecha date not null,
  hora smallint not null check (hora between 1 and 24),
  precio_bolsa double precision check (precio_bolsa is null or precio_bolsa >= 0),
  precio_transaccion double precision check (precio_transaccion is null or precio_transaccion >= 0),
  fuente text not null,
  cargado_en timestamptz not null default now(),
  primary key (fecha, hora)
);
comment on table agpe.precios_bolsa is 'PrecBolsNaci y PrecTransBolsa de XM, COP/kWh. Hora 1 = 00:00-01:00.';

create table agpe.precios_escasez (
  fecha date primary key,
  activacion double precision check (activacion is null or activacion >= 0),
  ponderado double precision check (ponderado is null or ponderado >= 0),
  escasez_071 double precision check (escasez_071 is null or escasez_071 >= 0),
  marginal double precision check (marginal is null or marginal >= 0),
  inferior double precision check (inferior is null or inferior >= 0),
  superior double precision check (superior is null or superior >= 0),
  fuente text not null,
  cargado_en timestamptz not null default now()
);
comment on table agpe.precios_escasez is 'Precios de escasez diarios de XM (PrecEscaAct, PrecEscaPon y trazabilidad), COP/kWh.';

create table agpe.mcm (
  mes date primary key check (extract(day from mes) = 1),
  valor double precision not null check (valor >= 0),
  fuente text not null,
  cargado_en timestamptz not null default now()
);
comment on table agpe.mcm is 'MC mensual de XM, COP/kWh.';

create table agpe.agentes (
  codigo text primary key,
  nombre text not null,
  actividad text not null,
  estado text not null,
  fuente text not null,
  cargado_en timestamptz not null default now()
);
comment on table agpe.agentes is 'ListadoAgentes de XM (comercializadores y operadores de red).';

-- ---------------------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------------------
alter table agpe.perfiles enable row level security;
alter table agpe.consentimientos enable row level security;
alter table agpe.fronteras enable row level security;
alter table agpe.liquidaciones enable row level security;
alter table agpe.precios_bolsa enable row level security;
alter table agpe.precios_escasez enable row level security;
alter table agpe.mcm enable row level security;
alter table agpe.agentes enable row level security;

create policy perfiles_dueno_lee on agpe.perfiles
  for select to authenticated using (id = (select auth.uid()));
create policy perfiles_dueno_edita on agpe.perfiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy consentimientos_dueno_lee on agpe.consentimientos
  for select to authenticated using (usuario_id = (select auth.uid()));
create policy consentimientos_dueno_inserta on agpe.consentimientos
  for insert to authenticated with check (usuario_id = (select auth.uid()));

create policy fronteras_dueno_lee on agpe.fronteras
  for select to authenticated using (usuario_id = (select auth.uid()));
create policy fronteras_dueno_inserta on agpe.fronteras
  for insert to authenticated with check (usuario_id = (select auth.uid()));

create policy liquidaciones_dueno_lee on agpe.liquidaciones
  for select to authenticated using (usuario_id = (select auth.uid()));

create policy precios_bolsa_lectura on agpe.precios_bolsa for select to anon, authenticated using (true);
create policy precios_escasez_lectura on agpe.precios_escasez for select to anon, authenticated using (true);
create policy mcm_lectura on agpe.mcm for select to anon, authenticated using (true);
create policy agentes_lectura on agpe.agentes for select to anon, authenticated using (true);

-- ---------------------------------------------------------------------------------------
-- Grants: mínimos y por columna donde el usuario escribe.
-- ---------------------------------------------------------------------------------------
revoke all on all tables in schema agpe from public, anon, authenticated;

grant select on agpe.perfiles to authenticated;
grant update (nombre) on agpe.perfiles to authenticated;

grant select on agpe.consentimientos to authenticated;
grant insert (tipo, version_politica, aceptado) on agpe.consentimientos to authenticated;

grant select on agpe.fronteras to authenticated;
grant insert (
  niu, codigo_frontera_sic, operador_red, mercado, comercializador_codigo, comercializador_nombre,
  nivel_tension, capacidad_kw, propiedad_activo, sin_precio_pactado
) on agpe.fronteras to authenticated;

grant select on agpe.liquidaciones to authenticated;

grant select on agpe.precios_bolsa, agpe.precios_escasez, agpe.mcm, agpe.agentes to anon, authenticated;

grant all on all tables in schema agpe to service_role;
grant usage, select on all sequences in schema agpe to service_role;
