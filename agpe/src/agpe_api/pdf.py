"""PDF de una liquidación guardada (6.1), con fpdf2.

Se arma solo con la fila de ``agpe.liquidaciones`` (totales y metadatos) y la frontera: la
matriz horaria nunca se guarda. El desglose sale de ``agpe_core.desglose`` para que las
etiquetas y el orden sean los mismos de la pantalla, y llega hasta el VE (D-026).

Tipografía del sitio (DESIGN.md): Inter para el texto y JetBrains Mono para la marca, en
``fuentes/``. Son instancias estáticas (400 y 600) de las fuentes variables de
``src/assets/fonts``, recortadas a Latin-1 y unos pocos signos (licencia OFL, ver
``fuentes/LEEME.md``). Lo que no está en el recorte se escribe como «?».
"""

from __future__ import annotations

from datetime import UTC, datetime
from functools import cache
from pathlib import Path
from typing import TYPE_CHECKING
from zoneinfo import ZoneInfo

from agpe_api.datos import Frontera
from agpe_core import Modo, ResultadoLiquidacion, desglose

if TYPE_CHECKING:
    from fpdf import FPDF

ZONA = ZoneInfo("America/Bogota")
MESES = (
    "enero",
    "febrero",
    "marzo",
    "abril",
    "mayo",
    "junio",
    "julio",
    "agosto",
    "septiembre",
    "octubre",
    "noviembre",
    "diciembre",
)
MESES_CORTOS = ("ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic")

INICIO = "https://andresbadillo.co"
"""El logo «<AB/>» enlaza al inicio de la web, como en el encabezado del sitio."""

ACENTO = (200, 111, 58)  # --accent del tema claro (#c86f3a)
TEXTO = (31, 35, 41)  # --fg del tema claro
TENUE = (93, 102, 112)  # --muted del tema claro
LINEA = (201, 210, 220)  # --border del tema claro

AVISO_LEGAL = (
    "Cálculo de referencia hecho con los datos que ingresaste (energía hora a hora, CU y "
    "Cvm,i,j de tu factura) y los precios de bolsa publicados por XM. No reemplaza la factura "
    "oficial de tu comercializador ni es asesoría legal o financiera."
)
SUPUESTOS = (
    "Liquidación de excedentes de autogeneración a pequeña escala (AGPE) con FNCER según el "
    "art. 26 de la Res. CREG 174 de 2021, modificado por el art. 29 de la Res. CREG 101 072 de "
    "2025. Exc1 son los excedentes acumulados desde la primera hora del mes hasta igualar la "
    "importación: se permutan con la energía importada y se cobra el costo de comercialización "
    "(Cvm,i,j) por cada kWh. {exc2} La herramienta llega hasta el valor de los excedentes (VE): "
    "no incluye contribución ni alumbrado público."
)
EXC2_BOLSA = (
    "Exc2 son los excedentes que superan la importación y se valoran hora a hora al precio de "
    "bolsa de XM (anexo 4, régimen de transición); en las horas en que ese precio supera el "
    "precio de escasez de activación se aplica el tope de la Res. CREG 101 097 de 2026."
)
EXC2_MCM = (
    "Exc2 son los excedentes que superan la importación y se valoran al precio promedio de las "
    "compras en contratos (MCm) publicado por XM."
)

FUENTES = Path(__file__).resolve().parent / "fuentes"
# Lo que tienen las fuentes recortadas (scripts de generación en fuentes/LEEME.md).
CARACTERES = frozenset(
    [chr(c) for c in range(0x20, 0x7F)] + [chr(c) for c in range(0xA0, 0x100)] + list("−×—–…•“”‘’€")
)


def seguro(texto: str) -> str:
    """Texto que las fuentes recortadas pueden escribir: lo demás se cambia por «?»."""
    return "".join(c if c in CARACTERES else "?" for c in texto)


# --- Formatos (los mismos de la web, lib/formato.ts) ------------------------------------------


def _miles(entero: int) -> str:
    return f"{entero:,}".replace(",", ".")


def formato_pesos(valor: float) -> str:
    """-20356.86 → «−$ 20.357». Sin centavos, como en pantalla."""
    redondo = round(valor)
    signo = "−" if redondo < 0 else ""
    return f"{signo}$ {_miles(abs(redondo))}"


def formato_kwh(valor: float) -> str:
    """1234.5 → «1.234,5 kWh» (hasta dos decimales)."""
    redondo = round(abs(valor), 2)
    entero = int(redondo)
    decimales = f"{redondo - entero:.2f}"[2:].rstrip("0")
    signo = "−" if valor < 0 and redondo else ""
    texto = _miles(entero) + (f",{decimales}" if decimales else "")
    return f"{signo}{texto} kWh"


def formato_pesos_kwh(valor: float) -> str:
    """850.25 → «$ 850,25/kWh»."""
    redondo = round(valor, 2)
    entero = int(redondo)
    decimales = f"{redondo - entero:.2f}"[2:].rstrip("0")
    return f"$ {_miles(entero)}{',' + decimales if decimales else ''}/kWh"


