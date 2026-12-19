"""One place that decides how money is written in each language."""

CURRENCY_LABELS = {
    "EGP": {"ar": "ج.م", "en": "EGP"},
    "SAR": {"ar": "ر.س", "en": "SAR"},
    "AED": {"ar": "د.إ", "en": "AED"},
    "USD": {"ar": "دولار", "en": "USD"},
    "EUR": {"ar": "يورو", "en": "EUR"},
}


def label(currency: str, lang: str = "en") -> str:
    entry = CURRENCY_LABELS.get((currency or "").upper())
    if entry is None:
        return currency or ""
    return entry["ar" if lang == "ar" else "en"]
