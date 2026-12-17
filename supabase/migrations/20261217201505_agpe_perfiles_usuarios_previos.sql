-- Perfiles para los usuarios de Auth creados antes del esquema agpe (el trigger
-- agpe_crear_perfil solo actúa en inserciones nuevas). Idempotente.
insert into agpe.perfiles (id, correo, proveedor)
select u.id, coalesce(u.email, ''), u.raw_app_meta_data ->> 'provider'
from auth.users u
on conflict (id) do nothing;
