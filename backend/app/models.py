import secrets
from datetime import datetime, timezone
from typing import Optional
from decimal import Decimal

from sqlalchemy import DateTime, Float, ForeignKey, Integer, LargeBinary, Numeric, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    name: Mapped[str] = mapped_column(String(120), default="")
    # owner | admin
    role: Mapped[str] = mapped_column(String(16), default="owner")
    is_verified: Mapped[bool] = mapped_column(default=False)
    is_disabled: Mapped[bool] = mapped_column(default=False)
    # Raised whenever the account's password changes or it is switched off. A
    # token carries the value it was issued with, so every older session dies
    # at the next request instead of living out its full lifetime.
    token_version: Mapped[int] = mapped_column(Integer, default=0)
    google_sub: Mapped[str | None] = mapped_column(String(120), nullable=True)
    # The account's own photo, kept in the row the same way a product's photo
    # is, with the type the bytes proved rather than the one the browser sent.
    avatar_data: Mapped[bytes | None] = mapped_column(LargeBinary, nullable=True)
    avatar_type: Mapped[str] = mapped_column(String(60), default="")
    avatar_updated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    shops: Mapped[list["Shop"]] = relationship(back_populates="owner")

    @property
    def has_avatar(self) -> bool:
        return bool(self.avatar_data)


class RateHit(Base):
    """One allowed request, kept so the next one can be counted.

    The counter lives in the database because a serverless deployment runs
    several instances and a cold start forgets anything in memory. Rows are
    pruned as they age out of their window.
    """

    __tablename__ = "rate_hits"

    id: Mapped[int] = mapped_column(primary_key=True)
    key: Mapped[str] = mapped_column(String(200), index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)


class OtpCode(Base):
    """A one-time code for verifying an address, resetting a password or signing in."""

    __tablename__ = "otp_codes"

    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(255), index=True)
    code_hash: Mapped[str] = mapped_column(String(128))
    # verify | reset
    purpose: Mapped[str] = mapped_column(String(16), default="verify")
    attempts: Mapped[int] = mapped_column(Integer, default=0)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    consumed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)


