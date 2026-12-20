"""Rename the seeded shop in an existing database (name, slug, contact ids)."""
from sqlalchemy import create_engine, text
import os

url = os.environ["DATABASE_URL"]
eng = create_engine(url)
with eng.begin() as c:
    rows = c.execute(text("SELECT id, slug FROM shops WHERE slug IN ('demo-shop','nadara','dokkan')")).fetchall()
    for rid, slug in rows:
        c.execute(
            text(
                "UPDATE shops SET slug=:s, name_ar=:a, name_en=:e, whatsapp_phone_id=:w, instapay_handle=:i WHERE id=:id"
            ),
            {"s": "dokkan", "a": "دكان", "e": "Dokkan", "w": "dokkan-number", "i": "dokkan@instapay", "id": rid},
        )
    print("renamed", len(rows), "shop(s)")
