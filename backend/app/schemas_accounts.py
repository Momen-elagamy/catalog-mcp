"""Request and response shapes for accounts, orders and the admin area."""

from datetime import datetime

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
    shop_name: str = Field(min_length=1, max_length=160)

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


class OrderItemIn(BaseModel):
    product_id: int
    quantity: int = Field(ge=1, le=99)


class OrderIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    payment_method: str = "cod"
    payment_reference: str = ""
    shipping_zone_id: int | None = None
    phone: str = Field(min_length=4, max_length=40)
    note: str = Field(default="", max_length=500)
    items: list[OrderItemIn] = Field(min_length=1)


class OrderItemOut(BaseModel):
    name: str
    price: float
    quantity: int


class OrderOut(BaseModel):
    id: int
    buyer_name: str
    buyer_phone: str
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


class OrderStatusOut(BaseModel):
    """What the buyer sees on their own order page: no phone, no address."""

    id: int
    status: str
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
    zones: list[dict] = []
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