class OrderEvent(Base):
    """One thing that happened to an order, with the reason given for it.

    Cancelling needs a reason from whoever does it, and the reason stays with
    the order so both sides can see why it ended.
    """

    __tablename__ = "order_events"

    id: Mapped[int] = mapped_column(primary_key=True)
    order_id: Mapped[int] = mapped_column(ForeignKey("orders.id"), index=True)
    kind: Mapped[str] = mapped_column(String(20), default="cancelled")
    reason: Mapped[str] = mapped_column(Text, default="")
    by: Mapped[str] = mapped_column(String(12), default="buyer")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Discount(Base):
    """A price window: a percentage off the whole shop between two moments.

    Nothing flips a flag when the window closes. The price is worked out from
    the clock on every read, so an ended window stops applying by itself.
    """

    __tablename__ = "discounts"

    id: Mapped[int] = mapped_column(primary_key=True)
    shop_id: Mapped[int] = mapped_column(ForeignKey("shops.id"), index=True)
    percent: Mapped[int] = mapped_column(Integer, default=10)
    label_ar: Mapped[str] = mapped_column(String(120), default="")
    label_en: Mapped[str] = mapped_column(String(120), default="")
    starts_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    ends_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Order(Base):
    __tablename__ = "orders"

    id: Mapped[int] = mapped_column(primary_key=True)
    shop_id: Mapped[int] = mapped_column(ForeignKey("shops.id"), index=True)
    buyer_name: Mapped[str] = mapped_column(String(120))
    buyer_phone: Mapped[str] = mapped_column(String(40))
    # Where the order confirmation goes. Empty when the buyer did not leave one.
    buyer_email: Mapped[str] = mapped_column(String(255), default="")
    # The signed-in account that placed the order, when there was one. This is
    # what a buyer's own order list is keyed on: an address typed at checkout is
    # a claim, an account id is proof.
    buyer_user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True, index=True)
    note: Mapped[str] = mapped_column(Text, default="")
    total: Mapped[Decimal] = mapped_column(Numeric(10, 2), default=Decimal("0"))
    # new | preparing | out_for_delivery | delivered | cancelled
    status: Mapped[str] = mapped_column(String(20), default="new")
    # cod | instapay | vodafone_cash | card
    payment_method: Mapped[str] = mapped_column(String(16), default="cod")
    # unpaid | awaiting_confirmation | paid | rejected | failed
    payment_status: Mapped[str] = mapped_column(String(24), default="unpaid")
    # True on orders placed through a simulated channel or paid with the demo
    # card. They are real rows in the shop's own list; the flag is what tells
    # the owner, and the buyer, that no money moved and no message was sent.
    demo: Mapped[bool] = mapped_column(default=False)
    # A transfer screenshot the buyer uploads; the owner reads it and decides.
    payment_proof: Mapped[bytes | None] = mapped_column(LargeBinary, nullable=True)
    payment_proof_type: Mapped[str] = mapped_column(String(60), default="")
    payment_reference: Mapped[str] = mapped_column(String(80), default="")
    # Delivery: the area the buyer picked, what it cost, and the tracking number.
    shipping_area_ar: Mapped[str] = mapped_column(String(80), default="")
    shipping_area_en: Mapped[str] = mapped_column(String(80), default="")
    # The structured delivery address, kept field by field so a courier sheet,
    # a printed invoice and the dashboard all read the same parts. The first
    # five are required at checkout; floor, apartment and the landmark are not.
    addr_governorate: Mapped[str] = mapped_column(String(120), default="")
    addr_city: Mapped[str] = mapped_column(String(120), default="")
    addr_area: Mapped[str] = mapped_column(String(120), default="")
    addr_street: Mapped[str] = mapped_column(String(160), default="")
    addr_building: Mapped[str] = mapped_column(String(40), default="")
    addr_floor: Mapped[str] = mapped_column(String(20), default="")
    addr_apartment: Mapped[str] = mapped_column(String(20), default="")
    addr_landmark: Mapped[str] = mapped_column(String(200), default="")
    shipping_fee: Mapped[Decimal] = mapped_column(Numeric(10, 2), default=Decimal("0"))
    shipping_days: Mapped[str] = mapped_column(String(24), default="")
    tracking_number: Mapped[str] = mapped_column(String(80), default="")
    carrier: Mapped[str] = mapped_column(String(40), default="")
    # Unguessable handle the buyer keeps to follow their own order without an account.
    token: Mapped[str] = mapped_column(String(32), unique=True, index=True, default=lambda: secrets.token_urlsafe(12))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)

    shop: Mapped["Shop"] = relationship(back_populates="orders")
    items: Mapped[list["OrderItem"]] = relationship(back_populates="order", cascade="all, delete-orphan")
    # The code that was used on this order, if any, and what it took off.
    coupon_row: Mapped[Optional["OrderCoupon"]] = relationship(
        uselist=False, cascade="all, delete-orphan"
    )


class OrderItem(Base):
    __tablename__ = "order_items"

    id: Mapped[int] = mapped_column(primary_key=True)
    order_id: Mapped[int] = mapped_column(ForeignKey("orders.id"), index=True)
    product_id: Mapped[int | None] = mapped_column(ForeignKey("products.id"), nullable=True)
    name: Mapped[str] = mapped_column(String(200))
    price: Mapped[Decimal] = mapped_column(Numeric(10, 2), default=Decimal("0"))
    quantity: Mapped[int] = mapped_column(Integer, default=1)

    order: Mapped[Order] = relationship(back_populates="items")


