"""Push the current seed photographs into an existing database.

The seed only fills a photo when a product has none, which is right for a fresh
database and wrong when the photographs themselves are replaced. This updates
the bytes in place, matched by the product's Arabic name.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "backend"))

from sqlalchemy import select  # noqa: E402

from app.db import SessionLocal  # noqa: E402
from app.models import Product  # noqa: E402
from app.seed import PRODUCTS, _seed_image  # noqa: E402


def main() -> None:
    updated = 0
    with SessionLocal() as db:
        for name_ar, _name_en, _price, _stock, _ca, _ce, _da, _de, image_key in PRODUCTS:
            product = db.scalar(select(Product).where(Product.name_ar == name_ar))
            if product is None:
                continue
            image = _seed_image(image_key)
            if image is None:
                continue
            product.image_data, product.image_type = image
            updated += 1
        db.commit()
    print(f"updated {updated} product photographs")


if __name__ == "__main__":
    main()
