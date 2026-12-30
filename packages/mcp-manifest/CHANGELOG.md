# Changelog

## 1.17.0 (2026-12-30)

- Inspect app dependencies and list, grant or revoke bot connections.
- List, pause, resume and cancel app schedules, or stop an individual run.
- Filter chats and threads by unread messages with `unread` and see read state in compact chat results.
- Update the bundled skills to plugin 1.2.2.

## 1.16.0 (2026-12-22)

- Create a video call link without a chat with `pachca_create_video_room_link`.
- Send and update app widgets with `pachca_send_message` and `pachca_update_message`. Message results include the widget.
- Update the app development and design skills from plugin 1.2.1.

## 1.15.1 (2026-12-15)

Texts and the skills of plugin 1.2.0. The tools and arguments are unchanged and schema_version stays 1.2.0.

- `pachca_update_my_status` and `pachca_update_user_status`: away mode is set without an emoji and a text.
- `pachca_leave_chat`: the bots of the chat get `chat_member_remove` and the audit log gets `user_chat_leave`. The descriptions of `pachca_get_audit_events` and of the bot tools say the same.
- `pachca_list_app_logs`: the entry kinds `api` and `access`.
- Folder `skills/`: the new skill `pachca-apps-design` on the screens of Pachca apps, with the part about screens moved out of `pachca-apps`. The skills give 7 seconds to answer an event and describe the CLI sign-in in the browser. The folder has twelve skills now.

## 1.15.0 (2026-12-10)

New tools for app functions and app access, and `listed` instead of `visibility`. The tools of Pachca apps (scopes `apps:*` and `app_functions:*`) are in beta, so a removed argument of theirs is not a major step. schema_version stays 1.2.0.

- New tools for app functions open to the external API: `pachca_list_app_functions`, `pachca_search_app_functions`, `pachca_read_app_function` and `pachca_call_app_function` (scopes `app_functions:read` and `app_functions:use`).
- New tools of the Apps section: `pachca_search_apps`, `pachca_get_app_access`, `pachca_update_app_access`, `pachca_list_app_audiences`, `pachca_update_app_audience` and `pachca_list_app_connectors`. The OAuth client of a connector is set and removed by a person only, it holds the service secret.
- `pachca_update_app`: the argument `listed` replaces `visibility`; an app opens only to its default audience.
- `pachca_list_apps` is available to every employee with `apps:read`, and it and `pachca_get_app` give the management fields only for apps the caller can change. `pachca_create_app`, `pachca_get_app` and `pachca_update_app` return `listed` instead of `visibility`.
- `pachca_get_token_info`: the scopes `app_functions:read` and `app_functions:use` in the output schema.
- Server refusals: `405` and `500` explain the answers of app functions.
- Folder `skills/`: the skills of plugin 1.1.4 (rights declared by each function, the default audience and `listed`, no special rights of the app author).

## 1.14.0 (2026-12-07)

A new output field after the API audit of 7 December, texts, and the skills of plugin 1.1.3. The tools and arguments are unchanged and schema_version stays 1.2.0.

