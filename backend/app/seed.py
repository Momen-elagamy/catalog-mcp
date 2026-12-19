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
from app.models import Product, ShippingZone, Shop, User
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
    "name_ar": "المتجر التجريبي",
    "name_en": "Demo shop",
    "city_ar": "المنصورة",
    "city_en": "Mansoura",
    "currency": "EGP",
    "contact": "واتساب ‎+20 100 000 0000",
    "contact_en": "WhatsApp ‎+20 100 000 0000",
    # Placeholder Meta business number id; the demo webhook maps to this shop.
    "whatsapp_phone_id": "demo-shop-number",
    "instapay_handle": "demo-shop@instapay",
    "vodafone_cash": "0100 000 0000",
    "policy": (
        "التوصيل داخل المنصورة وطلخا خلال 1-2 يوم، 25 ج.م. الدفع عند الاستلام. "
        "الاسترجاع خلال 3 أيام إذا كان المنتج مغلقًا. الطلبات عبر واتساب."
    ),
    "policy_en": (
        "Delivery inside Mansoura and Talkha within 1-2 days, EGP 25. Cash on delivery. "
        "Returns within 3 days if the product is unopened. Orders through WhatsApp."
    ),
}

# name_ar, name_en, price, stock, category_ar, category_en, description_ar, description_en, image
PRODUCTS = [
    ("سيروم فيتامين سي 30 مل", "Vitamin C serum 30 ml", "420", 12, "سيروم", "Serum",
     "سيروم فيتامين سي لتفتيح البشرة، زجاجة 30 مل بقطارة",
     "Brightening vitamin C serum, 30 ml bottle with a dropper", "vitamin-c-serum-30ml"),
    ("واقي شمس 50 SPF", "Sunscreen SPF 50", "350", 4, "الحماية من الشمس", "Sun care",
     "واقٍ شمسي خفيف للاستخدام اليومي، 50 مل",
     "Light everyday sunscreen, 50 ml", "sunscreen-spf-50"),
    ("حمض الهيالورونيك 20 مل", "Hyaluronic acid 20 ml", "280", 0, "سيروم", "Serum",
     "سيروم حمض الهيالورونيك لترطيب البشرة، 20 مل",
     "Hyaluronic acid serum that hydrates the skin, 20 ml", "hyaluronic-acid-20ml"),
    ("بلسم الشفاه", "Lip balm", "90", 0, "العناية بالشفاه", "Lip care",
     "بلسم شفاه مرطب بزبدة الشيا",
     "Moisturising lip balm with shea butter", "lip-balm"),
    ("غسول وجه لطيف", "Gentle face wash", "180", 9, "غسول", "Cleanser",
     "غسول يومي خالٍ من الصابون، 150 مل",
     "Soap-free daily cleanser, 150 ml", "gentle-face-wash"),
    ("سيروم النياسيناميد 30 مل", "Niacinamide serum 30 ml", "310", 6, "سيروم", "Serum",
     "سيروم نياسيناميد 10% لتوحيد لون البشرة",
     "10% niacinamide serum that evens out skin tone", "niacinamide-serum-30ml"),
    ("كريم مرطب 50 مل", "Moisturising cream 50 ml", "240", 7, "مرطب", "Moisturiser",
     "كريم مرطب يومي بلا عطور",
     "Fragrance-free daily moisturiser", "moisturising-cream-50ml"),
    ("ماء ميسيلار 200 مل", "Micellar water 200 ml", "150", 11, "منظف", "Cleanser",
     "ماء تنظيف للبشرة الحساسة",
     "Cleansing water for sensitive skin", "micellar-water-200ml"),
    ("قناع الطين 100 مل", "Clay mask 100 ml", "300", 5, "قناع", "Mask",
     "قناع طين الكاولين للبشرة الدهنية",
     "Kaolin clay mask for oily skin", "clay-mask-100ml"),
    ("جل الألوفيرا 150 مل", "Aloe vera gel 150 ml", "120", 14, "مهدئ", "Soothing",
     "جل ألوفيرا نقي، مهدئ للبشرة بعد الشمس",
     "Pure aloe gel that soothes skin after sun", "aloe-vera-gel-150ml"),
    ("كريم العين 15 مل", "Eye cream 15 ml", "260", 6, "العناية بالعين", "Eye care",
     "كريم عين خفيف للهالات السوداء",
     "Light eye cream for dark circles", "eye-cream-15ml"),
    ("تونر ماء الورد 200 مل", "Rose water toner 200 ml", "200", 8, "تونر", "Toner",
     "تونر ماء ورد خالٍ من الكحول",
     "Alcohol-free rose water toner", "rose-water-toner-200ml"),
    ("لوشن الجسم 250 مل", "Body lotion 250 ml", "220", 10, "العناية بالجسم", "Body care",
     "لوشن يومي للجسم بزيت اليوريا",
     "Daily body lotion with urea oil", "body-lotion-250ml"),
    ("واقي شمس للأطفال 30 SPF", "Kids sunscreen SPF 30", "300", 5, "الحماية من الشمس", "Sun care",
     "واقٍ شمسي معدني للأطفال",
     "Mineral sunscreen for children", "sunscreen-spf-30-kids"),
    ("محلول حمض الساليسيليك 2% 30 مل", "Salicylic acid 2% solution 30 ml", "330", 3, "علاج", "Treatment",
     "مقشر BHA للبشرة المسدودة المسام",
     "BHA exfoliant for congested skin", "salicylic-acid-2-solution-30ml"),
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

        existing = {p.name_ar: p for p in db.scalars(select(Product).where(Product.shop_id == shop.id))}
        for name_ar, name_en, price, stock, cat_ar, cat_en, desc_ar, desc_en, image_key in PRODUCTS:
            product = existing.get(name_ar)
            if product is None:
                product = Product(
                    shop_id=shop.id,
                    name_ar=name_ar,
                    name_en=name_en,
                    price=Decimal(price),
                    stock=stock,
                    category_ar=cat_ar,
                    category_en=cat_en,
                    description_ar=desc_ar,
                    description_en=desc_en,
                )
                db.add(product)
            else:
                # keep the demo copy current when the seed changes
                product.name_en = name_en
                product.category_en = cat_en
                product.description_en = desc_en
            # A photograph dropped into seed_images comes back on every reseed.
            image = _seed_image(image_key)
            if image is not None and not product.image_data:
                product.image_data, product.image_type = image
        db.commit()
        if not db.scalars(select(ShippingZone).where(ShippingZone.shop_id == shop.id)).first():
            db.add_all(
                [
                    ShippingZone(shop_id=shop.id, name_ar="المنصورة", name_en="Mansoura", fee=Decimal("25"), days_min=1, days_max=2),
                    ShippingZone(shop_id=shop.id, name_ar="طلخا", name_en="Talkha", fee=Decimal("30"), days_min=1, days_max=2),
                ]
            )
            db.commit()
        payload = write_catalog(db, shop)
        print(f"seeded shop '{shop.slug}' with {payload['product_count']} products")
        print(f"login: {settings.demo_email} / {settings.demo_password}")
    finally:
        db.close()


if __name__ == "__main__":
    seed()
