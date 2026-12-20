"""One place that prices a cart.

The buyer's checkout, the coupon check and the order itself all call this, so
the number on the screen and the number in the database come from the same
arithmetic.
"""

from __future__ import annotations

from decimal import Decimal

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.discounts import active_discount, sale_price
from app.models import Product, Shop


def priced_lines(db: Session, shop: Shop, items) -> tuple[Decimal, list[tuple[Product, int, Decimal]]]:
    """The subtotal and one entry per line, at the prices the shop asks right now.

    Items are lines with `product_id` and `quantity`. A product that is gone or
    out of stock is refused with the same codes the order endpoint uses.
    """
    products = {
        p.id: p
        for p in db.scalars(select(Product).where(Product.shop_id == shop.id, Product.active.is_(True))).all()
    }
    window = active_discount(db, shop.id)
    subtotal = Decimal("0")
    lines: list[tuple[Product, int, Decimal]] = []
    for line in items:
        product = products.get(line.product_id)
        if product is None:
            raise HTTPException(status_code=400, detail="item_gone")
        if product.stock <= 0:
            raise HTTPException(status_code=409, detail="product_out_of_stock")
        quantity = min(max(1, line.quantity), product.stock)
        unit = sale_price(product.price, window.percent) if window else Decimal(product.price)
        lines.append((product, quantity, unit))
        subtotal += unit * quantity
    return subtotal, lines
