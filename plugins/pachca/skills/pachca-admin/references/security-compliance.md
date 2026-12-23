# Security and compliance

Audit log, message export, DLP rules, IP allowlist and encryption. All of it
needs the **Corporation** plan and the **Owner**. Through the API an
Administrator gets `403` for the audit log and export; in the web interface an
Administrator does not see the DLP and Security tabs, so DLP rules are pasted
by the Owner.

## Audit log

Tool `pachca_get_audit_events`, CLI `pachca security list`, scope
`audit_events:read`.

What to know before answering from it:

- Events are recorded only while the workspace is on Corporation; nothing is
  backfilled after switching. No retention period is documented, so do not
  promise one: for long-term records the security team exports the log
  regularly.
- Use `actor_type` to interpret `actor_id`. `User` identifies an employee or bot.
  `Company` identifies the workspace. The actor of `oauth_token_revoked` is the app.
- `event_key` takes one type per request, so several types mean several requests.
- For regular export to a SIEM, keep `meta.paginate.prev_page` between runs: a
  request with it returns only events newer than the last run.
- Top-level `actor_id` and `entity_id` are strings. Bring them and the ids
  inside `details` to one type before comparing.
- `ip_address` and `user_agent` come from the request the action happened in. For video call events
  they usually belong to the video server, not to a participant. When a call moderator ends a call
  for everyone, the `video_call_finished` actor is that moderator and both fields come from their
  app; a call that ends on its own has the employee who started it as the actor.

Map the question to event keys before querying. A `*` stands for every key with
that prefix, as listed in the tool's `event_key` values and in the full event
list linked below. The filter matches one exact key and takes no wildcards
(over REST `tag_*` returns an empty list without an error), so expand the
prefix and send one request per key:

