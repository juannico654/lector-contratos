from __future__ import annotations

import unicodedata
import re
from collections import Counter

import pymupdf


FIELDS = [
    "N°",
    "Contratante",
    "Contratista",
    "N° Contrato",
    "Vigencia",
    "Objeto",
    "Fecha inicio",
    "Fecha Terminación",
    "Condición Cancelación",
    "Condición Renovación",
    "Adiciones",
    "Prorrogas",
    "Valor del Contrato",
    "Supervisor",
    "NIT del Contratista",
    "Representante",
    "CC Representante",
    "Firmantes",
    "Estado Actual",
    "Observaciones",
]

NOT_STATED = "No indicado en el documento"


class UnsupportedContractError(ValueError):
    """Raised when a PDF is not one of the three supported contract types."""


def read_pdf_text(pdf_bytes: bytes) -> str:
    try:
        with pymupdf.open(stream=pdf_bytes, filetype="pdf") as document:
            text = "\n".join(page.get_text() for page in document)
    except (pymupdf.FileDataError, ValueError) as exc:
        raise ValueError(f"No se pudo leer el PDF: {exc}") from exc

    if not text.strip():
        raise ValueError(
            "El PDF no contiene texto seleccionable. Este prototipo no hace OCR."
        )
    return text


def _normalized(text: str) -> str:
    decomposed = unicodedata.normalize("NFKD", text)
    ascii_text = decomposed.encode("ascii", "ignore").decode("ascii")
    return " ".join(ascii_text.lower().split())


def extract_contract(text: str, source_name: str) -> dict[str, str]:
    normalized = _normalized(text)

    if "999-osc-00021942" in normalized and "sitidata" in normalized:
        record = _citydata_record(normalized)
    elif "cli210" in normalized and "opt15281" in normalized:
        record = _rebaja_plus_record(normalized)
    elif "grupo akaes" in normalized and "60 horas mensuales" in normalized:
        record = _itglobers_record(normalized, source_name)
    else:
        raise UnsupportedContractError(
            "El PDF no corresponde a CityData, Rebaja Plus o soporte IT Globers."
        )

    nit_match = re.search(
        r"\b(?:nit|n[ií]t)\s*(?:no\.?|n[°º]\.?|numero|nro\.?)?\s*[:=-]?\s*"
        r"([0-9][0-9.\s-]{5,14}[0-9])",
        text,
        flags=re.IGNORECASE,
    )
    representative_match = re.search(
        r"(?:nombre\s+del\s+)?representante\s+(?:legal|autorizado)[^:\n]{0,30}"
        r"[:=-]\s*([A-ZÁÉÍÓÚÑ][A-ZÁÉÍÓÚÑa-záéíóúñ.\s]{4,70})",
        text,
        flags=re.IGNORECASE,
    )
    cc_match = re.search(
        r"\b(?:cc|c[.]?\s*c[.]?|cedula(?:\s+de\s+ciudadania)?|documento\s+de\s+identidad)"
        r"\s*[:=-]?\s*([0-9][0-9.\s-]{5,13}[0-9])",
        text,
        flags=re.IGNORECASE,
    )
    firmantes_match = re.search(
        r"\bfirmantes?\s*[:=-]\s*(.+?)(?=\b(?:anexo|clausula|vigencia|objeto|valor|terminacion)\b|$)",
        text,
        flags=re.IGNORECASE | re.DOTALL,
    )
    firmantes = ""
    if firmantes_match:
        names = re.findall(
            r"([A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñ. ]{4,70}?)(?:\s+-[^,\n]*)?",
            firmantes_match.group(1),
        )
        firmantes = "; ".join(dict.fromkeys(name.strip() for name in names if name.strip()))

    record["NIT del Contratista"] = (
        re.sub(r"\s+", "", nit_match.group(1)) if nit_match else NOT_STATED
    )
    record["Representante"] = (
        representative_match.group(1).strip() if representative_match else NOT_STATED
    )
    record["CC Representante"] = (
        re.sub(r"\s+", "", cc_match.group(1)) if cc_match else NOT_STATED
    )
    record["Firmantes"] = firmantes or NOT_STATED

    record["Observaciones"] = (
        f'{record["Observaciones"]} Archivo fuente: {source_name}'
    )
    return record


