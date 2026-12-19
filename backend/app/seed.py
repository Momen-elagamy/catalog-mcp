"""Idempotent demo seed: one shop, one login, a realistic skincare catalogue.

The catalogue is demo data, labelled as such in the UI and the README.
"""

import re
from decimal import Decimal
from pathlib import Path

from sqlalchemy import select

from app.cache import write_catalog
from app.config import get_settings
from app.db import Base, SessionLocal, engine
from app.models import Product, Shop, User
from app.security import hash_password

settings = get_settings()

# Real photographs for the demo catalogue live here, one file per product, named
# after the product. A missing file simply means that product keeps the empty
# placeholder. Sources and licences are recorded in seed_images/CREDITS.md.
IMAGE_DIR = Path(__file__).resolve().parent / "seed_images"


def _slug(value: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-")


def _seed_image(name: str) -> tuple[bytes, str] | None:
    for suffix, content_type in ((".jpg", "image/jpeg"), (".jpeg", "image/jpeg"), (".png", "image/png"), (".webp", "image/webp")):
        path = IMAGE_DIR / f"{_slug(name)}{suffix}"
        if path.is_file():
            return path.read_bytes(), content_type
    return None

SHOP = {
    "slug": "demo-shop",
    "name": "Demo shop",
    "city": "Mansoura",
    "currency": "EGP",
    "contact": "WhatsApp +20 100 000 0000",
    "policy": (
        "Delivery in Mansoura and Talkha, 1-2 days, 25 EGP. Cash on delivery. "
        "Returns accepted within 3 days if the item is unopened. Orders on WhatsApp."
    ),
}

PRODUCTS = [
    ("Vitamin C serum 30ml", "420", 12, "Serum", "Brightening vitamin C serum, 30ml dropper bottle"),
    ("Sunscreen SPF 50", "350", 4, "Sun care", "Light daily sunscreen, SPF 50, 50ml"),
    ("Hyaluronic acid 20ml", "280", 0, "Serum", "Hydrating hyaluronic acid serum, 20ml"),
    ("Lip balm", "90", 0, "Lip care", "Moisturising lip balm with shea butter"),
    ("Gentle face wash", "180", 9, "Cleanser", "Soap-free daily face wash, 150ml"),
    ("Niacinamide serum 30ml", "310", 6, "Serum", "10% niacinamide serum for uneven tone"),
    ("Moisturising cream 50ml", "240", 7, "Moisturiser", "Fragrance-free daily moisturiser"),
    ("Micellar water 200ml", "150", 11, "Cleanser", "Micellar cleansing water for sensitive skin"),
    ("Clay mask 100ml", "300", 5, "Mask", "Kaolin clay mask for oily skin"),
    ("Aloe vera gel 150ml", "120", 14, "Soothing", "Pure aloe vera gel, soothing after sun"),
    ("Eye cream 15ml", "260", 6, "Eye care", "Light eye cream for dark circles"),
    ("Rose water toner 200ml", "200", 8, "Toner", "Rose water toner, alcohol free"),
    ("Body lotion 250ml", "220", 10, "Body care", "Daily body lotion with urea"),
    ("Sunscreen SPF 30 kids", "300", 5, "Sun care", "Mineral sunscreen for children"),
    ("Salicylic acid 2% solution 30ml", "330", 3, "Treatment", "BHA exfoliant for congested skin"),
]


def seed() -> None:
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        user = db.scalar(select(User).where(User.email == settings.demo_email))
        if user is None:
            user = User(email=settings.demo_email, password_hash=hash_password(settings.demo_password), is_verified=True)
            db.add(user)
            db.commit()
            db.refresh(user)

        shop = db.scalar(select(Shop).where(Shop.slug == SHOP["slug"]))
        if shop is None:
            shop = Shop(owner_id=user.id, **SHOP)
            db.add(shop)
            db.commit()
            db.refresh(shop)

        existing = {p.name: p for p in db.scalars(select(Product).where(Product.shop_id == shop.id))}
        for name, price, stock, category, description in PRODUCTS:
            product = existing.get(name)
            if product is None:
                product = Product(
                    shop_id=shop.id,
                    name=name,
                    price=Decimal(price),
                    stock=stock,
                    category=category,
                    description=description,
                )
                db.add(product)
            # A photograph dropped into seed_images comes back on every reseed.
            image = _seed_image(name)
            if image is not None and not product.image_data:
                product.image_data, product.image_type = image
        db.commit()
        payload = write_catalog(db, shop)
        print(f"seeded shop '{shop.slug}' with {payload['product_count']} products")
        print(f"login: {settings.demo_email} / {settings.demo_password}")
    finally:
        db.close()


if __name__ == "__main__":
    seed()
