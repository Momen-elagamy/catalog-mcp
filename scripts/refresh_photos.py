"""Re-fetch every demo photograph at high resolution and crop it to the card ratio.

The source page for each file is recorded in seed_images/CREDITS.md, so the
originals come from the same photograph the licence line names. The crop is
chosen by edge energy, not by guesswork, so the product stays in frame.
"""

import io
import re
import subprocess
from pathlib import Path

from PIL import Image, ImageFilter, ImageStat

IMAGES = Path(__file__).resolve().parent.parent / "backend" / "app" / "seed_images"
TARGET = (1200, 900)


def fetch(photo_id: str, width: int = 2200) -> Image.Image:
    """curl does the fetch: the CDN answers 401 to anything but a plain client."""
    url = f"https://unsplash.com/photos/{photo_id}/download?force=true&w={width}"
    result = subprocess.run(
        ["curl", "-sL", "--max-time", "60", url], capture_output=True, check=True
    )
    return Image.open(io.BytesIO(result.stdout)).convert("RGB")


def smart_crop(image: Image.Image, ratio: float = 4 / 3) -> Image.Image:
    width, height = image.size
    if width / height > ratio:
        crop_w, crop_h = int(height * ratio), height
    else:
        crop_w, crop_h = width, int(width / ratio)
    if (crop_w, crop_h) == (width, height):
        return image
    small = image.resize((max(1, width // 12), max(1, height // 12))).filter(ImageFilter.FIND_EDGES).convert("L")
    small_w, small_h = small.size
    window_w, window_h = max(1, crop_w // 12), max(1, crop_h // 12)
    best, best_box = -1.0, (0, 0)
    step = max(1, min(window_w, window_h) // 6)
    for y in range(0, max(1, small_h - window_h) + 1, step):
        for x in range(0, max(1, small_w - window_w) + 1, step):
            score = ImageStat.Stat(small.crop((x, y, x + window_w, y + window_h))).mean[0]
            if score > best:
                best, best_box = score, (x, y)
    left = min(max(best_box[0] * 12, 0), width - crop_w)
    top = min(max(best_box[1] * 12, 0), height - crop_h)
    return image.crop((left, top, left + crop_w, top + crop_h))


def main() -> None:
    credits = (IMAGES / "CREDITS.md").read_text()
    entries = re.findall(r"- `([a-z0-9\-]+\.jpg)`.*?\n  - source: (\S+)", credits, re.S)
    print(f"{len(entries)} photographs")
    for name, source in entries:
        photo_id = source.rstrip("/").split("-")[-1]
        try:
            original = fetch(photo_id)
            before = original.size
            cropped = smart_crop(original).resize(TARGET, Image.LANCZOS)
            cropped.save(IMAGES / name, "JPEG", quality=88, optimize=True, progressive=True)
            print(f"  {name}: {before[0]}x{before[1]} -> {TARGET[0]}x{TARGET[1]}")
        except Exception as exc:  # noqa: BLE001
            print(f"  {name}: FAILED {exc}")


if __name__ == "__main__":
    main()
