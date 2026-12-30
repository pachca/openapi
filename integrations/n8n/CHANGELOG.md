<!-- markdownlint-disable MD024 -->

# Changelog

## 2.2.20 (2026-12-30)

### Added

- Filter chats and threads by unread messages with the Unread option.
- Filter audit events by app calls, device access changes and encryption key migrations.

## 2.2.19 (2026-12-22)

### Added

- Create a video call link independently of a chat with the new Chat operation.
- Set an app widget in the Widget field when creating or updating a message.

## 2.2.18 (2026-12-15)

### Changes

- The status operations set away mode without an emoji and a text, and the `user_chat_leave` audit event also covers members who left the chat on their own

## 2.2.17 (2026-12-10)

### Changes

- Operations and fields are the same as in 2.2.16: app functions stay out of the node, as the app methods do

## 2.2.16 (2026-12-07)

### Changes

- Bot and user field hints are clarified, operations and fields are the same as in 2.2.15

## 2.2.15 (2026-12-01)

### Changes

- Bot field hints are clarified, operations and fields are the same as in 2.2.14

## 2.2.14 (2026-11-30)

### Changes

- Operations and fields are the same as in 2.2.13

## 2.2.13 (2026-11-30)

### Changes

- Operations and fields are the same as in 2.2.12. This version passes n8n's community package scan, which checks the node's source at the release commit on GitHub

## 2.2.12 (2026-11-30)

### Changes

- Operations and fields are the same as in 2.2.11

## 2.2.11 (2026-11-25)

### Features

- Message > Get History: the history of a message for the workspace owner, as one item with the message, its states and whether the history is complete
- Security: the Company Messages Accessed event filter

## 2.2.10 (2026-11-22)

### Features

- Profile > Update: changes your own profile (name, nickname, phone, department, title, time zone and custom properties)

## 2.2.9 (2026-11-18)

### Features

- Message > Get Many Pinned Messages: the pinned messages of a chat, from the most recently pinned to the earliest
- Chat > Mark Read: marks a chat as read for the token owner
- Message > Get Many: `After Message ID` returns the messages after a known one, oldest first

## 2.2.8 (2026-11-14)

### Bug Fixes

- By URL mode of chat and user fields: the node sends the ID from the pasted link
- By URL mode of user fields (`ID` and `User ID` in User operations, `User ID` in Chat Member): takes a `https://app.pachca.com/chats?user_id=12345` link from Copy link in the user's profile menu, also with other query parameters in the address

## 2.2.7 (2026-11-12)

### Bug Fixes

- Draft > Create and Draft > Update: file fields left at their defaults are not sent, so a draft with a file is created and updated

### Improvements

- The node passes n8n's community package scanner: labels, descriptions and option order follow the n8n rules, and in version 1 the operations `Get all chats`, `Get all users`, `Get all group tags` and `Get messages from a chat` are now `Get Many`. Internal parameter names and option values are unchanged, so saved nodes keep their settings.
- Optional lists show their empty choice: `All` for Chat > Activity and Reminder > Status, `Original File` for File > Target, `Not Set` elsewhere
- Form > Create: the block type field is `Block Type` and the allowed file types field is `File Types`, as in version 1
- Custom Property > Get: `Entity Type` defaults to `User`
- Errors: a failed upload to file storage and a failed Pachca Trigger request come as `NodeApiError` with the HTTP code, as API errors already did, and any other error as `NodeOperationError` with its item

### Changes

- Pachca Trigger is no longer offered to AI Agent as a tool: a trigger starts a workflow and cannot be called by an agent. Remove a `Pachca Trigger Tool` node from a workflow where it is attached to AI Agent.

## 2.2.6 (2026-11-12)

### Features

- Workspace resource: `Get`, `Update`, `Get Invite Link` and `Reissue Invite Link` read and change the workspace name and settings, and get or reissue the invite link

## 2.2.5 (2026-11-09)

### Features

- Message responses gain the `source` and `application` fields: what an employee sent the message through, and which program

### Improvements

- Field descriptions follow the API: the bot's outgoing webhook address and incoming webhook template, the order of the chat and message lists, and the chat kept when an employee is made a guest

