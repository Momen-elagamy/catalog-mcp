from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    shop_slug: str


class LoginIn(BaseModel):
    email: str
    password: str


class ProductIn(BaseModel):
    # Arabic is required, English is optional and falls back to Arabic.
    name: str = Field(min_length=1, max_length=200)
    name_en: str = ""
    price: float = 0
    stock: int = 0
    description: str = ""
    description_en: str = ""
    category: str = ""
    category_en: str = ""
    sku: str = ""


class ProductPatch(BaseModel):
    image_url: str | None = None
    name: str | None = None
    name_en: str | None = None
    price: float | None = None
    stock: int | None = None
    description: str | None = None
    description_en: str | None = None
    category: str | None = None
    category_en: str | None = None
    sku: str | None = None
    active: bool | None = None


class ProductOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    # The plain fields are Arabic; the _ar/_en pairs carry both languages.
    name: str
    name_ar: str
    name_en: str = ""
    price: float
    stock: int
    description: str
    description_ar: str
    description_en: str = ""
    category: str
    category_ar: str
    category_en: str = ""
    sku: str
    active: bool
    updated_at: datetime
    image_url: str = ""
    has_image: bool = False
    # How many extra photos the gallery holds. The card still uses the main one.
    image_count: int = 0


class ProductImageOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    product_id: int
    position: int
    content_type: str = ""


class ShopOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    slug: str
    name: str
    name_ar: str
    name_en: str = ""
    city: str
    city_ar: str
    city_en: str = ""
    currency: str
    policy: str
    policy_en: str = ""
    contact: str
    contact_en: str = ""
    instapay_handle: str = ""
    vodafone_cash: str = ""
    default_lang: str = "ar"
    # The store's own face: an uploaded logo, the initials badge and a short
    # description, all owner-editable from the dashboard.
    badge: str = ""
    tagline_ar: str = ""
    tagline_en: str = ""
    hero_product_id: int | None = None
    has_logo: bool = False
    logo_version: int = 0
    zones: list["ZoneOut"] = []


class ZoneIn(BaseModel):
    name_ar: str = Field(min_length=1, max_length=80)
    name_en: str = ""
    fee: float = 0
    days_min: int = 1
    days_max: int = 2


class ZoneOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name_ar: str
    name_en: str = ""
    fee: float
    days_min: int
    days_max: int


class ShopPatch(BaseModel):
    name: str | None = None
    name_en: str | None = None
    city: str | None = None
    city_en: str | None = None
    currency: str | None = None
    policy: str | None = None
    policy_en: str | None = None
    contact: str | None = None
    contact_en: str | None = None
    instapay_handle: str | None = None
    vodafone_cash: str | None = None
    default_lang: str | None = None
    # The store's own face.
    badge: str | None = None
    tagline: str | None = None
    tagline_en: str | None = None
    hero_product_id: int | None = None
    # A new address for the shop; the old one keeps redirecting to it.
    new_slug: str | None = None


class ImportIn(BaseModel):
    text: str


class ImportOut(BaseModel):
    created: int
    updated: int
    products: list[ProductOut]
    # Rows that came in without a usable price: imported, but the merchant has
    # to look at them rather than being told the import was clean.
    no_price: list[str] = []


class AskIn(BaseModel):
    question: str
    # empty means "answer in the language the question was typed in"
    lang: str = ""


class AskOut(BaseModel):
    answer: str
    matched: list[dict]
    result: str
    # The in-stock product the shop offers instead when the one asked about has
    # run out. None when there is nothing else to offer, and never invented.
    alternative: dict | None = None
