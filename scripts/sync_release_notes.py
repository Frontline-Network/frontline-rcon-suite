"""Copy private GitHub release text into the backend before building its image.

CI supplies CRCON_RELEASES_GITHUB_TOKEN from its short-lived GITHUB_TOKEN.
Only note text and release metadata enter the image; no token or GitHub URLs.
"""
import json
import os
import importlib.util
from datetime import datetime, timezone
from pathlib import Path

# CI has only the Python standard library before the Docker build. Importing
# the rcon package would initialize the application and require its services.
spec = importlib.util.spec_from_file_location("release_channel", Path(__file__).resolve().parents[1] / "rcon/release_channel.py")
channel = importlib.util.module_from_spec(spec)
spec.loader.exec_module(channel)


ROOT = Path(__file__).resolve().parents[1]


def prepare_reviewed_notes(releases, version, now):
    """Keep unpublished, reviewed installed-version text separate from releases."""
    if not version:
        return None
    if not channel.VERSION.fullmatch(version) or not version.startswith("v"):
        raise ValueError("Invalid prepared release version")
    body = (ROOT / "docs/releases" / f"{version}.md").read_text(encoding="utf-8").strip()
    if not body or len(body) > 100_000:
        raise ValueError("Invalid prepared release notes")
    current = next((r for r in releases if r["tag_name"] == version), None)
    if current:
        if str(current.get("body") or "").replace("\r\n", "\n").strip() != body:
            raise ValueError("Published notes differ from reviewed notes")
        return None
    return {"tag_name": version, "name": f"Frontline RCON Suite {version}",
            "body": body, "prepared_at": now}


def main():
    token = channel.release_token()
    if not token:
        raise SystemExit("Release-note build credential is missing.")
    releases = []
    try:
        for page in range(1, 4):
            batch = channel.github_json(f"?per_page=100&page={page}", token)
            if not isinstance(batch, list):
                raise ValueError("Invalid release list")
            for item in batch:
                if item.get("draft") is False:
                    releases.append({key: item.get(key) for key in (
                        "tag_name", "name", "body", "published_at", "prerelease", "draft")})
            if len(batch) < 100:
                break
    except Exception:
        # Avoid exception/request dumps containing the build credential.
        raise SystemExit("Could not synchronize release notes; build stopped.") from None
    now = datetime.now(timezone.utc).isoformat()
    try:
        prepared = prepare_reviewed_notes(releases, os.getenv("CRCON_PREPARE_RELEASE_VERSION", ""), now)
    except (OSError, ValueError):
        raise SystemExit("Could not prepare reviewed release notes; build stopped.") from None
    snapshot = {"checked_at": now, "releases": releases}
    if prepared:
        snapshot["prepared_release"] = prepared
    channel.SNAPSHOT_PATH.write_text(json.dumps(snapshot, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Bundled {len(releases)} published release notes for the backend.")


if __name__ == "__main__":
    main()