## 2.2.4 (2026-11-04)

### Features

- Profile and User: in `Update Status`, the `Clear Expires At` and `Clear Away Message` toggles send `null`, which removes the status expiry and the away message
- Message responses gain the `voice_content.transcript_status` field, the transcription status of a voice message

### Improvements

- Reaction: in `Delete`, `Code` is optional, so a reaction is removed by `Code` or by `Name`
- Reminder: in `Create`, `Kind` is optional and defaults to `Call`
- Field descriptions follow the API: `Nickname` of employees and bots, `Query` of search and of the employee and bot lists, the reaction `Code`, `File Type`, `Duration Ms` and `Waveform` of message files, `Display Name` and `Display Avatar URL`, mentions in draft text and the `Name` of draft files, `Name` of Chat > `Update`, `Email` and `Suspended` of User > `Update`, the status `Away Message`, `Commands`, `Empty`, `Events` and `Ignore Self Messages` of Bot, the custom property value, `Done At` of a reminder and `Actor ID` of Security

## 2.2.3 (2026-10-31)

### Features

- Bot: in `Update`, `Kind` gains the `None` option, which deletes the bot's incoming webhook
- Draft: in `Update`, `Clear Parent Message ID` sends `parent_message_id: null`, which removes the reply
- Bot: in `Update`, the text `null` in `OAuth Client` disables authorization on behalf of an employee

### Improvements

- File: `Create` has its upload fields — `File Source`, `File URL`, `Input Binary Field` and `Additional Fields` with `File Name` and `Content Type` — so a file uploads from a URL or from any binary field
- Bot: in `Update`, `Webhook URL` is optional. An empty field keeps the current outgoing webhook address, so an update can rename a bot or delete its incoming webhook without setting an outgoing one.
- Simplify: Bot > `Get Many Tokens` keeps `id`, `name`, `scopes`, `created_at` and `last_used_at`, Bot > `Get Many Events` keeps `id`, `event_type`, `payload` and `created_at`, and Group Tag > `Get Many Users` keeps the user fields
- Trigger: the video call events are named `Video Call Started`, `Video Call Finished` and `Video Call Recording Ready`, and the event values stay the same
- Trigger: the `Automatic` and `Manual` notices remind you to tick the events on the bot's Outgoing webhook tab and to choose Any messages or list commands for `New Message`
- Trigger: `Automatic` mode tells the token type by `GET /profile`, and a token without the `profile:read` scope and with an empty `Bot ID` gets an error that names the scope and how to add it to a bot token
- Trigger: with an empty `Bot ID` any other failure of `GET /profile` comes back as the original error, and a `403` from `PUT /bots/{id}` after `profile:read` was refused suggests adding the scope to the bot token and clearing `Bot ID`
- Trigger: the `Automatic` option and its notice list the scopes a bot token needs — `profile:read` and `bot_self:webhook:write`
- Credentials: the `Webhook Signing Secret` description says where to copy the Signing secret
- Form: `Open` returns the API answer `{ "success": true }`
- Field descriptions follow the API: the bot command rule, the mention rule of message text, `Kind`, `duration_ms` and `file_type` of message and draft files, `OAuth Client` and `Promo` of Bot > `Create` and `Update`, `List Tags` of User > `Update`, the reminder fields, adding thread members and `Skip Invite Mentions`
- A field that takes `null` has a way to send it: the `None` option of an option field, the text `null` in a JSON field, and a `Clear` toggle next to a number field of an update
- Reminder: the `/tasks` resource is named `Reminder`, as in Pachca, and its actions read `Create a reminder` and so on. The resource value `task` stays the same, so saved workflows keep working.
- Custom Property: the `Task` entity type is shown as `Reminder`, and its value stays `Task`
- README: the trigger events, Simplify fields, Button Layout and forms match the node, the resource list names `Reminder`, and the Clearing a Value section shows how to send `null`

## 2.2.2 (2026-10-28)

### Features

