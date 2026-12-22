"""What was the buyer actually asking about?

The glossary key in app.matching groups questions whose words the catalogue
already knows. This asks a small model for the product behind the question, so
"محتاج صن بلوك" and "عندكم واقي شمس؟" land in one entry even when the two
phrasings share no word.

It is optional and it is off the buyer's path: no key, a failed call, a slow
call or an unusable answer all leave the question exactly as it was, and the
dashboard groups it on the normalised key instead. The answer a customer gets
is produced before any of this runs and never waits for it.

Run ``python -m app.question_ai --backfill`` to label older rows in batches.
"""

import json
import logging
import sys
import threading
import urllib.request

from sqlalchemy import select

from app.config import get_settings
from app.db import SessionLocal
from app.matching import normalize, topic_key
from app.models import Question

log = logging.getLogger(__name__)

# Only a question the catalogue could not answer is worth a model call. An
# answered question already has a product, and paying to confirm it is waste.
UNANSWERABLE = ("no_match", "out_of_stock")

INSTRUCTION = (
    "You label customer questions for a shop dashboard. Read the question and name the single "
    "product the customer is asking about, in short Arabic as a shop would write it (two to four "
    'words, no price, no greeting). Reply with JSON only: {"product": "<phrase>", "confidence": <0-1>}. '
    'If the question names no product at all, reply {"product": "", "confidence": 0}. '
    "Never invent a product the question does not imply."
)


def enabled() -> bool:
    settings = get_settings()
    return bool(settings.gemini_api_key and settings.gemini_model)


def group_key(question: Question) -> str:
    """The one key the dashboard groups a question on.

    A product the catalogue matched is the strongest key there is. Otherwise the
    model's phrase, folded through the glossary so two names for one product
    meet. Otherwise the question's own normalised words.
    """
    if question.product_id:
        return f"p:{question.product_id}"
    label = (question.ai_label or "").strip()
    text = question.query_norm or normalize(question.query)
    # The label and the question's own words produce the same key for the same
    # catalogue idea, so a row the model has named still meets a row it has not.
    topic = topic_key(label) or topic_key(text)
    if topic:
        return f"t:{topic}"
    return f"q:{normalize(label) or text}"


def _parse(payload: dict) -> tuple[str, float]:
    """The label and the confidence, or nothing usable."""
    try:
        parts = payload["candidates"][0]["content"]["parts"]
        text = "".join(part.get("text", "") for part in parts)
        data = json.loads(text)
        label = str(data.get("product") or "").strip()
        confidence = float(data.get("confidence") or 0)
    except (KeyError, IndexError, TypeError, ValueError):
        return "", 0.0
    if not label:
        return "", 0.0
    if confidence < get_settings().gemini_min_confidence:
        return "", confidence
    return label[:120], confidence


def extract(question: str) -> tuple[str, float]:
    """One call, one short timeout, no retry. "" means "leave it as it is"."""
    settings = get_settings()
    if not enabled():
        return "", 0.0
    body = {
        "contents": [{"role": "user", "parts": [{"text": f"{INSTRUCTION}\n\nQuestion: {question}"}]}],
        "generationConfig": {"temperature": 0, "maxOutputTokens": 120, "responseMimeType": "application/json"},
    }
    request = urllib.request.Request(
        settings.gemini_url.format(model=settings.gemini_model),
        data=json.dumps(body).encode(),
        headers={"Content-Type": "application/json", "x-goog-api-key": settings.gemini_api_key},
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=settings.gemini_timeout) as response:
            return _parse(json.loads(response.read().decode() or "{}"))
    except Exception as error:  # offline, slow, quota, a shape we do not know
        log.warning("question label skipped: %s", error)
        return "", 0.0


def label_question(question_id: int) -> bool:
    """Label one stored question. Safe to call twice: a labelled row is left alone."""
    if not enabled():
        return False
    with SessionLocal() as db:
        question = db.get(Question, question_id)
        if question is None or question.result not in UNANSWERABLE or question.ai_label:
            return False
        label, confidence = extract(question.query)
        if not label:
            return False
        question.ai_label = label
        question.ai_confidence = confidence
        db.commit()
        return True


def _label_quietly(question_id: int) -> None:
    try:
        label_question(question_id)
    except Exception as error:  # never let a label break anything else
        log.warning("question label failed: %s", error)


def after_answer(question_id: int) -> None:
    """Start labelling once the buyer already has the answer.

    A thread, not a queue: this deployment has no worker, and the row is
    correct without the label. If the process ends before the call finishes,
    the next ``--backfill`` picks the row up.
    """
    if not enabled():
        return
    threading.Thread(target=_label_quietly, args=(question_id,), daemon=True).start()


def backfill(batch: int = 25, limit: int | None = None) -> int:
    """Label older unanswerable rows, a batch at a time.

    A row that fails is skipped rather than retried forever, so one timeout
    cannot stop the run.
    """
    seen: set[int] = set()
    attempted = 0
    while limit is None or attempted < limit:
        with SessionLocal() as db:
            rows = [
                question_id
                for question_id in db.scalars(
                    select(Question.id)
                    .where(Question.result.in_(UNANSWERABLE), Question.ai_label == "")
                    .order_by(Question.created_at.desc())
                    .limit(batch * 4)
                ).all()
                if question_id not in seen
            ]
        if not rows:
            break
        for question_id in rows[:batch]:
            if limit is not None and attempted >= limit:
                return attempted
            seen.add(question_id)
            attempted += 1
            label_question(question_id)
    return attempted


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    wanted = None
    if "--limit" in sys.argv:
        wanted = int(sys.argv[sys.argv.index("--limit") + 1])
    print(f"labelled {backfill(limit=wanted)} questions")
