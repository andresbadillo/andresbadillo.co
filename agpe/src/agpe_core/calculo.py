"""Cálculo de la liquidación mensual de excedentes AGPE (ROADMAP §3.2 y §3.3).

Pasos, todos vectorizados sobre la matriz (días, 24) aplanada en orden cronológico:

1. ``Imp``, ``Exp``, ``Exc1 = min(Exp, Imp)`` y ``Exc2 = Exp − Exc1``.
2. Reparto horario de Exc2: cronológico (Anexo 4: desde la hora ``hx`` en que la exportación
   acumulada alcanza la importación) o a prorrata (solo para comparar).
3. Precio de cada hora con el tope por precio de escasez (D-007):
   ``PB ≤ PEa → PB``; ``PB > PEa → min(PB, PTB)``, o ``min(PB, PEp)`` si XM no publicó PTB.
   Con ``ponderado_siempre``: ``min(PB, PEp)`` en todas las horas.
4. ``VE = (Exc1 − Imp)·CU − Exc1·Cvm + Σ exc2_h·P_h``; base, contribución, AP y total.

No redondea: el resultado trae ``float64`` completos y ``desglose`` redondea para mostrar
(energía a 4 decimales, pesos a 2).

Las horas con Exc2 sin precio de bolsa se valoran en 0, se listan y el resultado queda
**provisional**. Si los precios se cargaron antes del día 8 del mes siguiente, el resultado
queda **preliminar** (D-017): el precio de bolsa definitivo (TXF) aún no estaba publicado.
"""

from __future__ import annotations

from datetime import date, datetime, timedelta

import numpy as np

from agpe_core.config import Asignacion, Configuracion, Modo, ReglaTope
from agpe_core.tipos import (
    HORAS_DIA,
    Aviso,
    MatrizEnergia,
    Parametros,
    PreciosBolsa,
    RenglonDesglose,
    ResultadoLiquidacion,
    Tarifa,
    TopeEscasez,
)
from agpe_core.version import MOTOR_VERSION

DIA_PRECIOS_DEFINITIVOS = 8
"""Desde este día del mes siguiente, el precio de bolsa del mes ya es TXF (D-017)."""

_RUIDO_KWH = 1e-9
"""Restas de sumas acumuladas dejan residuos de ~1e-13; por debajo de esto es cero."""

_MAX_DETALLES = 20


class ModoNoDisponible(ValueError):
    """Se pidió el modo ``mcm`` con la bandera ``AGPE_HABILITAR_MCM`` apagada."""


def _recortar(items: list[str]) -> list[str]:
    if len(items) <= _MAX_DETALLES:
        return items
    return [*items[:_MAX_DETALLES], f"… y {len(items) - _MAX_DETALLES} más."]


def _inicio_hora(periodo_inicio: date, indice: int) -> datetime:
    """Inicio de la hora ``indice`` del mes aplanado (0 = día 1, 00:00)."""
    return datetime.combine(periodo_inicio, datetime.min.time()) + timedelta(hours=int(indice))


def _texto_hora(momento: datetime) -> str:
    return f"{momento:%Y-%m-%d} hora {momento.hour + 1}"


# --- Reparto de Exc2 ----------------------------------------------------------------------


def repartir_exc2(exp: np.ndarray, imp_total: float, asignacion: Asignacion) -> np.ndarray:
    """Exc2 de cada hora. ``exp`` es el vector horario del mes en orden cronológico.

    Cronológica: ``exc2_h = clip(C_h − Imp, 0, exp_h)`` con ``C_h`` la exportación acumulada.
    En la hora ``hx`` queda ``C_hx − Imp`` y en las siguientes toda la exportación.
    """
    exp_total = float(exp.sum())
    if exp_total <= imp_total:
        return np.zeros_like(exp)
    if asignacion is Asignacion.PRORRATA:
        return exp * ((exp_total - imp_total) / exp_total)
    acumulada = np.cumsum(exp)
    exc2 = np.clip(acumulada - imp_total, 0.0, exp)
    exc2[exc2 < _RUIDO_KWH] = 0.0
    return exc2


# --- Precio con tope ----------------------------------------------------------------------


def precio_con_tope(
    precio: np.ndarray,
    activacion: np.ndarray,
    ponderado: np.ndarray,
    transaccion: np.ndarray,
    regla: ReglaTope,
) -> tuple[np.ndarray, np.ndarray]:
    """Precio de valoración de cada hora y máscara de horas sin dato de tope.

    Todos los arreglos tienen la misma forma (los diarios ya expandidos a horas). ``NaN`` en
    ``precio`` se conserva (hora sin precio). Si falta el dato que decide el tope, se usa el
    precio sin tope y la hora se marca en la máscara.
    """
    if regla is ReglaTope.PONDERADO_SIEMPRE:
        sin_tope = np.isnan(ponderado) & ~np.isnan(precio)
        return np.where(np.isnan(ponderado), precio, np.fmin(precio, ponderado)), sin_tope

    supera = precio > activacion  # False si alguno es NaN
    limite = np.where(np.isnan(transaccion), ponderado, transaccion)
    valor = np.where(supera & ~np.isnan(limite), np.fmin(precio, limite), precio)
    sin_tope = ~np.isnan(precio) & (np.isnan(activacion) | (supera & np.isnan(limite)))
    return valor, sin_tope