- Important Message: new resource with `Get Many`, `Create` and `Delete` operations for the employee's «Важное» (Important) section
- Bot: the new `Get Stream` operation returns a link to the bot's live event stream
- User: in `Update`, the `Guest` role together with the new `Chat IDs` field makes an employee a guest
- Chat: `Create` returns `not_found_group_tag_ids` — the IDs from `Group Tag IDs` that are not tags of the workspace
- Message responses gain the `important` field — the message is in the token owner's «Важное» section

### Improvements

- Retries: of the server errors only `500`, `502`, `503` and `504` are retried, on GET, PUT and DELETE, and a `504` with the code `timeout` (the search did not finish in time) comes back as an error at once
- README lists all 19 resources of the node with their operations

## 2.2.1 (2026-10-21)

### Features

- Security: the event filter gains the QR code sign-in events — `Login Grant Created`, `Login Grant Approved` and `Login Grant Denied`

## 2.2.0 (2026-10-20)

### Features

- Chat: `Request Export` returns the export number in `id` right away — `Download Export` fetches the archive with it once it is assembled
- Chat: `Create` returns `not_found_member_ids` — the IDs from `Member IDs` that could not be added to the chat
- Bot: new `Update Avatar` and `Delete Avatar` operations — the bot's avatar
- Bot: `Get` returns the incoming webhook address, the signing secret and the body of the last request in `Webhook` when the token has the `bots:write` scope and you can manage the bot's tokens

### Improvements

- Form: in `Create`, the `Close Text` and `Submit Text` fields are empty by default — the buttons then get the labels Pachca sets: "Отменить" and "Отправить"
- Message: `Content` in `Create` is optional — a message can carry files alone
- Profile and User: in `Update Status`, `Emoji` and `Title` are needed only when there is no status yet — `Expires At` alone extends the status
- File: `Create` sends `acl` and `bucket` in the upload form only when they came — some workspaces get `bucket` instead of `acl`

## 2.1.4 (2026-10-13)

### Features

- Bot: new `Get Many Tokens`, `Create Token`, `Update Token`, `Reissue Token` and `Delete Token` operations — a bot can have several tokens, each with its own name and scopes. The new `Get Scopes` operation returns the catalog of scopes that can be granted to a bot
- Bot: new `Rotate Client Secret` operation — a new `client_secret` for authorization on behalf of an employee
- Bot: `Create` and `Update` gain the `OAuth Client` and `Promo` fields for authorization on behalf of an employee and the bot's catalog page, as well as `Kind` and `Unfurl Domains`. `Create` gains `Empty` for a bot without a token, `Update` gains `Single Chat`
- Chat: new `Mark Unread` operation — marks a chat as unread for the token owner
- Chat: new `Update Avatar` and `Delete Avatar` operations — the avatar of a conversation or a channel. Chat responses gain the `avatar_url` field
- Security: the event filter gains eight events — a bot token issued, changed, reissued and deleted, the client secret issued and rotated, authorization turned off, and a token revoked by the app itself
- Trigger: the link shared event carries `entity_type`, `entity_id` and `thread`, like the new message event

### Improvements

- README: where to get a bot token and a personal token now points to the Integrations section — Bots for the bot, API for the personal token
- Bot: the `Anyone` value of `Who Can Add` is described as a public bot that guests and multi-guests cannot add
- Message and Task: the hints for `Content` and the `Chat IDs` filter describe what changes for a multi-guest
- Message, Draft and Task: the `Content` hint states the text length limit — 40,000 bytes
- Message: the `Parent Message ID` hint describes a quoted reply in any chat, including a thread: the reply is sent to the same chat or thread where the original message is
- Bot: the `Ignore Self Messages` hint says the setting also skips the bot's own reactions
- Credentials: the `Webhook Allowed IPs` hint lists all three addresses Pachca sends webhooks from

## 2.1.3 (2026-09-16)

### Features

- Draft: new resource with `Create`, `Get`, `Get Many`, `Update` and `Delete` operations for drafts and scheduled messages. A scheduled message is created with the `Schedule` field; bot tokens cannot use the resource
- Message: attachments gained the `Video` type and the `Duration Ms` field — the length of a voice, audio or video file
- File: new `Get` operation — downloading an attachment that has no direct link, an encrypted or a confidential one

### Improvements