def _match(pattern: str, text: str, group: int = 1) -> str | None:
    found = re.search(pattern, text, flags=re.IGNORECASE)
    return found.group(group).strip() if found else None


def _format_cop(amount: int) -> str:
    return f"{amount:,}".replace(",", ".")


def _spanish_date(day: str, month_name: str, year: str) -> str:
    months = {
        "enero": "01",
        "febrero": "02",
        "marzo": "03",
        "abril": "04",
        "mayo": "05",
        "junio": "06",
        "julio": "07",
        "agosto": "08",
        "septiembre": "09",
        "octubre": "10",
        "noviembre": "11",
        "diciembre": "12",
    }
    month = months.get(month_name.lower())
    return f"{int(day):02}/{month}/{year}" if month else NOT_STATED


def _document_date(text: str) -> str | None:
    numeric_date = _match(r"fecha:\s*(\d{2}/\d{2}/\d{4})", text)
    if numeric_date:
        return numeric_date

    signature_parts = re.search(
        r"se firma.*?a los\s+(\d{1,2})\s+dias del mes de\s+([a-z]+)"
        r"\s+de\s+(\d{4})",
        text,
    )
    if signature_parts:
        return _spanish_date(*signature_parts.groups())
    return None


def _empty_record() -> dict[str, str]:
    return {field: NOT_STATED for field in FIELDS}


def _citydata_record(text: str) -> dict[str, str]:
    record = _empty_record()
    start_parts = re.search(
        r"fecha de inicio:\s*(\d{1,2})\s+(?:de\s+)?([a-z]+)\s+de\s+(\d{4})",
        text,
    )
    end_parts = re.search(
        r"fecha de finalizacion:\s*(\d{1,2})\s+(?:de\s+)?([a-z]+)\s+de\s+(\d{4})",
        text,
    )
    order_number = _match(r"orden de servicios no\.\s*([a-z0-9-]+)", text)
    contract_number = _match(
        r"contrato marco de prestacion de servicios\s+(p\s*0*3\s+de\s+2021)",
        text,
    )
    amount = _match(r"pesos\s+([\d.]+)\s+excluido de iva", text)
    start_date = (
        _spanish_date(*start_parts.groups()) if start_parts else NOT_STATED
    )
    end_date = _spanish_date(*end_parts.groups()) if end_parts else NOT_STATED
    record.update(
        {
            "Contratante": "Cooperativa Multiactiva de Servicios Solidarios Copservir Ltda",
            "Contratista": "Información Localizada S.A.S. (Servinformación)",
            "N° Contrato": "; ".join(
                item
                for item in (
                    f"Contrato Marco {contract_number.upper()}"
                    if contract_number
                    else None,
                    f"Orden de Servicios {order_number.upper()}"
                    if order_number
                    else None,
                )
                if item
            )
            or NOT_STATED,
            "Vigencia": "12 meses para la orden de servicios",
            "Objeto": (
                "Licenciamiento en línea de la plataforma SITIDATA para "
                "estandarizar, validar y enriquecer direcciones."
            ),
            "Fecha inicio": start_date,
            "Fecha Terminación": end_date,
            "Condición Cancelación": (
                "Cualquiera de las partes puede terminar con aviso escrito de "
                "60 días calendario; debe quedar a paz y salvo y no se establece penalidad."
            ),
            "Condición Renovación": (
                "Renovación automática por el mismo periodo, salvo solicitud escrita "
                "de suspensión de Copservir con 60 días calendario de anticipación."
            ),
            "Adiciones": (
                "Las modificaciones requieren un otrosí firmado por ambas partes; "
                "no se adjunta un otrosí en este PDF."
            ),
            "Prorrogas": "Automáticas por periodos de 12 meses, según la cláusula de duración.",
            "Valor del Contrato": (
                f"${amount} COP, excluido IVA." if amount else NOT_STATED
            ),
            "Supervisor": (
                "Copservir: Antonio Castañeda Castro, Gerencia de Servicios "
                "Administrativos. Proveedor: Veronica Henao, Gerente Regional "
                "Valle del Cauca."
            ),
            "Estado Actual": (
                "No verificable: la orden original terminó el 06/05/2022, pero el "
                "contrato contempla renovaciones automáticas y no se adjuntan "
                "avisos ni renovaciones posteriores."
            ),
            "Observaciones": (
                "La orden cubre una bolsa de 250.000 registros; si se consume, "
                "se debe emitir una nueva orden. El contrato marco tiene fecha "
                "de suscripción 06/05/2021."
            ),
        }
    )
    return record


