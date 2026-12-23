import io

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import billing
from app.db import get_db
from app.deps import get_current_user, get_owned_shop
from app import images
from app.ingest import parse_rows
from app.models import Product, ProductImage, User
from app.schemas import ImportIn, ImportOut, ProductImageOut, ProductIn, ProductOut, ProductPatch
from app.tasks import schedule_rebuild

router = APIRouter(prefix="/shops/{slug}/products", tags=["products"])

# The plain names are the Arabic content; name_en and friends are the English side.
ALIASES = {
    "name": "name_ar",
    "description": "description_ar",
    "category": "category_ar",
}


def _upsert(db: Session, shop_id: int, rows: list[dict]) -> tuple[int, int]:
    created = 0
    updated = 0
    for row in rows:
        existing = db.scalar(select(Product).where(Product.shop_id == shop_id, Product.name_ar == row["name"]))
        if existing is None:
            db.add(Product(shop_id=shop_id, **{ALIASES.get(k, k): v for k, v in row.items()}))
            created += 1
        else:
            existing.price = row["price"]
            existing.stock = row["stock"]
            if row.get("description"):
                existing.description_ar = row["description"]
            if row.get("category"):
                existing.category_ar = row["category"]
            if row.get("sku"):
                existing.sku = row["sku"]
            existing.active = True
            updated += 1
    db.commit()
    return created, updated


def _xlsx_to_csv(content: bytes) -> str:
    """Flatten the first sheet of an .xlsx into CSV text for the shared parser."""
    try:
        from openpyxl import load_workbook
    except ImportError as exc:  # pragma: no cover - optional dependency
        raise HTTPException(status_code=415, detail="XLSX support is not installed on this server") from exc

    workbook = load_workbook(io.BytesIO(content), read_only=True, data_only=True)
    sheet = workbook.worksheets[0]
    lines = []
    for row in sheet.iter_rows(values_only=True):
        if row is None:
            continue
        cells = ["" if cell is None else str(cell) for cell in row]
        if not any(cell.strip() for cell in cells):
            continue
        lines.append("|".join(cells))
    workbook.close()
    return "\n".join(lines)


