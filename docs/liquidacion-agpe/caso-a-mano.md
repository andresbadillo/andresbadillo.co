# Caso completo calculado a mano

Sirve para revisar el motor con lápiz y papel. Lo reproduce la prueba `agpe/tests/test_caso_a_mano.py`. Si una de las dos cosas cambia, la otra debe cambiar también.

Supuestos: modo `transicion_bolsa`, asignación cronológica y regla de tope `activacion` (ROADMAP §3.2 y §3.3). Energía en kWh y precios en COP/kWh.

## Datos

**Mes:** noviembre de 2026 (30 días). Precios cargados el 17-dic-2026, así que el resultado no es preliminar.

**Tarifa (de la factura):** CU = 812,35 · Cvm,i,j = 61,27 · contribución 20 % · alumbrado público 15 %.

**Energía.** El mismo perfil todos los días:

| Horas | Importada (kWhR) | Entregada (kWhD) |
|---|---|---|
| 1 a 6 y 19 a 24 (noche) | 1 kWh por hora → 12 kWh/día | 0 |
| 10 a 14 (mediodía) | 0 | 3,2 kWh por hora → 16 kWh/día |

**Precios.** Precio de bolsa de 300 en todas las horas, salvo:

| Hora | Precio de bolsa | Precio de transacción | Por qué está en el caso |
|---|---|---|---|
| Día 5, hora 12 | 2.000 | — | Precio alto **antes** del corte: no importa, esa energía es Exc1 |
| Día 24, hora 12 | 1.450 | 1.058,20862 | Supera la activación y hay precio de transacción |
| Día 24, hora 13 | 1.400 | — | Bajo la activación: se paga completo |
| Días 25 a 30, hora 12 | 1.450 | — | Supera la activación sin precio de transacción: se usa el ponderado |

Escasez de todos los días (valores reales de XM para nov-2026): activación PEa = 1.426,55664 y ponderado PEp = 1.058,20862.

## 1. Energía del mes

- Imp = 30 × 12 = **360 kWh**
- Exp = 30 × 16 = **480 kWh**
- Exc1 = min(480, 360) = **360 kWh**
- Exc2 = 480 − 360 = **120 kWh**

## 2. Hora de corte (cronológica, Anexo 4)

La exportación acumulada crece 16 kWh por día. Al cerrar el día 22 suma 22 × 16 = 352 kWh. El día 23:

| Hora | Acumulada | Exc2 de la hora |
|---|---|---|
| 10 | 355,2 | 0 |
| 11 | 358,4 | 0 |
| 12 | 361,6 | 361,6 − 360 = **1,6** (corte a mitad de hora) |
| 13 | 364,8 | 3,2 |
| 14 | 368,0 | 3,2 |

Desde ahí, toda la exportación es Exc2: 1,6 + 3,2 + 3,2 + 7 días × 16 = 120 kWh ✓. La hora de corte es el **23-nov-2026, 11:00** (hora 12).

## 3. Precio de cada hora con Exc2

| Horas | Exc2 | Precio usado | Valor |
|---|---|---|---|
| Día 23, horas 12, 13 y 14 | 1,6 + 3,2 + 3,2 = 8 | 300 | 2.400 |
| Día 24, horas 10, 11 y 14 | 9,6 | 300 | 2.880 |
| Día 24, hora 12 | 3,2 | 1.450 > PEa → min(1.450; PTB 1.058,20862) = 1.058,20862 | 3.386,267584 |
| Día 24, hora 13 | 3,2 | 1.400 ≤ PEa → 1.400 | 4.480 |
| Días 25–30, horas 10, 11, 13 y 14 | 6 × 12,8 = 76,8 | 300 | 23.040 |
| Días 25–30, hora 12 | 6 × 3,2 = 19,2 | 1.450 > PEa, sin PTB → min(1.450; PEp) = 1.058,20862 | 20.317,605504 |
| **Total** | **120** | | **56.503,873088** |

Horas con tope: 7 (día 24 y días 25 a 30, hora 12). La hora 12 del día 5 (2.000) no cuenta: esa energía es Exc1.

## 4. Valores

| Renglón (orden del art. 26) | Cálculo | Valor (COP) |
|---|---|---|
| Energía neta a CU | (360 − 360) × 812,35 | 0,00 |
| Comercialización del crédito | −360 × 61,27 | −22.057,20 |
| Valoración de Exc2 | tabla anterior | 56.503,87 |
| **VE** | suma | **34.446,67** |
| Base de contribución y AP | (360 − 360) × 812,35 | 0,00 |
| Contribución 20 % y AP 15 % | sobre base 0 | 0,00 |
| **Total a pagar** | −VE + 0 + 0 | **−34.446,67** (saldo a favor) |

## 5. Variantes

**Prorrata (solo para comparar).** Exc2 es el 25 % de cada hora (120 / 480). Valor de toda la exportación a su precio con tope:

- 480 kWh × 300 = 144.000;
- 8 horas pasan de 300 a 1.058,20862 (día 5, día 24 y días 25 a 30, hora 12): 8 × 3,2 × 758,20862 = 19.410,140672. El día 5 también se topa: 2.000 > PEa y no hay precio de transacción;
- la hora 13 del día 24 pasa de 300 a 1.400: 3,2 × 1.100 = 3.520;
- suma: 166.930,140672 → × 0,25 = **41.732,535168**.

Es menos que en la asignación cronológica (56.503,87) porque reparte Exc2 también en los días anteriores al corte, con precio de 300.

**Déficit (contribución y AP sí aplican).** El mismo mes, pero exportando solo en las horas 10 a 12: 9,6 kWh/día → Exp = 288 kWh.

- Exc1 = 288 y Exc2 = 0.
- Energía neta a CU: (288 − 360) × 812,35 = −58.489,20.
- Comercialización: −288 × 61,27 = −17.645,76.
- VE = −76.134,96.
- Base = 72 × 812,35 = 58.489,20 → contribución 20 % = 11.697,84 y AP 15 % = 8.773,38.
- **Total = 76.134,96 + 11.697,84 + 8.773,38 = 96.606,18.**
