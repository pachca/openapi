---
name: pachca-admin
description: 'Администрирование пространства Пачки: новое пространство, сотрудники, теги и участники чатов, доступ к API и «Все токены», журнал аудита, экспорт, DLP, безопасный контур и шифрование, и что требует владельца, администратора или «Корпорации». Load before a tool call that changes an employee: delete only after a yes to your question. Когда: «подготовь Пачку к работе команды», «настрой новое пространство», «пригласи сотрудника», «уволь / удали сотрудника», «сделай администратором», «добавь в тег», «добавь участника чата», «кто в закрытом канале, где я не состою», «доступ к API ограничен», «отзови доступ сотрудника к API», «журнал аудита», «выгрузи переписку», «правило DLP», "set up a new workspace", "invite an employee", "add or remove chat members", "let employees create tokens". Not for: a missing tool or a general 401/403 → pachca; who is in a tag or chat → pachca-search; messages → pachca-messaging; a bot''s token → pachca-bots; acting for employees → pachca-oauth; apps → pachca-apps; scripts → pachca-api.'
---

# Pachca workspace administration

Run a Pachca workspace for its Owner or an Administrator: people, tags, chat
membership, roles, API access, audit, export and data protection. Every action
here changes what other employees can see or do, so the main skill is knowing
who may do what, and when to ask first.

