-- D-029: el registro pide solo «quién factura tu energía» (el comercializador). El operador de red
-- y la propiedad de los activos de conexión no entran en el cálculo (el usuario escribe el CU ya
-- calculado), así que dejan de ser obligatorios. La unicidad del NIU pasa a ser por
-- comercializador (revisa D-016). Se aplica sin fronteras registradas.
alter table agpe.fronteras alter column operador_red drop not null;
alter table agpe.fronteras alter column propiedad_activo drop not null;

alter table agpe.fronteras drop constraint fronteras_operador_red_niu_key;
alter table agpe.fronteras
  add constraint fronteras_comercializador_niu_key unique (comercializador_codigo, niu);

comment on column agpe.fronteras.operador_red is 'Opcional desde D-029: no se pide en el registro.';
comment on column agpe.fronteras.propiedad_activo is 'Opcional desde D-029: no se pide en el registro.';