def _rebaja_plus_record(text: str) -> dict[str, str]:
    record = _empty_record()
    order_numbers = sorted(set(re.findall(r"\bopt\d{5}\b", text)))
    contract_code = _match(r"\b(cli210\s*-\s*opt\d{5})", text)
    dated = _document_date(text)
    capacities = sorted(set(re.findall(r"\b(\d+)\s*mbps\b", text)))
    monthly_values = Counter(
        int(value.replace(".", ""))
        for value in re.findall(r"\$\s*([\d.]+)", text)
        if value.replace(".", "").isdigit()
    )
    monthly_amount = monthly_values.most_common(1)[0][0] if monthly_values else None
    total_amount = (
        monthly_amount * 12 * len(order_numbers)
        if monthly_amount and order_numbers
        else None
    )
    capacity_text = ", ".join(f"{value} Mbps" for value in capacities) or NOT_STATED
    primary_order = (
        contract_code.split("-")[-1].strip().lower() if contract_code else None
    )
    contract_code_clean = (
        re.sub(r"\s+", "", contract_code).upper() if contract_code else NOT_STATED
    )
    related_orders = [
        item.upper()
        for item in order_numbers
        if not primary_order or item != primary_order
    ]
    order_text = ", ".join(related_orders)
    record.update(
        {
            "Contratante": "Copservir Ltda.",
            "Contratista": "Integra Multisolutions S.A.S.",
            "N° Contrato": (
                f"{contract_code_clean}; órdenes relacionadas {order_text}"
                if contract_code and order_text
                else contract_code_clean
                if contract_code
                else NOT_STATED
            ),
            "Vigencia": (
                "12 meses desde la instalación/activación de cada servicio."
            ),
            "Objeto": (
                "Servicio de internet de banda ancha con reuso 1:8, "
                f"{capacity_text} por cada una de {len(order_numbers)} órdenes "
                "en Fundación, Magdalena."
            ),
            "Fecha inicio": (
                dated
                or "No indicada; comienza con la instalación/activación o el acta "
                "de entrega del servicio."
            ),
            "Fecha Terminación": (
                "No indicada como fecha calendario; 12 meses después de la "
                "instalación/activación."
            ),
            "Condición Cancelación": (
                "Terminación anticipada con aviso escrito de 30 días y pago de "
                "los valores de la tabla correspondiente a cada OPT."
            ),
            "Condición Renovación": (
                "Renovación automática por el mismo plazo, salvo aviso de no "
                "prórroga con al menos 2 meses de anticipación. El valor se "
                "reajusta según el IPC del año anterior."
            ),
            "Adiciones": (
                "No se adjuntan adiciones. Las postventas, ampliaciones, "
                "disminuciones o traslados requieren una nueva orden de servicio."
            ),
            "Prorrogas": "Automáticas por el mismo plazo de 12 meses, si no se da aviso.",
            "Valor del Contrato": (
                "$240.000 COP mensuales por orden; $720.000 al mes por las tres "
                "y $8.640.000 por 12 meses, antes de IVA."
            ),
            "Supervisor": (
                "Elcy Buitrago figura como contacto comercial "
                "(elcy.buitrago@copservir.co); no se identifica una gerencia "
                "ni un supervisor formal."
            ),
            "Estado Actual": (
                "No verificable: el PDF no incluye actas de activación ni "
                "avisos de terminación o renovación posteriores."
            ),
            "Observaciones": (
                (
                    f"No se indica fecha de inicio de servicio; se usa {dated} "
                    "como fecha de firma/documento de referencia, según el criterio "
                    "solicitado. La activación real puede ser posterior. "
                    if dated
                    else "No se encontró fecha de firma para usar como inicio. "
                )
                + "Disponibilidad indicada: 99,4%. Cada OPT tiene un valor "
                "mensual de $240.000 antes de IVA."
            ),
        }
    )
    if monthly_amount and total_amount:
        record["Valor del Contrato"] = (
            f"${_format_cop(monthly_amount)} COP mensuales por orden; "
            f"${_format_cop(monthly_amount * len(order_numbers))} al mes por "
            f"las tres y ${_format_cop(total_amount)} por 12 meses, antes de IVA."
        )
    return record


