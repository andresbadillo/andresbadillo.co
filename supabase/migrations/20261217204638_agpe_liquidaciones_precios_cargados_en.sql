-- D-023: los precios de meses fuera de la ventana se purgan aunque haya liquidaciones de ese
-- mes. Cada liquidación guarda cuándo se trajeron de XM los precios que usó, como rastro.
alter table agpe.liquidaciones
  add column precios_cargados_en timestamptz not null;
comment on column agpe.liquidaciones.precios_cargados_en is
  'Cuándo se trajeron de XM los precios usados (copia guardada o consulta directa). Rastro tras la purga del mes 13.';
