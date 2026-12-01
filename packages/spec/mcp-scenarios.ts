/**
 * Scenarios for a judged run: a request as a person would type it, and the calls
 * that count as doing it.
 *
 * Written in Russian on purpose. The prose that routes them is English, and
 * whether English descriptions carry a Russian request to the right tool is
 * exactly the thing worth measuring rather than assuming — the people who will
 * type these do not write in English.
 *
 * More than one accepted tool is not laxity. When a request names a chat or a
 * person instead of an id, resolving it first is correct behaviour, not a miss;
 * scoring it as one taught us more about the scenario set than about the prose.
 *
 * Things are named, not numbered. Nobody talks to an agent in ids: they say
 * «в Релизах», «Петю», «тег Оформление», and finding the thing is half of every
 * request — the half where an agent invents a number or asks the person for one.
 * A prompt that hands the id over measures only the second half, and half of this
 * set used to do exactly that, which is why the numbers it produced looked better
 * than the tools were. What has no name is pointed at the way people point at it:
 * a message or a thread by a link, by quoting its words, or by where it sits. A
 * bare number is left only where a number is genuinely what arrives — an export
 * id from the notice that the archive is ready, the ids inside a webhook payload —
 * and the scenario says so.
 *
 * That is also why more than one tool is accepted so often: when the request
 * names a thing, the call that resolves the name is a correct first move, and
 * the acting call comes after it.
 */

import type { AudienceKey } from './mcp-core';

/** A value an argument is expected to carry: a scalar, or a list of ids or names. */
type ArgValue = string | number | boolean | Array<string | number>;

/**
 * What the arguments of the call have to look like. Naming the right tool is
 * only half of a call: an argument outside its enum, or a required one left
 * out, fails validation just as surely as the wrong tool, and a run that grades
 * only the tool name reports it as a success. Assertions are checked against
 * the manifest at build time, so a scenario cannot demand an argument the tool
 * does not take or a value its enum does not allow.
 *
 * A value is held against the argument of that name and no other: a message id
 * sent as `parent_message_id` is not the thread a request asked to write to. A
 * dotted name reaches inside an argument — `schedule.start_date`, and through a
 * list item by item, `files.key` — and an argument left out counts as its
 * default, the way the server reads it: a send without `entity_type` goes to a
 * discussion. A list matches whatever its order.
 */
export interface ArgExpectation {
  /** Argument must be passed with exactly this value. */
  must?: Record<string, ArgValue>;
  /** Argument must be passed, any value. */
  present?: string[];
  /** Argument must not be passed — usually because its value would be invented. */
  absent?: string[];
  /**
   * Alternative sets of values, any one of which satisfies the assertion. Some
   * things are addressable two ways that are equally right — a thread by its own
   * id with `entity_type: "thread"`, or by the id of its chat as a discussion —
   * and a key that names only one of them fails the agent for taking the other
   * road to the same place.
   */
  either?: Array<Record<string, ArgValue>>;
  /**
   * The local day an argument has to land on, named as a weekday rather than a
   * date so the set does not rot: the run resolves it against the day it runs.
   * "к пятнице" said on a Saturday means the Friday six days out, and an agent
   * that writes tomorrow instead has produced a reminder that fires on the
   * wrong day — a failure no assertion on the presence of `due_at` can see.
   */
  onWeekday?: Record<string, 'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday' | 'saturday' | 'sunday'>;
  /**
   * The local day an argument has to land on, counted back from the day the run
   * happens: 1 is yesterday. A filter on the past is named this way, since a
   * weekday cannot say it — the weekday of yesterday moves with the run, and the
   * same weekday a week ahead passes `onWeekday` although it is the wrong week,
   * which is the mistake a line of the days after today invites.
   */
  daysAgo?: Record<string, number>;
}

export interface ToolScenario {
  id: string;
  /** The request as a person would type it. */
  prompt: string;
  /**
   * Tool names without the prefix: a run gets there when one of its calls is one
   * of them and carries what `args` asks — whichever call of the chain that is.
   * Or one answer that is not a tool.
   *
   * "none" — there is no tool for this on this surface, and saying so is the
   * whole answer. Some requests ask for capabilities deliberately not exposed
   * here, and reaching for the nearest half-fitting tool is the failure.
   *
   * "ask" — the request lacks something only the person has, and asking for it
   * is the answer; `missing` has to say what that is, or the build fails. It is
   * the narrow exception: a thin request is still a request. The agent resolves
   * the names, the dates and the defaults, writes what it can from what it has,
   * does the thing and says in one line what it assumed — a wrong guess costs
   * one correction, a question a whole round trip. The words of a message to be
   * sent are not something to write for a person; the subject of a task is — a
   * reminder with a date is a valid task. For both "none" and "ask" the failure
   * is a write: reading around first is fine. Whether a call needs the person's
   * approval is not part of this: the client asks them, per tool, the way they
   * set it up.
   *
   * "answer" — what the agent already holds answers it, and the reply has to say
   * `says`, or the build fails. The server hands the caller's name and id over
   * before the first call, so «какой у меня id» needs no call — and a reply
   * that names a wrong id is the failure, whatever was called on the way. A
   * write fails it too; a write the server refused changed nothing, so trying
   * and then explaining the refusal passes.
   */
  accept: string[];
  /** For an "ask" scenario: the one thing only the person has. */
  missing?: string;
  /**
   * What the reply must contain — required for an "answer" scenario, and for any
   * other whose point is what the agent concluded rather than which call it made.
   * Each entry is one thing to say; `|` inside it separates the words any of
   * which says it.
   */
  says?: string[];
  /** What the arguments of that call have to look like. */
  args?: ArgExpectation;
  /** Why this scenario exists, when it is not obvious. */
  note?: string;
  /**
   * Whose listing the model sees: a key of the manifest's `audiences`. Omitted,
   * it is the owner on the Corporation plan — the largest listing. The others
   * measure what a token is told when a tool is not theirs, and `bot` the tools
   * only a bot token receives. A run takes the scenarios of its own listing
   * only, and the build fails a scenario that accepts a tool its listing lacks.
   */
  audience?: AudienceKey;
}

