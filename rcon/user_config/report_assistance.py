"""Separate opt-in row: older strict report-admin readers can still roll back."""

import logging
import os
from typing import ClassVar, Literal

from pydantic import ConfigDict, Field, model_validator, ValidationError

from rcon.report_assistance_contract import AssistanceProfile
from rcon.user_config.utils import BaseUserConfig


class ReportAssistanceUserConfig(BaseUserConfig):
    MISSING_CONFIG_LOG_LEVEL: ClassVar[int] = logging.DEBUG
    model_config = ConfigDict(extra="forbid", strict=True)
    enabled: bool = False
    mode: Literal["shadow", "active"] = "shadow"
    forum_enabled: bool = False
    forum_id: str = Field(default="", max_length=32, pattern=r"^\d*$")
    # State/category -> existing forum tag ID. Tags are never created implicitly.
    forum_tags: dict[str, str] = Field(default_factory=dict, max_length=20)
    profile: AssistanceProfile | None = None
    approved_digest: str = ""
    approved_by: str = ""
    approved_at: float | None = None
    max_questions: int = Field(default=2, ge=0, le=2)
    response_seconds: int = Field(default=120, ge=120, le=600)
    reminder_seconds: int = Field(default=60, ge=60, le=120)
    admin_update_seconds: int = Field(default=300, ge=300, le=1800)
    max_model_calls: int = Field(default=6, ge=1, le=6)
    new_actions_enabled: bool = False

    @classmethod
    def load_from_db(cls, default_on_validation_error=True):
        # Manual action hooks must observe activation immediately across
        # processes, without the ordinary two-second UI configuration cache.
        if not os.getenv("HLL_DB_URL"):
            return cls()
        from rcon.user_config.utils import get_user_config

        try:
            return cls.model_validate(get_user_config(cls.KEY()) or {})
        except ValidationError:
            if not default_on_validation_error:
                raise
            logging.getLogger(__name__).error(
                "Invalid report assistance configuration; disabled"
            )
            return cls()

    @model_validator(mode="after")
    def approved(self):
        if self.enabled and (
            not self.profile
            or not self.approved_by
            or self.approved_digest != self.profile.fingerprint()
        ):
            raise ValueError("Approve the current rule and knowledge profile first")
        if self.forum_enabled and not self.forum_id:
            raise ValueError("Select a private forum")
        if any(not str(value).isdigit() for value in self.forum_tags.values()):
            raise ValueError("Forum tag IDs must be numeric")
        return self