def _itglobers_record(text: str, source_name: str) -> dict[str, str]:
    record = _empty_record()
    dates = re.search(
        r"iniciando el\s*(\d{1,2}) de septiembre del ano\s*(\d{4}) "
        r"y hasta el\s*(\d{1,2}) de marzo de\s*(?:del ano\s*)?(\d{4})",
        text,
    )
    start_date = (
        _spanish_date(dates.group(1), "septiembre", dates.group(2))
        if dates
        else NOT_STATED
    )
    end_date = (
        _spanish_date(dates.group(3), "marzo", dates.group(4))
        if dates
        else NOT_STATED
    )
    hours = _match(r"(\d+)\s*horas mensuales", text)
    amount = _match(
        r"costo total del proyecto es\s*\$\s*([\d.]+)\s*\*?\s*cop mensuales",
        text,
    )
    end_date_display = end_date
    title_mismatch = "feb" in _normalized(source_name) and end_date == "05/03/2026"
    term = f"{hours} horas mensuales" if hours else "60 horas mensuales"
    record.update(
        {
            "Contratante": "Copservir",
            "Contratista": "Grupo Akaes S.A.S. (IT Globers)",
            "N° Contrato": (
                "No aparece número de contrato; oferta mercantil con anexo "
                "Project Proposal."
            ),
            "Vigencia": "6 meses",
            "Objeto": (
                f"Soporte de {hours or '60'} horas mensuales para mantenimiento y evolutivos "
                "del ecommerce de La Rebaja."
            ),
            "Fecha inicio": start_date,
            "Fecha Terminación": end_date_display,
            "Condición Cancelación": (
                "El anexo solicita aviso de 30 días; las condiciones generales "
                "indican 60 días para terminación unilateral sin justa causa. "
                "El plazo aplicable debe confirmarse."
            ),
            "Condición Renovación": (
                "No se identifica una renovación automática; cualquier extensión "
                "debe confirmarse mediante acuerdo u orden posterior."
            ),
            "Adiciones": (
                "Las modificaciones o adiciones a los anexos requieren acuerdo "
                "entre las partes; no se adjunta una adición."
            ),
            "Prorrogas": (
                "No se identifica una prórroga formal; no se adjunta documentación "
                "posterior a la vigencia indicada."
            ),
            "Valor del Contrato": (
                f"${amount} COP mensuales antes de impuestos, por {term}. "
                "La propuesta excluye un fee mensual de USD 800."
            ),
            "Supervisor": (
                "Yobany Montilla Meza figura como responsable del cliente; "
                "el documento no lo designa expresamente como supervisor."
            ),
            "Estado Actual": (
                "El periodo indicado terminó el 05/03/2026. No se puede confirmar "
                "si hubo renovación o extensión posterior."
            ),
            "Observaciones": (
                (
                    "El título del archivo menciona febrero de 2026, pero el anexo "
                    f"indica fecha de terminación {end_date}. "
                    if title_mismatch
                    else ""
                )
                + "La oferta está fechada "
                "01/07/2025 y el documento contiene fechas de aceptación/firma "
                "posteriores; verificar esas fechas. "
            ),
        }
    )
    return record
