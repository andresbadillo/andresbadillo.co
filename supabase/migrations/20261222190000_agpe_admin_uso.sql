-- D-037: uso de la herramienta para /admin/agpe.
--
-- Solo la llama el admin de la web (app_metadata.role = 'admin'). Devuelve lo mínimo para medir
-- el uso y dar soporte: nunca el NIU, la energía ni los valores en pesos. No cuenta al admin.
create function agpe.admin_uso()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if (select auth.jwt()) -> 'app_metadata' ->> 'role' is distinct from 'admin' then
    raise exception 'Solo para la administración.' using errcode = '42501';
  end if;

  return (
    with usuarios as (
      select
        p.id,
        p.correo,
        coalesce(
          p.nombre,
          nullif(btrim(u.raw_user_meta_data ->> 'full_name'), ''),
          nullif(btrim(u.raw_user_meta_data ->> 'name'), '')
        ) as nombre,
        p.proveedor,
        u.created_at as registrado_en,
        -- La misma actividad que usa agpe.purgar_datos().
        greatest(
          u.created_at,
          u.last_sign_in_at,
          (select max(greatest(s.updated_at, s.refreshed_at at time zone 'utc')) from auth.sessions s where s.user_id = u.id),
          (select max(l.creado_en) from agpe.liquidaciones l where l.usuario_id = u.id),
          (select max(c.registrado_en) from agpe.consentimientos c where c.usuario_id = u.id)
        ) as ultima_actividad,
        exists (
          select 1 from agpe.consentimientos c
          where c.usuario_id = u.id and c.tipo = 'tratamiento_datos' and c.aceptado
        ) as autorizo,
        exists (select 1 from agpe.fronteras f where f.usuario_id = u.id) as tiene_cuenta,
        (select count(*) from agpe.liquidaciones l where l.usuario_id = u.id) as liquidaciones,
        (select count(distinct l.periodo) from agpe.liquidaciones l where l.usuario_id = u.id) as meses
      from agpe.perfiles p
      join auth.users u on u.id = p.id
      where u.raw_app_meta_data ->> 'role' is distinct from 'admin'
    ),
    liquidaciones as (
      select l.creado_en, l.horas_sin_precio, l.dias_faltantes
      from agpe.liquidaciones l
      join usuarios u on u.id = l.usuario_id
    ),
    fronteras as (
      select f.comercializador_codigo, f.comercializador_nombre, f.capacidad_kw
      from agpe.fronteras f
      join usuarios u on u.id = f.usuario_id
    ),
    semanas as (
      select (date_trunc('week', now() at time zone 'America/Bogota') - n * interval '7 days')::date as semana
      from generate_series(0, 7) as n
    )
    select jsonb_build_object(
      'generado_en', now(),
      'usuarios', (
        select coalesce(jsonb_agg(to_jsonb(u) order by u.ultima_actividad desc), '[]'::jsonb) from usuarios u
      ),
      'semanas', (
        select jsonb_agg(
          jsonb_build_object(
            'semana', s.semana,
            'registros', (
              select count(*) from usuarios u
              where date_trunc('week', u.registrado_en at time zone 'America/Bogota')::date = s.semana
            ),
            'liquidaciones', (
              select count(*) from liquidaciones l
              where date_trunc('week', l.creado_en at time zone 'America/Bogota')::date = s.semana
            )
          ) order by s.semana
        )
        from semanas s
      ),
      'empresas', (
        select coalesce(jsonb_agg(jsonb_build_object('nombre', e.nombre, 'total', e.total) order by e.total desc, e.nombre), '[]'::jsonb)
        from (
          select max(f.comercializador_nombre) as nombre, count(*) as total
          from fronteras f group by f.comercializador_codigo
        ) e
      ),
      'capacidades', (
        select jsonb_build_array(
          jsonb_build_object('nombre', 'Hasta 5 kW', 'total', count(*) filter (where f.capacidad_kw <= 5)),
          jsonb_build_object('nombre', 'Más de 5 a 10 kW', 'total', count(*) filter (where f.capacidad_kw > 5 and f.capacidad_kw <= 10)),
          jsonb_build_object('nombre', 'Más de 10 a 50 kW', 'total', count(*) filter (where f.capacidad_kw > 10 and f.capacidad_kw <= 50)),
          jsonb_build_object('nombre', 'Más de 50 a 100 kW', 'total', count(*) filter (where f.capacidad_kw > 50))
        )
        from fronteras f
      ),
      'salud', jsonb_build_object(
        'liquidaciones', (select count(*) from liquidaciones l where l.creado_en >= now() - interval '30 days'),
        'sin_precio', (
          select count(*) from liquidaciones l
          where l.creado_en >= now() - interval '30 days'
            and (l.horas_sin_precio > 0 or cardinality(l.dias_faltantes) > 0)
        ),
        'correos', (
          select count(*) from agpe.envios_correo e join usuarios u on u.id = e.usuario_id
          where e.creado_en >= now() - interval '30 days'
        ),
        'correos_fallidos', (
          select count(*) from agpe.envios_correo e join usuarios u on u.id = e.usuario_id
          where e.creado_en >= now() - interval '30 days' and e.estado = 'fallo'
        )
      )
    )
  );
end;
$$;
comment on function agpe.admin_uso() is
  'Uso de la herramienta para /admin/agpe (D-037). Solo admin; sin NIU, energía ni pesos.';
revoke all on function agpe.admin_uso() from public, anon;
grant execute on function agpe.admin_uso() to authenticated;
