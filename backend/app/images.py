"""What an uploaded file actually is.

The browser's content type is a claim from the client. These functions read the
first bytes instead, so a file that says "image/png" and is really an HTML page
is refused, and what gets stored is the type the bytes prove.
"""

from __future__ import annotations

JPEG = "image/jpeg"
PNG = "image/png"
WEBP = "image/webp"
GIF = "image/gif"

SIGNATURES = (
    (b"\xff\xd8\xff", JPEG),
    (b"\x89PNG\r\n\x1a\n", PNG),
    (b"GIF87a", GIF),
    (b"GIF89a", GIF),
)


def sniff(data: bytes) -> str | None:
    """The image type the bytes prove, or None when they prove nothing."""
    if not data:
        return None
    for prefix, kind in SIGNATURES:
        if data.startswith(prefix):
            return kind
    # WebP is a RIFF container whose form type is at bytes 8..12.
    if len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return WEBP
    return None
