"""The shop's own data as a file the owner can open in a spreadsheet.

Headers and product names follow the language asked for, and each order line
keeps the name the buyer saw, so the sheet reads the way the shop reads.
"""

from __future__ import annotations

import csv
import io
from datetime import datetime

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.db import get_db
from app.deps import get_current_user, get_owned_shop
from app.models import Order, Product, User
from app.notify import delivery_address_line

router = APIRouter(tags=["export"])

STATUS = {
    "ar": {
        "new": "جديد",
        "preparing": "قيد التجهيز",
        "out_for_delivery": "مع المندوب",
        "delivered": "تم التسليم",
        "cancelled": "ملغي",
    },
    "en": {
        "new": "New",
        "preparing": "Preparing",
        "out_for_delivery": "Out for delivery",
        "delivered": "Delivered",
        "cancelled": "Cancelled",
    },
}
PAYMENT = {
    "ar": {"cod": "نقد عند التسليم", "instapay": "انستاباي", "vodafone_cash": "فودافون كاش", "card": "بطاقة"},
    "en": {"cod": "Cash on delivery", "instapay": "InstaPay", "vodafone_cash": "Vodafone Cash", "card": "Card"},
}
PAYMENT_STATE = {
    "ar": {
        "unpaid": "غير مدفوع",
        "awaiting_confirmation": "بانتظار التأكيد",
        "paid": "مدفوع",
        "rejected": "مرفوض",
        "failed": "فشل",
    },
    "en": {
        "unpaid": "Unpaid",
        "awaiting_confirmation": "Awaiting confirmation",
        "paid": "Paid",
        "rejected": "Rejected",
        "failed": "Failed",
    },
}


def _csv(rows: list[list[str]]) -> Response:
    buffer = io.StringIO()
    writer = csv.writer(buffer, lineterminator="\r\n")
    for row in rows:
        writer.writerow(row)
    # A BOM so Excel opens Arabic as Arabic instead of mojibake.
    body = "\ufeff" + buffer.getvalue()
    return Response(
        content=body.encode("utf-8"),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="export.csv"'},
    )


def _file(rows: list[list[str]], filename: str) -> Response:
    response = _csv(rows)
    response.headers["Content-Disposition"] = f'attachment; filename="{filename}"'
    return response


@router.get("/shops/{slug}/export/orders.csv")
def export_orders(
    slug: str,
    lang: str = Query(default="ar"),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    shop = get_owned_shop(slug, db, user)
    reader = "en" if lang == "en" else "ar"
    status = STATUS[reader]
    payment = PAYMENT[reader]
    payment_state = PAYMENT_STATE[reader]
    if reader == "en":
        header = [
            "Order", "Date", "Customer", "Phone", "Email", "Items", "Subtotal after discount",
            "Discount", "Coupon", "Shipping", "Total", "Currency", "Status", "Payment",
            "Payment state", "Area", "Address", "Tracking", "Note",
        ]
    else:
        header = [
            "الطلب", "التاريخ", "العميل", "الهاتف", "البريد", "المنتجات", "قيمة المنتجات",
            "الخصم", "الكود", "الشحن", "الإجمالي", "العملة", "الحالة", "طريقة الدفع",
            "حالة الدفع", "المنطقة", "العنوان", "رقم التتبع", "ملاحظة",
        ]
    orders = db.scalars(
        select(Order)
        .where(Order.shop_id == shop.id)
        .options(selectinload(Order.items))
        .order_by(Order.created_at.desc())
    ).all()
    rows = [header]
    for order in orders:
        discount = float(order.coupon_row.discount) if order.coupon_row else 0.0
        items = " | ".join(f"{item.quantity} × {item.name}" for item in order.items)
        rows.append(
            [
                str(order.id),
                order.created_at.strftime("%Y-%m-%d %H:%M"),
                order.buyer_name,
                order.buyer_phone,
                order.buyer_email,
                items,
                f"{float(order.total) - float(order.shipping_fee):.2f}",
                f"{discount:.2f}",
                order.coupon_row.code if order.coupon_row else "",
                f"{float(order.shipping_fee):.2f}",
                f"{float(order.total):.2f}",
                shop.currency,
                status.get(order.status, order.status),
                payment.get(order.payment_method, order.payment_method),
                payment_state.get(order.payment_status, order.payment_status),
                order.shipping_area_ar if reader == "ar" else (order.shipping_area_en or order.shipping_area_ar),
                delivery_address_line(order),
                order.tracking_number,
                order.note.replace("\n", " "),
            ]
        )
    stamp = datetime.now().strftime("%Y%m%d")
    return _file(rows, f"{shop.slug}-orders-{stamp}.csv")


@router.get("/shops/{slug}/export/products.csv")
def export_products(
    slug: str,
    lang: str = Query(default="ar"),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    shop = get_owned_shop(slug, db, user)
    reader = "en" if lang == "en" else "ar"
    if reader == "en":
        header = ["Name", "Name (Arabic)", "Price", "Stock", "State", "Category", "SKU", "Photos", "Description"]
    else:
        header = ["الاسم", "الاسم بالإنجليزية", "السعر", "المخزون", "الحالة", "الفئة", "الكود", "عدد الصور", "الوصف"]
    products = db.scalars(
        select(Product).where(Product.shop_id == shop.id).order_by(Product.name_ar)
    ).all()
    rows = [header]
    for product in products:
        if not product.active:
            state = "غير موجود في الكتالوج" if reader == "ar" else "Not in catalogue"
        elif product.stock > 0:
            state = "متوفر" if reader == "ar" else "In stock"
        else:
            state = "نفد من المخزون" if reader == "ar" else "Out of stock"
        rows.append(
            [
                product.name_for(reader),
                product.name_en,
                f"{float(product.price):.2f}",
                str(product.stock),
                state,
                product.category_for(reader),
                product.sku,
                str(len(product.images)),
                product.description_for(reader).replace("\n", " "),
            ]
        )
    stamp = datetime.now().strftime("%Y%m%d")
    return _file(rows, f"{shop.slug}-products-{stamp}.csv")
