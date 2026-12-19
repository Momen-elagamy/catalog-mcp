"""Download Unsplash candidates and score them for colour and detail.

Photo ids come from the search pages; each is fetched at 1200px wide. A card
needs colour and detail, so the score rewards saturation and edge energy and
punishes a blown-out or near-grey frame.
"""

import json
import subprocess
from pathlib import Path

from PIL import Image, ImageFilter, ImageStat

CANDIDATES = {
    "gentle-face-wash": ["photo-1706800175680-27c871f15fcc", "photo-1556228720-195a672e8a03", "photo-1508759073847-9ca702cec7d2", "photo-1556227702-5ec9eb8df3ff", "photo-1653919198052-546d44e2458e"],
    "rose-water-toner-200ml": ["photo-1703369352090-99252c444667", "photo-1630209684693-cf71c3976e62", "photo-1688233944759-dff7322d3070", "photo-1717378387415-e96cc3e0aea1", "photo-1598341276221-975f3f1c5e4f"],
    "micellar-water-200ml": ["photo-1692546058534-cfe9088df103", "photo-1656147961287-3f91d30e086e", "photo-1600518088359-0184dd513b95", "photo-1618479964200-56cd8a8dd2b8", "photo-1669049722859-454862ea1851"],
    "clay-mask-100ml": ["photo-1755174782579-566290018d3c", "photo-1721000443351-64e0596209a6", "photo-1614159102522-81c48758428f", "photo-1623225088166-eea1cdc9775a", "photo-1516815989420-9cb5ef0fce78"],
    "lip-balm": ["photo-1671656333492-bc2b3192a0d3", "photo-1768235146463-328c98e7234d", "photo-1599305090598-fe179d501227", "photo-1549153052-247abe00d6d9", "photo-1657297950139-179a9a70ea9e"],
    "niacinamide-serum-30ml": ["photo-1674739375749-7efe56fc8bbb", "photo-1706800175527-cfb4ef0a8685", "photo-1661697575241-8e096a098ea6", "photo-1731599974324-c770bd331f42", "photo-1723951174326-2a97221d3b7f"],
    "sunscreen-spf-50": ["photo-1682535210542-21dceae4530c", "photo-1594055103006-7871176f1a7e", "photo-1597826322461-9b11d306d08f", "photo-1654781350550-0dc72ecb6fae", "photo-1623676714504-edd78728155e"],
    "sunscreen-spf-30-kids": ["photo-1594527964562-32ed6eb11709", "photo-1679046948896-5f9aa56900e9", "photo-1787040571452-db1dadb259bd"],
    "eye-cream-15ml": ["photo-1679750867661-37dcd3d8bc27", "photo-1715876268712-f396e1a6792c", "photo-1608068811588-3a67006b7489", "photo-1656147961292-a3fd00ac95ac", "photo-1516220362602-dba5272034e7"],
    "salicylic-acid-2-solution-30ml": ["photo-1681426676206-0f2c02b48aff", "photo-1715107534361-000358185acf", "photo-1723795461909-097b195a5cca"],
    "moisturising-cream-50ml": ["photo-1679750866883-b1c549f65da9", "photo-1555820585-c5ae44394b79", "photo-1616394584738-fc6e612e71b9", "photo-1581182815808-b6eb627a8798", "photo-1552046122-03184de85e08"],
    "body-lotion-250ml": ["photo-1684407616442-8d5a1b7c978e", "photo-1661546629641-02637fd14c7c", "photo-1726750973468-0d273fc6d6dd", "photo-1631730486572-226d1f595b68"],
}

OUT = Path("/tmp/cand2")
OUT.mkdir(exist_ok=True)


def score(path: Path) -> tuple[float, float, float]:
    image = Image.open(path).convert("RGB")
    grey = image.convert("L")
    sharpness = ImageStat.Stat(grey.filter(ImageFilter.FIND_EDGES)).mean[0]
    brightness = ImageStat.Stat(grey).mean[0]
    saturation = ImageStat.Stat(image.convert("HSV")).mean[1]
    return sharpness, brightness, saturation


def main() -> None:
    report = {}
    for product, ids in CANDIDATES.items():
        rows = []
        for photo_id in ids:
            target = OUT / f"{product}--{photo_id}.jpg"
            if not target.exists():
                url = f"https://images.unsplash.com/{photo_id}?w=1200&q=85&fm=jpg"
                subprocess.run(["curl", "-sL", "--max-time", "45", "-o", str(target), url], check=False)
            try:
                sharp, bright, sat = score(target)
            except Exception:
                continue
            # Colour and detail carry the grid; a blown-out frame scores down.
            value = sat * 0.6 + min(sharp, 12) * 3 - max(0, bright - 205) * 0.8
            rows.append((round(value, 1), round(sat, 1), round(bright, 1), round(sharp, 1), photo_id))
        rows.sort(reverse=True)
        report[product] = rows
        print(f"## {product}")
        for row in rows[:3]:
            print("   value %-6s sat %-5s bright %-5s sharp %-5s %s" % row)
    (OUT / "scores.json").write_text(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