| Question                                                                 | Event keys                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Suspicious logins                                                        | `user_login`, `user_2fa_fail`, `user_2fa_disabled`, `login_grant_denied` (`details.reason`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Who changed someone's role                                               | `user_role_changed` (`details` has old role, new role, initiator)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Chat access settings changed                                             | `chat_permission_changed` (`details.public_access`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Who deleted or edited messages                                           | `message_deleted`, `message_updated` (`details.chat_id`, `details.source`, see below); the former text: [message history](#message-history)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Chat membership changes                                                  | `user_chat_join` (`inviter_id`), `user_chat_leave` (`initiator_id`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Tag changes                                                              | `tag_*`, `user_added_to_tag`, `user_removed_from_tag`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Who issued, changed or revoked API access; what happened to a Pachca app | `access_token_*`, `bot_token_*`, `bot_oauth_client_*`, `bot_scopes_updated`, `oauth_authorization_*`, `oauth_device_authorization_*`, `oauth_token_revoked`. Who opens an app and who is in its audiences: `embedded_app_access_updated`, `embedded_app_audience_updated` (`details.app_id`, the rules before and after in `details.changes`); a tag, a chat or a role in a rule changes access without them. The rest shows by the events of its bot (`bot_id` in `pachca_list_apps`), plus `bot_deleted`. Uploads with the same rights, the name and secrets are not recorded: <https://dev.pachca.com/guides/apps/admin.md> |
| Key migration                                                            | `kms_key_migration_started`, `kms_key_migration_completed`. Filter by `entity_type=EncryptionKeyMigration` and the migration ID in `entity_id`. A start by the owner has `actor_type=User` and the owner’s ID. System starts and all completions have `actor_type=Company` and the workspace ID. Both events have empty `details`.                                                                                                                                                                                                                                                                                             |
| DLP hits                                                                 | `dlp_violation_detected`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |

Traps when reading records:

- In `user_role_changed`, `user_chat_join`, `user_chat_leave`,
  `user_added_to_tag` and `user_removed_from_tag` the actor is the employee
  whose role changed or who was added or removed. Whoever did it is in
  `details`: `inviter_id` for a join, `initiator_id` for the rest. A query with
  an Administrator's `actor_id` does not return these events: to see what they
  did, request each of these event keys and keep the records whose `details`
  id matches. Role and tag changes made by editing a profile also appear under
  the Administrator's own `actor_id` as `user_updated`, with `company_role` or
  `group_tags` in `changed_attrs` but without the values.
- To find who removed someone from a chat, query `user_chat_leave` with the
  chat as `entity_id` and read `initiator_id`. It is written when a
  member is removed or made a guest, for each guest that archiving removes,
  and when a member leaves on their own: then
  `initiator_id` is the actor. Deleting the employee writes none.
  A departure by tag shows only as `user_removed_from_tag` or
  `tag_removed_from_chat`.
- A tag created from a new name in `list_tags` writes `tag_created` too.
- A QR sign-in to the mobile app asks for no 2FA, so it never produces
  `user_2fa_*`. Wrong digits there give `login_grant_denied` with
  `reason: verification_failed`.
- `oauth_device_authorization_*` with `token_kind: outlook` and no
  `application_id` is a sign-in to the Outlook add-in, not access to the API:
  report it as that sign-in.
- When an Administrator revokes someone's access on the All tokens tab, the
  actor is the Administrator; the access owner is `resource_owner_id` (tokens)
  or `user_id` (bot authorizations).
- `kms_encrypt`: the actor is the author of the message or file.
  `kms_decrypt`: the actor is the employee who downloaded the file, and the
  author is `details.author_id`. Viewing an encrypted message is not logged.
- Making an employee a guest revokes all their tokens at once: one
  `access_token_destroy` per token with `reason: guest_downgrade` in
  `details`, and the actor is whoever changed the role. Access they gave bots
  and apps comes this way too, not as `oauth_authorization_revoked`. Report
  such records as the demotion, not as a manual revocation.
- Token events up to 7 October 2026 carry fewer `details`: personal tokens
  only `scopes`, bot tokens only `bot_id` and `actor_id`, with no
  `resource_owner_id` or `token_kind`.
- `message_updated` and `message_deleted` carry `details`: `chat_id` (for a
  message in a thread, the chat of the thread's parent message, or the thread
  itself when it has none), `thread_chat_id` for a message in a thread, and
  `source`: `employee`, `bot`, `dlp` (a DLP rule replaced the text, the actor
  is the sender) or `system` (Pachca itself, for example when it attaches an
  image fetched by its link). A deletion has only `employee` or `bot`.
  Records up to 7 November 2026 inclusive may have empty `details`.
  `details.message_version_id` leads to the text in the
  [message history](#message-history).
- Code exchange and token refresh leave no records; the consent does.
- The audit log skips ordinary edits to the IP allowlist, encryption settings and DLP rules, and tag renames.

Full event list and `details` fields: [audit log guide](https://dev.pachca.com/guides/audit-events.md).

## Message history

Tool `pachca_get_message_history`, CLI `pachca messages get-history`, scope
`company_messages:read`, Owner on Corporation.

It returns the saved states of one message from any chat of the workspace,
deleted messages included: the text and files before each edit of the text or
files and at the moment of deletion, who made each change (`editor_id`,
`source`) and when.

- From the log to the text: take `entity_id` of a `message_updated` or
  `message_deleted` record, get that message's history and find the state
  whose `version_id` equals the record's `details.message_version_id`. That
  state holds the text and files before the edit or at the deletion; what came
  after the edit is the next state.
- The text of direct chats and their threads comes only when the workspace
  exports direct chats (`export_personal_chats` in the workspace info).
  Otherwise `text` and `content` are `null` and `text_unavailable_reason` is
  `personal_chat_rule`, while files, authors and times still come.
- Text replaced by DLP is not restored: the state carries `***` and
  `dlp_masked: true`.
- The response holds at most the last 50 changes and the current state:
  `meta.truncated: true` means older changes exist but are left out, and
  `meta.history_is_partial` means the early states are not fully known. Say so
  in the answer instead of presenting the history as complete.
- Each successful call is written to the audit log as `company_messages_accessed` and
  counts toward the strict workspace inventory rate limit
  ([limits](https://dev.pachca.com/api/limits.md)): agree on the period first
  and spread a long walk over time.
- A message of another workspace answers `404`, like a missing one.

## Message export

Tools `pachca_request_export` and `pachca_download_export`, CLI
`pachca chats request-export` and `pachca chats download-export`. Scopes
`chat_exports:write` and `chat_exports:read`.

The archive holds the open, closed and archived chats that have messages in
the period, regardless of the Owner's membership. Chats with no messages in
the period are in neither the archive nor `chats.json`. A thread comes with its
parent chat when its root message falls in the period, with all its replies.
To get a thread, pass its parent chat in `chat_ids`: a thread id there adds
nothing. Unattached threads are not exported. Direct chats come with author
and time only (`content` is `-`) and without their threads. With
`export_personal_chats: true` in `pachca_get_company` (the Owner sees it), they
come with text and threads: Pachca support turns this on at the Owner's
request. Attachments and forwarded messages are not included. Deleted messages
come with `deleted_at` and no text. Treat the archive as sensitive data, and
say so when you request it.

1. Period: up to 45 days; with `chat_ids` (up to 50 chats) up to 366 days,
   and `end_at` not earlier than `start_at`. A longer or reversed period gives
   `422` `invalid_date_range`, and more than 50 `chat_ids` gives `422`
   `too_long`. Dates go as `YYYY-MM-DD` (a time after the date is dropped):
   another format gets `422` `invalid`. For a longer history, request
   consecutive periods.
2. A workspace builds one export at a time, one ordered in the app included, with a
   pause between requests too ([export guide](https://dev.pachca.com/guides/export.md)).
   An early request returns `422` `rate_limit`, so for consecutive periods wait
   until each archive is ready before ordering the next.
3. It runs in the background. With raw HTTP send
   `Prefer: return=representation` to get `202` with the id in `data.id`;
   without it the answer is an empty `204`. SDK, CLI and n8n send the header
   themselves.
4. `webhook_url` (REST, SDK, CLI `--webhook-url`; the MCP tool does not take
   it, so download by the id instead) is optional and must be a public address
   over `http` or `https`. A malformed URL, one without a host, another
   scheme or a private IP address is refused at once with `422`
   `invalid_webhook_url`. A host name that does not resolve or leads to a
   private address (such as `localhost`) gets the same error, but only after
   the request has started the pause from step 2: fix the address and wait
   before retrying, or the retry gets `rate_limit`. If at delivery the address no longer resolves to a public one,
   the export still succeeds and only the webhook never comes. The requester
   always gets an email and a Pachca notification, with or without a webhook.
5. Download: `404` `export_file_not_found` means still building, retry later.
   The ready link is short-lived, so use it at once. The archive is kept
   7 days, and only the employee who requested it can download it.
6. Layout: a folder per chat (`Name_ID`) with a JSON file per day, plus
   `chats.json` with members and their chat roles (skipped with
   `skip_chats_file: true`). Access type and archive status are not in it.

## DLP rules

Rules live in the web interface (Workspace > DLP, shown to the Owner only) as
JSON text in a single field. There is no tool or CLI command: draft the JSON,
test it, and hand it to the Owner to paste.

A rule has a name, a priority and a JSON body with `conditions` (required),
`action` (required) and `scope` (optional).

- **Name**: unique in the workspace, ignoring case, spaces and punctuation.
  The name a rule was created with stays taken after a rename, until the rule
  is deleted.
- **Priority**: an integer from 1, higher runs first. Two rules may share a
  value; on a tie the rule created earlier runs first. The first matching rule
  stops processing.
- **Conditions**: `all` (every item matches), `any` (at least one), or both
  (the two lists are ANDed). An item can be a nested group: an object with
  exactly one key, `all` or `any`, holding its own list, and groups nest.
  Every other item has `type`: `regex` with `pattern`, or `keyword` with
  `value`, plus optional `min_hits` (default 1) and `max_hits`, each at least 1.
  A rule is saved only if it fits this structure exactly: an unknown key, a
  field of the other condition type (`value` on `regex`), an empty list, or a
  value of the wrong type or outside the lists is rejected on save, and so is
  an empty rule (`null`, `{}` or `[]`) on edit.
- **Regex**: write it in the syntax the DLP guide names (Ruby regular
  expressions). A pattern that engine cannot parse is rejected on save, such
  as `(?P<name>…)` (write `(?<name>…)`), the flags `(?s)` and `(?U)`, or
  `\x{…}`. The guide does not promise lookahead, lookbehind or
  backreferences, so prefer patterns without them. Matching rules: `^` and
  `$` match at every line, `.` matches a newline, `\b` works next to Cyrillic
  letters, `\w`, `\d` and `\s` are ASCII only (use `\p{L}` or `\p{Cyrillic}`
  for Russian letters), and matching is case-sensitive unless the pattern
  starts with `(?i)`.
  Pattern up to 2000 characters. A check that runs over 200 ms counts as no
  match and gives no error.
- **Keyword** matches a whole word, case-insensitively, plus one common form
  with an «н» suffix: «секрет» matches «секретный» but not «секреты». Use a
  regex for other word forms.
- **Action**: `AUDIT_LOG` (message passes, event logged), `BLOCK` (text
  replaced, no `dlp_violation_detected`: the audit log gets only a
  `message_updated` by the author with the author's IP and user agent and
  `details.source: "dlp"`, which records up to 7 November 2026 inclusive may
  lack, but not the rule, so prefer `BLOCK_AND_AUDIT_LOG` when you need to see
  which rule fired), `BLOCK_AND_AUDIT_LOG` (both). The replacement is
  `action.message`, or a default text if unset. Rules check only the message
  text, on send and on every edit: messages from employees and guests are
  checked, including those sent through the API with an employee's token.
  Attachments, system messages and messages from bots are not. `BLOCK`
  replaces the text after the message is sent, so participants may already
  have seen the original.
- **Scope** (AND-combined): `to_external` (`true` only chats with guests or
  multi-guests, `false` only chats without them), `channel_type` (`personal`,
  `discussion`, `channel`, `thread`), `user_role` (author's chat role:
  `owner`, `admin`, `editor`, `member`, `subscriber`, `not_member`).
  `channel_type` and `user_role` take one string or a non-empty list without
  repeats, and a list matches any of its values.

Drafting procedure:

1. Ask what must be caught, where (scope) and what should happen.
2. Write the pattern and test it on positive and negative samples under the
   matching rules above (a tester for another engine, such as RE2 or
   JavaScript, gives different hits for `^`, `$`, `.` and `\b`), including
   multi-line text and the word forms a keyword will miss.
3. Ask for the existing rules' priorities. A higher-priority `BLOCK` rule hides
   a lower `AUDIT_LOG` rule on the same message, which then leaves no record.
4. Write `action.message` neutrally: it is shown in the chat to every
   participant, not only to the author.
5. After it is live, check hits in the audit log with
   `event_key=dlp_violation_detected`. A saved or changed rule checks messages
   sent or edited from then on, not older ones. A disabled rule checks none.

## IP allowlist and encryption

Both are on Workspace > Security in the web interface, visible to the Owner
only (an Administrator does not see the screen). There is no tool or CLI
command for them. Warn before any change.

**IP allowlist (secure perimeter).** IPv4, IPv6 or CIDR, added one at a time;
active while the list is not empty.

- A file uploaded from a listed address can be downloaded only from listed
  addresses, forever. A copy forwarded while the list is not empty inherits
  this; a copy forwarded after the list was cleared is an ordinary file.
- Clearing the list stops downloads of every such file. A file keeps only the
  protected mark, not the address it was sent from: once any address is added
  back, all of these files download again from the listed addresses.
- The check uses the address of the request, so an integration server's
  outgoing IP must be on the list. Refusal: `403`
  `confidential_download_denied` (also returned for a file with a virus).
- The "allow viewing" toggle does not apply to the API: the file is either
  returned whole or refused.

**Encryption on your own key** (Yandex KMS, Cloud.ru, Vault).

- Encrypts the text of new messages and, of attachments, only office documents up to 2 MB: `doc`, `docx`, `xls`, `xlsx`, `pptx`, `rtf`, `pages`, `numbers`, `odt` and the OpenDocument templates `ott`, `ots`, `otp`, `otg`, `oth`. Images, PDF, video, audio and voice messages, archives, other files (`ppt`, `ods` and `odp` included), larger documents, document previews (even of an encrypted document), link-preview images and avatars stay unencrypted. Name this scope when the owner asks whether files are protected.
- Turning encryption off makes **older messages unreadable**. Pachca cannot
  recover them without the key.
- **Сохранить изменения** updates the credentials for the current key. The
  key itself stays fixed: a new provider, key ID, Vault address, or Cloud.ru
  Advanced `project_id` and `region` is refused on save, also after turning
  encryption off and on again.
- `400` `decryption_failed` usually means the key store is unreachable or the
  key was revoked. Key use is logged as `kms_encrypt` and `kms_decrypt`.

An encrypted file, or one sent from the secure perimeter, has a `url` to the
Pachca file download method: it needs the `Authorization` header and `files:read`.
Other files, also in these workspaces, keep a direct storage link valid up to 7 days.

## Read more

- <https://dev.pachca.com/guides/audit-events.md>
- <https://dev.pachca.com/guides/export.md>
- <https://dev.pachca.com/guides/dlp.md>
- <https://dev.pachca.com/guides/data-protection.md>
- <https://dev.pachca.com/api/security/list.md>
