"""Rebuild the second demo shop (dar-el-enaya) from the seeded dokkan catalogue.

The old database held this shop and its owner; that database is unreachable, so
the shop is recreated here with the same catalogue and photographs, and its own
owner login. Idempotent: running it twice leaves one shop.
"""
import os
import secrets
from decimal import Decimal

from sqlalchemy import select

from app.db import SessionLocal
from app.models import Product, ProductImage, ShippingZone, Shop, ShopBranding, User
from app.security import hash_password

OWNER_EMAIL = "launch.check@example.com"
OWNER_PASSWORD = os.environ.get("DEMO_OWNER_PASSWORD") or secrets.token_urlsafe(18)
SLUG = "dar-el-enaya"

TAGLINE_AR = "عناية بالبشرة · روتين يومي بسيط"
TAGLINE_EN = "Skincare · a simple daily routine"
POLICY_AR = (
    "التوصيل داخل المنصورة وطلخا خلال 1-2 يوم، 25 ج.م. الدفع عند الاستلام. "
    "الاسترجاع خلال 3 أيام إذا كان المنتج مغلقًا. الطلبات عبر واتساب."
)
POLICY_EN = (
    "Delivery inside Mansoura and Talkha within 1-2 days, EGP 25. Cash on delivery. "
    "Returns within 3 days if the product is unopened. Orders through WhatsApp."
)


def main() -> None:
    db = SessionLocal()
    try:
        source = db.scalar(select(Shop).where(Shop.slug == "dokkan"))
        if source is None:
            raise SystemExit("no dokkan shop to copy from")

        owner = db.scalar(select(User).where(User.email == OWNER_EMAIL))
        if owner is None:
            owner = User(
                email=OWNER_EMAIL,
                password_hash=hash_password(OWNER_PASSWORD),
                name="دار العناية",
                role="owner",
                is_verified=True,
            )
            db.add(owner)
            db.flush()

        shop = db.scalar(select(Shop).where(Shop.slug == SLUG))
        if shop is None:
            shop = Shop(
                slug=SLUG,
                name_ar="دار العناية",
                name_en="Dar El Enaya",
                currency="EGP",
                city_ar="المنصورة",
                city_en="Mansoura",
                policy=POLICY_AR,
                policy_en=POLICY_EN,
                contact=source.contact,
                contact_en=source.contact_en,
                instapay_handle="darel-enaya@instapay",
                vodafone_cash=source.vodafone_cash,
                default_lang="ar",
                owner_id=owner.id,
            )
            db.add(shop)
            db.flush()
        else:
            shop.owner_id = owner.id
            shop.policy = POLICY_AR
            shop.policy_en = POLICY_EN

        branding = db.get(ShopBranding, shop.id)
        if branding is None:
            branding = ShopBranding(shop_id=shop.id, badge="دع", tagline_ar=TAGLINE_AR, tagline_en=TAGLINE_EN)
            db.add(branding)

        existing = {p.name_ar for p in db.scalars(select(Product).where(Product.shop_id == shop.id))}
        copied = 0
        for src in db.scalars(select(Product).where(Product.shop_id == source.id).order_by(Product.id)):
            if src.name_ar in existing:
                continue
            product = Product(
                shop_id=shop.id,
                name_ar=src.name_ar,
                name_en=src.name_en,
                description_ar=src.description_ar,
                description_en=src.description_en,
                category_ar=src.category_ar,
                category_en=src.category_en,
                price=src.price,
                stock=src.stock,
                sku="",
                image_url="",
                image_type=src.image_type,
                image_data=src.image_data,
                active=True,
            )
            db.add(product)
            db.flush()
            for img in src.images:
                db.add(
                    ProductImage(
                        product_id=product.id,
                        position=img.position,
                        data=img.data,
                        content_type=img.content_type,
                    )
                )
            copied += 1

        if not db.scalars(select(ShippingZone).where(ShippingZone.shop_id == shop.id)).first():
            db.add_all(
                [
                    ShippingZone(shop_id=shop.id, name_ar="المنصورة", name_en="Mansoura", fee=Decimal("25"), days_min=1, days_max=2),
                    ShippingZone(shop_id=shop.id, name_ar="طلخا", name_en="Talkha", fee=Decimal("30"), days_min=1, days_max=2),
                ]
            )
        db.commit()
        print(f"shop {SLUG} id={shop.id} owner={OWNER_EMAIL} products_copied={copied}")
        total = db.scalars(select(Product).where(Product.shop_id == shop.id)).all()
        print("products now:", len(total), "with image:", sum(1 for p in total if p.image_data))
    finally:
        db.close()


if __name__ == "__main__":
    main()