- Retrying after a `429` now waits at least as long as `Retry-After` says. A pause longer than a minute is not retried at all: the node returns an error instead of holding the execution for hours
- Message: the `Entity ID` hint explains what the value is, depending on `Entity Type`, and `Parent Message ID` says the reply lands in the chat feed rather than in a thread
- Reaction: the `Code` field states that the emoji character itself is required — `+1` and `:+1:` are rejected
- Profile and User: the status expiry field states that an offset such as `+03:00` is taken into account and a time without an offset is read as UTC
- Trigger: in the thread object the `Message ID` and `Message Chat ID` fields are declared optional — a thread without a parent message returns them empty
- Chat: the `Request Export` operation no longer requires the `Webhook URL` field

## 2.1.2 (2026-09-09)

### Improvements

- Form: the `Submit Response` operation answers a form submission for a bot with no outgoing webhook address
- Security: the event filter gains `Exchange Disabled` — the Exchange integration was turned off

### Fixes

- Bot: the `ID` field of the `Remove Events` operation is now a string — an event identifier is not a number, so the value could not be entered

## 2.1.1 (2026-08-28)

### Improvements

- Security: the event filter gains `User 2fa Disabled` — an employee turned off their own two-factor authentication

## 2.1.0 (2026-08-12)

### Improvements

- Chat: new `Get Many Workspace Chats` operation — every conversation and channel of the workspace, including private ones, with the `Activity` filter for chat state
- Bot: new `Get Many Workspace Bots` operation — every bot of the workspace; bots you cannot edit come back with `Name` and `Nickname` only
- Task: `Get Many` gains the `Status`, `Chat IDs`, `Performer IDs` and `Author ID` filters
- Security: the event filter gains `Company Chats Accessed` and `Company Bots Accessed`

### Fixes

- API errors: a `403 insufficient_scope` now names the missing scope in the error description, read from the `WWW-Authenticate` header (RFC 6750). The generic hint alone did not say which scope to add to the bot
- Message: an attachment left with the default `Size` and `Duration Ms` no longer sends them as `0`. `duration_ms: 0` was rejected by the API with a validation error, so sending a message with a file could fail even though nothing was filled in by hand

## 2.0.18 (2026-08-07)

### Improvements

- Chat: `Get Many` gains the `Archived` field — return archived chats along with active ones. The chat object now carries an `archived` flag
- Security: the event filter gains `Bot OAuth Client Updated`, `OAuth Authorization Granted` and `OAuth Authorization Revoked`

### Changes

- Group Tag: read operations no longer show the "Requires admin permissions" notice — the `group_tags:read` scope is available to employees and bots

### Fixes

- JSON fields are parsed before the request is sent, so an object no longer reaches the API as a string. Malformed input now fails on the node with a clear message instead of coming back as a validation error from the API. Affects `Message: Unfurl` (`Link Previews`)

## 2.0.17 (2026-08-01)

### Changes

- Message: the `Files` field now states that the extension in `name` must match the extension of the file in `key`, otherwise the API answers 422

## 2.0.16 (2026-07-27)

### Fixes

- Requests: `POST`/`PATCH` are no longer auto-retried on 5xx — a committed write could be sent up to four times, creating duplicate messages. 429 still retries for every method
- Bot: the resource no longer defaults to `Recreate own bot token`, an irreversible rotation that ran on a bare Execute. It now defaults to `Get Many`
- User: `Update Avatar`, `Delete Avatar`, `Get Status`, `Update Status` and `Delete Status` show the user picker instead of a bare numeric field
- Member: `Add Group Tags` / `Remove Group Tags` are labelled "to chat" — the tag is attached to the chat, not to a member
- Chat picker: page size uses the v2 `limit` parameter and the cursor is URL-encoded, so pagination no longer breaks on base64 cursors containing `+` or `/`
- Chat/user search: results past the first page are reachable, and the on-prem base URL is normalised (no more `//search/...` with a trailing slash)
- Pagination: a `has_next: true` page with a missing or repeated cursor stops instead of truncating silently or refetching
- Trigger: a webhook with a missing or zero `webhook_timestamp` is rejected when a signing secret is configured, instead of skipping the replay window
- Form: the `Callback ID` placeholder read `timeoff_reguest_form` — a typo that did not match the value echoed back in the view-submit webhook

