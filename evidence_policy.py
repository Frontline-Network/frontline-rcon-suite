"""Shared policy. Importable by the broker without initializing the RCON runtime."""
from datetime import datetime
from urllib.parse import urlsplit

IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp"}
VIDEO_TYPES = {"video/mp4", "video/webm", "video/quicktime"}
DEFAULT_QUOTA = 50_000_000_000
IMAGE_LIMIT = 20_000_000
VIDEO_LIMIT = 500_000_000
CATEGORIES = {"name", "chat", "teamkill", "cheating", "conduct", "other"}


def text(value, maximum=4000, required=False):
    if not isinstance(value, str) or len(value) > maximum or (required and not value.strip()):
        raise ValueError("Invalid or missing text")
    return value.strip()


def timestamp(value):
    if not value:
        return None
    result = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    if result.tzinfo is None:
        raise ValueError("An explicit time zone is required")
    return result.isoformat()


def external_url(value):
    value = text(value, 2048, True)
    parsed = urlsplit(value)
    if parsed.scheme != "https" or not parsed.hostname or parsed.username or parsed.password:
        raise ValueError("Use an HTTPS link without embedded credentials")
    return value


def upload_policy(mime, size, image_limit=IMAGE_LIMIT, video_limit=VIDEO_LIMIT):
    if type(size) is not int or size <= 0:
        raise ValueError("Invalid file size")
    if mime in IMAGE_TYPES:
        kind, limit = "image", image_limit
    elif mime in VIDEO_TYPES:
        kind, limit = "video", video_limit
    else:
        raise ValueError("Unsupported file format")
    if size > limit:
        raise ValueError("File exceeds the upload limit")
    return kind


def sniff(data, mime):
    """Reject executable/HTML content masquerading as a previewable media file."""
    if mime == "image/png":
        return data.startswith(b"\x89PNG\r\n\x1a\n")
    if mime == "image/jpeg":
        return data.startswith(b"\xff\xd8\xff")
    if mime == "image/webp":
        return data.startswith(b"RIFF") and data[8:12] == b"WEBP"
    if mime == "video/webm":
        return data.startswith(b"\x1aE\xdf\xa3")
    if mime in {"video/mp4", "video/quicktime"}:
        return data[4:8] in {b"ftyp", b"moov", b"mdat", b"wide", b"free"}
    return False
