"""Readiness shared by persistence and historical scoreboard readers."""
def recording_complete(end, result):
    # Unversioned completed rounds from an old-code rollback remain readable,
    # but the API deliberately does not put them in the long-lived cache.
    return bool(end is not None and isinstance(result, dict)
                and result.get("Allied") is not None and result.get("Axis") is not None)
