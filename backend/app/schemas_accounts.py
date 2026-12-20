"""Request and response shapes for accounts, orders and the admin area."""

from datetime import datetime
from typing import Literal

import re

from pydantic import BaseModel, ConfigDict, Field, field_validator

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def _email(value: str) -> str:
    value = (value or "").strip().lower()
    if not EMAIL_RE.match(value):
        raise ValueError("That does not look like an email address")
    return value


class SignupIn(BaseModel):
    name: str = Field(default="", max_length=120)
    email: str
    password: str = Field(min_length=8, max_length=200)
    shop_name: str = Field(default="", max_length=160)
    # merchant: an account with a shop of its own. buyer: a shopper's account,
    # which owns no shop and sees the orders placed with its address.
    account_type: Literal["merchant", "buyer"] = "merchant"

    _check_email = field_validator("email")(_email)


class VerifyIn(BaseModel):
    email: str
    code: str = Field(min_length=4, max_length=10)

    _check_email = field_validator("email")(_email)


class EmailIn(BaseModel):
    email: str

    _check_email = field_validator("email")(_email)


class ResetIn(BaseModel):
    email: str
    code: str = Field(min_length=4, max_length=10)
    password: str = Field(min_length=8, max_length=200)

    _check_email = field_validator("email")(_email)


class TokenAccountOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    shop_slug: str
    email: str
    name: str = ""
    role: str = "owner"


class CodeSentOut(BaseModel):
    sent: bool = True
    provider: str
    expires_in: int
    dev_code: str | None = None


class SignupOut(BaseModel):
    """Either "we sent you a code" or, when no sender exists, a session.

    The two shapes share one response so a deployment without email can still
    create plain owner accounts without granting anything.
    """

    sent: bool = False
    provider: str = "none"
    expires_in: int = 0
    dev_code: str | None = None
    email_delivery: bool = False
    access_token: str | None = None
    token_type: str = "bearer"
    shop_slug: str | None = None
    email: str | None = None
    name: str = ""
    role: str = "owner"


class MeOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    email: str
    name: str
    role: str
    is_verified: bool
    shop_slug: str | None = None


class BuyerOrderOut(BaseModel):
    id: int
    shop_slug: str
    shop_name: str
    total: float
    currency: str
    status: str
    created_at: datetime
    token: str


class OrderItemIn(BaseModel):
    product_id: int
    quantity: int = Field(ge=1, le=99)


class OrderIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    payment_method: str = "cod"
    payment_reference: str = ""
    shipping_zone_id: int | None = None
    phone: str = Field(min_length=4, max_length=40)
    email: str = Field(default="", max_length=255)
    # The language the buyer is reading in, so the confirmation is in it.
    lang: str = "ar"
    note: str = Field(default="", max_length=500)
    items: list[OrderItemIn] = Field(min_length=1)


class OrderItemOut(BaseModel):
    name: str
    price: float
    quantity: int
    # Enough to let the buyer change the quantity of a line they own.
    product_id: int | None = None


class OrderOut(BaseModel):
    id: int
    buyer_name: str
    buyer_phone: str
    buyer_email: str = ""
    note: str
    total: float
    status: str
    payment_method: str = "cod"
    payment_status: str = "unpaid"
    payment_reference: str = ""
    has_proof: bool = False
    shipping_area_ar: str = ""
    shipping_area_en: str = ""
    shipping_fee: float = 0
    shipping_days: str = ""
    tracking_number: str = ""
    carrier: str = ""
    token: str = ""
    created_at: datetime
    items: list[OrderItemOut]


class OrderEditIn(BaseModel):
    """What a buyer or the merchant may change on an order before it is fulfilled."""

    name: str | None = Field(default=None, max_length=120)
    phone: str | None = Field(default=None, max_length=40)
    email: str | None = Field(default=None, max_length=255)
    note: str | None = Field(default=None, max_length=500)
    items: list[OrderItemIn] | None = None


class CancelIn(BaseModel):
    """A cancellation has to say why."""

    reason: str = Field(min_length=3, max_length=300)


class OrderStatusOut(BaseModel):
    """What the buyer sees on their own order page: no phone, no address."""

    id: int
    status: str
    # Why it was cancelled, in the words of whoever cancelled it.
    cancel_reason: str = ""
    cancelled_by: str = ""
    total: float
    currency: str
    shop_name: str
    shop_name_en: str = ""
    payment_method: str = "cod"
    payment_status: str = "unpaid"
    payment_reference: str = ""
    has_proof: bool = False
    shipping_area_ar: str = ""
    shipping_area_en: str = ""
    shipping_fee: float = 0
    shipping_days: str = ""
    tracking_number: str = ""
    carrier: str = ""
    created_at: datetime
    items: list[OrderItemOut]


class DiscountIn(BaseModel):
    percent: int = Field(ge=1, le=90)
    starts_at: datetime
    ends_at: datetime
    label_ar: str = Field(default="", max_length=120)
    label_en: str = Field(default="", max_length=120)


class DiscountOut(BaseModel):
    id: int
    percent: int
    label_ar: str = ""
    label_en: str = ""
    starts_at: datetime
    ends_at: datetime
    state: str


class PublicShopOut(BaseModel):
    slug: str
    name: str
    name_ar: str
    name_en: str = ""
    city: str
    city_ar: str
    city_en: str = ""
    currency: str
    contact: str
    contact_en: str = ""
    policy: str
    policy_en: str = ""
    instapay_handle: str = ""
    vodafone_cash: str = ""
    # The store's own face, shown in the header, the hero and the page metadata.
    badge: str = ""
    hero_product_id: int | None = None
    tagline: str = ""
    tagline_ar: str = ""
    tagline_en: str = ""
    logo: str = ""
    zones: list[dict] = []
    # The window running right now, if any: the page shows the old price beside
    # the new one while it lasts.
    discount: dict | None = None
    products: list[dict]


class AdminShopRow(BaseModel):
    slug: str
    name: str
    name_en: str = ""
    owner_id: int
    owner_email: str
    products: int
    orders: int
    questions: int = 0
    revenue: float
    disabled: bool
    whatsapp: bool = False
    payments: bool = False
    # The methods a buyer can actually pick in this shop, in order: cod, instapay,
    # vodafone_cash, card. The admin list shows these, not a field label.
    methods: list[str] = []
    created_at: datetime


class AdminOverviewOut(BaseModel):
    shops: list[AdminShopRow]
    users: int
    orders: int
    products: int
