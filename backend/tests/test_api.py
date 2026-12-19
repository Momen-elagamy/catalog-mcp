def test_login_rejects_wrong_password(client):
    response = client.post("/api/auth/token", json={"email": "demo@catalog.dev", "password": "nope"})
    assert response.status_code == 401


def test_catalog_is_public_and_has_seeded_products(client):
    response = client.get("/shops/demo-shop/catalog.json")
    assert response.status_code == 200
    payload = response.json()
    assert payload["shop"]["slug"] == "demo-shop"
    assert payload["product_count"] >= 15
    assert any(p["name"] == "سيروم فيتامين سي 30 مل" for p in payload["products"])


def test_unknown_shop_catalog_returns_404(client):
    assert client.get("/shops/nope/catalog.json").status_code == 404


def test_dashboard_requires_auth(client):
    assert client.get("/api/shops/demo-shop/dashboard").status_code == 401


def test_stock_change_reaches_the_public_catalog(client, auth):
    created = client.post(
        "/api/shops/demo-shop/products",
        headers=auth,
        json={"name": "Test toner 100ml", "price": 199, "stock": 3, "category": "Toner"},
    )
    assert created.status_code == 201, created.text
    product_id = created.json()["id"]

    catalog = client.get("/shops/demo-shop/catalog.json").json()
    entry = next(p for p in catalog["products"] if p["name"] == "Test toner 100ml")
    assert entry["in_stock"] is True and entry["stock"] == 3

    patched = client.patch(
        f"/api/shops/demo-shop/products/{product_id}", headers=auth, json={"stock": 0}
    )
    assert patched.status_code == 200

    catalog = client.get("/shops/demo-shop/catalog.json").json()
    entry = next(p for p in catalog["products"] if p["name"] == "Test toner 100ml")
    assert entry["in_stock"] is False and entry["stock"] == 0


def test_duplicate_product_name_is_rejected(client, auth):
    payload = {"name": "Duplicate cream", "price": 100, "stock": 1}
    assert client.post("/api/shops/demo-shop/products", headers=auth, json=payload).status_code == 201
    assert client.post("/api/shops/demo-shop/products", headers=auth, json=payload).status_code == 409


def test_import_text_upserts_products(client, auth):
    body = {"text": "Import mask 50ml | 150 | 4\nImport serum 20ml | 260 | 0"}
    response = client.post("/api/shops/demo-shop/products/import-text", headers=auth, json=body)
    assert response.status_code == 200, response.text
    assert response.json()["created"] == 2

    again = client.post(
        "/api/shops/demo-shop/products/import-text",
        headers=auth,
        json={"text": "Import mask 50ml | 175 | 6"},
    )
    assert again.json()["updated"] == 1
    products = {p["name"]: p for p in again.json()["products"]}
    assert float(products["Import mask 50ml"]["price"]) == 175
    assert products["Import mask 50ml"]["stock"] == 6


def test_ask_answers_and_shows_up_on_the_dashboard(client, auth):
    response = client.post("/shops/demo-shop/ask", json={"question": "بكام سيروم فيتامين سي؟"})
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["result"] == "answered"
    assert "420" in body["answer"]

    dashboard = client.get("/api/shops/demo-shop/dashboard", headers=auth).json()
    assert dashboard["totals"]["questions"] >= 1
    assert any("فيتامين سي" in q["query"] for q in dashboard["top_questions"])
    assert dashboard["recent"][0]["source"] == "demo_chat"


def test_unknown_question_is_recorded_as_demand(client, auth):
    response = client.post("/shops/demo-shop/ask", json={"question": "Do you have retinol night cream?"})
    assert response.json()["result"] == "no_match"

    dashboard = client.get("/api/shops/demo-shop/dashboard", headers=auth).json()
    assert any("retinol" in item["query"].lower() for item in dashboard["not_in_catalog"])


def test_policy_question_is_answered_and_not_counted_as_missing_demand(client, auth):
    response = client.post("/shops/demo-shop/ask", json={"question": "هل توصلون إلى طلخا؟"})
    body = response.json()
    assert body["result"] == "answered"
    assert "طلخا" in body["answer"]

    dashboard = client.get("/api/shops/demo-shop/dashboard", headers=auth).json()
    assert not any("talkha" in item["query"].lower() or "طلخا" in item["query"] for item in dashboard["not_in_catalog"])


def test_out_of_stock_products_are_listed_as_ran_out(client, auth):
    dashboard = client.get("/api/shops/demo-shop/dashboard", headers=auth).json()
    names = {item["name"] for item in dashboard["ran_out"]}
    assert "حمض الهيالورونيك 20 مل" in names
    assert "بلسم الشفاه" in names


def test_dashboard_socket_streams_a_question(client, auth):
    from starlette.websockets import WebSocketDisconnect

    token = auth["Authorization"].split(" ", 1)[1]
    with client.websocket_connect(f"/ws/dashboard/demo-shop?token={token}") as socket:
        client.post("/shops/demo-shop/ask", json={"question": "Is the gentle face wash available?"})
        event = socket.receive_json()
    assert event["type"] == "question"
    assert "gentle face wash" in event["query"].lower()


def test_dashboard_socket_rejects_a_bad_token(client):
    import pytest
    from starlette.websockets import WebSocketDisconnect

    with pytest.raises(WebSocketDisconnect):
        with client.websocket_connect("/ws/dashboard/demo-shop?token=nope") as socket:
            socket.receive_json()