class Shop(Base):
    __tablename__ = "shops"

    id: Mapped[int] = mapped_column(primary_key=True)
    slug: Mapped[str] = mapped_column(String(80), unique=True, index=True)
    # Content is bilingual. The Arabic field is the one every shop fills in; the
    # English field is optional and falls back to Arabic when it is empty, so a
    # shop that only writes Arabic still reads correctly in either mode.
    name_ar: Mapped[str] = mapped_column(String(160))
    name_en: Mapped[str] = mapped_column(String(160), default="")
    currency: Mapped[str] = mapped_column(String(8), default="EGP")
    city_ar: Mapped[str] = mapped_column(String(80), default="")
    city_en: Mapped[str] = mapped_column(String(80), default="")
    policy: Mapped[str] = mapped_column(Text, default="")
    policy_en: Mapped[str] = mapped_column(Text, default="")
    contact: Mapped[str] = mapped_column(String(160), default="")
    contact_en: Mapped[str] = mapped_column(String(160), default="")
    # The Meta business number that writes to this shop, once WhatsApp is connected.
    whatsapp_phone_id: Mapped[str] = mapped_column(String(64), default="")
    # Manual transfer details the buyer is shown at checkout.
    instapay_handle: Mapped[str] = mapped_column(String(120), default="")
    vodafone_cash: Mapped[str] = mapped_column(String(40), default="")
    # The language the owner wants the shop opened in ("ar" or "en"). A visitor's
    # own cookie wins; this is the default for a first visit.
    default_lang: Mapped[str] = mapped_column(String(5), default="ar")
    owner_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    owner: Mapped[User] = relationship(back_populates="shops")
    plan_row: Mapped[Optional["ShopPlan"]] = relationship(
        back_populates="shop", uselist=False, cascade="all, delete-orphan"
    )
    branding: Mapped[Optional["ShopBranding"]] = relationship(
        back_populates="shop", uselist=False, cascade="all, delete-orphan"
    )
    products: Mapped[list["Product"]] = relationship(back_populates="shop", cascade="all, delete-orphan")
    orders: Mapped[list["Order"]] = relationship(back_populates="shop", cascade="all, delete-orphan")
    zones: Mapped[list["ShippingZone"]] = relationship(back_populates="shop", cascade="all, delete-orphan")

    @property
    def name(self) -> str:
        """Arabic-first name, for code paths that are not language aware."""
        return self.name_ar

    @property
    def city(self) -> str:
        return self.city_ar

    def name_for(self, lang: str) -> str:
        return (self.name_en or self.name_ar) if lang == "en" else self.name_ar

    def city_for(self, lang: str) -> str:
        return (self.city_en or self.city_ar) if lang == "en" else self.city_ar

    def policy_for(self, lang: str) -> str:
        return (self.policy_en or self.policy) if lang == "en" else self.policy

    def contact_for(self, lang: str) -> str:
        return (self.contact_en or self.contact) if lang == "en" else self.contact

    # The store's own face lives in shop_branding, so these read through it and
    # every response model can carry the fields without a join in the caller.
    @property
    def badge(self) -> str:
        return self.branding.badge if self.branding else ""

    @property
    def tagline_ar(self) -> str:
        return self.branding.tagline_ar if self.branding else ""

    @property
    def tagline_en(self) -> str:
        return self.branding.tagline_en if self.branding else ""

    @property
    def has_logo(self) -> bool:
        return bool(self.branding and self.branding.logo_data)

    @property
    def hero_product_id(self) -> int | None:
        return self.branding.hero_product_id if self.branding else None

    @property
    def logo_version(self) -> int:
        branding = self.branding
        if branding is None or branding.updated_at is None:
            return 0
        return int(branding.updated_at.timestamp())