# --- Liquidación --------------------------------------------------------------------------


def _revisar_periodos(params: Parametros, *objetos: object) -> None:
    for objeto in objetos:
        if objeto is not None and objeto.periodo != params.periodo:
            raise ValueError(
                f"{type(objeto).__name__} es de {objeto.periodo.texto} y se liquida "
                f"{params.periodo.texto}."
            )


def _es_preliminar(params: Parametros, fecha_precios: date | None) -> bool:
    if fecha_precios is None:
        return False
    anio, mes = params.periodo.anio, params.periodo.mes + 1
    if mes == 13:
        anio, mes = anio + 1, 1
    return fecha_precios < date(anio, mes, DIA_PRECIOS_DEFINITIVOS)


def liquidar(
    matriz: MatrizEnergia,
    precios_bolsa: PreciosBolsa | None,
    tope_escasez: TopeEscasez,
    tarifa: Tarifa,
    params: Parametros,
    modo: Modo = Modo.TRANSICION_BOLSA,
    *,
    mcm: float | None = None,
    config: Configuracion | None = None,
    fecha_precios: date | None = None,
) -> ResultadoLiquidacion:
    """Liquida un mes.

    - ``precios_bolsa``: obligatorio en ``transicion_bolsa``; se ignora en ``mcm``.
    - ``mcm``: MCm del mes en COP/kWh; obligatorio en modo ``mcm``.
    - ``config``: banderas de despliegue; el modo ``mcm`` exige ``habilitar_mcm``.
    - ``fecha_precios``: día en que se cargaron los precios; si es anterior al día 8 del mes
      siguiente, el resultado sale «preliminar».

    Lanza ``ValueError`` solo por errores de programación (periodos que no coinciden, falta
    un insumo del modo, MCm inválido) y ``ModoNoDisponible`` si el modo está apagado.
    """
    config = config or Configuracion()
    if modo is Modo.MCM:
        if not config.habilitar_mcm:
            raise ModoNoDisponible("El modo mcm está desactivado (AGPE_HABILITAR_MCM).")
        if mcm is None or not np.isfinite(mcm) or mcm < 0:
            raise ValueError("El modo mcm necesita el MCm del mes (COP/kWh, finito y ≥ 0).")
    elif precios_bolsa is None:
        raise ValueError("El modo transicion_bolsa necesita los precios de bolsa del mes.")
    _revisar_periodos(params, matriz, precios_bolsa if modo is not Modo.MCM else None, tope_escasez)

    periodo = params.periodo
    inicio = periodo.dias[0]

    # 1. Energía.
    imp_h = matriz.imp.ravel()
    exp_h = matriz.exp.ravel()
    imp = float(imp_h.sum())
    exp = float(exp_h.sum())
    exc1 = min(exp, imp)
    exc2 = exp - exc1

    # 2. Reparto horario de Exc2.
    exc2_h = repartir_exc2(exp_h, imp, params.asignacion)
    con_exc2 = exc2_h > 0
    hora_corte = _inicio_hora(inicio, int(np.argmax(con_exc2))) if con_exc2.any() else None

    # 3. Precio de cada hora con tope. Los diarios se repiten en las 24 horas del día.
    activacion = np.repeat(tope_escasez.activacion, HORAS_DIA)
    ponderado = np.repeat(tope_escasez.ponderado, HORAS_DIA)
    if modo is Modo.MCM:
        base = np.full(exp_h.shape, float(mcm))
        transaccion = np.full(exp_h.shape, np.nan)  # el PTB es de bolsa, no aplica al MCm
    else:
        base = precios_bolsa.precio_bolsa.ravel()
        transaccion = precios_bolsa.precio_transaccion.ravel()
    precio_h, sin_tope = precio_con_tope(
        base, activacion, ponderado, transaccion, params.regla_tope
    )

    sin_precio = con_exc2 & np.isnan(precio_h)
    valor_exc2 = float(np.sum(exc2_h * np.nan_to_num(precio_h, nan=0.0)))
    horas_con_tope = int(np.sum(con_exc2 & (precio_h < base)))
    horas_sin_tope = con_exc2 & sin_tope

    # 4. Valores.
    energia_neta_cu = (exc1 - imp) * tarifa.cu
    cobro_cvm = -exc1 * tarifa.cvm
    ve = energia_neta_cu + cobro_cvm + valor_exc2
    base_contrib_ap = (imp - exc1) * tarifa.cu
    contribucion = base_contrib_ap * tarifa.contrib_pct / 100
    ap = base_contrib_ap * tarifa.ap_pct / 100
    total = -ve + contribucion + ap

    # 5. Avisos.
    horas_sin_precio = [_inicio_hora(inicio, i) for i in np.flatnonzero(sin_precio)]
    preliminar = _es_preliminar(params, fecha_precios)
    avisos: list[Aviso] = []
    if matriz.dias_faltantes:
        avisos.append(
            Aviso(
                codigo="dias_faltantes",
                mensaje=f"Faltan datos de {len(matriz.dias_faltantes)} día(s); se liquidaron con "
                "0 kWh.",
                detalle=_recortar([d.isoformat() for d in matriz.dias_faltantes]),
            )
        )
    if horas_sin_precio:
        avisos.append(
            Aviso(
                codigo="horas_sin_precio",
                mensaje=f"{len(horas_sin_precio)} hora(s) con excedentes aún no tienen precio "
                "de bolsa publicado; se valoraron en $0. El resultado es provisional.",
                detalle=_recortar([_texto_hora(h) for h in horas_sin_precio]),
            )
        )
    if horas_sin_tope.any():
        avisos.append(
            Aviso(
                codigo="tope_sin_dato",
                mensaje="En algunas horas faltó el precio de escasez para revisar el tope; se "
                "usó el precio sin tope.",
                detalle=_recortar(
                    [_texto_hora(_inicio_hora(inicio, i)) for i in np.flatnonzero(horas_sin_tope)]
                ),
            )
        )
    if preliminar:
        avisos.append(
            Aviso(
                codigo="precios_preliminares",
                mensaje="El precio de bolsa definitivo del mes se publica entre el 5 y el 7 del "
                "mes siguiente. Este resultado es preliminar: vuelve a liquidar desde el día "
                f"{DIA_PRECIOS_DEFINITIVOS}.",
            )
        )

    return ResultadoLiquidacion(
        periodo=periodo.texto,
        modo=modo,
        asignacion=params.asignacion,
        regla_tope=params.regla_tope,
        imp=imp,
        exp=exp,
        exc1=exc1,
        exc2=exc2,
        cu=tarifa.cu,
        cvm=tarifa.cvm,
        contrib_pct=tarifa.contrib_pct,
        ap_pct=tarifa.ap_pct,
        mcm=float(mcm) if modo is Modo.MCM else None,
        energia_neta_cu=energia_neta_cu,
        cobro_cvm=cobro_cvm,
        valor_exc2=valor_exc2,
        ve=ve,
        base_contrib_ap=base_contrib_ap,
        contribucion=contribucion,
        ap=ap,
        total=total,
        hora_corte=hora_corte,
        horas_con_tope=horas_con_tope,
        horas_sin_precio=horas_sin_precio,
        dias_faltantes=matriz.dias_faltantes,
        provisional=bool(horas_sin_precio),
        preliminar=preliminar,
        avisos=avisos,
        motor_version=MOTOR_VERSION,
    )


