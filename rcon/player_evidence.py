"""Permanent case records. Binary content is exclusively held by the broker/Drive."""
import uuid
from datetime import datetime, timezone

from sqlalchemy import JSON, ForeignKey, String, TIMESTAMP, select, or_
from sqlalchemy.orm import Mapped, mapped_column

from rcon.models import Base, AdminIncident, AdminIncidentEvent, AdminIncidentSubject, enter_session
from evidence_policy import CATEGORIES, text, timestamp, external_url


class PlayerEvidence(Base):
    __tablename__ = "player_evidence"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    incident_id: Mapped[str] = mapped_column(ForeignKey("admin_incident.id", ondelete="RESTRICT"), index=True)
    kind: Mapped[str] = mapped_column(String(16))
    state: Mapped[str] = mapped_column(String(16), default="ready")
    details: Mapped[dict] = mapped_column(JSON, default=dict)
    created_by: Mapped[str] = mapped_column(String(150))
    created_at: Mapped[datetime] = mapped_column(TIMESTAMP(timezone=True), default=lambda: datetime.now(timezone.utc))

    def to_dict(self):
        return {"id": self.id, "incident_id": self.incident_id, "kind": self.kind,
                "state": self.state, "details": self.details, "created_by": self.created_by,
                "created_at": self.created_at}


def event(case, actor, kind, payload):
    case.events.append(AdminIncidentEvent(actor=actor, event_type=kind, payload=payload))
    case.revision += 1
    case.updated_at = datetime.now(timezone.utc)


def load_case(session, case_id, server, *, lock=False):
    query = select(AdminIncident).where(AdminIncident.id == case_id, AdminIncident.server_number == server)
    if lock:
        query = query.with_for_update()
    case = session.scalar(query)
    if case is None:
        raise LookupError("Case not found on this server")
    return case


def case_dict(session, case):
    result = case.to_dict(include_events=True)
    result["case_details"] = case.case_details
    result["evidence"] = [e.to_dict() for e in session.scalars(
        select(PlayerEvidence).where(PlayerEvidence.incident_id == case.id).order_by(PlayerEvidence.created_at.desc()))]
    return result


def list_cases(player_id, server):
    with enter_session() as session:
        confirmed = select(AdminIncidentSubject.incident_id).where(
            AdminIncidentSubject.player_id == player_id, AdminIncidentSubject.state == "confirmed")
        cases = session.scalars(select(AdminIncident).where(
            AdminIncident.server_number == server,
            or_(AdminIncident.target_id == player_id, AdminIncident.id.in_(confirmed)),
        ).order_by(AdminIncident.updated_at.desc()).limit(200)).all()
        return [case_dict(session, case) for case in cases]


def create_case(player_id, name, server, actor, payload):
    title = text(payload.get("title"), 180, True)
    category = payload.get("category", "other")
    if category not in CATEGORIES:
        raise ValueError("Unknown category")
    description = text(payload.get("description", ""), 8000)
    with enter_session() as session:
        case = AdminIncident(server_number=server, source="manual", status="new", revision=1,
            target_id=player_id, target_name=text(name, 255), reason=description or title,
            case_details={"title": title, "category": category, "occurred_at": timestamp(payload.get("occurred_at"))})
        case.subjects.append(AdminIncidentSubject(kind="player", state="confirmed", is_primary=True,
            player_id=player_id, display_name=name, confirmed_by=actor, match_method="explicit_player_id"))
        case.events.append(AdminIncidentEvent(actor=actor, event_type="case_created", payload={"title": title}))
        session.add(case)
        session.flush()
        return case_dict(session, case)


def make_permanent(session, case, actor):
    if case.case_details is None:
        completed = {event.payload.get('idempotency_key') for event in case.events
                     if event.event_type in {'action', 'action_failed'}}
        if any(event.event_type == 'action_started' and event.idempotency_key not in completed for event in case.events):
            raise ValueError('Wait for the in-flight player action before adopting this report')
        from rcon.leadership_vote.storage import cancel_linked
        cancel_linked(session, case, actor)
        case.case_details = {'title': case.reason[:180], 'category': 'other', 'occurred_at': None}
    case.dedupe_key = None


def update_case(case_id, server, actor, payload):
    with enter_session() as session:
        case = load_case(session, case_id, server, lock=True)
        if type(payload.get("revision")) is not int or payload["revision"] != case.revision:
            raise RuntimeError("The case changed. Refresh before saving.")
        make_permanent(session, case, actor)
        operation = payload.get("operation")
        if operation == "note":
            event(case, actor, "case_note", {"text": text(payload.get("text"), 8000, True)})
        elif operation == "edit":
            category = payload.get("category", case.case_details["category"])
            if category not in CATEGORIES:
                raise ValueError("Unknown category")
            previous = {"details": case.case_details, "reason": case.reason}
            case.case_details = {**case.case_details, "title": text(payload.get("title"), 180, True),
                "category": category, "occurred_at": timestamp(payload.get("occurred_at"))}
            case.reason = text(payload.get("description", case.reason), 8000, True)
            event(case, actor, "case_edited", {"previous": previous, "details": case.case_details, "reason": case.reason})
        elif operation == "promote":
            event(case, actor, "case_promoted", {})
        elif operation == "action_reference":
            # Only link an action fetched from this player's stored history.
            from rcon.models import PlayersAction, PlayerID
            action = session.scalar(select(PlayersAction).join(PlayerID).where(
                PlayersAction.id == int(payload.get("action_id", 0)), PlayerID.player_id == case.target_id))
            if action is None:
                raise ValueError("Action does not belong to this player")
            receipt = {k: (v.isoformat() if isinstance(v, datetime) else v) for k, v in action.to_dict().items()}
            event(case, actor, "case_action_linked", {"action": receipt})
        else:
            raise ValueError("Unknown operation")
        session.flush()
        return case_dict(session, case)


