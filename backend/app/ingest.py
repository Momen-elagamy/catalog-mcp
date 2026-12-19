"""Turn pasted text or a CSV into product rows.

Real Egyptian shop catalogues arrive as WhatsApp text or a hand-kept sheet, so
the parser is forgiving: any of |, tab, comma or semicolon as the separator, an
optional header row, Arabic-Indic digits, and prices written like "420 EGP".
"""

import csv
import io
import re
from decimal import Decimal, InvalidOperation

HEADER_ALIASES = {
    "name": {"name", "product", "product name", "item", "المنتج", "اسم المنتج", "الصنف"},
    "price": {"price", "price egp", "سعر", "السعر", "سعر البيع"},
    "stock": {"stock", "qty", "quantity", "count", "الكمية", "مخزون", "المخزون"},
    "description": {"description", "desc", "details", "الوصف", "تفاصيل"},
    "category": {"category", "type", "الفئة", "النوع", "القسم"},
    "sku": {"sku", "code", "barcode", "الكود", "الباركود"},
}

ARABIC_DIGITS = str.maketrans("٠١٢٣٤٥٦٧٨٩", "0123456789")


def normalize_digits(value: str) -> str:
    return (value or "").translate(ARABIC_DIGITS)


def parse_price(value: str) -> Decimal:
    text = normalize_digits(str(value)).replace(",", ".")
    match = re.search(r"\d+(?:\.\d+)?", text)
    if not match:
        return Decimal("0")
    try:
        return Decimal(match.group(0)).quantize(Decimal("0.01"))
    except InvalidOperation:
        return Decimal("0")


def parse_stock(value: str) -> int:
    text = normalize_digits(str(value))
    match = re.search(r"-?\d+", text)
    return int(match.group(0)) if match else 0


def detect_delimiter(line: str) -> str:
    for candidate in ("|", "\t", ";", ","):
        if candidate in line:
            return candidate
    return ","


def looks_like_header(cells: list[str]) -> bool:
    normalized = {c.strip().lower() for c in cells}
    for aliases in HEADER_ALIASES.values():
        if normalized & aliases:
            return True
    return False


def column_map(cells: list[str]) -> dict[str, int]:
    mapping: dict[str, int] = {}
    for index, cell in enumerate(cells):
        key = cell.strip().lower()
        for field, aliases in HEADER_ALIASES.items():
            if key in aliases and field not in mapping:
                mapping[field] = index
    return mapping


def parse_rows(raw: str) -> list[dict]:
    """Return product dicts with name, price, stock, description, category, sku."""
    text = (raw or "").strip()
    if not text:
        return []

    first_line = text.splitlines()[0]
    if detect_delimiter(first_line) == "," and first_line.count(",") >= 2:
        records = [row for row in csv.reader(io.StringIO(text)) if any(cell.strip() for cell in row)]
    else:
        delimiter = detect_delimiter(first_line)
        records = [
            [cell.strip() for cell in line.split(delimiter)]
            for line in text.splitlines()
            if line.strip()
        ]

    if not records:
        return []

    mapping: dict[str, int] = {}
    if looks_like_header(records[0]):
        mapping = column_map(records[0])
        records = records[1:]

    rows: list[dict] = []
    for record in records:
        if not any(cell.strip() for cell in record):
            continue

        def cell(field: str, fallback: int) -> str:
            index = mapping.get(field, fallback)
            if index < len(record):
                return str(record[index]).strip()
            return ""

        name = cell("name", 0)
        if not name:
            continue
        rows.append(
            {
                "name": name[:200],
                "price": parse_price(cell("price", 1)),
                "stock": parse_stock(cell("stock", 2)),
                "description": cell("description", 3)[:2000],
                "category": cell("category", 4)[:80],
                "sku": cell("sku", 5)[:80],
            }
        )
    return rows
