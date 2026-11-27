import json
import unittest
from unittest.mock import patch

from contract_reader import FIELDS
from google_sheets import service_account_info, spreadsheet_key, sync_records


SERVICE_ACCOUNT = {
    "type": "service_account",
    "client_email": "contracts@example.iam.gserviceaccount.com",
    "private_key": "test-key",
    "token_uri": "https://oauth2.googleapis.com/token",
}


class FakeWorksheet:
    def __init__(self, rows: list[list[str]]) -> None:
        self.rows = rows
        self.updates: list[tuple[str, list[list[str]]]] = []
        self.appended: list[list[str]] = []
        self.filter_enabled = False

    def get_all_values(self) -> list[list[str]]:
        return self.rows

    def update(
        self,
        range_name: str,
        values: list[list[str]],
        value_input_option: str,
    ) -> None:
        self.updates.append((range_name, values))
        if range_name == "A1":
            self.rows = values

    def append_rows(
        self,
        values: list[list[str]],
        value_input_option: str,
    ) -> None:
        self.appended.extend(values)

    def set_basic_filter(self) -> None:
        self.filter_enabled = True


class FakeSpreadsheet:
    def __init__(self, worksheet: FakeWorksheet) -> None:
        self._worksheet = worksheet

    def worksheet(self, worksheet_name: str) -> FakeWorksheet:
        return self._worksheet


class FakeClient:
    def __init__(self, spreadsheet: FakeSpreadsheet) -> None:
        self._spreadsheet = spreadsheet

    def open_by_key(self, key: str) -> FakeSpreadsheet:
        return self._spreadsheet


class GoogleSheetsTests(unittest.TestCase):
    def test_extracts_sheet_id_from_url(self) -> None:
        self.assertEqual(
            spreadsheet_key("https://docs.google.com/spreadsheets/d/sheet_123/edit"),
            "sheet_123",
        )

    def test_rejects_non_service_account_json(self) -> None:
        with self.assertRaises(ValueError):
            service_account_info(json.dumps({"type": "authorized_user"}).encode())

    def test_creates_headers_and_appends_rows(self) -> None:
        worksheet = FakeWorksheet([])
        client = FakeClient(FakeSpreadsheet(worksheet))
        record = {field: "" for field in FIELDS}
        record["N° Contrato"] = "CON-1"

        with (
            patch("google_sheets.Credentials.from_service_account_info"),
            patch("google_sheets.gspread.authorize", return_value=client),
        ):
            result = sync_records(
                json.dumps(SERVICE_ACCOUNT).encode(),
                "sheet_123",
                "Contratos",
                [record],
            )

        self.assertEqual(result, (1, 0))
        self.assertEqual(worksheet.rows[0], FIELDS)
        self.assertEqual(worksheet.appended[0][0], "1")
        self.assertEqual(worksheet.appended[0][3], "CON-1")
        self.assertTrue(worksheet.filter_enabled)


if __name__ == "__main__":
    unittest.main()