@router.get("", response_model=list[ProductOut])
def list_products(slug: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> list[Product]:
    shop = get_owned_shop(slug, db, user)
    return list(
        db.scalars(
            select(Product).where(Product.shop_id == shop.id, Product.active.is_(True)).order_by(Product.name_ar)
        ).all()
    )


@router.post("", response_model=ProductOut, status_code=201)
def create_product(
    slug: str, payload: ProductIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> Product:
    shop = get_owned_shop(slug, db, user)
    # The plan is the gate: at the limit, a new product is refused with a code
    # the dashboard turns into the upgrade offer.
    state = billing.summary(db, shop)
    if state["at_product_limit"]:
        raise HTTPException(status_code=402, detail="plan_limit_products")
    name = payload.name.strip()
    if db.scalar(select(Product).where(Product.shop_id == shop.id, Product.name_ar == name)) is not None:
        raise HTTPException(status_code=409, detail="A product with this name already exists")
    product = Product(
        shop_id=shop.id,
        name_ar=name,
        name_en=(payload.name_en or "").strip(),
        price=payload.price,
        stock=payload.stock,
        description_ar=payload.description,
        description_en=(payload.description_en or "").strip(),
        category_ar=payload.category,
        category_en=(payload.category_en or "").strip(),
        sku=payload.sku,
    )
    db.add(product)
    db.commit()
    db.refresh(product)
    schedule_rebuild(shop.slug)
    return product


@router.patch("/{product_id}", response_model=ProductOut)
def update_product(
    slug: str,
    product_id: int,
    payload: ProductPatch,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Product:
    shop = get_owned_shop(slug, db, user)
    product = db.scalar(select(Product).where(Product.id == product_id, Product.shop_id == shop.id))
    if product is None:
        raise HTTPException(status_code=404, detail="Product not found")
    for field, value in payload.model_dump(exclude_unset=True).items():
        if value is not None:
            setattr(product, ALIASES.get(field, field), value)
    db.commit()
    db.refresh(product)
    schedule_rebuild(shop.slug)
    return product


@router.delete("/{product_id}", status_code=204)
def delete_product(
    slug: str, product_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> None:
    shop = get_owned_shop(slug, db, user)
    product = db.scalar(select(Product).where(Product.id == product_id, Product.shop_id == shop.id))
    if product is None:
        raise HTTPException(status_code=404, detail="Product not found")
    db.delete(product)
    db.commit()
    schedule_rebuild(shop.slug)


@router.post("/import", response_model=ImportOut)
async def import_products(
    slug: str,
    file: UploadFile | None = File(default=None),
    text: str | None = Form(default=None),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ImportOut:
    shop = get_owned_shop(slug, db, user)
    raw = ""
    if file is not None:
        content = await file.read()
        if (file.filename or "").lower().endswith((".xlsx", ".xlsm")):
            raw = _xlsx_to_csv(content)
        else:
            raw = content.decode("utf-8-sig", errors="replace")
    elif text:
        raw = text
    rows = parse_rows(raw)
    if not rows:
        raise HTTPException(status_code=422, detail="No product rows found in that text or file")
    created, updated = _upsert(db, shop.id, rows)
    schedule_rebuild(shop.slug)
    products = db.scalars(
        select(Product).where(Product.shop_id == shop.id, Product.active.is_(True)).order_by(Product.name_ar)
    ).all()
    return ImportOut(
        created=created,
        updated=updated,
        products=list(products),
        no_price=[p.name_ar for p in products if float(p.price) <= 0],
    )


@router.post("/import-text", response_model=ImportOut)
def import_products_json(
    slug: str, payload: ImportIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> ImportOut:
    """Same as /import, for a JSON body instead of a form upload."""
    shop = get_owned_shop(slug, db, user)
    rows = parse_rows(payload.text)
    if not rows:
        raise HTTPException(status_code=422, detail="No product rows found in that text")
    created, updated = _upsert(db, shop.id, rows)
    schedule_rebuild(shop.slug)
    products = db.scalars(
        select(Product).where(Product.shop_id == shop.id, Product.active.is_(True)).order_by(Product.name_ar)
    ).all()
    return ImportOut(
        created=created,
        updated=updated,
        products=list(products),
        no_price=[p.name_ar for p in products if float(p.price) <= 0],
    )


MAX_IMAGE_BYTES = 3 * 1024 * 1024
IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp", "image/gif"}


@router.post("/{product_id}/image", response_model=ProductOut)
async def upload_image(
    slug: str,
    product_id: int,
    file: UploadFile = File(...),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Product:
    """One photo per product, stored in the row so it survives a serverless deploy."""
    shop = get_owned_shop(slug, db, user)
    product = db.get(Product, product_id)
    if product is None or product.shop_id != shop.id:
        raise HTTPException(status_code=404, detail="No such product")
    content = await file.read()
    if len(content) > MAX_IMAGE_BYTES:
        raise HTTPException(status_code=413, detail="That image is larger than 3 MB")
    # The type is read from the bytes, not taken from the browser's claim.
    content_type = images.sniff(content)
    if content_type not in IMAGE_TYPES:
        raise HTTPException(status_code=415, detail="Upload a JPEG, PNG, WebP or GIF image")
    product.image_data = content
    product.image_type = content_type
    db.commit()
    db.refresh(product)
    return product


@router.delete("/{product_id}/image", response_model=ProductOut)
def delete_image(
    slug: str,
    product_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Product:
    shop = get_owned_shop(slug, db, user)
    product = db.get(Product, product_id)
    if product is None or product.shop_id != shop.id:
        raise HTTPException(status_code=404, detail="No such product")
    product.image_data = None
    product.image_type = ""
    db.commit()
    db.refresh(product)
    return product


MAX_GALLERY = 6


def _gallery(product: Product) -> list[ProductImage]:
    return sorted(product.images, key=lambda row: (row.position, row.id))


@router.get("/{product_id}/images", response_model=list[ProductImageOut])
def list_images(
    slug: str,
    product_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[ProductImage]:
    shop = get_owned_shop(slug, db, user)
    product = db.get(Product, product_id)
    if product is None or product.shop_id != shop.id:
        raise HTTPException(status_code=404, detail="No such product")
    return _gallery(product)


@router.post("/{product_id}/images", response_model=list[ProductImageOut], status_code=201)
async def add_images(
    slug: str,
    product_id: int,
    files: list[UploadFile] = File(...),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[ProductImage]:
    """Add one or several photos at once. The first photo a product gets is its main one."""
    shop = get_owned_shop(slug, db, user)
    product = db.get(Product, product_id)
    if product is None or product.shop_id != shop.id:
        raise HTTPException(status_code=404, detail="No such product")
    room = MAX_GALLERY - len(product.images)
    if room <= 0:
        raise HTTPException(status_code=409, detail="gallery_full")
    if len(files) > room:
        raise HTTPException(status_code=409, detail="gallery_full")
    position = max((row.position for row in product.images), default=-1) + 1
    for upload in files:
        content = await upload.read()
        if len(content) > MAX_IMAGE_BYTES:
            raise HTTPException(status_code=413, detail="That image is larger than 3 MB")
        content_type = images.sniff(content)
        if content_type not in IMAGE_TYPES:
            raise HTTPException(status_code=415, detail="Upload a JPEG, PNG, WebP or GIF image")
        db.add(
            ProductImage(
                product_id=product.id, position=position, data=content, content_type=content_type
            )
        )
        position += 1
    db.commit()
    db.refresh(product)
    schedule_rebuild(shop.slug)
    return _gallery(product)


@router.delete("/{product_id}/images/{image_id}", response_model=list[ProductImageOut])
def delete_gallery_image(
    slug: str,
    product_id: int,
    image_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[ProductImage]:
    shop = get_owned_shop(slug, db, user)
    product = db.get(Product, product_id)
    if product is None or product.shop_id != shop.id:
        raise HTTPException(status_code=404, detail="No such product")
    image = db.scalar(
        select(ProductImage).where(ProductImage.id == image_id, ProductImage.product_id == product.id)
    )
    if image is None:
        raise HTTPException(status_code=404, detail="No such photo")
    db.delete(image)
    db.commit()
    db.refresh(product)
    # Keep the order gap-free so the next photo taken becomes the main one.
    for index, row in enumerate(_gallery(product)):
        row.position = index
    db.commit()
    db.refresh(product)
    schedule_rebuild(shop.slug)
    return _gallery(product)


@router.post("/{product_id}/images/{image_id}/main", response_model=list[ProductImageOut])
def make_main_image(
    slug: str,
    product_id: int,
    image_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[ProductImage]:
    """Move one photo to the front, which is the one the card and the grid use."""
    shop = get_owned_shop(slug, db, user)
    product = db.get(Product, product_id)
    if product is None or product.shop_id != shop.id:
        raise HTTPException(status_code=404, detail="No such product")
    image = db.scalar(
        select(ProductImage).where(ProductImage.id == image_id, ProductImage.product_id == product.id)
    )
    if image is None:
        raise HTTPException(status_code=404, detail="No such photo")
    others = [row for row in _gallery(product) if row.id != image.id]
    image.position = 0
    for index, row in enumerate(others, start=1):
        row.position = index
    db.commit()
    db.refresh(product)
    schedule_rebuild(shop.slug)
    return _gallery(product)
