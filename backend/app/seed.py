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
    "name": "المتجر التجريبي",
    "city": "المنصورة",
    "currency": "EGP",
    "contact": "واتساب ‎+20 100 000 0000",
    "policy": (
        "التوصيل داخل المنصورة وطلخا خلال 1-2 يوم، 25 ج.م. الدفع عند الاستلام. "
        "الاسترجاع خلال 3 أيام إذا كان المنتج مغلقًا. الطلبات عبر واتساب."
    ),
}

PRODUCTS = [
    ('سيروم فيتامين سي 30 مل', '420', 12, 'Serum', 'سيروم فيتامين سي لتفتيح البشرة، زجاجة 30 مل بقطارة', 'vitamin-c-serum-30ml'),
    ('واقي شمس 50 SPF', '350', 4, 'Sun care', 'واقٍ شمسي خفيف للاستخدام اليومي، 50 مل', 'sunscreen-spf-50'),
    ('حمض الهيالورونيك 20 مل', '280', 0, 'Serum', 'سيروم حمض الهيالورونيك لترطيب البشرة، 20 مل', 'hyaluronic-acid-20ml'),
    ('بلسم الشفاه', '90', 0, 'Lip care', 'بلسم شفاه مرطب بزبدة الشيا', 'lip-balm'),
    ('غسول وجه لطيف', '180', 9, 'Cleanser', 'غسول يومي خالٍ من الصابون، 150 مل', 'gentle-face-wash'),
    ('سيروم النياسيناميد 30 مل', '310', 6, 'Serum', 'سيروم نياسيناميد 10% لتوحيد لون البشرة', 'niacinamide-serum-30ml'),
    ('كريم مرطب 50 مل', '240', 7, 'Moisturiser', 'كريم مرطب يومي بلا عطور', 'moisturising-cream-50ml'),
    ('ماء ميسيلار 200 مل', '150', 11, 'Cleanser', 'ماء تنظيف للبشرة الحساسة', 'micellar-water-200ml'),
    ('قناع الطين 100 مل', '300', 5, 'Mask', 'قناع طين الكاولين للبشرة الدهنية', 'clay-mask-100ml'),
    ('جل الألوفيرا 150 مل', '120', 14, 'Soothing', 'جل ألوفيرا نقي، مهدئ للبشرة بعد الشمس', 'aloe-vera-gel-150ml'),
    ('كريم العين 15 مل', '260', 6, 'Eye care', 'كريم عين خفيف للهالات السوداء', 'eye-cream-15ml'),
    ('تونر ماء الورد 200 مل', '200', 8, 'Toner', 'تونر ماء ورد خالٍ من الكحول', 'rose-water-toner-200ml'),
    ('لوشن الجسم 250 مل', '220', 10, 'Body care', 'لوشن يومي للجسم بزيت اليوريا', 'body-lotion-250ml'),
    ('واقي شمس للأطفال 30 SPF', '300', 5, 'Sun care', 'واقٍ شمسي معدني للأطفال', 'sunscreen-spf-30-kids'),
    ('محلول حمض الساليسيليك 2% 30 مل', '330', 3, 'Treatment', 'مقشر BHA للبشرة المسدودة المسام', 'salicylic-acid-2-solution-30ml'),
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
        for name, price, stock, category, description, image_key in PRODUCTS:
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
            image = _seed_image(image_key)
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
