-- D-035: la Cuenta/NIU deja de ser única, incluso con el mismo comercializador. Un
-- comercializador puede facturar en mercados de dos operadores de red distintos, y esos dos OR
-- pueden tener el mismo NIU. Sigue habiendo una sola frontera por cuenta (usuario_id único).
-- Esto también evita que alguien bloquee la Cuenta/NIU de otra persona registrándola primero.
alter table agpe.fronteras drop constraint fronteras_comercializador_niu_key;
