"""Versioned proposals. Only the server executor may authorize a game action."""

import hashlib
import json
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

Category = Literal[
    "communication", "teamkills", "cheating", "chat", "player_name", "other"
]


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


class KnowledgeEntry(StrictModel):
    id: str = Field(min_length=1, max_length=64)
    question: str = Field(min_length=1, max_length=300)
    answer: str = Field(min_length=1, max_length=1500)
    source: str = Field(min_length=1, max_length=2000)


class RuleProfile(StrictModel):
    id: str = Field(min_length=1, max_length=64)
    category: Category
    title: str = Field(min_length=1, max_length=200)
    source: str = Field(min_length=1, max_length=2000)
    instruction: str = Field(min_length=1, max_length=2000)
    # An explicit second observation after a confirmed warning remains mandatory.
    allowed_actions: list[Literal["message", "kick"]] = Field(max_length=2)
    evidence_mode: Literal["manual", "exact_chat", "exact_name"]
    match_text: str = Field(max_length=300)
    player_notice: str = Field(min_length=1, max_length=500)


class AssistanceProfile(StrictModel):
    version: int = Field(ge=1)
    public_knowledge: list[KnowledgeEntry] = Field(max_length=50)
    internal_rules: list[RuleProfile] = Field(max_length=30)

    def fingerprint(self):
        return hashlib.sha256(
            json.dumps(self.model_dump(), sort_keys=True, ensure_ascii=False).encode()
        ).hexdigest()


class AssistanceDecision(StrictModel):
    schema_version: Literal[1]
    intent: Literal["help", "report"]
    category: Category
    next_step: Literal[
        "answer", "ask", "delegate", "review", "propose_warning", "propose_kick"
    ]
    reply: str = Field(max_length=500)
    question_kind: Literal["target", "time", "details", "none"]
    summary: str = Field(max_length=1000)
    target_text: str = Field(max_length=255)
    rule_id: str = Field(max_length=64)
    evidence_refs: list[str] = Field(max_length=10)
    knowledge_refs: list[str] = Field(max_length=10)
    uncertainties: list[str] = Field(max_length=8)


class DialogueRecord(StrictModel):
    role: Literal["player", "assistant", "server"]
    text: str = Field(max_length=2000)
    at: float | None = None


class EvidenceRecord(StrictModel):
    id: str = Field(min_length=1, max_length=64)
    observed_at: float
    kind: Literal["chat", "player_name"]
    text: str = Field(max_length=500)


class AssistanceRequest(StrictModel):
    schema_version: Literal[1] = 1
    installation_id: str = Field(min_length=1, max_length=64)
    request_id: str = Field(min_length=1, max_length=64)
    incident_id: str = Field(min_length=1, max_length=36)
    server_number: int = Field(ge=1)
    messages: list[DialogueRecord] = Field(min_length=1, max_length=12)
    evidence: list[EvidenceRecord] = Field(max_length=30)
    profile: AssistanceProfile
    ai_provider: Literal["api_key", "codex"]
    ai_model: str = Field(min_length=1, max_length=100)
    api_key: str | None = Field(default=None, exclude=True)


class ProfileDraftRequest(StrictModel):
    installation_id: str = Field(min_length=1, max_length=64)
    request_id: str = Field(min_length=1, max_length=64)
    source: str = Field(min_length=1, max_length=30000)
    ai_provider: Literal["api_key", "codex"]
    ai_model: str = Field(min_length=1, max_length=100)
    api_key: str | None = Field(default=None, exclude=True)