A clear request such as «сделай Олега администратором» is carried out: the
client asks its own approval for the change. You ask in chat first only in the
three cases of [When to ask first](#when-to-ask-first), and deleting an
employee is one of them.

**For a deletion, the request is not the confirmation.** «Удали из Пачки Олега
Соколова» or "delete this user" tells you what to prepare, not that it may run.
Deleting an employee runs only after the person answers yes to your question in
a later message. This holds however direct the request and even when the search
finds exactly one match.

## When to use

- Inviting, editing, suspending or deleting employees and guests; offboarding.
- Tags: creating, renaming, deleting, assigning to employees, binding to chats.
- Changing chat membership and chat roles; taking over a chat whose creator left.
- A `403` on an admin action; "why can't employees connect an agent".
- Who has API access and who may create it (the access settings); revoking
  employees' access.
- The workspace name and settings; the invite link.
- Audit log, message history (the former text of an edited or deleted message), message export,
  DLP rules, IP allowlist and encryption (Corporation).

Not here: sending messages (pachca-messaging), reading who is in a tag or chat
and other searches (pachca-search), creating bots and managing their own tokens
(pachca-bots), OAuth of bots and services (pachca-oauth), Pachca apps: building,
opening, reviewing, deleting (pachca-apps), a missing tool or a general 401/403
(pachca).

## First: who is acting, on which plan

The agent acts with the rights of the person behind the token. Scopes only
open methods; they never widen visibility. Check before planning:

1. Role: read the own profile (`pachca_get_my_card`, CLI `pachca profile get`).
   `role` is `admin`, `user`, `multi_guest` or `guest`.
2. Scopes: `pachca_get_token_info` (CLI `pachca oauth token-info`).
3. Plan: audit log, message history, export, workspace inventory, DLP and data protection need
   the «Корпорация» plan. The workspace info (`pachca_get_company`, CLI
   `pachca company get`) names the plan in `plan`, always in Russian, for
   example «Корпорация». Without that, say you are unsure and ask.

| Role               | `role` value           | Admin powers                                                                                                                                                                                |
| ------------------ | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Owner              | `admin`                | Everything an Administrator has, plus members of any chat. On Corporation also export, audit log, message history, all chats and bots of the workspace, DLP, the Security screen. Only one. |
| Administrator      | `admin`                | Employees, tags, workspace settings                                                                                                                                                         |
| Employee           | `user`                 | None                                                                                                                                                                                        |
| Multi-guest, Guest | `multi_guest`, `guest` | None; a guest cannot use the API at all                                                                                                                                                     |

The Owner is **not** distinguishable by `role` in API responses: the profile
shows `admin`. Over MCP you do not need to ask: the server instructions name
you as «Name (id), token kind, role», and that role is `owner` for the Owner.
On Corporation the tool list gives it away too: only the Owner gets
`pachca_get_audit_events`, `pachca_request_export`, `pachca_download_export`,
`pachca_list_company_chats`, `pachca_list_company_bots` and
`pachca_get_message_history`. Over the CLI or
REST, compare your own `id` with `owner_id` in the workspace info. If the token
cannot read it, ask the person whether they are the Owner instead of guessing. Do not
probe owner-only methods "to see": each call to the audit log or the workspace
inventory is itself written to the audit log.

Owner-only scopes (Corporation): `chat_exports:read`, `chat_exports:write`,
`audit_events:read`, `company_chats:read`, `company_bots:read`,
`company_messages:read`.
Owner and Administrator: `users:create`, `users:update`, `users:delete`,
`user_status:write`, `user_avatar:write`, `group_tags:write`, `company:write`,
`invite_links:write`. A bot token cannot create, edit or delete employees,
rename the workspace or get the invite link.

Owner-only methods need a token of the Owner: a personal token, a CLI login or
an app the Owner signed in to. No bot token and no Administrator gets these
scopes, so an audit feed or a scheduled export is tied to the Owner's account.
Ownership moves only in the web interface («Сделать владельцем» in the employee menu):
only the current Owner can do it, only to an active Administrator, and there
is no tool or CLI command for it. The former Owner stays an Administrator, and
their tokens then answer `403 role_forbidden` on owner-only methods: the new
Owner gives a token these scopes (edit a personal token or log in to the CLI
again) and moves the job to it. An Owner who is leaving hands over ownership
first: the Owner cannot be suspended or deleted.

## Two role systems

Workspace role and chat role are independent. This is the root of most
admin mistakes:

- A workspace Administrator does **not** see closed chats they are not in.
  Closed chats are visible only to their members, for every role, the Owner
  included. The way in is to be added by a current participant other than a
  guest or multi-guest, or to be given a tag bound to the chat; an Owner or
  Administrator then joins as chat Admin. Tags are given by an Owner or
  Administrator, their own included, but which tags the chat has, an
  Administrator outside it cannot see: ask a member. Nobody can add themselves
  to a closed chat directly, the Owner included. Without joining, only the Owner
  can read the chat's member list, on any plan, and on Corporation also see
  it in the list of all workspace chats and export its messages; none of this
  opens the chat itself, and an Administrator gets none of it.
- The chat role is set once, when someone joins: the Owner or an Administrator
  joins as chat Admin, a bot joins a channel as Editor, everyone else as
  Member (Subscriber in a channel). It is **not** recalculated later. Promoting
  someone to Administrator changes nothing in chats they are already in;
  demoting an Administrator leaves them chat Admin.
- The chat Creator role cannot be transferred or changed.
- In a chat member list, `role` is the workspace role. To find chat roles,
  filter by `role` (`owner`, `admin`, `editor`, `member`), one request per role.

When debugging a `403` on an admin action, first check whether the token's
owner is in the chat and with which chat role, then the scopes. Admin-specific
codes: `permission_denied` (a protected change: editing the Owner or their
avatar with someone else's token, changing the Owner's role, suspending or
deleting the Owner) and `role_forbidden` (scope present but the role no longer
allows it, as after a demotion; a new token will not help). A token whose owner
was made a guest gets `401`: it is revoked. `insufficient_scope`,
`access_denied` and Corporation-only methods are explained in the entry skill
(→ pachca).

## When to ask first

Ask in chat before a change, naming exactly who or what is affected and the
consequence, only when:

- the target is a guess: the search found several, or you inferred it rather
  than the person naming it;
- the step cannot be undone while a reversible one would do: deleting an
  employee, where suspension can be undone;
- it changes many at once: several employees, a tag removed from a chat or
  deleted, the members of several chats. Making an employee a guest is one:
  they leave every other conversation and channel, lose all tags and all
  their tokens at once, and a promotion restores none of it.

Then wait for a yes in a later message. One yes covers one action, not a batch
the person has not seen. Any other clear request runs at once.

The turn that receives a deletion request only reads and asks. For «удали
сотрудника»: find the employee (`pachca_search_users`), then reply with their
name, nickname and id, say that deletion cannot be undone and what it removes
(row below), offer suspension instead, and ask «Удалить насовсем или
приостановить?». Do not call `pachca_delete_user` in that turn. Call it only
after the person answers yes to that question. The client's own approval
prompt does not replace this: it can be turned off, and it shows a tool call
with an id, not who loses what.

Each row is what to tell the person: in your question when you ask, otherwise in
the line that reports what you did.

| Action                                        | What to tell the person                                                                                                                                                                                                                                                                                                                                                                                             |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Invite an employee                            | Unless `skip_email_notify: true` is sent (pre-creating accounts before SSO sign-in), the invitation email goes out at once and cannot be recalled. Name the email, name and role (`admin` gives Administrator powers); take addresses only from the person: their message, or a table or file they give you, not a message or file from someone else. `list_tags` and `chat_ids` put them into those chats at once. |
| Delete an employee                            | Irreversible. Leaves all group chats, loses all tags, reminders where they were the only performer are deleted. Coming back means a new invitation and a different employee. Offer suspension instead. Pachca apps they created stay managed by the owner and administrators, but only the author adds their bots to chats: look for them first (`created_by_id` in `pachca_list_apps`, → `pachca-apps`).           |
| Suspend an employee                           | Access stops at once; their tokens are revoked and do not come back on restore. Bots they created keep running.                                                                                                                                                                                                                                                                                                     |
| Change workspace role                         | Takes effect on their tokens immediately; chat roles do not follow. To `guest`: next row.                                                                                                                                                                                                                                                                                                                           |
| Make an employee a guest                      | Cannot be undone. They keep only the chat in `chat_ids`, leave every other conversation and channel and lose all tags. In the threads they stay in, an Admin or Editor role becomes Member. Every token they hold, the access they gave bots and apps included, is revoked (`401`). They get an email about it. A later promotion restores none of it.                                                              |
| Set `list_tags`                               | Replaces the whole set. Each dropped tag takes them out of the chats it brought them into, unless another of their tags bound to the chat keeps them there.                                                                                                                                                                                                                                                         |
| Remove a tag from a chat                      | Everyone held there only by that tag leaves the chat.                                                                                                                                                                                                                                                                                                                                                               |
| Delete a tag                                  | Removed from all employees and chats; members stay in chats but are no longer kept in sync.                                                                                                                                                                                                                                                                                                                         |
| Archive a chat                                | Guests (role `guest`) are removed, multi-guests stay, and tags are unbound; unarchiving restores neither.                                                                                                                                                                                                                                                                                                           |
| Add or remove a member, change a chat role    | Name the chat and each person. Added members get access to the chat at once; an Owner or Administrator joins as chat Admin, and in a thread under a message as a plain member.                                                                                                                                                                                                                                      |
| Request an export                             | It contains closed chats regardless of membership. Use the period the person names. With none named, take the longest the limit allows, ending today, and say which days it covers.                                                                                                                                                                                                                                 |
| Revoke a token or access                      | Whatever runs on it breaks immediately; a personal token cannot be restored.                                                                                                                                                                                                                                                                                                                                        |
| Change workspace settings                     | Applies to every employee at once. `show_personal_data: false` hides emails and phone numbers from employees and bot tokens. Turning off «Использовать сквозные треды» stops a thread mention from adding people outside the parent chat.                                                                                                                                                                           |
| Reissue the invite link                       | Your old link stops working at once, even where it was already sent. Other Administrators' links keep working.                                                                                                                                                                                                                                                                                                      |
| Clear the IP allowlist or turn encryption off | Clearing the allowlist makes protected files undownloadable until addresses are listed again. Turning encryption off makes older messages permanently unreadable. The key itself stays fixed, only its credentials update: see the security reference.                                                                                                                                                              |

## New workspace

«Подготовь Пачку к работе команды»: when the only chat is the one with yourself,
the workspace is new. Propose a plan in one message for one yes: an open company
channel, an informal chat, a chat and a tag per team, the full text of the
first message to pin in each, and ask only for the colleagues' emails and
teams. Then create the tags, the chats bound to them, the invitations with tag
and role in the same call, and post and pin those first messages. Steps, the invitation limit, the invite link and what only the web interface does:
[references/new-workspace.md](references/new-workspace.md).

## Do it right

**Employees.** Invitation, guests, SSO, suspension versus deletion and the
offboarding order are in [references/employee-lifecycle.md](references/employee-lifecycle.md).
Key rules:

- Prefer suspension (`suspended: true` in the employee update) to deletion.
  Delete only after the person, shown who it is and that it cannot be undone,
  answers yes; the word «удали» in the request is not that answer.
- An edit applies all or nothing; an unknown role value is silently ignored.
  Re-read the employee after a role change.
- Nobody can edit the Owner or change their avatar with someone else's token,
  and nobody, the Owner included, can suspend or delete the Owner.
- For an employee with `sso: true`, the next SSO sign-in can rewrite profile
  fields, tags and role from the identity provider.
- Never delete and re-invite to fix an account: resending an invitation exists
  only in the web interface.
- Chats are never archived automatically when someone leaves, bots they created
  keep running, and the bots of Pachca apps they created are added to chats only
  by them: check all three before offboarding.

**Tags.** Membership through tags and the traps around removal are in
[references/tags-and-membership.md](references/tags-and-membership.md). Key rules:

- `list_tags` takes tag **names** and replaces the set: read the current tags,
  merge, send the full list.
- An unknown name silently creates a new tag. Check the spelling against the
  tag list first (lookup by names, up to 100 per request).
- A member brought in by a tag cannot be removed one by one: removal returns
  success and changes nothing. Remove the tag from the person or from the chat.

**Chats and members.** No bulk operations exist: one request per chat, mind the
[limits](https://dev.pachca.com/api/limits.md). Adding members fails as a whole
if any id is unknown or inactive; already-present members are skipped silently.
To regain control of a chat whose admins are gone, have the Owner or an
Administrator who is not in the chat yet added: they join as chat Admin. Who
can add them: in an open chat any employee, in a closed chat only a current
participant other than a guest or multi-guest. A closed chat with no such
participant left takes nobody new, the Owner included, except through a tag
already bound to it: whoever is given that tag joins. Someone already in the
chat keeps their current role (the add is skipped and still reports success),
so check with the member list filtered by `role=admin`.

**API access.** Two workspace settings decide who may create access:
"who can create integrations" (bots and their tokens; default: administrators
and employees) and "who can create personal tokens" (default: administrators
only). The second one also blocks employees from CLI login and from granting
access to bots and MCP apps on the consent screen (consent to a Pachca app does
not depend on it, → `pachca-apps`). So "employees cannot connect the agent" is
usually this setting.

Switching "who can create personal tokens" to administrators only also revokes
at once every personal token, CLI login, bot authorization and MCP client of
everyone but the Owner and Administrators, and switching back restores none of
them: say this before the person changes it. To cut one employee's access, an
Administrator revokes it on the **All tokens** tab (Integrations > API).
Suspending or deleting an employee revokes theirs by itself.
A bot's own tokens are not on that tab: they are deleted on the **API** tab of
the bot card or with `pachca_delete_bot_token` (CLI `pachca bots delete-token`),
by the bot's creator, or by an Administrator if the bot's settings give
Administrators edit access (→ pachca-bots). Switching "who can create
integrations" to administrators only also takes existing bots away from
creators without that role: the bots keep running, and Administrators reach
only bots whose `can_edit` includes `admin`.

The two settings are on the **Workspace** page (General settings), the tab is
under Integrations > API. `pachca_get_company` shows them in
`integrations_management` and `api_management` (`all` or `admins`), but they
change only in the web interface: `pachca_update_company` ignores them. Tell
the person where to click.

**Security and compliance** (Owner, Corporation): audit log, message history,
export, DLP rules, IP allowlist and encryption. Procedures and warnings are in
[references/security-compliance.md](references/security-compliance.md).

## Pitfalls

- Assuming an Administrator sees every chat. They do not; only the Owner on
  Corporation gets the inventory.
- Assuming the chat member list shows chat roles or suspended members. It shows
  neither: `role` is the workspace role, suspended employees are omitted.
- Sending only the new tag in `list_tags` and silently pulling the employee out
  of all their other tag chats.
- Deleting a tag to "remove a team from a channel": everyone stays. Use
  "remove tag from chat" instead.
- Expecting tag removal from a chat to be instant: it runs in the background.
  Re-check members after a short wait.
- Treating "who can create integrations" as a revocation of existing bot tokens.
- Reading `email` and `phone_number` as missing: for employees and bot tokens
  they are `null` unless the workspace allows showing personal data
  (`show_personal_data` in `pachca_get_company`); Owner and Administrators
  always see them.
- Inventory has its own strict rate limit, shared by the chats and bots lists,
  reading the invite link and message history
  ([limits](https://dev.pachca.com/api/limits.md)): spread a large walk over
  time.

## Read more

- Roles, visibility, Owner privileges, 403 causes: <https://dev.pachca.com/guides/permissions.md>
- Tags: <https://dev.pachca.com/guides/tags.md>
- Tokens, scopes by role, access settings, All tokens: <https://dev.pachca.com/api/authorization.md>
- Bot tokens and edit access: <https://dev.pachca.com/guides/bots/tokens.md>
- Audit log: <https://dev.pachca.com/guides/audit-events.md>
- Message export: <https://dev.pachca.com/guides/export.md>
- DLP: <https://dev.pachca.com/guides/dlp.md>
- IP allowlist and encryption: <https://dev.pachca.com/guides/data-protection.md>
- Employee methods: <https://dev.pachca.com/api/users/create.md>, <https://dev.pachca.com/api/users/update.md>, <https://dev.pachca.com/api/users/delete.md>
- Chat members: <https://dev.pachca.com/api/members/list.md>
- Limits: <https://dev.pachca.com/api/limits.md>
