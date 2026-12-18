-- 6.2: registro de los correos con el PDF, para limitar envíos (cupo diario de Resend,
-- compartido con los códigos de acceso). Solo la API (service role) lee y escribe.
create table agpe.envios_correo (
  id bigint generated always as identity primary key,
  usuario_id uuid not null references auth.users (id) on delete cascade,
  liquidacion_id bigint not null references agpe.liquidaciones (id) on delete cascade,
  motivo text not null check (motivo in ('liquidar', 'reenvio')),
  estado text not null check (estado in ('enviado', 'fallo')),
  creado_en timestamptz not null default now()
);

create index envios_correo_creado_en on agpe.envios_correo (creado_en desc);
create index envios_correo_usuario on agpe.envios_correo (usuario_id, creado_en desc);
create index envios_correo_liquidacion on agpe.envios_correo (liquidacion_id);

comment on table agpe.envios_correo is
  'Correos con el PDF de cada liquidación (6.2). Sin el correo ni el contenido: solo para el límite de envíos. Solo la API.';

alter table agpe.envios_correo enable row level security;
revoke all on agpe.envios_correo from public, anon, authenticated;
grant all on agpe.envios_correo to service_role;