## 2.0.15 (2026-07-24)

### Improvements

- Thread: new `Create a standalone thread` operation — create a thread not linked to any message
- Security: audit event filter gains `video_call_started`, `video_call_finished`, `video_call_recording_ready`

## 2.0.14 (2026-07-07)

### Improvements

- Bot: new `Get Many` operation — list bots with name search
- Bot: new `Delete` operation — delete a bot by its ID
- Bot: access-control fields on `Create`/`Update` and in the response — `Who Can Add`, `Can Edit`, `Single Chat`
- Trigger: video call events — `video_call_started`, `video_call_finished`, `video_call_recording_ready`
- User: search — `Creation` sort option (by creation date)

## 2.0.13 (2026-06-24)

### Improvements

- Bot: new `Recreate Token` operation — rotate a bot token by its ID
- Bot: new `Recreate Token Self` operation — a bot rotates its own token with its own token
- Bot: incoming webhook settings on `Create`/`Update` and in the response — `Ignore Self Messages` and `Events History Enabled`
- Resources realigned with the API: chat export moved into the `Chat` resource (`Request Export`, `Download Export`), unfurl into `Message` (`Unfurl`), token info into a new `OAuth` resource. Workflows saved with the old `Chat Export` / `Link Preview` / `Profile → Get Info` values keep working

## 2.0.12 (2026-06-19)

### Improvements

- Bot: incoming webhook settings on `Create`/`Update` and in the response — `Template`, `Template Engine`, `Challenge Key`, `Link Preview Enabled`
- Search: message search operation — `Sort` field (`Created At` or `Relevance`)

## 2.0.11 (2026-06-16)

### Improvements

- Bot: configurable token scopes — `Scopes` parameter on Create/Update and `scopes` field in the response
- Bot: new `Update Webhook` operation — the bot self-registers its outgoing webhook URL with its own token
- Trigger: Automatic webhook setup now works with bot tokens — the node self-registers and clears the webhook (no Bot ID needed); personal tokens still need a Bot ID

## 2.0.10 (2026-06-15)

### Improvements

- Bot: new `Create` and `Get` operations
- Message: voice message support — `voice_content` field and `duration_ms` / `waveform` file parameters

## 2.0.9 (2026-05-20)

### Improvements

- Thread: new `Get Many` operation — list available threads with filtering by last message time (`Last Message At After` / `Last Message At Before`) and cursor pagination

## 2.0.8 (2026-05-17)

### Improvements

- Create User: new `chat_ids` parameter — add the employee to the given company chats right at creation (the token must have invite rights for each chat)
- Create User: `role` now accepts `guest`. For the `guest` role `chat_ids` is required and must contain exactly one active chat of your company, otherwise the API returns `400`. Backward compatible — integrations not sending `role: "guest"` / `chat_ids` keep working

## 2.0.7 (2026-05-06)

### Improvements

- Pachca Trigger: `link_shared` webhook payload now carries `skip: boolean` on every link in the `links` array — `true` means the message author hid the preview for this link and the bot must skip it
- Support for the updated cursor-based pagination format in list operations

## 2.0.6 (2026-05-04)

### Improvements

- Pachca Trigger: webhook payloads for `reaction_new`, `reaction_delete` and `view_submit` events now include `chat_id` — id of the chat where the event happened. Always present in the payload, in rare cases may be `null`. Removes the need for an extra `GET /messages/{id}` lookup in reaction handlers. For `view_submit`, `chat_id` reflects the chat at the moment the form was **opened** (not submitted)
- User schema: new `inviter_id` field — ID of the employee who invited this user (`null` for self-registered users or when the inviter has been deleted)
- User schema: `last_name`, `email`, `phone_number`, `department`, `title`, `time_zone`, `last_activity_at` are now correctly typed as nullable (matches actual API behavior — bots without `can_see_personal_data?` get `null` for `email`/`phone_number`)

### Build

- Add `prebuild` script that cleans `e2e/.n8n-test/` before build — prevents `ENAMETOOLONG` failure caused by recursive symlink left over from local E2E runs

## 2.0.5 (2026-04-13)

### Bug Fixes

