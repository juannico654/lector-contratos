from __future__ import annotations

import json
import re
from typing import Any

import gspread
from google.oauth2.service_account import Credentials

from contract_reader import FIELDS


SHEETS_SCOPE = ["https://www.googleapis.com/auth/spreadsheets"]


def spreadsheet_key(sheet_url_or_key: str) -> str:
    value = sheet_url_or_key.strip()
    match = re.search(r"/spreadsheets/d/([a-zA-Z0-9_-]+)", value)
    if match:
        return match.group(1)
    if re.fullmatch(r"[a-zA-Z0-9_-]+", value):
        return value
    raise ValueError("Ingresa el enlace de Google Sheets o el ID de la hoja.")


def service_account_info(credentials_bytes: bytes) -> dict[str, Any]:
    try:
        info = json.loads(credentials_bytes.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise ValueError("El archivo de credenciales no es un JSON válido.") from exc
    if info.get("type") != "service_account":
        raise ValueError(
            "Se requiere un JSON de cuenta de servicio de Google Cloud."
        )
    required = {"client_email", "private_key", "token_uri"}
    if not required.issubset(info):
        raise ValueError("El JSON no contiene los campos de cuenta de servicio requeridos.")
    return info


def sync_records(
    credentials_bytes: bytes,
    sheet_url_or_key: str,
    worksheet_name: str,
    records: list[dict[str, str]],
) -> tuple[int, int]:
    info = service_account_info(credentials_bytes)
    credentials = Credentials.from_service_account_info(info, scopes=SHEETS_SCOPE)
    client = gspread.authorize(credentials)
    spreadsheet = client.open_by_key(spreadsheet_key(sheet_url_or_key))

    try:
        worksheet = spreadsheet.worksheet(worksheet_name)
    except gspread.WorksheetNotFound:
        worksheet = spreadsheet.add_worksheet(
            title=worksheet_name,
            rows=max(100, len(records) + 1),
            cols=len(FIELDS),
        )

    existing = worksheet.get_all_values()
    if not existing or not any(cell.strip() for cell in existing[0]):
        worksheet.update("A1", [FIELDS], value_input_option="RAW")
        existing = [FIELDS]
    elif existing[0][: len(FIELDS)] != FIELDS:
        raise ValueError(
            "La primera fila de la pestaña no coincide con los encabezados "
            "esperados. Usa una pestaña vacía o una primera fila con los 16 campos."
        )

    rows_by_contract_number: dict[str, int] = {}
    next_number = 1
    for row_index, row in enumerate(existing[1:], start=2):
        padded = row + [""] * (len(FIELDS) - len(row))
        contract_number = padded[3].strip()
        if contract_number and contract_number != "No indicado en el documento":
            rows_by_contract_number[contract_number] = row_index
        try:
            next_number = max(next_number, int(padded[0]) + 1)
        except (ValueError, TypeError):
            continue

    to_append: list[list[str]] = []
    updated = 0
    appended = 0
    for record in records:
        values = [str(record.get(field, "")) for field in FIELDS]
        contract_number = values[3].strip()
        existing_row = rows_by_contract_number.get(contract_number)

        if existing_row is not None:
            values[0] = str(existing_row - 1)
            worksheet.update(
                f"A{existing_row}:P{existing_row}",
                [values],
                value_input_option="RAW",
            )
            updated += 1
            continue

        values[0] = str(next_number)
        next_number += 1
        to_append.append(values)
        appended += 1

    if to_append:
        worksheet.append_rows(to_append, value_input_option="RAW")
    worksheet.set_basic_filter()
    return appended, updated