class ShippingZone(Base):
    """One delivery area and what it costs. A shop sets these; checkout offers them."""

    __tablename__ = "shipping_zones"

    id: Mapped[int] = mapped_column(primary_key=True)
    shop_id: Mapped[int] = mapped_column(ForeignKey("shops.id"), index=True)
    name_ar: Mapped[str] = mapped_column(String(80))
    name_en: Mapped[str] = mapped_column(String(80), default="")
    fee: Mapped[Decimal] = mapped_column(Numeric(10, 2), default=Decimal("0"))
    days_min: Mapped[int] = mapped_column(Integer, default=1)
    days_max: Mapped[int] = mapped_column(Integer, default=2)

    shop: Mapped["Shop"] = relationship(back_populates="zones")


class Product(Base):
    __tablename__ = "products"
    __table_args__ = (UniqueConstraint("shop_id", "name_ar", name="uq_product_shop_name"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    shop_id: Mapped[int] = mapped_column(ForeignKey("shops.id"), index=True)
    name_ar: Mapped[str] = mapped_column(String(200))
    name_en: Mapped[str] = mapped_column(String(200), default="")
    description_ar: Mapped[str] = mapped_column(Text, default="")
    description_en: Mapped[str] = mapped_column(Text, default="")
    category_ar: Mapped[str] = mapped_column(String(80), default="")
    category_en: Mapped[str] = mapped_column(String(80), default="")
    price: Mapped[Decimal] = mapped_column(Numeric(10, 2), default=Decimal("0"))
    stock: Mapped[int] = mapped_column(Integer, default=0)
    sku: Mapped[str] = mapped_column(String(80), default="")
    # A photo the owner uploaded lives in the row; a photo they host lives in image_url.
    image_url: Mapped[str] = mapped_column(String(600), default="")
    image_type: Mapped[str] = mapped_column(String(60), default="")
    image_data: Mapped[bytes | None] = mapped_column(LargeBinary, nullable=True)
    active: Mapped[bool] = mapped_column(default=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    shop: Mapped[Shop] = relationship(back_populates="products")
    images: Mapped[list["ProductImage"]] = relationship(
        back_populates="product", cascade="all, delete-orphan", order_by="ProductImage.position"
    )

    @property
    def has_image(self) -> bool:
        return bool(self.image_data)

    @property
    def image_count(self) -> int:
        return len(self.images)

    @property
    def name(self) -> str:
        """Arabic-first name, for code paths that are not language aware."""
        return self.name_ar

    @property
    def description(self) -> str:
        return self.description_ar

    @property
    def category(self) -> str:
        return self.category_ar

    def name_for(self, lang: str) -> str:
        return (self.name_en or self.name_ar) if lang == "en" else self.name_ar

    def description_for(self, lang: str) -> str:
        return (self.description_en or self.description_ar) if lang == "en" else self.description_ar

    def category_for(self, lang: str) -> str:
        return (self.category_en or self.category_ar) if lang == "en" else self.category_ar


class Question(Base):
    """One buyer question, recorded when an AI client or the demo chat asks the catalogue."""

    __tablename__ = "questions"

    id: Mapped[int] = mapped_column(primary_key=True)
    shop_id: Mapped[int] = mapped_column(ForeignKey("shops.id"), index=True)
    query: Mapped[str] = mapped_column(String(400))
    # The same question with its spelling flattened (app.matching.normalize), so
    # "واقي شمس" and "واقى شمس" are one row on the dashboard. Empty until the
    # migration backfills it.
    query_norm: Mapped[str] = mapped_column(String(400), default="", index=True)
    # What the customer was asking about, as the model named it, and how sure it
    # was. Empty when no model answered; the dashboard then groups on the
    # normalised text and the glossary instead.
    ai_label: Mapped[str] = mapped_column(String(120), default="")
    ai_confidence: Mapped[float | None] = mapped_column(Float, nullable=True)
    # answered | no_match | out_of_stock
    result: Mapped[str] = mapped_column(String(24), default="no_match")
    source: Mapped[str] = mapped_column(String(24), default="mcp")
    product_id: Mapped[int | None] = mapped_column(ForeignKey("products.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)


class ShopBranding(Base):
    """The store's own face: a logo image, the initials badge, a short description.

    Kept in its own table so the shops table needs no migration on a live
    database: create_all adds this table wherever the app runs.
    """

    __tablename__ = "shop_branding"

    shop_id: Mapped[int] = mapped_column(ForeignKey("shops.id"), primary_key=True)
    badge: Mapped[str] = mapped_column(String(8), default="")
    tagline_ar: Mapped[str] = mapped_column(String(200), default="")
    tagline_en: Mapped[str] = mapped_column(String(200), default="")
    logo_data: Mapped[bytes | None] = mapped_column(LargeBinary, nullable=True)
    logo_type: Mapped[str] = mapped_column(String(60), default="")
    # The product the merchant wants on the shop's hero, or empty for the first
    # in-stock one.
    hero_product_id: Mapped[int | None] = mapped_column(Integer, nullable=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    shop: Mapped["Shop"] = relationship(back_populates="branding")

    def tagline_for(self, lang: str) -> str:
        return (self.tagline_en or self.tagline_ar) if lang == "en" else self.tagline_ar


class ShopSlug(Base):
    """A slug the shop used to answer on, so an old link still lands on it."""

    __tablename__ = "shop_slugs"

    id: Mapped[int] = mapped_column(primary_key=True)
    slug: Mapped[str] = mapped_column(String(80), unique=True, index=True)
    shop_id: Mapped[int] = mapped_column(ForeignKey("shops.id"), index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class ShopPlan(Base):
    """Which tier a shop is on. Its own table, so the shops table needs no migration."""

    __tablename__ = "shop_plans"

    shop_id: Mapped[int] = mapped_column(ForeignKey("shops.id"), primary_key=True)
    # free | pro
    plan: Mapped[str] = mapped_column(String(16), default="free")
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    # Empty means the plan does not expire.
    expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    shop: Mapped["Shop"] = relationship(back_populates="plan_row")


class PlanRequest(Base):
    """A merchant's claim that they paid by transfer, waiting for an admin to approve it."""

    __tablename__ = "plan_requests"

    id: Mapped[int] = mapped_column(primary_key=True)
    shop_id: Mapped[int] = mapped_column(ForeignKey("shops.id"), index=True)
    plan: Mapped[str] = mapped_column(String(16), default="pro")
    # instapay | vodafone_cash
    method: Mapped[str] = mapped_column(String(20), default="instapay")
    amount: Mapped[Decimal] = mapped_column(Numeric(10, 2), default=Decimal("0"))
    reference: Mapped[str] = mapped_column(String(120), default="")
    note: Mapped[str] = mapped_column(Text, default="")
    # pending | approved | rejected
    status: Mapped[str] = mapped_column(String(16), default="pending")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)
    decided_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    decided_by: Mapped[str] = mapped_column(String(160), default="")


class Coupon(Base):
    """A code the buyer types at checkout, separate from the timed sale window.

    Its own table, so a live database needs no migration: create_all adds it.
    The server is the one that decides whether a code applies and what it takes
    off; the buyer's screen only shows the answer.
    """

    __tablename__ = "coupons"
    __table_args__ = (UniqueConstraint("shop_id", "code", name="uq_coupon_shop_code"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    shop_id: Mapped[int] = mapped_column(ForeignKey("shops.id"), index=True)
    # Always stored upper-case, so "dokkan10" and "DOKKAN10" are the same code.
    code: Mapped[str] = mapped_column(String(24), index=True)
    # percent | amount
    kind: Mapped[str] = mapped_column(String(10), default="percent")
    value: Mapped[Decimal] = mapped_column(Numeric(10, 2), default=Decimal("0"))
    # 0 means no minimum.
    min_order: Mapped[Decimal] = mapped_column(Numeric(10, 2), default=Decimal("0"))
    # 0 means as many times as people use it.
    max_uses: Mapped[int] = mapped_column(Integer, default=0)
    uses: Mapped[int] = mapped_column(Integer, default=0)
    # Empty means it does not expire.
    expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    active: Mapped[bool] = mapped_column(default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)


class OrderCoupon(Base):
    """What a code actually took off one order, kept with the order for the receipt."""

    __tablename__ = "order_coupons"

    order_id: Mapped[int] = mapped_column(ForeignKey("orders.id"), primary_key=True)
    shop_id: Mapped[int] = mapped_column(ForeignKey("shops.id"), index=True)
    code: Mapped[str] = mapped_column(String(24), default="")
    kind: Mapped[str] = mapped_column(String(10), default="percent")
    value: Mapped[Decimal] = mapped_column(Numeric(10, 2), default=Decimal("0"))
    discount: Mapped[Decimal] = mapped_column(Numeric(10, 2), default=Decimal("0"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Review(Base):
    """A buyer's rating of a product they actually ordered.

    One review per product per order, so a single order cannot stack ratings.
    Nothing is seeded: an empty shop shows no reviews.
    """

    __tablename__ = "reviews"
    __table_args__ = (UniqueConstraint("order_id", "product_id", name="uq_review_order_product"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    shop_id: Mapped[int] = mapped_column(ForeignKey("shops.id"), index=True)
    product_id: Mapped[int] = mapped_column(ForeignKey("products.id"), index=True)
    order_id: Mapped[int] = mapped_column(ForeignKey("orders.id"), index=True)
    # The name on the order, so the shop knows it came from a real buyer.
    buyer_name: Mapped[str] = mapped_column(String(120), default="")
    rating: Mapped[int] = mapped_column(Integer, default=5)
    body: Mapped[str] = mapped_column(Text, default="")
    # The owner can hide a review from the shop page without deleting the record.
    hidden: Mapped[bool] = mapped_column(default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)


class ProductImage(Base):
    """One more photo of a product. The first by position is the one on the card."""

    __tablename__ = "product_images"

    id: Mapped[int] = mapped_column(primary_key=True)
    product_id: Mapped[int] = mapped_column(ForeignKey("products.id"), index=True)
    product: Mapped["Product"] = relationship(back_populates="images")
    position: Mapped[int] = mapped_column(Integer, default=0)
    data: Mapped[bytes] = mapped_column(LargeBinary)
    content_type: Mapped[str] = mapped_column(String(60), default="image/jpeg")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class ShopAlert(Base):
    """How this shop wants to hear about a new order, and its low-stock line.

    Its own table so the shops table needs no migration on a live database.
    """

    __tablename__ = "shop_alerts"

    shop_id: Mapped[int] = mapped_column(ForeignKey("shops.id"), primary_key=True)
    # The number that receives "an order came in" on WhatsApp. Empty means none.
    owner_phone: Mapped[str] = mapped_column(String(40), default="")
    # A product at or below this many units is flagged. A product can override it.
    low_stock_threshold: Mapped[int] = mapped_column(Integer, default=3)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)


class ProductAlert(Base):
    """A per-product low-stock line, when the shop's own default does not fit."""

    __tablename__ = "product_alerts"

    product_id: Mapped[int] = mapped_column(ForeignKey("products.id"), primary_key=True)
    shop_id: Mapped[int] = mapped_column(ForeignKey("shops.id"), index=True)
    threshold: Mapped[int] = mapped_column(Integer, default=3)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)


class OrderNotice(Base):
    """What actually happened when the shop tried to tell the owner about an order.

    Kept so the dashboard can say "sent on WhatsApp" or "nothing was sent, no
    number and no mail" instead of implying a message left the building.
    """

    __tablename__ = "order_notices"

    order_id: Mapped[int] = mapped_column(ForeignKey("orders.id"), primary_key=True)
    # whatsapp | email | dashboard
    channel: Mapped[str] = mapped_column(String(16), default="dashboard")
    sent: Mapped[bool] = mapped_column(default=False)
    detail: Mapped[str] = mapped_column(String(200), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