- Fix Pachca Trigger 403 error with bot tokens — trigger no longer tries to auto-register webhook URL via API; new **Webhook Setup** parameter with Manual (default) and Automatic modes; Manual works with any token type including bot tokens
- Fix v1 file attachments — `fileType` → `file_type` mapping now applied to both v1 top-level `files` and v2 `additionalFields.files` (previously v1 blocks sent camelCase and got 422 `system: null`)
- Fix buttons clear in raw JSON mode — `[]` now clears buttons in PUT message (previously only `[[]]` worked; v1 behavior restored)
- Auto-retry on rate limit and server errors — 429 and 5xx responses are retried up to 3 times, honoring `Retry-After` header, with exponential backoff and jitter (aligns with Pachca's documented retry strategy); removes the need for manual Wait nodes

### Improvements

- Pachca Trigger: Automatic mode detects bot tokens via GET /profile and shows clear error instead of generic 403
- Pachca Trigger: block "Listen for test event" when workflow is already active in Automatic mode (prevents overwriting production webhook URL)
- Pachca Trigger: auto-cleanup of webhook URL on workflow deactivation in Automatic mode

## 2.0.4 (2026-04-08)

### Bug Fixes

- Fix file upload 403 error

## 2.0.3 (2026-04-08)

### Improvements

- Message `content` field now documents mention syntax: `@nickname` or `<@user_id>`
- Clean up node code and UI labels per n8n community node review guidelines

## 2.0.2 (2026-04-07)

### Bug Fixes

- Fix Form JSON mode crash — `formTitle` hidden in JSON mode but required by bodyMap; now extracts `title`, `close_text`, `submit_text` from JSON payload

## 2.0.1 (2026-04-07)

### Bug Fixes

- Fix Form Visual Builder "Could not get parameter" error — `Type` field must be first in `fixedCollection` values so other fields can reference it via `displayOptions.show.type`
- Fix v1→v2 migration crash for Form `createView` operation — `type` parameter didn't exist in v1, now defaults to `modal`
- Fix README archive installation URL (use tag-specific URL instead of unreliable `/releases/latest/`)

## 2.0.0 (2026-04-03)

### New

- **Auto-generated from OpenAPI** with full v1 backward compatibility
- **New resources:** Member, Read Member, Link Preview, Chat Export, Search, Security
- **Task resource** now supports full CRUD (was create-only)
- **Auto-pagination** with Return All / Limit (cursor-based)
- **AI Tool Use** support (`usableAsTool: true`)
- **Pachca Trigger** node with automatic webhook registration
- **English descriptions** for common fields
- **Bot update** with dedicated webhookUrl field

### Security

- **Webhook signature verification** — HMAC-SHA256 via `pachca-signature` header
- **IP allowlist** — restrict incoming webhooks by source IP (`Webhook Allowed IPs` credential field)
- **Replay protection** — reject events older than 5 minutes or timestamped >1 minute in the future
- **Filename sanitization** — strip control characters and null bytes, truncate to 255 chars

### Bug Fixes

- Fix `do-while` + `continue` retry bug in pagination — retries on 429/502/503 no longer silently exit the loop when cursor is undefined
- Fix `resolveResourceLocator` — throw on null/undefined/empty values instead of passing them downstream
- Fix `splitAndValidateCommaList` — reject float values (e.g. `3.14`) in integer mode (`Number.isInteger` instead of `isNaN`)
- Fix replay protection — reject far-future timestamps (>1 minute ahead), not just old ones

### v1 Compatibility

All v1 workflows continue to work without changes:

- Resource values preserved: `reactions`, `status`, `customFields`
- Operation values preserved: `send`, `getById`, `addReaction`, etc.
- Parameter names preserved: `reactionsMessageId`, `threadMessageId`, etc.
- Legacy pagination (`per`/`page`) supported alongside cursor-based
- v1 alias operations: `getMembers`, `addUsers`, `removeUser`, `updateRole`, `leaveChat`, `getReadMembers`, `unfurl`
- v1 collections: `paginationOptions`, `filterOptions`, `additionalOptions`
- v1 hidden params: `getAllUsersNoLimit`, `buttonLayout`