def nombre_mes(periodo: str) -> str:
    """«2026-11» → «noviembre de 2026»."""
    anio, mes = periodo[:7].split("-")
    return f"{MESES[int(mes) - 1]} de {anio}"


def formato_fecha(momento: datetime | str | None) -> str:
    """Fecha en hora de Colombia: «18 dic 2026»."""
    if momento is None:
        return "sin fecha"
    if isinstance(momento, str):
        momento = datetime.fromisoformat(momento)
    if momento.tzinfo is None:
        momento = momento.replace(tzinfo=UTC)
    local = momento.astimezone(ZONA)
    return f"{local.day} {MESES_CORTOS[local.month - 1]} {local.year}"


# --- Datos ------------------------------------------------------------------------------------


def resultado_de_fila(fila: dict) -> ResultadoLiquidacion:
    """Lo que ``desglose`` necesita, desde la fila guardada (sin validar de nuevo)."""
    periodo = str(fila["periodo"])[:7]
    numeros = (
        "imp",
        "exp",
        "exc1",
        "exc2",
        "cu",
        "cvm",
        "contrib_pct",
        "ap_pct",
        "energia_neta_cu",
        "cobro_cvm",
        "valor_exc2",
        "ve",
        "base_contrib_ap",
        "contribucion",
        "ap",
        "total",
    )
    return ResultadoLiquidacion.model_construct(
        periodo=periodo,
        modo=Modo(fila["modo"]),
        **{campo: float(fila.get(campo) or 0) for campo in numeros},
    )


def renglones(fila: dict) -> list[tuple[str, str, bool]]:
    """(etiqueta, valor, destacado) del desglose hasta el VE (D-026)."""
    salida = []
    for renglon in desglose(resultado_de_fila(fila)):
        if renglon.clave in ("contribucion", "ap", "total"):
            continue
        if renglon.clave == "ve":
            etiqueta = "Saldo a favor" if round(renglon.valor) >= 0 else "A pagar"
            salida.append(
                (
                    f"{etiqueta}: valor de los excedentes (VE)",
                    formato_pesos(abs(renglon.valor)),
                    True,
                )
            )
            continue
        valor = (
            formato_kwh(renglon.valor) if renglon.unidad == "kWh" else formato_pesos(renglon.valor)
        )
        salida.append((renglon.etiqueta, valor, False))
    return salida


def marca(fila: dict) -> str | None:
    if fila.get("provisional"):
        return (
            "Provisional: algunas horas con excedentes aún no tenían precio de bolsa publicado y "
            "se valoraron en $0."
        )
    if fila.get("preliminar"):
        return (
            "Preliminar: se calculó con precios de bolsa que aún no son los definitivos. Vuelve "
            "a liquidar desde el día 8 del mes siguiente."
        )
    return None


def nombre_archivo(fila: dict) -> str:
    return f"liquidacion-agpe-{str(fila['periodo'])[:7]}.pdf"


# --- Documento --------------------------------------------------------------------------------


@cache
def _clase_documento() -> type[FPDF]:
    """La hoja A4 con las fuentes del sitio y el pie de página.

    fpdf2 (con pillow y fonttools) se importa aquí y no al cargar el módulo: es lo más lento de
    importar de la API (≈ 40 % del arranque, 8.2) y solo lo necesitan el PDF y el correo, no la
    sesión, la plantilla ni la revisión del archivo, que suelen ser la primera petición en frío.
    """
    from fpdf import FPDF

    class _Documento(FPDF):
        def __init__(self, generado: datetime):
            super().__init__(orientation="P", unit="mm", format="A4")
            self.generado = generado
            self.set_margins(20, 18, 20)
            self.set_auto_page_break(auto=True, margin=20)
            self.set_title("Liquidación AGPE")
            self.set_author("andresbadillo.co")
            self.set_creator("Liquidación AGPE")
            self.add_font("Inter", "", FUENTES / "Inter-Regular.ttf")
            self.add_font("Inter", "B", FUENTES / "Inter-SemiBold.ttf")
            self.add_font("Mono", "B", FUENTES / "JetBrainsMono-SemiBold.ttf")

        def footer(self) -> None:
            self.set_y(-14)
            self.set_font("Inter", size=8)
            self.set_text_color(*TENUE)
            self.cell(
                0,
                5,
                seguro(
                    f"andresbadillo.co/liquidacionagpe · Generado el {formato_fecha(self.generado)}"
                    f" · Página {self.page_no()} de {{nb}}"
                ),
                align="C",
            )

    return _Documento


def _titulo_seccion(pdf: FPDF, texto: str) -> None:
    pdf.ln(3)
    pdf.set_font("Inter", "B", 11)
    pdf.set_text_color(*TEXTO)
    pdf.cell(0, 7, seguro(texto), new_x="LMARGIN", new_y="NEXT")
    pdf.set_draw_color(*LINEA)
    pdf.line(pdf.l_margin, pdf.get_y(), pdf.w - pdf.r_margin, pdf.get_y())
    pdf.ln(2)


