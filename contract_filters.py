from __future__ import annotations


FILTER_STATUSES = ("Todos", "Por verificar", "Terminado", "En curso")


def _status(record: dict[str, str]) -> str:
    current_state = record.get("Estado Actual", "").casefold()
    if "no verificable" in current_state or "no se puede confirmar" in current_state:
        return "Por verificar"
    if "termin" in current_state:
        return "Terminado"
    return "En curso"


def filter_records(
    records: list[dict[str, str]],
    search: str = "",
    contractor: str = "Todos",
    status: str = "Todos",
) -> list[dict[str, str]]:
    query = search.strip().casefold()
    return [
        record
        for record in records
        if (not query or any(query in value.casefold() for value in record.values()))
        and (contractor == "Todos" or record.get("Contratista") == contractor)
        and (status == "Todos" or _status(record) == status)
    ]