def add_evidence(case_id, server, actor, payload, *, evidence_id=None, state="ready"):
    kind = payload.get("kind")
    details = {"title": text(payload.get("title"), 180, True),
        "description": text(payload.get("description", ""), 4000),
        "occurred_at": timestamp(payload.get("occurred_at"))}
    for key in ("start_seconds", "end_seconds"):
        value = payload.get(key)
        if value is not None:
            if type(value) not in (int, float) or not 0 <= value <= 86400:
                raise ValueError("Invalid video timestamp")
            details[key] = value
    if details.get("end_seconds", 86400) < details.get("start_seconds", 0):
        raise ValueError("End must follow start")
    if kind == "link":
        details["url"] = external_url(payload.get("url"))
    elif kind == "log":
        raise ValueError("Use the log snapshot endpoint")
    elif kind not in {"image", "video"}:
        raise ValueError("Unsupported evidence type")
    with enter_session() as session:
        case = load_case(session, case_id, server, lock=True)
        make_permanent(session, case, actor)
        evidence = PlayerEvidence(id=evidence_id or str(uuid.uuid4()), incident_id=case_id, kind=kind,
            state=state, details=details, created_by=actor)
        session.add(evidence)
        event(case, actor, "evidence_added", {"evidence_id": evidence.id, "kind": kind, "title": details["title"]})
        session.flush()
        return evidence.to_dict()


def get_evidence(evidence_id, server):
    with enter_session() as session:
        evidence = session.get(PlayerEvidence, evidence_id)
        if evidence is None:
            raise LookupError("Evidence not found")
        load_case(session, evidence.incident_id, server)
        return evidence.to_dict()


def change_evidence(evidence_id, server, actor, *, metadata=None, deletion_reason=None):
    with enter_session() as session:
        evidence = session.scalar(select(PlayerEvidence).where(PlayerEvidence.id == evidence_id).with_for_update())
        if evidence is None:
            raise LookupError("Evidence not found")
        case = load_case(session, evidence.incident_id, server, lock=True)
        if evidence.state == "deleted":
            raise ValueError("Evidence was removed")
        if deletion_reason is not None:
            evidence.state = "deleted"
            evidence.details = {**evidence.details, "deleted_reason": text(deletion_reason, 2000, True),
                "cleanup_pending": evidence.kind in {"image", "video"}}
            event(case, actor, "evidence_removed", {"evidence_id": evidence_id, "reason": deletion_reason})
        elif metadata is not None:
            if evidence.state == "ready":
                if all(evidence.details.get(k) == v for k, v in metadata.items()):
                    return evidence.to_dict()
                raise ValueError("An original cannot be replaced after verification")
            evidence.details = {**evidence.details, **metadata}
            evidence.state = "ready"
            event(case, actor, "evidence_verified", {"evidence_id": evidence_id, "metadata": metadata})
        session.flush()
        return evidence.to_dict()


def cleanup_complete(evidence_id):
    with enter_session() as session:
        record = session.get(PlayerEvidence, evidence_id, with_for_update=True)
        if record and record.state == 'deleted' and record.details.get('cleanup_pending'):
            record.details = {**record.details, 'cleanup_pending': False}
            case = session.get(AdminIncident, record.incident_id, with_for_update=True)
            event(case, 'Evidence cleanup', 'evidence_cleanup_complete', {'evidence_id': evidence_id})


def log_candidates(player_id, server):
    from rcon.models import PlayerID, LogLine
    with enter_session() as session:
        player = session.scalar(select(PlayerID).where(PlayerID.player_id == player_id))
        if player is None:
            return []
        rows = session.scalars(select(LogLine).where(LogLine.server == str(server),
            or_(LogLine.player1_player_id == player.id, LogLine.player2_player_id == player.id)
        ).order_by(LogLine.event_time.desc()).limit(100))
        return [r.to_dict() for r in rows]


def snapshot_logs(case_id, server, actor, ids):
    from rcon.models import PlayerID, LogLine
    if not isinstance(ids, list) or not 1 <= len(ids) <= 20 or any(type(i) is not int for i in ids):
        raise ValueError("Select between one and twenty log lines")
    with enter_session() as session:
        case = load_case(session, case_id, server, lock=True)
        player = session.scalar(select(PlayerID).where(PlayerID.player_id == case.target_id))
        if player is None:
            raise ValueError("Player record not found")
        rows = session.scalars(select(LogLine).where(LogLine.id.in_(ids), LogLine.server == str(server),
            or_(LogLine.player1_player_id == player.id, LogLine.player2_player_id == player.id))).all()
        if {r.id for r in rows} != set(ids):
            raise ValueError("A log line does not belong to this player/server")
        make_permanent(session, case, actor)
        snapshot = [{k: ((v.replace(tzinfo=timezone.utc) if v.tzinfo is None else v).isoformat() if isinstance(v, datetime) else v) for k, v in r.to_dict().items()} for r in rows]
        evidence = PlayerEvidence(incident_id=case_id, kind="log", state="ready", created_by=actor,
            details={"title": "Protokollauszug", "lines": snapshot})
        session.add(evidence)
        session.flush()
        event(case, actor, "evidence_added", {"evidence_id": evidence.id, "kind": "log", "source_log_ids": ids})
        session.flush()
        return evidence.to_dict()
