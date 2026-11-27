import unittest

from contract_filters import filter_records


class ContractFilterTests(unittest.TestCase):
    def test_search_and_contractor_filters_return_only_matching_rows(self) -> None:
        records = [
            {
                "Contratista": "CityData",
                "Objeto": "Licencia de direcciones",
                "Estado Actual": "No verificable",
            },
            {
                "Contratista": "IT Globers",
                "Objeto": "Soporte ecommerce",
                "Estado Actual": "El periodo terminó",
            },
        ]

        result = filter_records(
            records,
            search="ecommerce",
            contractor="IT Globers",
        )

        self.assertEqual(result, [records[1]])

    def test_selected_single_row_is_the_only_row_to_send(self) -> None:
        records = [
            {
                "Contratista": "IT Globers",
                "Objeto": "Soporte ecommerce",
                "Estado Actual": "El periodo terminó",
            }
        ]

        result = filter_records(records, status="Terminado")

        self.assertEqual(len(result), 1)
        self.assertEqual(result[0]["Contratista"], "IT Globers")


if __name__ == "__main__":
    unittest.main()