# --- Desglose -----------------------------------------------------------------------------


def desglose(resultado: ResultadoLiquidacion) -> list[RenglonDesglose]:
    """Renglones en el orden del art. 26, lit. a (ROADMAP §3.4), ya redondeados."""

    def kwh(clave: str, etiqueta: str, valor: float) -> RenglonDesglose:
        return RenglonDesglose(clave=clave, etiqueta=etiqueta, valor=round(valor, 4), unidad="kWh")

    def cop(clave: str, etiqueta: str, valor: float) -> RenglonDesglose:
        return RenglonDesglose(clave=clave, etiqueta=etiqueta, valor=round(valor, 2), unidad="COP")

    valoracion = (
        "Valoración de Exc2 al MCm"
        if resultado.modo is Modo.MCM
        else "Valoración horaria de Exc2 a precio de bolsa"
    )
    renglones = [
        kwh("imp", "Importación del mes", resultado.imp),
        kwh("exp", "Exportación del mes", resultado.exp),
        kwh("exc1", "Crédito de energía permutado (Exc1)", resultado.exc1),
        kwh("exc2", "Excedentes sobre la importación (Exc2)", resultado.exc2),
        cop("energia_neta_cu", "Energía neta a CU: (Exc1 − Imp) × CU", resultado.energia_neta_cu),
        cop("cobro_cvm", "Comercialización del crédito: −Exc1 × Cvm,i,j", resultado.cobro_cvm),
        cop("valor_exc2", valoracion, resultado.valor_exc2),
        cop("ve", "Valor de los excedentes (VE)", resultado.ve),
    ]
    if resultado.contrib_pct > 0:
        renglones.append(
            cop(
                "contribucion",
                f"Contribución ({resultado.contrib_pct:g} %)",
                resultado.contribucion,
            )
        )
    if resultado.ap_pct > 0:
        renglones.append(cop("ap", f"Alumbrado público ({resultado.ap_pct:g} %)", resultado.ap))
    renglones.append(cop("total", "Total a pagar (negativo = saldo a favor)", resultado.total))
    return renglones
