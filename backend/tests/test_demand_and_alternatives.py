"""Two things the shop owner asked for after reading a buyer's comment.

1. When something has run out, the assistant offers the nearest thing the shop
   does have, chosen from the catalogue and never invented.
2. The dashboard shows the week's demand as one ranked list: what people asked
   for and could not get, ordered by how many asked.
"""

from decimal import Decimal

from sqlalchemy import select

from app.answers import pick_alternative
from app.db import SessionLocal
from app.models import Product, Shop


def _product(name_ar: str, category_ar: str, stock: int, price: str = "100") -> Product:
    return Product(
        shop_id=1,
        name_ar=name_ar,
        name_en=name_ar,
        category_ar=category_ar,
        category_en=category_ar,
        description_ar="",
        description_en="",
        sku="",
        price=Decimal(price),
        stock=stock,
        active=True,
    )


def test_the_alternative_comes_from_the_same_shelf_and_is_in_stock():
    wanted = _product("حمض الهيالورونيك", "سيروم", 0)
    catalog = [
        wanted,
        _product("سيروم فيتامين سي", "سيروم", 5, "420"),
        _product("بلسم الشفاه", "العناية بالشفاه", 9, "90"),
    ]
    alternative = pick_alternative(catalog, [wanted])
    assert alternative is not None
    assert alternative.name_ar == "سيروم فيتامين سي"
    assert alternative.stock > 0


def test_a_shop_with_nothing_left_offers_nothing():
    wanted = _product("حمض الهيالورونيك", "سيروم", 0)
    assert pick_alternative([wanted, _product("سيروم فيتامين سي", "سيروم", 0)], [wanted]) is None


def test_the_alternative_is_never_the_product_that_ran_out():
    wanted = _product("حمض الهيالورونيك", "سيروم", 0)
    catalog = [wanted, _product("حمض الهيالورونيك 50 مل", "سيروم", 4)]
    alternative = pick_alternative(catalog, [wanted])
    assert alternative is not None
    assert alternative is not wanted


def test_the_answer_to_an_out_of_stock_item_offers_the_shop_s_own_alternative(client):
    # The seeded shop lists hyaluronic acid with no stock left, and three other
    # serums that are in stock.
    response = client.post("/shops/dokkan/ask", json={"question": "عندكم حمض الهيالورونيك؟"})
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["result"] == "out_of_stock"
    assert body["alternative"], body

    catalogue = client.get("/shops/dokkan/catalog.json").json()
    names = {product["name_ar"] for product in catalogue["products"]}
    # A real product from this shop, not a phrase the answer made up.
    assert body["alternative"]["name_ar"] in names
    assert body["alternative"]["stock"] > 0
    assert body["alternative"]["category_ar"] == "سيروم"
    # And the sentence says so, in the language the buyer typed.
    assert body["alternative"]["name_ar"] in body["answer"]


def test_an_answered_question_offers_no_alternative(client):
    response = client.post("/shops/dokkan/ask", json={"question": "عندكم واقي شمس 50؟"})
    assert response.status_code == 200, response.text
    assert response.json()["result"] == "answered"
    assert response.json()["alternative"] is None


def test_the_week_is_ranked_by_how_many_people_asked(client, auth):
    # One product the shop does not sell at all, asked three ways, plus a single
    # ask about something else. The list must put the three-ask row first.
    for _ in range(3):
        assert client.post("/shops/dokkan/ask", json={"question": "عندكم عطر رجالي؟"}).status_code == 200
    assert client.post("/shops/dokkan/ask", json={"question": "عندكم شمع تبييض؟"}).status_code == 200

    dashboard = client.get("/api/shops/dokkan/dashboard", headers=auth).json()
    rows = dashboard["demand"]["rows"]
    assert rows, dashboard["demand"]

    perfume = next((row for row in rows if "عطر" in row["label"]), None)
    assert perfume is not None, rows
    assert perfume["count"] >= 3
    assert perfume["kind"] == "not_stocked"
    assert perfume["rank"] == 1
    # The wordings are kept, and one wording asked three times stays one line.
    assert [item["query"] for item in perfume["wordings"]] == ["عندكم عطر رجالي؟"]

    single = next(row for row in rows if "شمع" in row["label"])
    assert single["count"] == 1
    assert single["rank"] > perfume["rank"]


def test_the_week_separates_what_ran_out_from_what_is_not_sold(client, auth):
    client.post("/shops/dokkan/ask", json={"question": "عندكم بلسم شفايف؟"})
    dashboard = client.get("/api/shops/dokkan/dashboard", headers=auth).json()
    rows = dashboard["demand"]["rows"]
    lip = next((row for row in rows if row["product_id"]), None)
    assert lip is not None, rows
    # A product the shop carries but has none of is a restock, not a new line.
    assert lip["kind"] == "out_of_stock"
    assert dashboard["demand"]["out_of_stock"] >= 1


def test_answered_questions_do_not_appear_as_demand(client, auth):
    with SessionLocal() as db:
        sunscreen = db.scalar(select(Product).where(Product.name_ar.like("واقي شمس 50%")))
        assert sunscreen is not None
        sunscreen_id = sunscreen.id

    client.post("/shops/dokkan/ask", json={"question": "عندكم واقي شمس 50؟"})
    dashboard = client.get("/api/shops/dokkan/dashboard", headers=auth).json()
    assert all(row["product_id"] != sunscreen_id for row in dashboard["demand"]["rows"])


def test_the_demand_list_holds_only_this_shop(client, auth):
    dashboard = client.get("/api/shops/dokkan/dashboard", headers=auth).json()
    with SessionLocal() as db:
        shop_id = db.scalar(select(Shop.id).where(Shop.slug == "dokkan"))
        own = {product.id for product in db.scalars(select(Product).where(Product.shop_id == shop_id))}
    for row in dashboard["demand"]["rows"]:
        if row["product_id"] is not None:
            assert row["product_id"] in own
