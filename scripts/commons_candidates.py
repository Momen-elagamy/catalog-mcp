"""Collect candidate photographs from Wikimedia Commons for the demo catalogue.

Commons is the one source that answers without a key and states a licence per
file, so every candidate carries its licence and its source page with it.
"""

import json
import subprocess
import urllib.parse
from pathlib import Path

OUT = Path("/tmp/cand")
OUT.mkdir(exist_ok=True)

QUERIES = {
    "face-wash": "cosmetic tube cleanser",
    "toner": "rose water cosmetic bottle",
    "micellar": "cosmetic bottle water",
    "lip-balm": "lip balm stick",
    "serum": "serum dropper bottle cosmetic",
    "clay-mask": "clay mask jar cosmetic",
    "salicylic": "cosmetic bottle serum glass",
    "sunscreen": "sunscreen tube",
    "eye-cream": "cosmetic jar cream",
    "skincare-set": "skincare products flat lay",
    "cosmetics-colour": "cosmetics bottles colourful",
    "lotion": "lotion bottle",
}


def search(query: str, limit: int = 8) -> list[dict]:
    url = "https://commons.wikimedia.org/w/api.php?" + urllib.parse.urlencode(
        {
            "action": "query",
            "format": "json",
            "generator": "search",
            "gsrsearch": f"filetype:bitmap {query}",
            "gsrlimit": limit,
            "gsrnamespace": 6,
            "prop": "imageinfo",
            "iiprop": "url|size|extmetadata",
            "iiurlwidth": 900,
        }
    )
    result = subprocess.run(
        ["curl", "-s", "--max-time", "30", "-H", "User-Agent: DokkanDemo/1.0 (demo@dokkan.dev)", url],
        capture_output=True,
        check=True,
    )
    data = json.loads(result.stdout or b"{}")
    pages = data.get("query", {}).get("pages", {})
    found = []
    for page in pages.values():
        info = page["imageinfo"][0]
        meta = info.get("extmetadata", {})
        licence = meta.get("LicenseShortName", {}).get("value", "")
        if not licence:
            continue
        found.append(
            {
                "title": page["title"],
                "width": info["width"],
                "height": info["height"],
                "licence": licence,
                "thumb": info.get("thumburl") or info["url"],
                "page": info.get("descriptionurl", ""),
            }
        )
    return found


def main() -> None:
    manifest = {}
    for slug, query in QUERIES.items():
        found = search(query)
        manifest[slug] = found
        for index, item in enumerate(found):
            target = OUT / f"{slug}-{index}.jpg"
            subprocess.run(
                ["curl", "-sL", "--max-time", "45", "-H", "User-Agent: DokkanDemo/1.0", "-o", str(target), item["thumb"]],
                check=False,
            )
        print(f"{slug}: {len(found)} candidates")
    (OUT / "manifest.json").write_text(json.dumps(manifest, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