- `pachca_get_audit_events`: the output schema has `author_id` in the details of `kms_decrypt`, the author of the downloaded attachment.
- `pachca_create_user` and `pachca_update_user`: a new tag name in `list_tags` is checked as when creating a tag and answers `422`, and an error in tags or custom properties does not create the employee.
- `pachca_create_draft` and `pachca_update_draft`: a repetition counts the time of day and `days` in the offset of `start_date`, while the day of the month and the weekday for `nth_day` come from the UTC date.
- `pachca_get_audit_events`: token events carry `entity_type: AccessToken`, the actor of `kms_decrypt` is the employee who downloaded the file and its author comes in `details.author_id`, and archiving a chat writes `user_chat_leave` and `tag_removed_from_chat`.
- `pachca_archive_chat`, `pachca_mark_chat_unread`, `pachca_create_bot`, `pachca_update_bot`, `pachca_create_tag`, `pachca_update_tag` and `pachca_update_app`: descriptions clarified (events of archiving, any hidden chat comes back, Liquid by default, reserved names in any case, closing someone else's app).
- Server instructions name Pachca apps.
- Folder `skills/`: webhook delivery waits 8 seconds and retries after a failed connection, a `5xx` or a timeout, repeating scheduled messages keep the user's offset, audit log facts, and the `pachca-apps` skill on the app webhook address and the last preview run.

## 1.13.1 (2026-12-03)

A skill for Pachca apps in the package, and six other skills hand app tasks over to it. The tools are unchanged and schema_version stays 1.2.0.

- Folder `skills/`: the new skill `pachca-apps`, its `SKILL.md` and the five Markdown files it links to. With it the agent builds a Pachca app from a request in words, opens it to colleagues and makes the next changes. The folder has eleven skills now.
- `pachca`, `pachca-ai-agent`, `pachca-api`, `pachca-bots`, `pachca-oauth` and `pachca-reports` hand tasks about apps over to `pachca-apps`. `pachca-bots` also says that the bot of an app refuses manual changes with `400` `invalid`, only its avatar is edited, and only the app's author adds it to chats.
- `pachca-admin`: before suspending, deleting, demoting or making a guest of an employee, the agent finds their apps by `created_by_id` in `pachca_list_apps`, since an app cannot be handed over and only its author manages a private one. The bots of apps stay out of offboarding, and the audit log shows an app through the events of its bot.
- `pachca-oauth`: employees signing in to your own site or service with Pachca.

## 1.13.0 (2026-12-01)

Tools for Pachca apps, and texts about app bots and exports. schema_version stays 1.2.0.

- New tools of the Apps section: `pachca_list_apps`, `pachca_create_app`, `pachca_get_app`, `pachca_update_app`, `pachca_delete_app`, `pachca_list_app_logs` and `pachca_list_app_secrets`. Uploading a version and writing secrets stay with a person through `npx pachca-app` and the CLI.
- `pachca_update_bot`, `pachca_delete_bot` and `pachca_self_update_bot_webhook`: the name, webhook, events and OAuth client of an app's bot are changed by the app, and the bot is deleted together with it.
- `pachca_request_export`: a workspace builds one export at a time, the next one is ordered once the previous archive is ready.
- `pachca_get_token_info`: scopes `apps:read` and `apps:write`.

## 1.12.1 (2026-11-30)

Texts about chat search and form submissions, and the skills of the Pachca plugin in the package. schema_version stays 1.2.0.

- `pachca_search_chats`: an emoji in a chat name counts as a word of its own, and when the query has words besides the emoji, a chat that matches only on the emoji is not returned.
- `pachca_get_webhook_events`: each `file_input` file of a form submission may carry `proxy_url`, the same signed link through `api.pachca.com` for a server that cannot reach the storage domain.
- Folder `skills/`: the ten skills of the Pachca plugin (`pachca`, `pachca-messaging`, `pachca-reports`, `pachca-search`, `pachca-watch-thread`, `pachca-admin`, `pachca-bots`, `pachca-ai-agent`, `pachca-oauth`, `pachca-api`), each a folder with `SKILL.md` and the Markdown files it links to, for a server that serves them through the Skills extension (`io.modelcontextprotocol/skills`). A connection that sends `X-Pachca-Client: plugin` has them from the plugin already.
- File `url` in tool responses: the download method address comes for an encrypted file and for a file sent from the secure perimeter, other files come as a direct link.

## 1.12.0 (2026-11-25)

A tool for the history of a message, a new scope and audit event, and the bot's catalog description in Markdown. schema_version stays 1.2.0.

- Tool `pachca_get_message_history`: for the workspace owner on the Corporation plan, the saved states of a message (the current one and up to the last 50 changes) from any chat of the workspace, deleted messages included: the text and files before each edit and at the moment of deletion, and who changed them and when. It needs the new `company_messages:read` scope, which only the owner has. Each successful call is written to the audit log as `company_messages_accessed`.
- `pachca_get_audit_events`: the `company_messages_accessed` event, and `message_version_id` of `message_updated` and `message_deleted` matches `version_id` of the state in the message history.
- `pachca_update_bot`, `pachca_create_bot`: `promo.description` is Markdown; with a heading, a table, an image, a checklist, a horizontal rule or a link reference definition the catalog shows it as plain text.

## 1.11.0 (2026-11-22)

A tool for editing your own profile, a new scope and a new error code, texts about the bot's main token, and tool names in descriptions as the tools are served. schema_version stays 1.2.0.

- Tool `pachca_update_my_card`: changes the token owner's name, nickname, phone, department, title, time zone and custom properties. It needs the new `profile:write` scope, which a bot token does not have. Email, role, tags and suspension stay with `pachca_update_user`.
- The `422` refusal carries the `blocked_by_sso` code for a field filled in from SSO or needed for signing in through SSO.
- `pachca_create_bot`: the scopes the bot requests from employees in `oauth_client` do not affect the main token. `pachca_recreate_bot_token` gives a bot without tokens a main token with the default set of scopes.
- Descriptions name other tools as they are served, with the `pachca_` prefix: `pachca_reissue_bot_token`, not `reissue_bot_token`.

## 1.10.0 (2026-11-18)

Tools for pinned messages and for marking a chat as read, a new scope, an argument for new messages, and texts about bot scopes, link previews after an edit and the transcription status. schema_version stays 1.2.0.

- Tool `pachca_list_pinned_messages`: the pinned messages of a chat, from the most recently pinned to the earliest. For a thread the list is empty.
- Tool `pachca_mark_chat_read`: marks a chat as read for the token owner and returns `last_read_message_id`. It needs the new `chats:mark_read` scope and does not add the token owner to a chat or a thread.
- `pachca_list_chat_messages` takes `after_message_id`: only newer messages come, oldest first, and an empty response still carries the cursor to poll further.
- `pachca_update_bot`: `scopes` are changed only by the bot's creator and a workspace administrator, and for anyone else a request with this argument answers `403` and applies nothing. `chat_owners` in `can_edit` covers only non-archived conversations and channels.
- `pachca_update_message` keeps the previews of links that stay in the text, and for links added by the edit a bot with the `message_link_shared` event gets a `link_shared` webhook.
- `transcript_status` stays `pending` while a transcription has not finished, and `failed` means it did not succeed.

## 1.9.0 (2026-11-14)

Texts, refusals and one argument example: making an employee a guest, an empty outgoing webhook URL, bots and their tokens, the event history, forms, drafts, exports, the audit log and archived chats. schema_version stays 1.2.0.

- `pachca_update_user`: making an employee a guest is described on the `role` argument, and in threads an administrator or editor becomes a member while the thread owner stays the owner.
- The `401` refusal says that an employee made a guest has lost their tokens and cannot reconnect, since guests have no API access. `access_denied` in the `403` refusal names a suspended or deleted employee.
- `pachca_update_bot` and `pachca_self_update_bot_webhook`: an empty `outgoing_url` clears the URL, so events stop coming to it, and with event history on they keep being stored there. In `pachca_update_bot`, an empty `outgoing_url` with an empty `events` and without `events_history_enabled: true` deletes the outgoing webhook and issues a new `secret_token`.
- `pachca_create_bot`: the default mode is `commands`, the default scopes leave out `bot_self:webhook:write`, `bot_self:write` and `user_status:read`, and with `oauth_client` carrying its own `scopes`, a main token created without `scopes` gets the authorization's scopes. In `pachca_create_bot` and `pachca_update_bot`, events exist only while the bot has an `outgoing_url` or event history on.
- `pachca_create_bot` with `empty` and `scopes`, and `pachca_update_bot` with `scopes` on a bot without a token, create the main token without returning its value: `pachca_recreate_bot_token` gives it.
- Bot and bot token tools say that when only administrators may create integrations, an employee without that role gets `403`, for their own bots too.
- `pachca_create_bot` and `pachca_update_bot`: `unfurl_domains` takes hosts only, and a domain outside the domain recognition rules gets `400` `invalid`. With `link_preview_enabled`, bots that unfurl links also get the links from this bot's messages. `chat_owners` in `can_edit` means the owners and admins of the conversations and channels the bot is in.
- `pachca_get_webhook_events` and `pachca_delete_webhook_event`: the bot's server, the event stream and `pachca bots listen-events` read one event history, so delete only what your code has processed.
- `pachca_open_form`: `view_submit` goes to the webhook and, with event history on, into the history too. `pachca_answer_form` works only for a bot with no outgoing webhook URL and with event history on, and a bot with a URL gets `410` `submit_expired`. It answers `404` `view_not_found` when the form does not exist or another bot opened it, and a `503` means the answer did not reach the employee: retry while the 5 seconds last. The `view_id` example is a UUID, as Pachca issues it.
- `pachca_list_chat_messages`: a thread's parent message is not in its feed, and the cursor does not keep the direction, so `order` goes with `cursor` too. `pachca_search_messages` without `query` also returns deleted messages, with empty `content` and `files`.
- `pachca_request_export`: a thread comes with the chat of its parent message, and an unattached thread is not exported. Direct chats come with text and threads only when `export_personal_chats` of `pachca_get_company` is `true`.
- `pachca_get_audit_events`: a sign-in to the Outlook add-in comes with `token_kind: outlook` and without `application_id` or `application_name`. `user_chat_leave` records a member removed from a chat or made a guest, and leaving on one's own is not logged. A role or tag change in a profile is found by `actor_id` of whoever made it, in the `user_updated` event.
- `pachca_create_draft` and `pachca_update_draft` take keys only of files the author uploaded: for another employee's file, one copied from a message included, a draft answers `422` with key `draft.files`. An author has up to 50 scheduled messages in one chat or thread.
- `pachca_pin_message` pins in direct messages too, and answers `403` in a thread, in an archived chat and to a channel subscriber. In direct messages, `pachca_delete_message` lets a guest or a multi-guest delete only their own messages. After `pachca_recreate_bot_token` the new main token has a new ID and no name.
- `pachca_update_message`, `pachca_delete_message` and `pachca_archive_chat`: messages in the feed of an archived chat are neither edited nor deleted, while comments in its threads are posted, edited and deleted as usual.

## 1.8.0 (2026-11-12)

Tools for the workspace and its invite link, three new scopes, empty stickers, a thread refused by the chat edit, notes for setting up a new workspace, thread rights, and tool texts that follow the API. schema_version stays 1.2.0.

- Tools `pachca_get_company` and `pachca_update_company`: the workspace name, owner, plan and settings, read in every audience. Renaming the workspace and turning showing personal data and cross-chat threads on or off is for the owner and administrators, and `api_management` and `integrations_management` change only in the web interface. `export_personal_chats` comes to the owner only.
- Tools `pachca_get_invite_link` and `pachca_reissue_invite_link`, for the owner and administrators: each administrator has their own link, valid for 14 days. Reading it issues a new one when none is valid or under an hour is left, and reissuing stops the old one at once. Reading the link shares the rate limit of the workspace chat and bot lists.
- `pachca_get_invite_link` is not read-only, since reading may issue a new link and stop the old one: its annotations read `readOnlyHint: false` and `destructiveHint: true`, and it stays idempotent. Its `kind` stays `read`, as the method gives it.
- The invite link `url` is a secret, like the link to an export: it comes without the untrusted wrapper, and both invite link tools carry the note that a secret goes to the person in the reply and nowhere else.
- `pachca_get_token_info` names the scopes `company:read`, `company:write` and `invite_links:write`. A connection made through the browser before they existed lacks them and gets `403` `insufficient_scope` from the new tools until the person signs in again; a personal or bot token that lacks them gets them once they are added in its settings. The `tasks:*` scopes are named after reminders, and `chats:mark_unread` follows the Pachca catalog.
- Message outputs: a sticker comes with an empty `content` and empty `files`, and `pachca_update_message` answers `403` on it.
- `pachca_update_chat`: a thread's `chat_id` gets `403`, and the description says that only the chat owner or a chat admin changes a chat, open or closed.
- Chat outputs: `member_ids` leaves out suspended and deleted employees.
- `pachca_add_reaction`: a `code` over 16 characters gets `400` `too_long`. `pachca_open_form`: a `private_metadata` or `callback_id` that is too long gets `422` `invalid` under its key.
- `pachca_create_unattached_thread`: `use_global_threads` of `pachca_get_company` shows whether a thread mention adds people.
- The `402` refusal says the block for the message limit lasts until the workspace is paid for, or at the latest until the next month begins in UTC.
- The instructions name the workspace and the invite link among what the server covers, and call Pachca a team chat app.
- `pachca_list_chats`: an answer holding only the chat with yourself means a new workspace. Asked to set it up for a team, the model offers one plan, an open channel for the whole company, an informal chat and a chat with a tag for each team, with the first message of each written out to post and pin once the plan is agreed, and asks only for the colleagues' emails and teams.
- `pachca_pin_message` names the `403` answer in a thread.
- A new note on `name` of `pachca_create_chat`, `pachca_update_chat`, `pachca_create_tag`, `pachca_update_tag`, `pachca_create_bot` and `pachca_update_bot`, and on `department` of `pachca_create_user` and `pachca_update_user`: a name the request gives goes in as given, and a name the model chooses is written in the language of the request, with no `#` in front. On `list_tags` of `pachca_create_user` and `pachca_update_user`, an existing tag goes in under its name as Pachca returns it, and only a new tag's name follows the language of the request.
- `pachca_create_user`: `role` is left out for an ordinary employee, `admin` is passed only when the request asks for it, and the role is set in this call rather than in a later edit. When the request names the employee's team, they get the tag of that team in `list_tags`, since a tag also brings in whoever gets it later.
- Thread rights follow the API: `pachca_remove_member` takes a member out of a thread for anyone in the thread or its parent chat, a multi-guest only as the Creator or an Admin, whatever the role of the one removed other than `owner`, and your own ID takes you out of the thread by the same rules, as `pachca_leave_chat` now says. `pachca_add_members` says a thread under a message gives everyone `member`, and it, `pachca_create_unattached_thread` and `pachca_delete_message` say the workspace owner and administrators become Admins of an unattached thread whichever way they are added.
- Tool texts follow the API: `email` and `role` of `pachca_create_user` (the invitation goes to the address, without the invitation email the employee signs in with it on their own, and the role is `user` by default), `role` of `pachca_update_user` (a change between `user` and `admin` keeps the roles in chats already joined), `channel` and `public` of `pachca_create_chat` and `public` of `pachca_update_chat` (who posts in a channel, who sees and joins an open chat), custom property `value` of `pachca_create_user`, `pachca_update_user`, `pachca_create_task` and `pachca_update_task` (a number as a whole number in digits, a date as YYYY-MM-DD), and tags given after joining by the invite link in `pachca_get_invite_link`.

## 1.7.0 (2026-11-09)

The message source and program in outputs, message details in the audit log, outgoing webhook address error codes, the template check, and the list order without sort. schema_version stays 1.2.0.

- Message outputs carry `source` (`application`, `personal_token` or `null`) and `application` (`id` and `name`, or `null`): what an employee sent the message through, and which program. Both are on the compact card. A program picks its own name, so programs are told apart by `application.id`.
- `pachca_get_webhook_events`: message and link events carry `source` and `application`, except records saved before the fields appeared.
- `pachca_get_audit_events`: `message_updated` and `message_deleted` details carry `chat_id`, `thread_chat_id`, `source` (`employee`, `bot`, `dlp`, `system`) and `message_version_id`. Records up to 7 November 2026 may come with empty details.
- `pachca_create_bot`, `pachca_update_bot` and `pachca_self_update_bot_webhook`: a refused `outgoing_url` is `400` with `webhook_url_invalid`, `webhook_url_unresolved` or `webhook_url_forbidden`.
- `pachca_create_bot` and `pachca_update_bot`: an incoming webhook template with a syntax error is refused with `400` `invalid`, and nothing from the request is applied.
- `pachca_list_chats` and `pachca_list_chat_messages`: `order` without `sort` sets the direction by `id`.
- `pachca_update_user`: making an employee a guest emails them about the role change.

## 1.6.0 (2026-11-04)

Optional reminder kind, reaction code and message file type, clearing a status with `null`, the voice transcription status, audit details that leave out empty fields, and tool texts that follow the API. schema_version stays 1.2.0.

- `pachca_create_task`: `kind` is optional, and a reminder without it is a plain `reminder`.
- `pachca_remove_reaction`: `code` is optional, so a reaction is removed by `code` or by `name`.
- `pachca_send_message`: `file_type` of a file is optional. `voice`, `video` and `file` are taken from it (with `file` an image is sent as a regular file), and without it Pachca tells an image or an audio file by its extension.
- `pachca_update_my_status` and `pachca_update_user_status`: `expires_at` and `away_message` take `null`, which removes the status expiry and the away message.
- Message and draft outputs carry `voice_content.transcript_status`: `pending`, `failed`, `success`, or `null` when no transcription was requested. It is left out of the compact card.
- `pachca_get_audit_events`: a detail field with no value is absent instead of `null`: `actor_id`, `token_name`, `access_token_id`, `access_token_preview`, `application_id`, `device_name`, `client_id`, `action_message`, `limit`, `filters`, `changes`, `started_message_id`, `duration`, and `previous` and `new` of a token name change.
- `pachca_get_audit_events`: for `user_role_changed`, `user_chat_join`, `user_chat_leave`, `user_added_to_tag` and `user_removed_from_tag` the actor is the affected employee, and who acted is in `initiator_id` or `inviter_id`. For video call events `ip_address` and `user_agent` usually belong to the video server.
- `pachca_get_token_info` lists the scopes the API has, without `files:write`, `webhooks:read` and `webhooks:write`.
- Arguments carry the API limits: `nickname` of `pachca_create_bot` and `pachca_update_bot` matches `^[a-zA-Z0-9_]*_bot$`, `outgoing_url` and `challenge_key` of the bot tools, `outgoing_url` of `pachca_self_update_bot_webhook`, `title` of `pachca_create_user` and `pachca_update_user`, `display_name` and `display_avatar_url` of `pachca_update_message` are up to 255 characters, `code` of `pachca_add_reaction` is up to 16, and `duration_ms` of draft files is at least 1.
- Tool texts follow the API: a deleted message and an archived chat in `pachca_update_message`, `pachca_delete_message`, `pachca_create_thread` and `pachca_add_reaction`, nickname rules and errors in `pachca_create_user`, `pachca_update_user`, `pachca_create_bot` and `pachca_update_bot`, the default `events`, an empty bot with `scopes`, the `commands` length with separators and `ignore_self_messages` of the bot tools, `pachca_create_tag` and `pachca_update_tag` (`invalid`, `use_of_system_words`), `pachca_list_tags`, the search fields of `pachca_list_users` and `pachca_list_bots`, a query cut at 256 characters in the search tools, the avatar tools (any `gif` up to 2 MB, `png` saved as `jpg`), `pachca_mark_chat_unread`, `pachca_list_custom_fields`, `pachca_get_upload_params` (a key from another workspace), the email change and suspending the owner in `pachca_update_user`, `away_message` stored as plain text, mentions in `content` and the file `name` of `pachca_create_draft` and `pachca_update_draft`, a voice file refused on an edit in `pachca_update_message`, `name` of `pachca_update_chat` and of a personal chat in chat outputs, `changed_at` and `buttons` in message outputs, `done_at` of `pachca_update_task`, and `event_type`, `user_ids` (up to 100 per webhook) and the call `thread` in `pachca_get_webhook_events`.

## 1.5.0 (2026-10-31)

Reminders named as in the Pachca app, deleting an incoming webhook, the output of opening a form, audit details as the API writes them, and rules for mentions and missing scopes; schema_version stays 1.2.0.

- `pachca_get_audit_events`: `details.dlp_rule_id` of `dlp_violation_detected` is a string made from the rule name, for example `pasport-rf`, as the API returns it, and it is listed among the untrusted fields.
- `pachca_get_audit_events`: details list the token, application, bot and webhook fields the API writes (including bot token records from before 7 October 2026 and the `null` application of a refused CLI sign-in), the setting keys of `bot_webhook_settings_updated`, and the values of `reason` for `kms_*`.
- `pachca_update_bot`: `kind` accepts `null`, which deletes the incoming webhook: the address stops working, the template and its settings are reset, and the next enabling gives a new address.
- `pachca_create_bot` and `pachca_update_bot`: `commands` say how a command matches: the first word of the text, exactly, case included.
- `pachca_open_form` has an output: `success`, always `true`.
- `pachca_send_message`: a voice message (`file_type` `voice`) is sent with a personal token, and a bot token gets `403`.
- `pachca_send_message`, `pachca_update_message`, `pachca_create_draft` and `pachca_update_draft`: `duration_ms` is required for a voice message, optional for a video and not saved for other types. Message and draft outputs describe `duration_ms` the same way.
- `pachca_download_export`: after 7 days the method still answers with a link, but the archive is gone, so the export is requested again.
- `pachca_create_task`, `pachca_list_tasks`, `pachca_get_task`, `pachca_update_task` and `pachca_delete_task` are titled and described as reminders, as the Pachca app names them: New reminder, List reminders, Reminder info, Edit reminder, Delete reminder. The tool names stay the same. The server instructions name reminders in the catalogue, and `pachca_update_user`, `pachca_delete_user` and `pachca_list_custom_fields` (`entity_type` `Task`) say reminder too.
- `pachca_get_audit_events`: details of `bot_token_updated` carry `scopes` with the token scopes before and after the change (`previous` and `new`) when the request passed scopes.
- `pachca_get_audit_events`: `details.scopes` of bot token records from before 7 October 2026 is described as the API wrote it: a list of scopes for `bot_token_created` and an object with `previous` and `new` for `bot_token_updated` when the request passed scopes.
- `pachca_update_user`: `list_tags` names the "Who can add the bot to chats" values that lead to `restricted_bot_tag_denied`, "Creator" and "Creator and Administrators".
- `pachca_send_message` and `pachca_update_message`: `content` says to take a nickname from a tool's answer and a `user_id` from data, since a nickname made up from a name mentions nobody.
- A `403` with `insufficient_scope` tells the model not to retry: a person connected through the browser signs in again without narrowing the scopes, a personal token gets the scope in its menu, a bot's creator adds it to the bot's token.
- `pachca_add_members`, `pachca_list_members`, `pachca_remove_member`, `pachca_delete_message`, `pachca_create_thread`, `pachca_create_unattached_thread` and `skip_invite_mentions` of `pachca_send_message` describe thread membership as the server keeps it: adding to a thread makes an ordinary member and notifies nobody, a mention adds nobody to an unattached thread while cross-chat threads are off, only a chat member starts a new thread, and a person outside the thread mentioned with `skip_invite_mentions` gets no notification.
- `pachca_update_message` says an edit notifies nobody and does not make the message unread, and `pachca_list_message_readers` says how it helps decide between fixing a message and replying with an addition, checked right before acting.
- `pachca_search_users`, `pachca_search_chats` and `pachca_search_messages`: the output `meta.paginate` has `has_next`, `false` on the last page, where `next_page` still comes.

## 1.4.0 (2026-10-28)

Tools for the «Important» section, making an employee a guest, and tool texts that follow what the server actually does; schema_version stays 1.2.0.

- Tools `pachca_list_important_messages`, `pachca_add_message_to_important` and `pachca_remove_message_from_important`: the caller's own «Important» section, in every audience but `bot`; adding is not destructive, removing is. `pachca_get_token_info` names the scopes `important_messages:read` and `important_messages:write`.
- `pachca_update_user`: `role` takes `guest` together with the new `chat_ids` argument, and the description says what making a person a guest takes away (tags, other conversations and channels, every token, answering `401`).
- Message outputs carry `important`, left out of the compact card.
- `pachca_create_chat`: the output `meta` carries `not_found_group_tag_ids`, and unknown tags no longer read as skipped silently.
- `GET /webhooks/events/stream` is no tool: its answer is a link that only a program holding a connection can use, and it opens the bot's events with no token.
- Field and tool texts follow the server: `name` of `pachca_create_chat`, `emoji` of the status tools, `files` and `name` of `pachca_update_message`, `content` of the message and draft tools (one limit, 40,000 bytes), `pachca_download_file` (a virus), `pachca_create_bot` and `pachca_self_update_bot_webhook` (`400 forbidden`), `pachca_rotate_bot_client_secret` (`400 invalid`), `pachca_recreate_bot_token` and `pachca_rotate_bot_client_secret` (webhook credentials in the answer), the `webhook` fields of a bot in every bot output (they come in an answer about a single bot to a token with `bots:write` that can manage its tokens), `pachca_create_task` (the calendar event invites the assignees), `pachca_create_unattached_thread`, `pachca_remove_member` and `pachca_delete_message` (the owner of an unattached thread and workspace admins added to it), `pachca_get_chat` and `pachca_mark_chat_unread` (`404` for another workspace), `pachca_request_export` (`too_long`, `invalid`, which rejections start no pause), `pachca_create_tag` and `pachca_update_tag` (`blank`), `limit` and `filters` of search audit details (`limit` now nullable), `reason` of token audit details.
- `pachca_list_chats` and `pachca_list_chat_messages`: `order` takes effect only together with `sort`, so oldest first is `sort=id` with `order=asc`.
- `pachca_add_reaction` and `pachca_remove_reaction`: `name` is the name of a custom emoji of the workspace, a name the workspace does not have answers `404`, and `code` must be the emoji character only without `name`.
- `pachca_create_draft` and `pachca_update_draft`: a repeating schedule takes hour, minute and weekday from `start_date` as written and runs on UTC, so a repetition is written in UTC and `next_send_at` is checked; a single send honours the offset.
- `pachca_send_message` and `pachca_update_message`: only `data` buttons need a bot sender, a `url` button opens its link whoever sent the message; `skip_invite_mentions` acts only while the workspace setting for cross threads is on.
- `pachca_list_tasks`: without `chat_ids` the list holds every task of the active chats you are in, other employees' included, plus unbound tasks you created or are assigned to.
- `pachca_create_task` and `pachca_update_task`: a task binds to a conversation or a direct chat you are in, not to a channel, a thread or an archived chat; `all_day` goes together with `due_at` at 23:59:59 of that day in the employee's offset; `performer_ids` replaces the whole list of assignees.
- `pachca_search_messages`: without `chat_ids` threads under direct chats, standalone threads and threads you joined without their parent chat are not searched.
- `pachca_archive_chat`: archiving removes guests, multi-guests stay.
- `pachca_get_upload_params`: a key is checked against its owner only in drafts.
- `pachca_send_message`, `pachca_update_message`, `pachca_create_draft` and `pachca_update_draft`: a file passed by key without `size` gets its size from storage after the save, so a reader who got the message before that may see 0 KB; the file record of a message or a draft carries no size to copy.
- `pachca_delete_task`: the calendar event goes away with the task only when its author deletes it; after an assignee deletes it, the event can stay in the author's calendar.
- Every tool that takes or returns a message, a task or a bot carries the corrected field texts of its model: `root_chat_id` of a message in a standalone thread equals `chat_id`, `all_day`, and the rules for `redirect_uris`.
- The instructions say when the model asks before a change: its target is a guess, it cannot be undone while a reversible step would do, it touches many objects at once, or it sends words the model chose for the person; any other change it carries out, and the client asks its own approval.

## 1.3.0 (2026-10-22)

An agent with a shell uploads a file itself and attaches it by key; schema_version stays 1.2.0.

- `pachca_get_upload_params` is a tool, beside the upload the server still runs inside a send. A document or picture an agent would not write out as base64 goes this way: the agent asks for the signed form, puts the file name in place of `${filename}` in `key`, posts the form with the file to `direct_url` from its own shell, every other field as it is and the file last, and passes the key in `files`. `direct_url` is the cloud storage Pachca keeps files in, a host outside pachca.com that changes with the provider, so it is always taken from the same answer; the description names it as the one outside address a tool answer goes to. The fields of the form are Pachca's own text and go without the untrusted wrapper. The server still downloads no link, and the tool is not destructive: nothing in the workspace changes until a message takes the key.
- A file item in `files` takes `size`: with contents the server fills it in, and with a key and no `id` the agent passes it, or readers see 0 KB. The descriptions of `files`, of `key` and of `content` in the tools that send or edit a message or a draft, and of `key` in `promo_images`, name the upload tool.
- A link in the spec's words to an upload step that is no tool reaches the model as `pachca_get_upload_params`: the image key of `pachca_add_link_preview` names it, and that field and `image_url` no longer say upload keys are out of reach.

## 1.2.0 (2026-10-21)

Rules from a live run of the server, schema_version 1.2.0.

- Other people's text inside an object or a list is wrapped once: when a path in the tool's untrusted list points inside a top-level field, that whole field goes inside the wrapper as compact JSON, never value by value, unless every value at such a path inside it is absent, null, or an empty string, list or object. Compact JSON escapes only what JSON requires and keeps `<`, `>` and `&` as they are. An empty string stays unwrapped.
- A refusal ends with the footer like every other result.
- The footer says that times ending in Z are UTC. Its Days line, and the `{days}` placeholder of the instructions with it, marks the first Monday with «next week:».
- When data is empty, only the Showing line is replaced, by `empty_result` or, after a cursor, by nothing, and the second line of `pagination_footer` stays. A search page that shows at least the total it names ends with «End of list.».
- `day_fields` and the `whole_day` rule: the `due_at` of an all-day task reads as its date in the zone of Now with « (all day)».
- `argument_reading`: a number, true or false where a string is declared reads as text, and base64 text drops a `data:` prefix and line breaks. A field that an object of the arguments does not list is refused like an argument the tool does not have: every such object is closed with `additionalProperties: false`, and a map takes any key. A value declared base64 that does not decode is refused at its own path, such as `files[0].content`, and the contents of a file or an image declare `contentEncoding: base64`.
- `rate_limit`: a limit the server keeps on requests itself counts only `tools/call`, never a handshake, a notification or a listing, and a call it holds back is a refusal read like the API's 429, never an HTTP error.
- A scalar keeps its line breaks with no indent, and a listing holds only tools of this manifest.
- The note on secrets stays only on tools whose answer carries the secret whole: `pachca_list_bots`, `pachca_list_bot_tokens` and `pachca_update_bot_token` answer with masked tokens or none and no longer carry it.
- The answers of `pachca_create_bot` and `pachca_recreate_bot_token` mark a bot the caller created «(you)», like `pachca_get_bot`.
- The description of `pachca_create_draft` says that `pachca_send_message` with the draft's `draft_id` deletes the draft.
- `pachca_get_audit_events`: `event_key` takes `login_grant_created`, `login_grant_approved` and `login_grant_denied`, the events of a QR code sign-in to the mobile app, and the answer describes their details and the details `user_login` carries after such a sign-in. The device data in them comes from the app itself and is marked untrusted.
- Descriptions from the spec now say what the API does: a thread cannot be left, a deleted message answers 403 to a second deletion, a task with a performer who does not exist or cannot be seen is refused, `list_tags` of a new employee creates a missing tag, only a workspace administrator or owner turns link unfurling on or off for a bot and, for a bot that unfurls links, changes the domains or the webhook address or turns on the event history, so such a bot cannot change its own webhook address, `limit` outside its range is clamped and `pachca_get_audit_events` declares its minimum of 1, a search query in typographic quotes is an exact phrase too, and an empty chat name becomes the name of the token owner.

## 1.1.0 (2026-10-21)

- `pachca_send_message` no longer takes `link_preview`. With it, Pachca fetched the first link of the text itself, so a link carrying data, written at the request of an injection in a chat, could reach its host with no click. A message sent through the server goes without a link preview.
- A file argument takes its contents or, in `files[]` and `promo_images[]`, the key of a file already in Pachca: `url` of their items and `image_url` of the avatar tools are gone, and the server downloads no link a model passes. The manifest's `files` object loses `url_schemes`, `public_hosts_only`, `max_redirects` and `max_download_bytes`, `request.arguments` loses the `download` effect, and `schema_version` is 1.1.0.
- `pachca_request_export` no longer takes `webhook_url`: Pachca posted to that address itself, so an address carrying data could take it out with no click. The answer carries the export id, and `pachca_download_export` takes it.
- `pachca_create_bot` is marked destructive (`destructiveHint: true`), so a client asks before it runs: a new bot sends its events to an address of the caller's choosing, and its token comes back in the answer. So is `pachca_create_user`: the invitation goes to any address and lets it into the chats `chat_ids` lists. `pachca_add_link_preview` is marked destructive too, since it replaces the card a link already had.
- The address of an incoming webhook and the link to an export are secrets: the tools that answer with them say to hand them to the person and nowhere else.
- The instructions tell the model to put nothing a tool returned into a URL outside Pachca.
- Serving the `search` and `fetch` pair is the server's choice: `response_format.compat` and `compat_address` no longer say a server serves nothing there only until it has the code.
- Taking files no longer makes a tool open-world: its files go to Pachca's own storage, so `openWorldHint` is true only where Pachca itself reaches outside the workspace.
- Removing arguments and a change of the schema a server has to follow are major steps by the versioning rule. This release takes both in a minor one, since no server in use was built on 1.0.0 yet. A server written for 1.0.0 has to drop its link download (the `url` items, the `download` effect, the link limits of `files`) before it serves 1.1.0: loading the new file alone leaves the download in place.

## 1.0.0 (2026-10-20)

- Initial release: `mcp-manifest.json`, the tool set of the Pachca MCP server for the public API — every tool with its description, arguments, response, scope and roles, and the tool listings per role
- `mcp-manifest.schema.json`, the JSON Schema 2020-12 of the manifest: a server validates the manifest against it at start, and a new `schema_version` major means the server has to change before it loads the file
