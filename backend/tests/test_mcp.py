import asyncio
import json

from app.mcp_server import mcp_server


def call(tool: str, arguments: dict) -> dict:
    result = asyncio.run(mcp_server.call_tool(tool, arguments))
    if getattr(result, "structuredContent", None):
        return result.structuredContent
    for block in result.content:
        text = getattr(block, "text", None)
        if text:
            return json.loads(text)
    raise AssertionError(f"no content returned for {tool}")


def test_search_products_finds_a_real_product():
    payload = call("search_products", {"shop_slug": "demo-shop", "query": "vitamin c serum"})
    assert payload["count"] >= 1
    first = payload["products"][0]
    assert "Vitamin C" in first["name"]
    assert first["price"] > 0
    assert first["currency"] == "EGP"


def test_search_products_returns_empty_for_unknown_item():
    payload = call("search_products", {"shop_slug": "demo-shop", "query": "retinol night cream"})
    assert payload["count"] == 0
    assert payload["products"] == []


def test_get_stock_reports_live_stock_and_out_of_stock():
    payload = call("get_stock", {"shop_slug": "demo-shop", "product_name": "Lip balm"})
    assert payload["found"] is True
    assert payload["product"]["in_stock"] is False
    assert payload["product"]["stock"] == 0

    payload = call("get_stock", {"shop_slug": "demo-shop", "product_name": "Gentle face wash"})
    assert payload["product"]["in_stock"] is True


def test_get_stock_on_unknown_product():
    payload = call("get_stock", {"shop_slug": "demo-shop", "product_name": "hair dye blue"})
    assert payload["found"] is False


def test_get_policy_returns_delivery_rules():
    payload = call("get_policy", {"shop_slug": "demo-shop"})
    assert payload["city"] == "Mansoura"
    assert "Talkha" in payload["policy"]
    assert payload["product_count"] >= 15


def test_unknown_shop_is_an_error_not_a_crash():
    payload = call("search_products", {"shop_slug": "not-a-shop", "query": "anything"})
    assert payload["error"] == "unknown_shop"