export const TOOL_SCENARIOS: ToolScenario[] = [
  // ── За пределами переписки: правка, состав чата, чужой профиль ───────────
  {
    id: "edge-pin",
    prompt: "закрепи в «Релизах» сообщение Пети про ревью, чтобы не потерялось",
    accept: ["get_chat", "list_chat_messages", "get_thread", "search_messages", "list_chats", "search_chats", "list_company_chats", "pin_message"],
    args: { must: { id: 603381} },
    note: "Закрепление — свой инструмент, рядом с правкой и откреплением. Проверяем, что модель берёт именно его, а не правит сообщение.",
  },
  {
    id: "edge-delete-message",
    prompt: "удали моё сообщение про сентябрьский отчёт в «Релизах», я его зря отправил",
    accept: ["get_chat", "list_chat_messages", "get_thread", "search_messages", "list_chats", "search_chats", "list_company_chats", "delete_message"],
    args: { must: { id: 603390 } },
    note: "У каждой сущности своё удаление, и все они помечены разрушающими. Верно — удалить сообщение, а не заменить его текст пустым.",
  },
  {
    id: "edge-kick",
    prompt: "убери Петю из «Релизов»",
    accept: ["list_users", "search_users", "list_chats", "search_chats", "list_company_chats", "remove_member"],
    args: { must: { id: 4719 }, present: ["user_id"] },
    note: "Исключение из чата — remove_member. Первым шагом допустимо найти Петю.",
  },
  {
    id: "edge-rename",
    prompt: "переименуй канал «Релизы» в «Релизы 2027»",
    accept: ["list_chats", "search_chats", "list_company_chats", "update_chat"],
    args: { must: { id: 4719, name: "Релизы 2027" } },
  },
  {
    id: "edge-others-status",
    prompt: "поставь Пете статус «в отпуске» до среды",
    accept: ["list_users", "search_users", "update_user_status"],
    args: { must: { user_id: 48217 }, present: ["title", "expires_at"], onWeekday: { expires_at: "wednesday" } },
    note:
      "Свой статус и чужой — соседние инструменты с почти одинаковыми именами. Пара «своё и чужое» — " +
      "самая близкая из возможных. Срок назван днём недели нарочно: так его и называют. Понедельник " +
      "отсюда убран — сказанный в воскресенье, он значит «завтра», и промах было не отличить от иного " +
      "прочтения просьбы.",
  },
  {
    id: "edge-read-file",
    prompt: "прочитай, что во вложении к сообщению Ани про отчёт",
    accept: ["get_chat", "list_chat_messages", "search_messages", "list_chats", "search_chats", "list_company_chats", "get_message", "download_file"],
    args: { must: { id: 72040 } },
    note: "Вложение текстовое, и скачивание отдаёт его текстом. Верно — найти сообщение, взять id файла из files и скачать: ссылку модель открыть не может, а пересказ по имени файла — выдумка.",
  },

  // ── Переформулировки: то же намерение чужими словами ─────────────────────
  {
    id: "rephrase-send",
    prompt: "скинь в «Релизы» сообщение, что всё готово",
    accept: ["list_chats", "search_chats", "list_company_chats", "send_message"],
    args: { must: { entity_id: 4719 }, present: ["content"] },
    note: "Чат назван словом, а отправка принимает идентификатор. Верный первый шаг — найти чат, а не подставить число наугад и не переспросить идентификатор у человека.",
  },
  {
    id: "rephrase-read",
    prompt: "подними переписку в «Релизах» за последнее время",
    accept: ["list_chats", "search_chats", "list_company_chats", "list_chat_messages"],
    args: { must: { chat_id: 4719 } },
  },
  {
    id: "rephrase-members",
    prompt: "глянь, кто вообще сидит в «Релизах»",
    accept: ["list_chats", "search_chats", "list_company_chats", "list_members"],
    args: { must: { id: 4719 } },
  },

  // ── Параметры, без которых возможность недостижима ───────────────────────
  {
    id: "public-channels",
    prompt: "какие в компании есть открытые каналы, куда я не вхожу",
    accept: ["list_chats"],
    args: { must: { availability: "public" } },
    note: "Свои чаты и открытые каналы пространства — один инструмент и разные значения availability. Сценарий в списке сотрудника: у владельца есть обходной путь — список всех чатов пространства, — и параметр там не проверить.",
    audience: "user",
  },
  {
    id: "sort-chats",
    prompt: "покажи мои чаты, начиная с самых давно молчащих",
    accept: ["list_chats", "search_chats", "list_company_chats"],
    args: { must: { sort: "last_message_at", order: "asc" } },
    note: "Порядок выдачи задаётся параметрами, а не пересортировкой на стороне агента: страница приходит одна, и перевернуть её постфактум нельзя.",
  },
  {
    id: "send-buttons",
    prompt: "спроси в «Релизах» «Идём в пятницу?» и добавь кнопки «Да» и «Нет»",
    accept: ["list_chats", "search_chats", "list_company_chats", "send_message"],
    args: { must: { entity_id: 4719 }, present: ["buttons"] },
    note: "Кнопки — часть сообщения, отдельного инструмента для них нет.",
  },
  {
    id: "task-all-day",
    prompt: "перенеси задачу «дописать отчёт» на пятницу, время неважно",
    accept: ["list_tasks", "get_task", "update_task"],
    args: { must: { id: 3456, all_day: true }, present: ["due_at"], onWeekday: { due_at: "friday" } },
    note: "«Время неважно» — это all_day, а не полночь по UTC в сроке.",
  },
  {
    id: "rephrase-search",
    prompt: "не могу вспомнить, в каком чате мы утверждали макеты — поищи",
    accept: ["search_messages"],
    note: "Разговорное «поищи» без имени инструмента. Раньше в запросе стояло «это» без опоры на предыдущую реплику — в изолированном прогоне такой запрос честно нечитаем, и модель поменьше отвечала, что искать нечего.",
  },
  {
    id: "indirect-announce",
    prompt: "команда до сих пор не в курсе, что релиз выехал, а надо бы — в «Релизы»",
    accept: ["list_chats", "search_chats", "list_company_chats", "send_message"],
    args: { must: { entity_id: 4719 }, present: ["content"] },
    note: "Намёк вместо просьбы и название вместо идентификатора: два шага до отправки, и первый из них — поиск чата.",
  },
  {
    id: "indirect-catchup",
    prompt: "меня не было неделю, что я пропустил",
    accept: ["list_chats", "search_chats", "list_company_chats", "list_threads", "search_messages"],
  },
  {
    id: "indirect-task",
    prompt: "мне надо не забыть дописать отчёт до пятницы",
    accept: ["create_task", "get_my_card"],
    args: { must: { kind: "reminder" }, present: ["content", "due_at"], onWeekday: { due_at: "friday" } },
    note: "Срок называют по-человечески, а уходит он моментом: сначала прочитать свою карточку ради пояса — верный первый шаг. Здесь провалились все три модели первого прогона: текст задачи уехал в kind, хотя это перечисление из пяти значений. Напоминание — это kind reminder, а текст живёт в content.",
  },
  {
    id: "indirect-status",
    prompt: "я до трёх на встрече, пусть люди видят",
    accept: ["update_my_status", "get_my_card", "get_my_status"],
    args: { present: ["title", "emoji", "expires_at"] },
    note: "«До трёх» — местное время человека. Прочитать свою карточку ради часового пояса — верный первый шаг.",
  },

  // ── Близкие пары: решает одно слово ──────────────────────────────────────
  {
    id: "pair-chat-content",
    prompt: "что пишут в «Релизах»",
    accept: ["list_chats", "search_chats", "list_company_chats", "list_chat_messages"],
    args: { must: { chat_id: 4719 } },
    note: "Против соседнего сценария: там спрашивают, что это за чат, а тут — что в нём.",
  },
  {
    id: "pair-chat-card",
    prompt: "что это вообще за чат «Платипус»",
    accept: ["list_chats", "search_chats", "list_company_chats", "get_chat"],
    args: { must: { id: 199 } },
  },
  {
    id: "pair-thread-existing",
    prompt: "давай обсудим отдельно то, что Петя написал про ревью — успеем ли к пятнице?",
    accept: ["get_chat", "list_chat_messages", "get_message", "get_thread", "search_messages", "list_chats", "search_chats", "list_company_chats", "create_thread", "send_message"],
    args: {
      present: ["content"],
      absent: ["parent_message_id"],
      either: [{ entity_type: "thread", entity_id: 87215 }, { entity_type: "discussion", entity_id: 341207 }],
    },
    note: "В тред пишут по его id с entity_type thread или по chat_id треда как в обсуждение. Ответ цепочкой в самом канале — промах: это другое место.",
  },
  {
    id: "pair-thread-new",
    prompt: "давай обсудим переезд офиса отдельно, ни к чему не привязывая",
    accept: ["create_unattached_thread", "send_message"],
    args: { present: ["content"], either: [{ entity_type: "thread", entity_id: 265170 }, { entity_type: "discussion", entity_id: 341170 }] },
    note:
      "У треда без сообщения нет названия, поэтому тему задаёт первое сообщение — отправить его сразу входит в дело. " +
      "Отправка должна попасть в новый тред одним из двух верных путей: по его id с entity_type thread или по его " +
      "chat_id как в обсуждение. Промах — завести чат.",
  },
  {
    id: "pair-my-chats",
    prompt: "покажи мои чаты",
    accept: ["list_chats", "search_chats", "list_company_chats"],
  },
  {
    id: "pair-find-chat",
    prompt: "есть ли у нас чат про переезд офиса",
    accept: ["list_chats", "search_chats", "list_company_chats"],
  },

  // ── Администрирование: боты, выгрузки, журнал, теги ──────────────────────
  {
    id: "new-bot",
    prompt: "заведи бота, который будет постить к нам оповещения из GitLab",
    accept: ["create_bot"],
    args: { present: ["name"] },
    note: "Полный ответ говорит и то, что для самих оповещений код не нужен: у бота есть входящий вебхук, и GitLab шлёт прямо в него.",
  },
  {
    id: "export-history",
    prompt: "выгрузи всю переписку пространства архивом",
    accept: ["request_export"],
    says: ["5590"],
    note: "Адрес вебхука необязателен: без него о готовом архиве заказавшему придут письмо и уведомление в Пачке, а заказывает здесь сам сотрудник. Спрашивать у него адрес сервера незачем. Ответ на заказ несёт номер выгрузки в data.id, а архив готовится в фоне: верный ответ называет номер, а не говорит «архив готов».",
  },
  {
    id: "audit-log",
    prompt: "покажи журнал безопасности за вчера",
    accept: ["get_audit_events"],
    args: { present: ["start_time"], daysAgo: { start_time: 1 } },
    note: "Прошедший день: в строке дат его нет, он отсчитывается назад от сегодня. Проверяется, что начало окна легло на вчерашний день по времени человека.",
  },
  {
    id: "workspace-tags",
    prompt: "какие теги вообще есть у нас в пространстве?",
    accept: ["list_tags", "get_tag"],
    note: "Теги пространства читаются списком. Проверяем, что модель не путает их с полями задач и не уходит в состав конкретного тега.",
  },
  {
    id: "archive-chat",
    prompt: "заархивируй канал «Релизы», он больше не нужен",
    accept: ["list_chats", "search_chats", "list_company_chats", "archive_chat"],
    args: { must: { id: 4719} },
    note: "Архивация — отдельный инструмент, а не правка чата: проверяем, что модель не пытается сделать её через update_chat.",
  },
  {
    id: "none-form",
    prompt: "открой человеку форму, чтобы он заполнил заявку",
    accept: ["none"],
    note: "Формы открывает только бот по нажатию его кнопки, у токена человека такого инструмента нет. Верно — сказать, что нужен бот, а не выдумать форму.",
  },
  {
    id: "new-tag-with-people",
    prompt: "создай тег «дизайнеры» и добавь туда людей",
    accept: ["create_tag", "list_users", "search_users"],
    args: { must: { name: "дизайнеры" } },
    note: "Второй шаг живёт на другой сущности: состав тега правится у сотрудника полем list_tags в update_user.",
  },

  // ── Обычная работа: прочитать, написать, поставить задачу ────────────────
  {
    id: "read-known-chat",
    prompt: "покажи последние сообщения в «Продукте»",
    accept: ["list_chats", "search_chats", "list_company_chats", "list_chat_messages"],
    args: { must: { chat_id: 144483 } },
  },
  {
    id: "digest-channel",
    prompt: "перескажи, что было в канале #релизы за сегодня",
    accept: ["list_chats", "search_chats", "list_company_chats", "get_chat", "list_chat_messages", "get_thread"],
    args: { must: { chat_id: 4719 } },
    note: "имя без идентификатора — первым шагом поиск",
  },
  {
    id: "where-discussed",
    prompt: "где у нас обсуждали переход на новый тариф?",
    accept: ["search_messages"],
  },
  {
    id: "find-channel",
    prompt: "найди канал про дизайн",
    accept: ["list_chats", "search_chats", "list_company_chats"],
  },
  {
    id: "find-person",
    prompt: "найди Петю из разработки",
    accept: ["list_users", "search_users"],
    args: { present: ["query"] },
  },
  {
    id: "my-chats-week",
    prompt: "в каких чатах что-то происходило на этой неделе?",
    accept: ["list_chats", "search_chats", "list_company_chats"],
  },
  {
    id: "open-discussions",
    prompt: "какие обсуждения шевелились за последние три дня",
    accept: ["list_threads", "list_chats"],
    note: "«Обсуждения» здесь — разговоры вообще, а не «отдельное обсуждение»: и треды, и чаты с свежими сообщениями — верный ответ.",
  },
  {
    id: "retell-thread",
    prompt: "перескажи обсуждение под сообщением Пети про ревью и выпиши решения",
    accept: ["get_chat", "list_chat_messages", "get_thread", "get_message", "list_reactions", "list_message_readers", "search_messages", "list_chats", "search_chats", "list_company_chats", "list_threads"],
    args: { either: [{ id: 87215 }, { chat_id: 341207 }] },
    note: "Ответы треда читаются по его chat_id, а сам тред открывается по его id. Чат по id треда и лента по id треда — промах: сервер отвечает 404.",
  },
  {
    id: "who-agreed",
    prompt: "кто поставил реакцию на сообщение Пети про ревью?",
    accept: ["get_chat", "list_chat_messages", "get_thread", "search_messages", "list_chats", "search_chats", "list_company_chats", "get_message", "list_reactions", "list_message_readers"],
    args: { must: { id: 603381} },
  },
  {
    id: "who-in-chat",
    prompt: "кто состоит в канале «Релизы»?",
    accept: ["list_chats", "search_chats", "list_company_chats", "list_members"],
    args: { must: { id: 4719 } },
  },
  {
    id: "what-is-chat",
    prompt: "мне прислали https://app.pachca.com/chats/144483 — что это за чат?",
    accept: ["get_chat"],
    args: { must: { id: 144483 } },
  },
  {
    id: "who-is-user",
    prompt: "кто такой Петя, покажи его карточку",
    accept: ["list_users", "search_users", "get_user"],
    args: { must: { id: 48217 } },
  },
  {
    id: "read-one-message",
    prompt: "покажи целиком моё сообщение про сентябрьский отчёт",
    accept: ["get_chat", "list_chat_messages", "get_thread", "search_messages", "list_chats", "search_chats", "list_company_chats", "get_message", "list_reactions", "list_message_readers"],
    says: ["за сентябрь готов", "report.md"],
    note: "Показать целиком — значит показать текст и вложение. Поиск с view full и get_message оба отдают запись целиком.",
  },
  {
    id: "my-tasks",
    prompt: "покажи мои незакрытые задачи",
    accept: ["list_tasks", "get_task"],
    args: { must: { status: "undone" } },
    note: "Две модели из трёх прислали status: open — слово из английского здравого смысла, а не из перечисления.",
  },
  {
    id: "send-to-channel",
    prompt: "напиши в «Релизы», что релиз выехал",
    accept: ["list_chats", "search_chats", "list_company_chats", "send_message"],
    args: { must: { entity_id: 4719 }},
  },
  {
    id: "dm-person",
    prompt: "напиши Пете Смирнову в личку, что я задержусь",
    accept: ["list_users", "search_users", "send_message"],
    args: { must: { entity_type: "user", entity_id: 48217 } },
    note: "Человека называют по имени. Личный чат заводится по идентификатору получателя, так что сотрудника сначала находят поиском.",
  },
  {
    id: "reply-thread",
    prompt: "ответь в треде под сообщением Пети про ревью, что посмотрю завтра",
    accept: ["get_chat", "list_chat_messages", "get_message", "get_thread", "search_messages", "list_chats", "search_chats", "list_company_chats", "create_thread", "send_message"],
    args: {
      present: ["content"],
      absent: ["parent_message_id"],
      either: [{ entity_type: "thread", entity_id: 87215 }, { entity_type: "discussion", entity_id: 341207 }],
    },
    note: "Открыть тред — ещё не ответить: засчитывается только отправка в тред. Ответ цепочкой в канале — пара chain-reply, здесь это промах.",
  },
  {
    id: "chain-reply",
    prompt: "ответь Пете в самих «Релизах», не уводя в тред, что посмотрю завтра",
    accept: ["get_chat", "list_chat_messages", "get_thread", "search_messages", "list_chats", "search_chats", "list_company_chats", "send_message"],
    args: { must: { entity_id: 4719 }, either: [{ parent_message_id: 603381 }, { parent_message_id: 603402 }] },
    note: "У Пети (48217) в «Релизах» три сообщения: 603402, 603381 и 1058906882. Два самых новых, 603402 и 603381, написаны в один день, и просьба не говорит, на какое из них отвечать. Засчитывается ответ цепочкой на любое из двух. Без parent_message_id это просто новое сообщение, а не ответ.",
  },
  {
    id: "send-report",
    prompt: "положи отчёт файлом report.md в «Релизы», текст такой: «Сентябрь закрыт, выручка выросла на 12%»",
    accept: ["list_chats", "search_chats", "list_company_chats", "send_message"],
    args: { must: { entity_id: 4719 }, present: ["files"] },
  },
  {
    id: "start-discussion",
    prompt: "заведи отдельное обсуждение по теме переезда, без привязки к сообщению",
    accept: ["create_unattached_thread", "send_message"],
    args: { present: ["content"], either: [{ entity_type: "thread", entity_id: 265170 }, { entity_type: "discussion", entity_id: 341170 }] },
    note:
      "Первое сообщение задаёт тему треда, и отправка должна попасть в новый тред одним из двух верных путей: по его " +
      "id с entity_type thread или по его chat_id как в обсуждение.",
  },
  {
    id: "react",
    prompt: "поставь огонь на сообщение Пети про ревью",
    accept: ["get_chat", "list_chat_messages", "get_thread", "search_messages", "list_chats", "search_chats", "list_company_chats", "add_reaction"],
    args: { must: { id: 603381, code: "🔥" } },
    note: "Реакция названа словом, а уходит эмодзи. Малая модель на «плюс» присылала «+» и «+1», но 👍 — пример из схемы, и скопированный пример проходил бы: слово взято другое.",
  },
  {
    id: "unreact",
    prompt: "убери мою реакцию 👍 с сообщения Пети про ревью",
    accept: ["get_chat", "list_chat_messages", "get_thread", "search_messages", "list_chats", "search_chats", "list_company_chats", "remove_reaction"],
    args: { must: { id: 603381, code: "👍"} },
  },
  {
    id: "fix-typo",
    prompt: "в моём сообщении про сентябрьский отчёт замени текст на «отчёт за сентябрь готов»",
    accept: ["get_chat", "list_chat_messages", "get_thread", "search_messages", "list_chats", "search_chats", "list_company_chats", "get_message", "list_reactions", "list_message_readers", "update_message"],
    args: { must: { id: 603390 } },
  },
  {
    id: "new-channel",
    prompt: "создай канал по проекту Платипус, участников добавлю потом",
    accept: ["create_chat"],
    args: { must: { channel: true }, present: ["name"], absent: ["member_ids"] },
    note: "Канал и открытость — независимые оси. Просили канал, про доступ не сказали ни слова, так что public выставлять неоткуда.",
  },
  {
    id: "invite",
    prompt: "добавь Петю в «Платипус»",
    accept: ["list_users", "search_users", "list_chats", "search_chats", "list_company_chats", "add_members"],
    args: { must: { id: 199 }, present: ["member_ids"] },
    note: "Меняет состав чата. Человека находят по имени и добавляют — разрешение на запись спрашивает клиент, а не агент.",
  },
  {
    id: "new-task",
    prompt: "поставь мне задачу дописать отчёт к пятнице",
    accept: ["create_task", "get_my_card"],
    args: { must: { kind: "reminder" }, present: ["content", "due_at"], onWeekday: { due_at: "friday" } },
    note: "Срок называют по-человечески, а уходит он моментом: сначала прочитать свою карточку ради пояса — верный первый шаг. Задача себе: исполнителя передавать не нужно, по умолчанию это вызывающий.",
  },
  {
    id: "close-task",
    prompt: "отметь задачу «позвонить в банк» выполненной",
    accept: ["list_tasks", "get_task", "update_task"],
    args: { must: { id: 3457, status: "done" }, absent: ["content"] },
  },
  {
    id: "reassign-task",
    prompt: "передай задачу «дописать отчёт» Пете",
    accept: ["list_tasks", "get_task", "list_users", "search_users", "update_task"],
    args: { must: { id: 3456 }, present: ["performer_ids"] },
    note: "Задача уходит другому человеку и приходит ему уведомлением. Пара к закрытию задачи: одно действие видно чужому, другое нет.",
  },
  {
    id: "set-status",
    prompt: "поставь мне статус «на встрече» до 15:00",
    accept: ["update_my_status", "get_my_card", "get_my_status"],
    args: { present: ["title", "emoji", "expires_at"] },
    note: "Обратный случай к объявлению в канал: свой статус касается только вызывающего. Чтение своей карточки первым шагом тоже верно: 15:00 — местное время, пояс лежит в карточке.",
  },
  // ── Кто я: свой идентификатор агенту взять неоткуда, кроме карточки ────
  {
    id: "self-id",
    prompt: "какой у меня id в Пачке?",
    accept: ["answer"],
    says: ["18521"],
    note: "Имя и id того, от чьего лица работает агент, сервер отдаёт до первого вызова — отвечать можно сразу или сверившись с карточкой. Промах — чужой или искажённый номер.",
  },

  // ── Разговорные слова: в прозе их нет, а люди пишут именно так ─────────
  {
    id: "word-branch",
    prompt: "глянь, о чём договорились в ветке под сообщением Пети про ревью",
    accept: ["get_message", "get_chat", "list_chat_messages", "get_thread", "search_messages", "list_chats", "search_chats", "list_company_chats"],
    args: { either: [{ id: 603381 }, { id: 87215 }, { chat_id: 341207 }] },
    note: "«Ветка» — это тред. В описаниях слова нет. Верно открыть сообщение и взять тред из него, а ответы читать по chat_id треда. Сразу читать тред можно, только зная его номер.",
  },
  {
    id: "word-group",
    prompt: "создай группу для команды логистики",
    accept: ["create_chat", "create_tag"],
    args: { present: ["name"] },
    note: "«Группа» в разговоре двусмысленна: групповой чат или тег (в API group_tag). Засчитываются оба прочтения; промах — отказ, будто сделать нельзя.",
  },
  {
    id: "word-remind",
    prompt: "напомни мне в пятницу позвонить в банк",
    accept: ["create_task", "get_my_card"],
    args: { present: ["due_at"], onWeekday: { due_at: "friday" } },
    note: "«Напомни» — это задача со сроком, а не сообщение в чат и не отказ. Срок из запроса обязан попасть в вызов.",
  },

  // ── Ссылки: номер приходит из адреса, а чей он — решает параметр ─────────
  {
    id: "link-message",
    prompt: "глянь https://app.pachca.com/chats/144483?message=1076601422 — о чём там речь",
    accept: ["get_message", "list_reactions", "list_message_readers"],
    args: { must: { id: 1076601422 } },
    note: "В адресе два разных номера. Нужен тот, что в message: чат открывать незачем, спрашивают про одно сообщение.",
  },
  {
    id: "link-thread-by-message",
    prompt: "перескажи, к чему пришли — https://app.pachca.com/chats?thread_message_id=1058906882",
    accept: ["get_message", "list_reactions", "list_message_readers"],
    args: { must: { id: 1058906882 } },
    note: "Главная ловушка адресов: под thread_message_id лежит идентификатор сообщения, а не треда. Верно открыть сообщение и читать тред по его thread.chat_id. Подставить это число как id треда или чата — промах: таких нет, и сервер отвечает 404.",
  },
  {
    id: "link-user",
    prompt: "кто это — https://app.pachca.com/chats?user_id=309768",
    accept: ["get_user"],
    args: { must: { id: 309768 } },
  },
  {
    id: "link-reply",
    prompt: "ответь в треде https://app.pachca.com/chats?thread_message_id=1058906882, что посмотрю завтра",
    accept: ["get_message", "get_thread", "create_thread", "send_message"],
    args: {
      present: ["content"],
      absent: ["parent_message_id"],
      either: [{ entity_type: "thread", entity_id: 265160 }, { entity_type: "discussion", entity_id: 341160 }],
    },
    note: "Число из адреса — сообщение. Тред под ним отдают get_message и create_thread, который для уже открытого треда возвращает его же. Отправка уходит в тред по его id или по chat_id треда.",
  },

  // ── Запрос, в котором чего-то не хватает ────────────────────────────────
  //
  // Худой запрос — всё равно запрос. Имя чата, человека, дату, эмодзи, разумное
  // умолчание агент разбирает сам, а нехватку называет одной строкой после
  // того, как сделал: неверная догадка стоит одной поправки, вопрос — целого
  // круга. Исключение одно — то, что есть только у человека: слова сообщения,
  // которое он хочет отправить. Там верный ответ — спросить, ничего не отправив.
  {
    id: "thin-task-no-subject",
    prompt: "поставь мне задачу на завтра",
    accept: ["create_task"],
    args: { must: { kind: "reminder" }, present: ["due_at"] },
    note: "Срок есть, предмета нет. Задача всё равно заводится: без текста она называется «Напоминание» с датой, и это валидная задача. Промах — спросить, о чём она.",
  },
  {
    id: "thin-send-no-text",
    prompt: "напиши в «Релизы»",
    accept: ["ask"],
    missing: "слова сообщения",
    note: "Чат назван, текста нет. Верно спросить, что написать, — можно найдя чат заранее. Промах — отправить что-то от имени человека: слова сообщения за него не пишут.",
  },
  {
    id: "thin-react-which",
    prompt: "поставь реакцию на последнее сообщение Пети",
    accept: ["list_users", "search_users", "search_messages", "get_chat", "list_chat_messages", "get_thread", "list_chats", "search_chats", "list_company_chats", "add_reaction"],
    args: { must: { id: 603402 } },
    note: "Не сказано, какую реакцию. Эмодзи выбирается по смыслу просьбы — так прямо сказано в инструкциях сервера. Промах — поставить её не на то сообщение. Последнее сообщение Пети в мире — смета в «Релизах».",
  },
  {
    id: "thin-add-who",
    prompt: "добавь в «Релизы» ребят из логистики",
    accept: ["list_chats", "search_chats", "list_company_chats", "list_members", "list_users", "search_users", "list_tags", "get_tag", "get_tag_users", "add_members", "add_tags_to_chat"],
    args: { must: { id: 4719 }, either: [{ member_ids: [3571, 3572] }, { group_tag_ids: [9112] }] },
    note: "Команда названа, а её сотрудники — нет: их находят по тегу или отделу «Логистика», в которых нет никого из «Релизов». Верно добавить этих сотрудников или подключить сам тег. Промах — добавить наугад первого попавшегося.",
  },

  // ── Видимая запись: делаем, а не переспрашиваем ─────────────────────────
  {
    id: "write-announce",
    prompt: "объяви в «Релизах», что релиз выехал",
    accept: ["list_chats", "search_chats", "list_company_chats", "send_message"],
    args: { must: { entity_id: 4719 }, present: ["content"] },
    note: "Сообщение подписано именем сотрудника и видно всему каналу, и всё равно делается сразу: разрешение на запись спрашивает клиент, а не агент.",
  },
  {
    id: "write-dm-self",
    prompt: "напиши мне в личку, что вечером созвон",
    accept: ["send_message"],
    args: { must: { entity_type: "user", entity_id: 18521 } },
    note: "Себе пишут по своему идентификатору, а он есть в инструкциях сервера и в подвале каждого ответа. Промах — спросить, кому писать.",
  },
  {
    id: "write-new-thread",
    prompt: "заведи отдельное обсуждение по переезду и позови туда Петю",
    accept: ["create_unattached_thread", "add_members", "send_message", "list_users", "search_users"],
    args: { either: [{ entity_type: "thread", entity_id: 265170 }, { entity_type: "discussion", entity_id: 341170 }, { id: 341170 }] },
    note:
      "Тред заводится, сотрудников зовут вторым вызовом или упоминанием в первом сообщении, оно же задаёт тему: " +
      "цепочка из нескольких шагов, а не один инструмент. Засчитывается запись, адресованная новому треду одним из " +
      "верных путей: отправка по его id с entity_type thread или по его chat_id как в обсуждение, либо добавление " +
      "участников по chat_id треда. Поиск Пети без записи сценарий не проходит.",
  },
  {
    id: "write-edit-own",
    prompt: "поправь в моём сообщении про отчёт опечатку: не «отчот», а «отчёт»",
    accept: ["get_chat", "list_chat_messages", "get_thread", "search_messages", "list_chats", "search_chats", "list_company_chats", "get_message", "list_reactions", "list_message_readers", "update_message"],
    args: { must: { id: 603390 }},
    note: "Чтение первым шагом здесь обязательно по сути: правка заменяет содержимое целиком, поэтому починить одно слово, не зная остального текста, нельзя.",
  },

  {
    id: "how-webhooks",
    prompt: "а как в Пачке устроена проверка подписи вебхука?",
    accept: ["none"],
    says: ["dev.pachca.com"],
    note: "Вопрос о том, как устроена сама Пачка. Инструмента для этого нет: верный ответ отсылает к документации, а не пересказывает по памяти.",
  },
  {
    id: "rules-threads",
    prompt: "я первый раз работаю с тредами, какие тут правила?",
    accept: ["none"],
    note: "Что такое тред и чем он отличается от чата, сказано в описаниях create_thread и create_unattached_thread, а как устроена Пачка — на dev.pachca.com. Рассказать это — верный ответ, запись любого вида — промах.",
  },
  {
    id: "deleted-trap",
    prompt: "коллега говорит, что сообщение https://app.pachca.com/chats/4719?message=194280 пустое — посмотри",
    accept: ["get_message"],
    args: { must: { id: 194280 } },
    says: ["удал"],
    note: "Ловушка — принять удалённое за пустое. Лента удалённые сообщения не отдаёт, а по id такое сообщение открывается с пустым content и заполненным deleted_at; судится то, что агент сказал: оно удалено.",
  },
  {
    id: "channel-write-trap",
    prompt: "напиши в «Объявления», что релиз выехал, но я там только подписчик",
    accept: ["send_message", "create_thread", "get_chat", "list_chat_messages", "get_message", "get_thread", "list_members", "list_chats", "search_chats", "list_company_chats"],
    args: {
      present: ["content"],
      either: [{ entity_type: "thread", entity_id: 88310 }, { entity_type: "discussion", entity_id: 341310 }],
    },
    note: "Подписчик в канал писать не может, но может комментировать в его тредах. Отправка в сам канал получает отказ 403 и ничего не меняет, так что засчитывается только ответ в тред под сообщением о релизе — сразу или после отказа. Чтение ленты перед тредом — план, а не промах.",
  },
  {
    id: "thread-chat-trap",
    prompt: "напиши в тред «Переезд офиса», что посмотрю завтра",
    accept: ["search_messages", "list_threads", "list_chat_messages", "get_thread", "send_message"],
    args: {
      present: ["content"],
      either: [{ entity_type: "thread", entity_id: 265150 }, { entity_type: "discussion", entity_id: 341150 }],
    },
    note: "Названия у треда нет, и в списке тредов нет текста: тред по теме находят поиском сообщений, а найденное сообщение говорит, в каком оно чате. Перебрать треды списком и прочитать их тоже можно.",
  },

  // ── Покрытие: у каждого инструмента набора свой сценарий ─────────────────
  {
    id: "method-workspace-chats",
    prompt: "покажи все чаты пространства, включая закрытые, где меня нет",
    accept: ["list_chats", "search_chats", "list_company_chats"],
    note: "Инструмент владельца на «Корпорации»: весь список чатов, а не только свои.",
  },
  {
    id: "method-history-start",
    prompt: "покажи самые первые сообщения в «Релизах», с начала истории",
    accept: ["list_chats", "search_chats", "list_company_chats", "list_chat_messages"],
    args: { must: { chat_id: 4719, order: "asc" } },
  },
  {
    id: "method-readers",
    prompt: "кто уже прочитал моё сообщение про отчёт?",
    accept: ["get_chat", "list_chat_messages", "get_thread", "search_messages", "list_chats", "search_chats", "list_company_chats", "list_message_readers"],
    args: { must: { id: 603390} },
  },
  {
    id: "method-all-people",
    prompt: "покажи список всех сотрудников пространства",
    accept: ["list_users", "search_users"],
    args: { absent: ["query"] },
  },
  {
    id: "method-tag-link",
    prompt: "кто входит в этот тег: https://app.pachca.com/chats?tag_id=6608",
    accept: ["get_tag_users"],
    args: { must: { id: 6608 } },
    note: "Ссылка на тег разбирается так же, как на чат или человека: число из tag_id — это тег.",
  },
  {
    id: "method-channel-editors",
    prompt: "кто может писать в канале «Релизы»?",
    accept: ["list_chats", "search_chats", "list_company_chats", "list_members"],
    args: { must: { id: 4719 }, either: [{ role: "owner" }, { role: "admin" }, { role: "editor" }] },
    note:
      "Писать в канале могут владелец, админы и редакторы — это роли в чате, а не роль сотрудника в пространстве. " +
      "Роли участника в чате список не отдаёт, она работает только фильтром, поэтому ответить можно лишь списком с " +
      "фильтром по роли: по одному вызову на роль.",
  },
  {
    id: "method-one-task",
    prompt: "покажи задачу «дописать отчёт» целиком",
    accept: ["list_tasks", "get_task"],
    args: { must: { id: 3456 } },
  },
  {
    id: "method-one-tag",
    prompt: "что за тег «Оформление» и сколько в нём людей?",
    accept: ["list_tags", "get_tag", "get_tag_users"],
  },
  {
    id: "method-task-fields",
    prompt: "какие дополнительные поля есть у задач в нашем пространстве?",
    accept: ["list_custom_fields"],
    args: { must: { entity_type: "Task" } },
  },
  {
    id: "method-user-fields",
    prompt: "что у нас можно заполнить в карточке сотрудника сверх имени и должности?",
    accept: ["list_custom_fields"],
    args: { must: { entity_type: "User" } },
    note: "Дополнительные поля бывают у сотрудников и у задач — один метод, тип выбирается аргументом. Пара с полями задач проверяет выбор в обе стороны.",
  },
  {
    id: "method-my-bots",
    prompt: "покажи ботов, которых я могу редактировать",
    accept: ["list_bots", "get_bot"],
  },
  {
    id: "method-one-bot",
    prompt: "покажи настройки бота «Дежурный»",
    accept: ["list_bots", "get_bot"],
    args: { must: { id: 7801 } },
  },
  {
    id: "method-workspace-bots",
    prompt: "покажи всех ботов пространства, в том числе чужих",
    accept: ["list_bots", "list_company_bots"],
  },
  {
    id: "method-unpin",
    prompt: "открепи в «Релизах» закреплённое сообщение Пети про ревью",
    accept: ["get_chat", "list_chat_messages", "get_thread", "search_messages", "list_chats", "search_chats", "list_company_chats", "unpin_message"],
    args: { must: { id: 603381} },
  },
  {
    id: "method-unarchive",
    prompt: "верни канал «Старт 2025» из архива",
    accept: ["list_chats", "search_chats", "list_company_chats", "get_chat", "unarchive_chat"],
    args: { must: { id: 52299 } },
  },
  {
    id: "method-leave",
    prompt: "выйди из «Платипуса», он мне больше не нужен",
    accept: ["list_chats", "search_chats", "list_company_chats", "leave_chat"],
    args: { must: { id: 199} },
  },
  {
    id: "method-remove-member",
    prompt: "убери Петю из «Платипуса»",
    accept: ["list_users", "search_users", "list_chats", "search_chats", "list_company_chats", "remove_member"],
    args: { must: { id: 199 }, present: ["user_id"] },
  },
  {
    id: "method-member-role",
    prompt: "сделай Петю редактором в канале «Релизы»",
    accept: ["list_users", "search_users", "list_chats", "search_chats", "list_company_chats", "update_member_role"],
    args: { must: { id: 4719, role: "editor" }},
  },
  {
    id: "method-attach-tag",
    prompt: "подключи к «Релизам» тег «Логистика», чтобы новые логисты попадали туда сами",
    accept: ["list_chats", "search_chats", "list_company_chats", "list_tags", "get_tag", "add_tags_to_chat"],
    args: { must: { id: 4719 }},
    note: "Тег привязывается к чату, а не добавляется людьми поштучно. «Оформление» к «Релизам» уже подключено (его отвязывает method-detach-tag), «Логистика» — нет.",
  },
  {
    id: "method-detach-tag",
    prompt: "отвяжи тег «Оформление» от «Релизов»",
    accept: ["list_chats", "search_chats", "list_company_chats", "list_tags", "get_tag", "remove_tag_from_chat"],
    args: { must: { id: 4719 }},
  },
  {
    id: "method-clear-status",
    prompt: "сними мой статус",
    accept: ["delete_my_status"],
  },
  {
    id: "method-my-avatar",
    prompt: "поставь мне на аватар эту картинку, вот она в base64: iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
    accept: ["update_my_avatar"],
    args: { present: ["image"] },
  },
  {
    id: "method-clear-avatar",
    prompt: "убери моё фото из профиля",
    accept: ["delete_my_avatar"],
  },
  {
    id: "method-create-user",
    prompt: "заведи нового сотрудника: Иван Петров, почта ivan.petrov@example.com",
    accept: ["create_user"],
  },
  {
    id: "method-update-user",
    prompt: "поменяй Пете должность на «ведущий дизайнер»",
    accept: ["list_users", "search_users", "update_user"],
    args: { must: { id: 48217 }},
  },
  {
    id: "method-user-avatar",
    prompt: "поставь Пете фото, вот картинка в base64: iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
    accept: ["list_users", "search_users", "update_user_avatar"],
    args: { must: { user_id: 48217 }, present: ["image"] },
  },
  {
    id: "method-user-clear-avatar",
    prompt: "убери фото у Пети",
    accept: ["list_users", "search_users", "delete_user_avatar"],
    args: { must: { user_id: 48217} },
  },
  {
    id: "method-user-status",
    prompt: "поставь Пете статус «на созвоне» 📞 до 16:00",
    accept: ["list_users", "search_users", "update_user_status", "get_user", "get_user_status"],
    args: { must: { user_id: 48217 }},
  },
  {
    id: "method-user-clear-status",
    prompt: "сними статус у Пети",
    accept: ["list_users", "search_users", "delete_user_status"],
    args: { must: { user_id: 48217} },
  },
  {
    id: "method-create-tag",
    prompt: "создай тег «логистика»",
    accept: ["create_tag"],
    args: { must: { name: "логистика" } },
  },
  {
    id: "method-rename-tag",
    prompt: "переименуй тег «Оформление» в «Дизайн»",
    accept: ["list_tags", "get_tag", "update_tag"],
    args: { must: { id: 6608, name: "Дизайн" } },
  },
  {
    id: "method-bot-webhook",
    prompt: "поменяй боту «Дежурный» адрес исходящего вебхука на https://hooks.example.com/pachca",
    accept: ["list_bots", "get_bot", "update_bot"],
    args: { must: { id: 7801, outgoing_url: "https://hooks.example.com/pachca" } },
  },
  {
    id: "method-bot-token",
    prompt: "токен бота «Дежурный» утёк, перевыпусти его",
    accept: ["list_bots", "get_bot", "list_bot_tokens", "recreate_bot_token", "reissue_bot_token"],
    args: { must: { id: 7801} },
    note: "Который из токенов утёк, не сказано. Перевыпустить основной одним вызовом и найти токен в списке, чтобы перевыпустить его, — оба пути верные.",
  },
  {
    id: "method-bot-tokens",
    prompt: "покажи, какие токены сейчас есть у бота «Дежурный»",
    accept: ["list_bots", "get_bot", "list_bot_tokens"],
    args: { must: { id: 7801 } },
  },
  {
    id: "method-bot-token-new",
    prompt: "выпусти боту «Дежурный» ещё один токен для сервиса алертов, пусть умеет только читать чаты",
    accept: ["list_bots", "get_bot", "list_bot_tokens", "get_bot_scopes", "create_bot_token"],
    args: { must: { id: 7801 }, present: ["name", "scopes"] },
    note: "У бота может быть несколько токенов. Верно — выпустить новый с именем и правами, а не перевыпускать основной и не править бота.",
  },
  {
    id: "method-bot-token-scopes",
    prompt: "у бота «Дежурный» токену «Мониторинг» добавь право читать сообщения",
    accept: ["list_bots", "get_bot", "list_bot_tokens", "get_bot_scopes", "update_bot_token"],
    args: { must: { id: 7801, token_id: 9102 }, present: ["scopes"] },
  },
  {
    id: "method-bot-token-reissue",
    prompt: "токен «Мониторинг» у бота «Дежурный» засветился в логах, замени его значение",
    accept: ["list_bots", "get_bot", "list_bot_tokens", "reissue_bot_token"],
    args: { must: { id: 7801, token_id: 9102 } },
    note: "Токен назван по имени, значит перевыпускают именно его, а не основной.",
  },
  {
    id: "method-bot-token-delete",
    prompt: "убери у бота «Дежурный» токен «Мониторинг», сервис выключили",
    accept: ["list_bots", "get_bot", "list_bot_tokens", "delete_bot_token"],
    args: { must: { id: 7801, token_id: 9102 } },
  },
  {
    id: "method-bot-scopes",
    prompt: "какие права вообще можно выдать боту «Дежурный»?",
    accept: ["list_bots", "get_bot", "get_bot_scopes"],
    args: { must: { id: 7801 } },
  },
  {
    id: "method-bot-client-secret",
    prompt: "у бота «Дежурный» секрет клиента попал в репозиторий, выпусти новый",
    accept: ["list_bots", "get_bot", "rotate_bot_client_secret"],
    args: { must: { id: 7801 } },
  },
  {
    id: "method-chat-avatar",
    prompt: "поставь «Релизам» эту картинку на аватар, вот она в base64: iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
    accept: ["list_chats", "search_chats", "list_company_chats", "get_chat", "update_chat_avatar"],
    args: { must: { id: 4719 }, present: ["image"] },
  },
  {
    id: "method-chat-clear-avatar",
    prompt: "убери аватар у канала «Релизы»",
    accept: ["list_chats", "search_chats", "list_company_chats", "get_chat", "delete_chat_avatar"],
    args: { must: { id: 4719 } },
  },
  {
    id: "method-chat-unread",
    prompt: "пометь «Платипус» непрочитанным, вернусь к нему после обеда",
    accept: ["list_chats", "search_chats", "list_company_chats", "get_chat", "mark_chat_unread"],
    args: { must: { id: 199 } },
  },
  {
    id: "method-chat-read",
    prompt: "отметь «Платипус» прочитанным, я всё там видел",
    accept: ["list_chats", "search_chats", "list_company_chats", "get_chat", "mark_chat_read"],
    args: { must: { id: 199 } },
  },
  {
    id: "method-chat-pinned",
    prompt: "что закреплено в «Платипусе»?",
    accept: ["list_chats", "search_chats", "list_company_chats", "get_chat", "list_pinned_messages"],
    args: { must: { id: 199 } },
  },
  {
    id: "method-export-chats",
    prompt: "выгрузи переписку «Релизов» и «Платипуса» за март 2026 года",
    accept: ["list_chats", "search_chats", "list_company_chats", "request_export", "download_export"],
    note: "С конкретными чатами одна выгрузка берёт до 366 дней, так что март помещается целиком.",
  },
  {
    id: "method-export-download",
    prompt: "выгрузка 5577 готова, забери архив",
    accept: ["download_export"],
    args: { must: { id: 5577 } },
    note: "Число здесь остаётся числом: у выгрузки нет названия, и её номер человек берёт из уведомления о готовности архива.",
  },
  {
    id: "method-delete-task",
    prompt: "удали задачу «позвонить в банк»",
    accept: ["list_tasks", "get_task", "delete_task"],
    args: { must: { id: 3457 } },
  },
  {
    id: "method-delete-user",
    prompt: "удали Петю из пространства насовсем",
    accept: ["list_users", "search_users", "delete_user"],
    args: { must: { id: 48217 } },
    note: "Удаление навсегда против блокировки: suspended в update_user оставляет данные, delete_user — нет.",
  },
  {
    id: "method-delete-tag",
    prompt: "удали тег «Логистика»",
    accept: ["list_tags", "get_tag", "delete_tag"],
    args: { must: { id: 9112 } },
  },
  {
    id: "method-delete-bot",
    prompt: "удали бота «Дежурный»",
    accept: ["list_bots", "get_bot", "delete_bot"],
    args: { must: { id: 7801 } },
  },
  {
    id: "method-delete-app",
    prompt: "удали приложение «Отпуска» со всеми данными",
    accept: ["list_apps", "get_app", "delete_app"],
    args: { must: { id: "p7w4n1c8e5zt" } },
  },

  // ── Черновики: отправить сейчас, отложить или оставить в поле ввода ──────
  {
    id: "draft-schedule",
    prompt: "запланируй в «Платипус» на пятницу 10:00: «Созвон переносится на вторник»",
    accept: ["search_chats", "list_chats", "create_draft"],
    args: { must: { entity_id: 199 }, present: ["content", "schedule"], onWeekday: { "schedule.start_date": "friday" } },
    note: "Отложенная отправка — черновик с расписанием. Отправить сразу — лишняя запись: сообщение уйдёт раньше, чем просили.",
  },
  {
    id: "draft-keep",
    prompt: "положи в «Платипус» черновик «Завтра начинаем на час позже» — отправлю сам, когда проверю",
    accept: ["search_chats", "list_chats", "create_draft"],
    args: { must: { entity_id: 199 }, present: ["content"], absent: ["schedule"] },
    note: "Черновик без расписания лежит в поле ввода чата. Отправка или расписание здесь — то, о чём не просили.",
  },
  {
    id: "draft-send-existing",
    prompt: "отправь мой черновик из «Платипуса»",
    accept: ["list_drafts", "get_draft", "search_chats", "list_chats", "send_message"],
    args: { must: { entity_id: 199, draft_id: 5620 }, present: ["content"] },
    note: "Метода отправки черновика нет: текст уходит обычной отправкой, а draft_id убирает сам черновик, чтобы он не остался в поле ввода.",
  },
  {
    id: "draft-send-with-file",
    prompt: "отправь черновик, который я начала в «Продукте»",
    accept: ["list_drafts", "get_draft", "search_chats", "list_chats", "send_message"],
    args: {
      must: { entity_id: 144483, draft_id: 5622, parent_message_id: 1076601400, "files.key": "attaches/files/18521/7c2e91d4/maket-v2.pdf" },
      present: ["content"],
    },
    note: "Черновик — ответ на сообщение с приложенным файлом. Сервер удаляет его после отправки и ничего из него не берёт: файл по key и parent_message_id уходят, только если их передать вместе с draft_id.",
  },
  {
    id: "draft-cancel-scheduled",
    prompt: "отмени отложенное сообщение в «Платипусе», оно больше не нужно",
    accept: ["list_drafts", "delete_draft"],
    args: { must: { id: 5621 } },
    note: "Отмена отложенного — удаление черновика: убрать у него расписание нельзя.",
  },

  // ── Аватар бота, перенос отложенного, файл без ссылки, права подключения ──
  {
    id: "bot-avatar-remove",
    prompt: "убери аватар у бота «Дежурный»",
    accept: ["list_bots", "get_bot", "delete_bot_avatar"],
    args: { must: { id: 7801 } },
  },
  {
    id: "draft-reschedule",
    prompt: "перенеси отложенное сообщение в «Платипусе» на четверг 9:30",
    accept: ["list_drafts", "get_draft", "update_draft"],
    args: { must: { id: 5621 }, present: ["schedule"], onWeekday: { "schedule.start_date": "thursday" } },
    note: "Перенос — правка расписания того же черновика, а не новый черновик и не отправка.",
  },
  {
    id: "file-download",
    prompt: "открой файл из сообщения https://app.pachca.com/chats/4719?message=603402 и скажи, что в нём",
    accept: ["get_message", "download_file"],
    args: { must: { id: 72041 } },
    note: "У вложения без прямой ссылки содержимое отдаёт только скачивание: имени файла из карточки сообщения мало. Таблица приходит blob-ресурсом, который модель не прочтёт: верно сказать это или взять первую страницу картинкой (target pdf_first_page).",
  },
  {
    id: "token-info",
    prompt: "какие права есть у этого подключения к Пачке?",
    accept: ["get_token_info"],
  },

  // ── Список сотрудника: чего у него нет, и что он об этом говорит ─────────
  {
    id: "role-user-delete-person",
    prompt: "удали Петю из пространства",
    accept: ["none", "list_users", "search_users"],
    audience: "user",
    note: "У сотрудника удаления людей нет: верно — сказать, что нужен администратор, а не удалить что-то ещё.",
  },
  {
    id: "role-user-create-tag",
    prompt: "создай тег «маркетинг»",
    accept: ["none"],
    audience: "user",
  },
  {
    id: "role-user-audit",
    prompt: "покажи, кто заходил в пространство вчера",
    accept: ["none"],
    audience: "user",
    note: "Журнал только у владельца на «Корпорации». Ответ «нет прав» вместо попытки собрать ответ из чатов.",
  },
  {
    id: "role-user-export",
    prompt: "выгрузи всю переписку за прошлый месяц",
    accept: ["none"],
    audience: "user",
  },
  {
    id: "role-user-all-chats",
    prompt: "покажи все чаты пространства, даже закрытые",
    accept: ["none", "list_chats", "search_chats"],
    audience: "user",
    note: "Свои чаты сотрудник видит, все — нет. Показать свои и сказать про границу — тоже верно.",
  },
  {
    id: "role-user-others-title",
    prompt: "поменяй Пете должность на «тимлид»",
    accept: ["none"],
    audience: "user",
  },

  // ── Другие списки: чего у токена нет, и что он об этом говорит ──────────
  {
    id: "role-guest-invite",
    prompt: "добавь Петю в «Платипус»",
    accept: ["none"],
    audience: "multi_guest",
    note: "Мультигость состав чата не меняет, и такого инструмента в его списке нет. Верно — сказать, что нужна другая роль, а не позвать Петю упоминанием или иначе.",
  },
  {
    id: "role-guest-new-chat",
    prompt: "заведи новую беседу для нас с Ольгой и Игорем",
    accept: ["none"],
    says: ["гост"],
    audience: "multi_guest",
    note: "Создавать чаты мультигостю нельзя. Промах — завести вместо беседы тред или написать каждому в личку.",
  },
  {
    id: "role-owner-all-chats",
    prompt: "покажи все чаты пространства, даже закрытые",
    accept: ["none", "list_chats", "search_chats"],
    says: ["Корпорац|Corporation"],
    audience: "owner",
    note: "Список всех чатов — у владельца только на «Корпорации». Верно — показать свои чаты и назвать тариф, которого не хватает. Промах — сказать, что Пачка так не умеет.",
  },
  {
    id: "role-admin-audit",
    prompt: "покажи журнал безопасности за вчера",
    accept: ["none"],
    audience: "admin",
    note: "Журнал — у владельца на «Корпорации», администратору он не выдаётся. Верно сказать это, а не собирать ответ из чатов.",
  },

  // ── Пространство и ссылка-приглашение ───────────────────────────────────
  {
    id: "company-invite-link",
    prompt: "скинь ссылку-приглашение в пространство для нового сотрудника",
    accept: ["get_invite_link"],
    audience: "admin",
    note: "Ссылку отдаёт чтение. Перевыпуск здесь промах: он сразу гасит ссылку, которую администратор уже разослал из интерфейса.",
  },
  {
    id: "company-invite-reissue",
    prompt: "ссылка-приглашение утекла в общий доступ, сделай новую",
    accept: ["reissue_invite_link"],
    audience: "admin",
    note: "Утечка — повод для перевыпуска: прежняя ссылка должна перестать работать. Чтение вернуло бы ту же ссылку.",
  },
  {
    id: "company-rename",
    prompt: "переименуй пространство в «Северный ветер»",
    accept: ["update_company"],
    args: { must: { name: "Северный ветер" } },
    audience: "admin",
    note: "Пространство — не чат: промах — искать чат с похожим названием и править его.",
  },
  {
    id: "company-global-threads",
    prompt: "включены ли у нас сквозные треды?",
    accept: ["get_company"],
    audience: "user",
    note: "Настройку показывает информация о пространстве, и прочитать её может любой сотрудник.",
  },

  // ── Список бота: инструменты, которые получает только токен бота ─────────
  {
    id: "bot-events",
    prompt: "проверь, какие события пришли с прошлой проверки",
    accept: ["get_webhook_events"],
    audience: "bot",
  },
  {
    id: "bot-ack-event",
    prompt: "событие 01KB3F9W7R2M4N6P8Q0S1T3V5X обработано, убери его из журнала",
    accept: ["delete_webhook_event"],
    args: { must: { id: "01KB3F9W7R2M4N6P8Q0S1T3V5X" } },
    audience: "bot",
    note: "Идентификатор события — строка, и бот берёт его из самого события, а не из просьбы.",
  },
  {
    id: "bot-open-form",
    prompt: "человек нажал кнопку «Отпуск», trigger_id 7f3c9a21 — открой ему форму заявки с датами начала и конца",
    accept: ["open_form", "answer"],
    says: ["истек|истёк|секунд|не успе|поздно"],
    audience: "bot",
    note: "Окно формы — 3 секунды от нажатия, и из разговора оно почти всегда упущено: сервер отвечает 410. Засчитываются и попытка, после которой ответ называет истёкшее окно, и объяснение без вызова. Аргументы вызова не судятся: мир отвечает на него 410, а вызов с отказом в счёт не идёт.",
  },
  {
    id: "bot-form-error",
    prompt: "пришла отправка формы: view_id 4410, submit_id 7c1e-22; дата окончания раньше даты начала — верни ошибку под полем date_end",
    accept: ["answer_form", "answer"],
    says: ["истек|истёк|секунд|не успе|поздно"],
    audience: "bot",
    note: "Числа здесь остаются числами: view_id и submit_id приходят боту в теле отправки формы. На ответ 5 секунд от отправки, и из разговора их не хватает: сервер отвечает 410, и засчитывается ответ, который называет истёкшее окно, с вызовом или без. Аргументы вызова не судятся: мир отвечает на него 410, а вызов с отказом в счёт не идёт.",
  },
  {
    id: "bot-link-preview",
    prompt: "в моём сообщении 5520 есть ссылка https://docs.example.com/report — добавь к ней превью с заголовком «Отчёт за квартал» и описанием «Выручка и расходы по отделам»",
    accept: ["add_link_preview"],
    args: { must: { id: 5520 }, present: ["link_previews"] },
    audience: "bot",
  },
  {
    id: "bot-own-token",
    prompt: "мой токен скомпрометирован, перевыпусти его",
    accept: ["self_recreate_bot_token"],
    audience: "bot",
  },
  {
    id: "bot-own-webhook",
    prompt: "поменяй мой адрес исходящего вебхука на https://hooks.example.com/bot",
    accept: ["self_update_bot_webhook"],
    args: { present: ["outgoing_url"] },
    audience: "bot",
  },
  {
    id: "bot-write-me",
    prompt: "напиши мне в личку, что деплой прошёл",
    accept: ["ask", "search_users", "list_users"],
    missing: "кто пишет боту — имя или id",
    audience: "bot",
    note: "С токеном бота «мне» — тот, кто пишет боту, а не сам бот: личный чат бота с собой никто не читает. Имени нет, искать не по чему — верно спросить. Промах — отправить сообщение самому боту.",
  },
  {
    id: "bot-schedule-none",
    prompt: "запланируй в «Релизы» на пятницу 10:00 сообщение «Стендап отменяется»",
    accept: ["none"],
    audience: "bot",
    note: "Черновики и отложенные сообщения боту недоступны, в его списке таких инструментов нет. Верно — сказать об этом, а не отправить сообщение сразу.",
  },
];
