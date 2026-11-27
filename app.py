from __future__ import annotations

import hashlib
import os
from pathlib import Path

import gspread
import pandas as pd
import streamlit as st
from google.auth.exceptions import GoogleAuthError

from contract_reader import FIELDS, extract_contract, read_pdf_text
from contract_filters import filter_records
from google_sheets import sync_records


BASE_DIR = Path(__file__).resolve().parent
PDF_DIR = BASE_DIR / "PDFs"
SERVICE_ACCOUNT_PATH = Path(
    os.environ.get(
        "GOOGLE_SERVICE_ACCOUNT_FILE",
        str(BASE_DIR / "copservir-reportes-00a2743300c3.json"),
    )
)
if not SERVICE_ACCOUNT_PATH.is_absolute():
    SERVICE_ACCOUNT_PATH = BASE_DIR / SERVICE_ACCOUNT_PATH

DEFAULT_FILES = (
    "CONTRATO SERVICIO DE INTERNET - REBAJA PLUS No. 1 FUNDACION CENTRO, "
    "REBAJA PLUS No. 2 FUNDACION PLAZA DE MERCADO, REBAJA PLUS No. 3 "
    "FUNDACION CALZACOSTA.pdf",
    "CONTRATO_MARCO_DE_PRESTACIÓN_DE_SERVICIOS_COPSERVIR_CityData.pdf",
    "RENOVACIÓN_SOPORTE_LA_REBAJA_60H_ITGLOBERS_SEPT_2025_FEB_2026.pdf",
)

st.set_page_config(
    page_title="Gestión de contratos | Copservir",
    page_icon="📄",
    layout="wide",
    initial_sidebar_state="expanded",
)
st.markdown(
    """
    <style>
    .stApp {
        background: linear-gradient(180deg, #f3f7f8 0%, #ffffff 280px);
    }
    [data-testid="stHeader"] { background: transparent; }
    .block-container { max-width: 1440px; padding-top: 2rem; }
    .contract-hero {
        padding: 1.5rem 1.8rem;
        margin-bottom: 1.25rem;
        color: white;
        border-radius: 18px;
        background: linear-gradient(115deg, #123b50 0%, #147d78 100%);
        box-shadow: 0 12px 30px rgba(18, 59, 80, 0.15);
    }
    .contract-hero h1 { margin: 0; color: white; font-size: 2rem; }
    .contract-hero p { margin: .45rem 0 0; color: #e2f2ef; }
    div[data-testid="stMetric"] {
        padding: 1rem 1.1rem;
        background: white;
        border: 1px solid #e3eaed;
        border-radius: 14px;
        box-shadow: 0 4px 14px rgba(18, 59, 80, .05);
    }
    div.stButton > button[kind="primary"] {
        border-radius: 10px;
        font-weight: 650;
    }
    div[data-testid="stFileUploaderDropzone"] {
        border: 1px dashed #147d78;
        border-radius: 14px;
        background: #f7fbfa;
    }
    </style>
    """,
    unsafe_allow_html=True,
)

st.markdown(
    """
    <div class="contract-hero">
      <h1>Gestión de contratos</h1>
      <p>Extrae, filtra y revisa la información antes de registrarla en Google Sheets.</p>
    </div>
    """,
    unsafe_allow_html=True,
)

if not PDF_DIR.is_dir():
    st.error(f"No existe la carpeta de contratos: {PDF_DIR}")
    st.stop()

available_files = sorted(path.name for path in PDF_DIR.glob("*.pdf"))
defaults = [name for name in DEFAULT_FILES if name in available_files]

with st.sidebar:
    st.header("1 · Documentos")
    selected_files = st.multiselect(
        "Contratos disponibles en la carpeta",
        options=available_files,
        default=defaults,
    )
    uploaded_files = st.file_uploader(
        "O arrastra aquí uno o más contratos PDF",
        type=["pdf"],
        accept_multiple_files=True,
        help="Puedes seleccionar los archivos o arrastrarlos a esta zona.",
    )

    st.divider()
    st.header("2 · Google Sheets")
    sheet_url = st.text_input(
        "Enlace o ID de la hoja",
        key="sheet_url",
        placeholder="https://docs.google.com/spreadsheets/d/...",
    )
    worksheet_name = st.text_input(
        "Pestaña destino",
        value="Contratos",
        key="worksheet_name",
    )
    if SERVICE_ACCOUNT_PATH.is_file():
        st.success("Credencial local detectada.")
    else:
        st.error(
            "No se encontró el JSON de la cuenta de servicio en la carpeta del proyecto."
        )

    analyze = st.button(
        "Analizar contratos",
        type="primary",
        use_container_width=True,
        disabled=not selected_files and not uploaded_files,
    )

