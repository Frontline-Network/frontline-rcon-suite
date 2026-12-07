"""Read-only forum discovery and permission checks; never create a channel."""

from fastapi import HTTPException
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select

from .case_dossier import validate_forum, _request
from .models import ForumCase


class ForumSetupRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    installation_id: str = Field(min_length=1, max_length=64)
    server_number: int = Field(ge=1)
    enabled: bool = False
    forum_id: str = Field(default="", pattern=r"^\d{0,32}$")
    tags: dict[str, str] = Field(default_factory=dict, max_length=20)
    moderator_role_ids: list[str] = Field(default_factory=list, max_length=100)


def forum_catalog(channels, guild_id):
    result = []
    for channel in channels:
        if channel.get("type") != 15:
            continue
        everyone = next(
            (
                o
                for o in channel.get("permission_overwrites", [])
                if str(o.get("id")) == guild_id
            ),
            {},
        )
        result.append(
            {
                "id": str(channel["id"]),
                "name": str(channel.get("name") or channel["id"]),
                "private": bool(int(everyone.get("deny", 0)) & (1 << 10))
                and not bool(int(everyone.get("allow", 0)) & (1 << 10)),
                "requires_tag": bool(int(channel.get("flags", 0)) & (1 << 4)),
                "available_tags": [
                    {"id": str(tag["id"]), "name": str(tag["name"])}
                    for tag in channel.get("available_tags", [])
                ],
            }
        )
    return sorted(result, key=lambda row: row["name"].casefold())


def bot_permissions(client, forum, guild_id):
    # Discord's role/member overwrite order; Administrator bypasses channel
    # overwrites. See discord/discord-api-docs topics/permissions.mdx.
    me = _request(client, "get", "/users/@me")
    member = _request(client, "get", f"/guilds/{guild_id}/members/{me['id']}")
    roles = _request(client, "get", f"/guilds/{guild_id}/roles")
    own_roles = {guild_id, *(str(role) for role in member.get("roles", []))}
    permissions = 0
    for role in roles:
        if str(role["id"]) in own_roles:
            permissions |= int(role.get("permissions") or 0)
    if permissions & (1 << 3):
        return (1 << 64) - 1
    overwrites = forum.get("permission_overwrites") or []
    everyone = next((o for o in overwrites if str(o.get("id")) == guild_id), {})
    permissions = (permissions & ~int(everyone.get("deny", 0))) | int(
        everyone.get("allow", 0)
    )
    deny = allow = 0
    for overwrite in overwrites:
        if int(overwrite.get("type", 0)) == 0 and str(
            overwrite.get("id")
        ) in own_roles - {guild_id}:
            deny |= int(overwrite.get("deny", 0))
            allow |= int(overwrite.get("allow", 0))
    permissions = (permissions & ~deny) | allow
    own = next(
        (
            o
            for o in overwrites
            if int(o.get("type", 0)) == 1 and str(o.get("id")) == str(me["id"])
        ),
        {},
    )
    return (permissions & ~int(own.get("deny", 0))) | int(own.get("allow", 0))


def check_forum(session, integration, job, client):
    projected = session.scalars(
        select(ForumCase).where(
            ForumCase.installation_id == integration.installation_id,
            ForumCase.server_number == job.server_number,
            ForumCase.state != "closed",
        )
    ).all()
    if job.enabled:
        if not job.forum_id:
            raise HTTPException(400, "Select a private forum")
        if any(
            row.layout == "forum" and row.forum_id != job.forum_id for row in projected
        ):
            raise HTTPException(
                409,
                "Open case files still use the current forum; finish them before changing the destination",
            )
        forum = validate_forum(
            client, job.forum_id, integration.guild_id, job.moderator_role_ids
        )
        available = {str(tag["id"]): tag for tag in forum.get("available_tags", [])}
        if not set(job.tags.values()) <= set(available):
            raise HTTPException(
                409, "Selected forum tags are unavailable; reload the forum list"
            )
        if (
            int(forum.get("flags", 0)) & (1 << 4)
            and job.tags.get("default") not in available
        ):
            raise HTTPException(
                409, "This forum requires a default tag; choose one from the list"
            )
        if not client.settings.dry_run:
            permissions = bot_permissions(client, forum, integration.guild_id)
            required = {
                "View Channel": 1 << 10,
                "Send Messages": 1 << 11,
                "Send Messages in Threads": 1 << 38,
                "Embed Links": 1 << 14,
                "Read Message History": 1 << 16,
            }
            if any(available[tag].get("moderated") for tag in job.tags.values()):
                required["Manage Threads for moderated tags"] = 1 << 34
            missing = [name for name, bit in required.items() if not permissions & bit]
            if missing:
                raise HTTPException(
                    409, "Bot needs these Discord permissions: " + ", ".join(missing)
                )
    return {
        "ready": True,
        "projected_incident_ids": [row.incident_id for row in projected],
    }
