-- D-030: el registro ya no pide el nivel de tensión (no entra en el cálculo: el usuario escribe
-- el CU ya calculado). Pasa a opcional; si llega, la regla 1–4 sigue vigente.
alter table agpe.fronteras alter column nivel_tension drop not null;
comment on column agpe.fronteras.nivel_tension is 'Opcional desde D-030: no se pide en el registro.';
