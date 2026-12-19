from app.ingest import parse_rows


def test_pipe_separated_rows_without_header():
    rows = parse_rows("Vitamin C serum 30ml | 420 | 12\nLip balm | 90 | 0")
    assert len(rows) == 2
    assert rows[0]["name"] == "Vitamin C serum 30ml"
    assert float(rows[0]["price"]) == 420
    assert rows[0]["stock"] == 12
    assert rows[1]["stock"] == 0


def test_csv_with_header_and_currency_suffix():
    raw = "name,price,stock,description\nSunscreen SPF 50,350 EGP,4,Daily sunscreen\n"
    rows = parse_rows(raw)
    assert len(rows) == 1
    assert rows[0]["name"] == "Sunscreen SPF 50"
    assert float(rows[0]["price"]) == 350
    assert rows[0]["stock"] == 4
    assert rows[0]["description"] == "Daily sunscreen"


def test_arabic_header_and_digits():
    raw = "المنتج | السعر | الكمية\nسيروم فيتامين سي | ٤٢٠ | ١٢"
    rows = parse_rows(raw)
    assert len(rows) == 1
    assert rows[0]["name"] == "سيروم فيتامين سي"
    assert float(rows[0]["price"]) == 420
    assert rows[0]["stock"] == 12


def test_blank_lines_and_missing_names_are_skipped():
    raw = "Name | Price | Stock\n\n | 100 | 5\nFace wash | 180 | 9\n"
    rows = parse_rows(raw)
    assert [r["name"] for r in rows] == ["Face wash"]


def test_empty_input_returns_nothing():
    assert parse_rows("   ") == []
