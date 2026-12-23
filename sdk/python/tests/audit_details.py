"""Audit event details carry no discriminator: the first member that decodes wins.

A record whose keys fit a member that misses a required field, or whose values
do not fit the member's types, here or in a nested model, decodes into the next
member that fits. One record never breaks the page. Records from before
7 October 2026 keep scopes as an object in bot_token_updated and as a list in
bot_token_created: AuditDetailsBot takes both.
Run by open_enums.py, or on its own:

    python3 sdk/python/tests/audit_details.py
"""

import pathlib
import sys
import types

if "httpx" not in sys.modules:
    stub = types.ModuleType("httpx")
    stub.__getattr__ = lambda name: type(name, (), {})
    sys.modules["httpx"] = stub
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent / "generated"))

from pachca.models import (  # noqa: E402
    AppAudienceRole,
    AppAudienceRolesRule,
    AppAudienceTagsRule,
    AppAudienceUsersRule,
    AuditDetailsAppAccessUpdated,
    AuditDetailsAppAudienceUpdated,
    AuditDetailsBot,
    AuditDetailsBotTokenUpdated,
    AuditDetailsChatId,
    AuditDetailsToken,
    AuditDetailsTokenScopesChange,
    GetAuditEventsResponse,
)
from pachca.utils import deserialize, serialize  # noqa: E402


def event(id_: str, key: str, details: dict) -> dict:
    return {
        "id": id_,
        "created_at": "2026-10-01T10:00:00.000Z",
        "event_key": key,
        "entity_id": "7",
        "entity_type": "Bot",
        "actor_id": "12",
        "actor_type": "User",
        "details": details,
        "ip_address": None,
        "user_agent": None,
    }


OLD_BOT_TOKEN_UPDATED = {
    "actor_id": 12,
    "bot_id": 7,
    "webhook_id": 31,
    "application_id": None,
    "access_token_id": 4827,
    "access_token_preview": "cH5k...x7Qp",
    "scopes": {"previous": ["messages:read"], "new": ["messages:read", "chats:read"]},
}
# bot_token_created before 7 October 2026: scopes is a list, no token_kind.
OLD_BOT_TOKEN_CREATED = {
    "actor_id": 12,
    "bot_id": 7,
    "webhook_id": 31,
    "application_id": None,
    "access_token_id": 4827,
    "access_token_preview": "cH5k...x7Qp",
    "scopes": ["messages:read", "chats:read"],
}
# scopes.new is not a list: the nested model does not fit, AuditDetailsBot gives way.
BROKEN_SCOPES = {"actor_id": 12, "bot_id": 7, "scopes": {"previous": [], "new": "chats:read"}}
BOT_TOKEN_UPDATED = {
    "token_kind": "bot",
    "token_name": None,
    "resource_owner_id": 7,
    "current_scopes": ["messages:read"],
    "bot_id": 7,
    "actor_id": None,
    "access_token_id": 4827,
    "access_token_preview": None,
    "webhook_id": 31,
}
# Fits AuditDetailsKms by keys, but reason is missing: AuditDetailsChatId takes it.
CHAT_AND_MESSAGE = {"chat_id": 5, "message_id": 1}
# A token record: scopes is a list.
ACCESS_TOKEN_CREATED = {
    "token_kind": "user",
    "token_name": "Отчёты",
    "resource_owner_id": 12,
    "scopes": ["messages:read"],
    "access_token_id": 4828,
    "access_token_preview": "dG9r...a2Vu",
    "actor_id": 12,
}
# A change of the bot token scopes: scopes is an object beside current_scopes.
BOT_TOKEN_SCOPES_UPDATED = {
    "token_kind": "bot",
    "token_name": None,
    "resource_owner_id": 7,
    "current_scopes": ["messages:read", "chats:read"],
    "scopes": {"previous": ["messages:read"], "new": ["messages:read", "chats:read"]},
    "bot_id": 7,
    "actor_id": 12,
    "access_token_id": 4827,
    "access_token_preview": None,
    "webhook_id": 31,
}
# The keys of an access change are a part of the keys of an audience change, and both
# hold changes, as the settings of a bot do. The rules inside are a union of their own.
APP_ACCESS_UPDATED = {
    "app_id": "k3x9q2m7a1bz",
    "app_name": "Заявки",
    "changes": {
        "everyone": {"previous": True, "new": False},
        "rules": {"previous": [], "new": [{"users": [12, 186]}, {"roles": ["admin"]}]},
    },
}
APP_AUDIENCE_UPDATED = {
    "app_id": "k3x9q2m7a1bz",
    "app_name": "Заявки",
    "audience": "approvers",
    "audience_name": "Согласующие",
    "removed": True,
    "changes": {"rules": {"previous": [{"tags": [86]}], "new": []}},
}


