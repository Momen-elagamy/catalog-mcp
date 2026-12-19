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
    name: str = Field(min_length=1, max_length=200)
    price: float = 0
    stock: int = 0
    description: str = ""
    category: str = ""
    sku: str = ""


class ProductPatch(BaseModel):
    image_url: str | None = None
    name: str | None = None
    price: float | None = None
    stock: int | None = None
    description: str | None = None
    category: str | None = None
    sku: str | None = None
    active: bool | None = None


class ProductOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    price: float
    stock: int
    description: str
    category: str
    sku: str
    active: bool
    updated_at: datetime
    image_url: str = ""
    has_image: bool = False


class ShopOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    slug: str
    name: str
    city: str
    currency: str
    policy: str
    contact: str


class ShopPatch(BaseModel):
    name: str | None = None
    city: str | None = None
    currency: str | None = None
    policy: str | None = None
    contact: str | None = None


class ImportIn(BaseModel):
    text: str


class ImportOut(BaseModel):
    created: int
    updated: int
    products: list[ProductOut]


class AskIn(BaseModel):
    question: str
    lang: str = "en"


class AskOut(BaseModel):
    answer: str
    matched: list[dict]
    result: str