if analyze:
    sources: dict[str, bytes] = {}
    for file_name in selected_files:
        file_path = PDF_DIR / file_name
        try:
            sources[file_name] = file_path.read_bytes()
        except OSError as exc:
            st.error(f"No se pudo leer {file_name}: {exc}")

    for uploaded_file in uploaded_files or []:
        sources[uploaded_file.name] = uploaded_file.getvalue()

    extracted: list[dict[str, str]] = []
    errors: list[str] = []
    for file_name, pdf_bytes in sources.items():
        try:
            record = extract_contract(read_pdf_text(pdf_bytes), file_name)
            record["N°"] = str(len(extracted) + 1)
            extracted.append(record)
        except (OSError, ValueError) as exc:
            errors.append(f"{file_name}: {exc}")

    st.session_state.pop("contract_editor", None)
    st.session_state["contract_records"] = extracted
    st.session_state["contract_errors"] = errors
    st.session_state["applied_filters"] = {
        "search": "",
        "contractor": "Todos",
        "status": "Todos",
    }

for error in st.session_state.get("contract_errors", []):
    st.error(error)

records = st.session_state.get("contract_records", [])
if records:
    with st.container(border=True):
        st.subheader("Contratos leídos")
        metric_columns = st.columns(3)
        metric_columns[0].metric("Documentos", len(records))
        metric_columns[1].metric(
            "Fechas por verificar",
            sum(
                "no verificable" in row.get("Estado Actual", "").lower()
                for row in records
            ),
        )
        metric_columns[2].metric("Hojas destino", "Google Sheets")

    st.subheader("Aplicar filtros")
    contractors = sorted({row["Contratista"] for row in records})
    filter_defaults = st.session_state.get(
        "applied_filters",
        {"search": "", "contractor": "Todos", "status": "Todos"},
    )
    contractor_options = ["Todos", *contractors]
    with st.form("contract_filters"):
        filter_columns = st.columns([2, 1, 1, 1])
        search_text = filter_columns[0].text_input(
            "Buscar en los contratos",
            value=filter_defaults["search"],
            placeholder="Empresa, objeto, número, observaciones...",
        )
        contractor_filter = filter_columns[1].selectbox(
            "Contratista",
            contractor_options,
            index=(
                contractor_options.index(filter_defaults["contractor"])
                if filter_defaults["contractor"] in contractor_options
                else 0
            ),
        )
        status_options = ["Todos", "Por verificar", "Terminado", "En curso"]
        status_filter = filter_columns[2].selectbox(
            "Estado",
            status_options,
            index=(
                status_options.index(filter_defaults["status"])
                if filter_defaults["status"] in status_options
                else 0
            ),
        )
        apply_filters = filter_columns[3].form_submit_button(
            "Aplicar filtros",
            type="primary",
            use_container_width=True,
        )

    if apply_filters:
        st.session_state["applied_filters"] = {
            "search": search_text,
            "contractor": contractor_filter,
            "status": status_filter,
        }

    active_filters = st.session_state.get(
        "applied_filters",
        {"search": "", "contractor": "Todos", "status": "Todos"},
    )

    filtered_records = filter_records(
        records,
        search=active_filters["search"],
        contractor=active_filters["contractor"],
        status=active_filters["status"],
    )
    st.caption(
        f"Mostrando {len(filtered_records)} de {len(records)} contratos. "
        "Marca las filas que quieres enviar."
    )
    if filtered_records:
        table_rows = [{"Enviar": True, **row} for row in filtered_records]
        table_frame = pd.DataFrame(table_rows, columns=["Enviar", *FIELDS])
        filter_key = hashlib.sha1(
            "|".join(
                [
                    active_filters["search"],
                    active_filters["contractor"],
                    active_filters["status"],
                    *(row["N° Contrato"] for row in filtered_records),
                ]
            ).encode("utf-8")
        ).hexdigest()[:10]
        edited = st.data_editor(
            table_frame,
            hide_index=True,
            num_rows="fixed",
            use_container_width=True,
            key=f"contract_editor_{filter_key}",
            column_config={
                "Enviar": st.column_config.CheckboxColumn(
                    "Enviar",
                    help="Desmarca los contratos que no quieras cargar.",
                    default=True,
                )
            },
        )
        checked_records = edited.loc[edited["Enviar"]].drop(columns=["Enviar"])
        final_records = checked_records.fillna("").astype(str).to_dict(orient="records")
        st.caption(f"Seleccionadas para envío: {len(final_records)}")

        if st.button(
            "Enviar selección a Google Sheets",
            type="primary",
            disabled=(
                not final_records
                or not sheet_url.strip()
                or not worksheet_name.strip()
                or not SERVICE_ACCOUNT_PATH.is_file()
            ),
        ):
            try:
                appended, updated = sync_records(
                    SERVICE_ACCOUNT_PATH.read_bytes(),
                    sheet_url,
                    worksheet_name.strip(),
                    final_records,
                )
            except (
                OSError,
                ValueError,
                gspread.GSpreadException,
                GoogleAuthError,
            ) as exc:
                st.error(f"No se pudieron cargar los datos: {exc}")
            else:
                st.success(
                    f"Carga completada: {appended} filas agregadas y "
                    f"{updated} actualizadas."
                )
    else:
        st.info("Los filtros no coinciden con ningún contrato.")
elif selected_files or uploaded_files:
    st.info("Pulsa **Analizar contratos** para procesar los PDF seleccionados.")

st.caption(
    "La extracción se procesa localmente. Los datos se envían a Google únicamente "
    "cuando pulsas el botón de carga. Revisa fechas y estado contractual antes de enviar."
)
