"""The dashboard should say "three people asked about sunscreen", not show
three rows that happen to be the same question in different words."""

import json
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer

import pytest
from sqlalchemy import select

from app.db import SessionLocal
from app.matching import normalize, topic_key
from app.models import Question


def test_normalize_folds_the_arabic_spellings():
    assert normalize("عندكم واقي شمس؟") == "عندكم واقي شمس"
    assert normalize("واقى الشمس") == normalize("واقي الشمس")
    assert normalize("عَندكم   واقي") == "عندكم واقي"
    assert normalize("تونر ماء الورد!") == "تونر ماء الورد"


def test_topic_key_ignores_the_phrasing():
    keys = {
        topic_key(normalize("عندكم شامبو؟")),
        topic_key(normalize("شامبو موجود؟")),
        topic_key(normalize("محتاج شامبو")),
    }
    assert keys == {"shampoo"}


def test_topic_key_is_empty_for_words_the_glossary_never_learned():
    assert topic_key(normalize("عندكم عطر رجالي؟")) == ""


def test_three_phrasings_of_one_missing_product_are_one_entry(client, auth):
    from app import question_ai

    # The seeded shop sells skincare and no shampoo, so all three phrasings are
    # unanswerable and are about the same missing product.
    phrasings = ("عندكم شامبو؟", "شامبو موجود؟", "محتاج شامبو")
    for question in phrasings:
        response = client.post("/shops/dokkan/ask", json={"question": question})
        assert response.status_code == 200, response.text
        assert response.json()["result"] == "no_match"

    # One key for all three, whatever else the suite has already asked about it.
    with SessionLocal() as db:
        rows = db.scalars(
            select(Question).where(Question.query_norm.in_([normalize(q) for q in phrasings]))
        ).all()
        assert len(rows) == 3
        assert len({question_ai.group_key(row) for row in rows}) == 1

    dashboard = client.get("/api/shops/dokkan/dashboard", headers=auth).json()
    entries = [entry for entry in dashboard["not_in_catalog"] if entry["query"] in phrasings]
    assert len(entries) == 1, dashboard["not_in_catalog"]
    assert entries[0]["count"] >= 3


def test_totals_count_every_question_in_the_window(client, auth):
    with SessionLocal() as db:
        db.add_all(
            [
                Question(shop_id=1, query=f"سؤال قديم {index}", query_norm=f"سوال قديم {index}", result="answered")
                for index in range(520)
            ]
        )
        db.commit()

    dashboard = client.get("/api/shops/dokkan/dashboard", headers=auth).json()
    assert dashboard["totals"]["questions"] >= 520
    # The rows this page reads are no longer the source of the totals: the
    # recent list stays short while the count keeps every question.
    assert len(dashboard["recent"]) <= 15


class _Stub(BaseHTTPRequestHandler):
    payload = {"candidates": [{"content": {"parts": [{"text": json.dumps({"product": "واقي شمس", "confidence": 0.93})}]}}]}
    status = 200

    def do_POST(self):  # noqa: N802 - the name http.server calls
        self.rfile.read(int(self.headers.get("Content-Length") or 0))
        body = json.dumps(self.payload).encode()
        self.send_response(self.status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *args):  # keep the test output clean
        return


@pytest.fixture()
def model_stub(monkeypatch):
    from app.config import get_settings

    _Stub.status = 200
    server = HTTPServer(("127.0.0.1", 0), _Stub)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    monkeypatch.setenv("GEMINI_URL", f"http://127.0.0.1:{server.server_port}/{{model}}:generateContent")
    get_settings.cache_clear()
    yield _Stub
    get_settings.cache_clear()
    server.shutdown()


def test_a_model_label_becomes_the_grouping_key(client, auth, model_stub):
    from app import question_ai

    response = client.post("/shops/dokkan/ask", json={"question": "محتاج شامبو"})
    assert response.json()["result"] == "no_match"
    # The answer went out before any labelling started; backfill is the same
    # code path the background call uses, run here so the assertion is not a race.
    question_ai.backfill(limit=10)
    with SessionLocal() as db:
        question = db.scalars(
            select(Question).where(Question.query == "محتاج شامبو").order_by(Question.id.desc())
        ).first()
        assert question is not None
        db.refresh(question)
        assert question.ai_label == "واقي شمس"
        assert question.ai_confidence == pytest.approx(0.93)
        assert question_ai.group_key(question) == "t:sun sunscreen"


def test_a_failed_model_call_leaves_the_question_alone(client, auth, model_stub, monkeypatch):
    from app import question_ai

    model_stub.status = 500
    client.post("/shops/dokkan/ask", json={"question": "عندكم شامبو؟"})
    with SessionLocal() as db:
        question = db.scalars(
            select(Question).where(Question.query == "عندكم شامبو؟").order_by(Question.id.desc())
        ).first()
        assert question is not None
        assert question_ai.label_question(question.id) is False
        db.refresh(question)
        assert question.ai_label == ""
        assert question_ai.group_key(question) == "t:shampoo"


def test_a_group_lists_every_question_inside_it(client, auth):
    for question in ("عندكم شامبو؟", "شامبو موجود؟"):
        assert client.post("/shops/dokkan/ask", json={"question": question}).status_code == 200

    dashboard = client.get("/api/shops/dokkan/dashboard", headers=auth).json()
    entry = next(e for e in dashboard["not_in_catalog"] if "شامبو" in e["query"])
    assert entry["count"] == len(entry["questions"])
    wordings = {row["query"] for row in entry["questions"]}
    assert {"عندكم شامبو؟", "شامبو موجود؟"} <= wordings
    assert all(row["source"] and row["created_at"] for row in entry["questions"])