def main() -> None:
    page = deserialize(
        GetAuditEventsResponse,
        {
            "data": [
                event("1", "bot_token_updated", OLD_BOT_TOKEN_UPDATED),
                event("2", "bot_token_updated", BOT_TOKEN_UPDATED),
                event("3", "message_deleted", CHAT_AND_MESSAGE),
                event("4", "access_token_created", ACCESS_TOKEN_CREATED),
                event("5", "bot_token_updated", BOT_TOKEN_SCOPES_UPDATED),
                event("6", "bot_token_created", OLD_BOT_TOKEN_CREATED),
                event("7", "bot_token_updated", BROKEN_SCOPES),
                event("8", "embedded_app_access_updated", APP_ACCESS_UPDATED),
                event("9", "embedded_app_audience_updated", APP_AUDIENCE_UPDATED),
            ],
            "meta": {"paginate": {"next_page": "eyJpZCI6M30"}},
        },
    )
    assert len(page.data) == 9, f"the page keeps every record, got {len(page.data)}"
    old = page.data[0].details
    assert isinstance(old, AuditDetailsBot), f"an old bot_token_updated decodes into AuditDetailsBot, got {old}"
    assert isinstance(old.scopes, AuditDetailsTokenScopesChange), old.scopes
    assert old.scopes.previous == ["messages:read"] and old.scopes.new == ["messages:read", "chats:read"], old.scopes
    assert serialize(old)["scopes"] == OLD_BOT_TOKEN_UPDATED["scopes"], serialize(old)
    updated = page.data[1].details
    assert isinstance(updated, AuditDetailsBotTokenUpdated), updated
    assert updated.token_name is None and updated.actor_id is None, updated
    chat = page.data[2].details
    assert isinstance(chat, AuditDetailsChatId) and chat.chat_id == 5, chat
    token = page.data[3].details
    assert isinstance(token, AuditDetailsToken) and token.scopes == ["messages:read"], token
    scopes_updated = page.data[4].details
    assert isinstance(scopes_updated, AuditDetailsBotTokenUpdated), scopes_updated
    assert scopes_updated.current_scopes == ["messages:read", "chats:read"], scopes_updated
    created = page.data[5].details
    assert isinstance(created, AuditDetailsBot), f"an old bot_token_created decodes into AuditDetailsBot, got {created}"
    assert created.scopes == ["messages:read", "chats:read"], created.scopes
    broken = page.data[6].details
    assert not isinstance(broken, AuditDetailsBot), f"a nested value of another type sends the record on, got {broken}"
    access = page.data[7].details
    assert isinstance(access, AuditDetailsAppAccessUpdated), access
    assert access.changes.everyone.previous is True and access.changes.everyone.new is False, access
    assert access.changes.rules.previous == [], access
    assert access.changes.rules.new == [AppAudienceUsersRule([12, 186]), AppAudienceRolesRule([AppAudienceRole.ADMIN])], access
    audience = page.data[8].details
    assert isinstance(audience, AuditDetailsAppAudienceUpdated), audience
    assert audience.audience == "approvers" and audience.removed is True, audience
    assert audience.changes.rules.previous == [AppAudienceTagsRule([86])] and audience.changes.rules.new == [], audience
    print("audit details ok")


if __name__ == "__main__":
    main()