def _par(pdf: FPDF, etiqueta: str, valor: str, *, destacado: bool = False) -> None:
    ancho = pdf.w - pdf.l_margin - pdf.r_margin
    pdf.set_font("Inter", "B" if destacado else "", 11 if destacado else 10)
    pdf.set_text_color(*(TEXTO if destacado else TENUE))
    pdf.cell(ancho * 0.7, 6.2, seguro(etiqueta))
    pdf.set_text_color(*(ACENTO if destacado else TEXTO))
    pdf.cell(ancho * 0.3, 6.2, seguro(valor), align="R", new_x="LMARGIN", new_y="NEXT")


def _parrafo(pdf: FPDF, texto: str, *, tamano: float = 9, color=TENUE) -> None:
    pdf.set_font("Inter", size=tamano)
    pdf.set_text_color(*color)
    pdf.multi_cell(0, 4.4, seguro(texto), align="L", new_x="LMARGIN", new_y="NEXT")


def generar_pdf(
    fila: dict,
    frontera: Frontera | None,
    generado: datetime,
) -> bytes:
    """PDF de la liquidación ``fila`` (una fila de ``agpe.liquidaciones``)."""
    pdf = _clase_documento()(generado)
    pdf.add_page()

    # Marca y título.
    pdf.set_font("Mono", "B", 16)
    pdf.set_text_color(*ACENTO)
    logo = "<AB/>"
    pdf.cell(pdf.get_string_width(logo) + 1, 8, logo, link=INICIO, new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("Inter", size=8)
    pdf.set_text_color(*ACENTO)
    pdf.cell(0, 5, seguro("LIQUIDACIÓN AGPE / RESULTADO"))
    pdf.ln(7)
    pdf.set_font("Inter", "B", 22)
    pdf.set_text_color(*TEXTO)
    mes = nombre_mes(str(fila["periodo"]))
    pdf.cell(0, 11, seguro(mes[0].upper() + mes[1:]), new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("Inter", size=10)
    pdf.set_text_color(*TENUE)
    pdf.cell(
        0, 6, seguro("Valor de los excedentes de autogeneración"), new_x="LMARGIN", new_y="NEXT"
    )

    aviso = marca(fila)
    if aviso:
        pdf.ln(3)
        _parrafo(pdf, aviso, tamano=9.5, color=TEXTO)

    # Cuenta y datos usados.
    _titulo_seccion(pdf, "Cuenta/NIU y datos usados")
    if frontera is not None:
        _par(pdf, "Cuenta/NIU", frontera.niu)
        _par(pdf, "Quién factura la energía", frontera.comercializador_nombre)
        capacidad = f"{frontera.capacidad_kw:g}".replace(".", ",")
        _par(pdf, "Capacidad instalada", f"{capacidad} kW")
    _par(pdf, "CU de la factura", formato_pesos_kwh(float(fila["cu"])))
    _par(pdf, "Cvm,i,j de la factura", formato_pesos_kwh(float(fila["cvm"])))
    _par(pdf, "Precios de bolsa de XM consultados", formato_fecha(fila.get("precios_cargados_en")))
    _par(pdf, "Calculada", formato_fecha(fila.get("creado_en")))
    _par(pdf, "Versión del motor", str(fila.get("motor_version") or ""))

    # Desglose.
    _titulo_seccion(pdf, "Desglose (art. 26, Res. CREG 174 de 2021)")
    for etiqueta, valor, destacado in renglones(fila):
        if destacado:
            pdf.ln(1)
            pdf.set_draw_color(*LINEA)
            pdf.line(pdf.l_margin, pdf.get_y(), pdf.w - pdf.r_margin, pdf.get_y())
            pdf.ln(1)
        _par(pdf, etiqueta, valor, destacado=destacado)

    # Avisos del cálculo (los de la marca ya se dijeron arriba).
    avisos = [
        a
        for a in fila.get("avisos") or []
        if isinstance(a, dict)
        and a.get("codigo") not in ("precios_preliminares", "horas_sin_precio")
        and isinstance(a.get("mensaje"), str)
    ]
    if avisos:
        _titulo_seccion(pdf, "Avisos")
        for a in avisos:
            detalle = [d for d in a.get("detalle") or [] if isinstance(d, str)]
            texto = a["mensaje"] + (f" ({', '.join(detalle)})" if detalle else "")
            _parrafo(pdf, f"- {texto}", color=TEXTO)

    _titulo_seccion(pdf, "Cómo se calcula")
    exc2 = EXC2_MCM if fila.get("modo") == Modo.MCM.value else EXC2_BOLSA
    _parrafo(pdf, SUPUESTOS.format(exc2=exc2))
    pdf.ln(3)
    _parrafo(pdf, AVISO_LEGAL, tamano=8.5)

    return bytes(pdf.output())
