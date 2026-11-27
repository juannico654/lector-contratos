from pathlib import Path
import unittest

from contract_reader import (
    FIELDS,
    UnsupportedContractError,
    extract_contract,
    read_pdf_text,
)


PDF_DIR = Path(__file__).resolve().parents[1] / "PDFs"


class ContractReaderTests(unittest.TestCase):
    def read_record(self, filename: str) -> dict[str, str]:
        pdf_path = PDF_DIR / filename
        text = read_pdf_text(pdf_path.read_bytes())
        return extract_contract(text, filename)

    def test_extracts_citydata_order_fields(self) -> None:
        record = self.read_record(
            "CONTRATO_MARCO_DE_PRESTACIÓN_DE_SERVICIOS_COPSERVIR_CityData.pdf"
        )
        self.assertEqual(len(record), len(FIELDS))
        self.assertIn("999-OSC-00021942", record["N° Contrato"])
        self.assertEqual(record["Fecha inicio"], "06/05/2021")
        self.assertEqual(record["Fecha Terminación"], "06/05/2022")
        self.assertIn("$58.063.500", record["Valor del Contrato"])

    def test_uses_rebaja_document_date_as_requested_start_fallback(self) -> None:
        record = self.read_record(
            "CONTRATO SERVICIO DE INTERNET - REBAJA PLUS No. 1 FUNDACION CENTRO, "
            "REBAJA PLUS No. 2 FUNDACION PLAZA DE MERCADO, REBAJA PLUS No. 3 "
            "FUNDACION CALZACOSTA.pdf"
        )
        self.assertEqual(record["Fecha inicio"], "15/04/2025")
        self.assertIn("fecha de firma/documento", record["Observaciones"])
        self.assertEqual(
            record["N° Contrato"],
            "CLI210-OPT15281; órdenes relacionadas OPT15282, OPT15283",
        )
        self.assertIn("2 meses", record["Condición Renovación"])
        self.assertIn("$8.640.000", record["Valor del Contrato"])

    def test_flags_itglobers_date_mismatch_and_cancel_notice(self) -> None:
        record = self.read_record(
            "RENOVACIÓN_SOPORTE_LA_REBAJA_60H_ITGLOBERS_SEPT_2025_FEB_2026.pdf"
        )
        self.assertEqual(record["Fecha Terminación"], "05/03/2026")
        self.assertIn("30 días", record["Condición Cancelación"])
        self.assertIn("60 días", record["Condición Cancelación"])
        self.assertIn("febrero", record["Observaciones"].lower())

    def test_rejects_unrecognized_contract_text(self) -> None:
        with self.assertRaises(UnsupportedContractError):
            extract_contract("Texto que no identifica un contrato compatible", "x.pdf")

    def test_rejects_corrupt_pdf(self) -> None:
        with self.assertRaises(ValueError):
            read_pdf_text(b"not a PDF")


if __name__ == "__main__":
    unittest.main()
