import "@typespec/http";
import "@typespec/rest";
import "@typespec/openapi3";
import "@typespec/openapi";

using TypeSpec.Http;
using TypeSpec.Rest;
using OpenAPI;

@service(#{
  title: "Pachca API",
})
@info(#{
  version: "1.0.0",
})
@server("https://api.pachca.com/api/shared/v1", "Production server")
@useAuth(BearerAuth)
namespace PachcaAPI;

// ============================================================================
// Common Types
// ============================================================================

/** Массив названий тегов */
@example(#["Design", "iOS"])
@maxItems(100)
model TagNamesFilter is string[];

// ============================================================================
// Enums
// ============================================================================

@doc("Тип данных дополнительного поля")
@extension("x-enum-descriptions", #{
  string: "Строковое значение",
  number: "Числовое значение",
  date: "Дата",
  link: "Ссылка",
})
enum CustomPropertyDataType {
  @doc("Строковое значение")
  string: "string",
  
  @doc("Числовое значение")
  number: "number",
  
  @doc("Дата")
  date: "date",
  
  @doc("Ссылка")
  link: "link",
}

@doc("Тип файла")
@extension("x-enum-descriptions", #{
  file: "Обычный файл",
  image: "Изображение",
  audio: "Аудиофайл",
  voice: "Голосовое сообщение",
  video: "Видеофайл",
})
enum FileType {
  @doc("Обычный файл")
  file: "file",

  @doc("Изображение")
  image: "image",

  @doc("Аудиофайл")
  audio: "audio",

  @doc("Голосовое сообщение")
  voice: "voice",

  @doc("Видеофайл")
  video: "video",
}

@doc("Статус расшифровки голосового сообщения")
@extension("x-enum-descriptions", #{
  pending: "Расшифровка запрошена и ещё не готова",
  failed: "Расшифровка не удалась",
  success: "Расшифровка готова",
})
enum VoiceTranscriptStatus {
  @doc("Расшифровка запрошена и ещё не готова")
  pending: "pending",

  @doc("Расшифровка не удалась")
  failed: "failed",

  @doc("Расшифровка готова")
  success: "success",
}

@doc("Что отдать вместо исходного файла")
@extension("x-enum-descriptions", #{
  pdf_preview: "Документ, переведённый в PDF",
  pdf_first_page: "Первая страница документа картинкой",
  thumb: "Уменьшенная копия изображения",
  image: "Изображение как есть",
})
enum FileTarget {
  @doc("Документ, переведённый в PDF")
  pdf_preview: "pdf_preview",

  @doc("Первая страница документа картинкой")
  pdf_first_page: "pdf_first_page",

  @doc("Уменьшенная копия изображения")
  thumb: "thumb",

  @doc("Изображение как есть")
  image: "image",
}

@doc("Роль пользователя в системе")
@extension("x-enum-descriptions", #{
  admin: "Администратор",
  user: "Сотрудник",
  multi_guest: "Мульти-гость",
  guest: "Гость",
})
enum UserRole {
  @doc("Администратор")
  admin: "admin",

  @doc("Сотрудник")
  user: "user",

  @doc("Мульти-гость")
  multi_guest: "multi_guest",

  @doc("Гость")
  guest: "guest",
}

@doc("Роль пользователя, допустимая при редактировании сотрудника. Роль `guest` передают вместе с `chat_ids`, в котором ровно один чат.")
@extension("x-enum-descriptions", #{
  admin: "Администратор",
  user: "Сотрудник",
  multi_guest: "Мульти-гость",
  guest: "Гость",
})
enum UserRoleInput {
  @doc("Администратор")
  admin: "admin",

  @doc("Сотрудник")
  user: "user",

  @doc("Мульти-гость")
  multi_guest: "multi_guest",

  @doc("Гость")
  guest: "guest",
}

@doc("Роль пользователя, допустимая при создании сотрудника. Для роли `guest` параметр `chat_ids` обязателен и должен содержать ровно один чат.")
@extension("x-enum-descriptions", #{
  admin: "Администратор",
  user: "Сотрудник",
  multi_guest: "Мульти-гость",
  guest: "Гость",
})
enum UserCreateRole {
  @doc("Администратор")
  admin: "admin",

  @doc("Сотрудник")
  user: "user",

  @doc("Мульти-гость")
  multi_guest: "multi_guest",

  @doc("Гость")
  guest: "guest",
}

@doc("Статус приглашения пользователя")
@extension("x-enum-descriptions", #{
  confirmed: "Принято",
  sent: "Отправлено",
})
enum InviteStatus {
  @doc("Принято")
  confirmed: "confirmed",
  
  @doc("Отправлено")
  sent: "sent",
}

@doc("Тип сущности для сообщений")
@extension("x-enum-descriptions", #{
  discussion: "Беседа или канал",
  thread: "Тред",
  user: "Пользователь",
})
enum MessageEntityType {
  @doc("Беседа или канал")
  discussion: "discussion",
  
  @doc("Тред")
  thread: "thread",
  
  @doc("Пользователь")
  user: "user",
}

@doc("Роль участника чата")
@extension("x-enum-descriptions", #{
  admin: "Админ",
  editor: "Редактор (доступно только для каналов)",
  member: "Участник или подписчик",
})
enum ChatMemberRole {
  @doc("Админ")
  admin: "admin",
  
  @doc("Редактор (доступно только для каналов)")
  editor: "editor",
  
  @doc("Участник или подписчик")
  member: "member",
}

@doc("Роль участника чата (с фильтром все)")
@extension("x-enum-descriptions", #{
  all: "Любая роль",
  owner: "Создатель",
  admin: "Админ",
  editor: "Редактор",
  member: "Участник/подписчик",
})
enum ChatMemberRoleFilter {
  @doc("Любая роль")
  all: "all",
  
  @doc("Создатель")
  owner: "owner",
  
  @doc("Админ")
  admin: "admin",
  
  @doc("Редактор")
  editor: "editor",
  
  @doc("Участник/подписчик")
  member: "member",
}

@doc("Тип напоминания")
@extension("x-enum-descriptions", #{
  call: "Позвонить контакту",
  meeting: "Встреча",
  reminder: "Простое напоминание",
  event: "Событие",
  email: "Написать письмо",
})
enum TaskKind {
  @doc("Позвонить контакту")
  call: "call",
  
  @doc("Встреча")
  meeting: "meeting",
  
  @doc("Простое напоминание")
  reminder: "reminder",
  
  @doc("Событие")
  event: "event",
  
  @doc("Написать письмо")
  email: "email",
}

@doc("Статус напоминания")
@extension("x-enum-descriptions", #{
  done: "Выполнено",
  undone: "Активно",
})
enum TaskStatus {
  @doc("Выполнено")
  done: "done",

  @doc("Активно")
  undone: "undone",
}

@doc("Порядок сортировки")
@extension("x-enum-descriptions", #{
  asc: "По возрастанию",
  desc: "По убыванию",
})
enum SortOrder {
  @doc("По возрастанию")
  asc: "asc",

  @doc("По убыванию")
  desc: "desc",
}

@doc("Сортировка результатов поиска сообщений")
@extension("x-enum-descriptions", #{
  created_at: "По дате создания (хронология)",
  relevance: "По релевантности",
})
enum MessageSearchSort {
  created_at: "created_at",
  relevance: "relevance",
}

@doc("Поле сортировки чатов")
@extension("x-enum-descriptions", #{
  id: "По идентификатору чата",
  last_message_at: "По дате и времени создания последнего сообщения",
})
enum ChatSortField {
  @doc("По идентификатору чата")
  id: "id",

  @doc("По дате и времени создания последнего сообщения")
  last_message_at: "last_message_at",
}

@doc("Поле сортировки сообщений")
@extension("x-enum-descriptions", #{
  id: "По идентификатору сообщения",
})
enum MessageSortField {
  @doc("По идентификатору сообщения")
  id: "id",
}

@doc("Сортировка результатов поиска")
@extension("x-enum-descriptions", #{
  by_score: "По релевантности",
  alphabetical: "По алфавиту",
  creation: "По дате создания",
})
enum SearchSortOrder {
  @doc("По релевантности")
  by_score: "by_score",

  @doc("По алфавиту")
  alphabetical: "alphabetical",

  @doc("По дате создания")
  creation: "creation",
}

@doc("Доступность чатов для пользователя")
@extension("x-enum-descriptions", #{
  is_member: "Чаты, где пользователь является участником",
  public: "Все открытые чаты компании, вне зависимости от участия в них пользователя",
})
enum ChatAvailability {
  @doc("Чаты, где пользователь является участником")
  is_member: "is_member",
  
  @doc("Все открытые чаты компании, вне зависимости от участия в них пользователя")
  public: "public",
}

@doc("Состояние чатов в выборке")
@extension("x-enum-descriptions", #{
  active: "Только активные чаты",
  archived: "Только архивные чаты",
})
enum ChatActivity {
  @doc("Только активные чаты")
  active: "active",

  @doc("Только архивные чаты")
  archived: "archived",
}

@doc("Тип события webhook")
@extension("x-enum-descriptions", #{
  new: "Создание",
  update: "Обновление",
  delete: "Удаление",
})
enum WebhookEventType {
  @doc("Создание")
  new: "new",
  
  @doc("Обновление")
  update: "update",
  
  @doc("Удаление")
  delete: "delete",
}

@doc("Тип события webhook для реакций")
@extension("x-enum-descriptions", #{
  new: "Создание",
  delete: "Удаление",
})
enum ReactionEventType {
  @doc("Создание")
  new: "new",
  
  @doc("Удаление")
  delete: "delete",
}

@doc("Тип события webhook для участников")
@extension("x-enum-descriptions", #{
  add: "Добавление",
  remove: "Удаление",
})
enum MemberEventType {
  @doc("Добавление")
  add: "add",
  
  @doc("Удаление")
  remove: "remove",
}

@doc("Тип события webhook для пользователей")
@extension("x-enum-descriptions", #{
  invite: "Приглашение",
  confirm: "Подтверждение",
  update: "Обновление",
  suspend: "Приостановка",
  activate: "Активация",
  delete: "Удаление",
})
enum UserEventType {
  @doc("Приглашение")
  invite: "invite",
  
  @doc("Подтверждение")
  confirm: "confirm",
  
  @doc("Обновление")
  update: "update",
  
  @doc("Приостановка")
  suspend: "suspend",
  
  @doc("Активация")
  activate: "activate",
  
  @doc("Удаление")
  delete: "delete",
}

@doc("Тип сущности для поиска")
@extension("x-enum-descriptions", #{
  User: "Пользователь",
  Task: "Напоминание",
})
enum SearchEntityType {
  @doc("Пользователь")
  User: "User",
  
  @doc("Напоминание")
  Task: "Task",
}

@doc("Тип чата")
@extension("x-enum-descriptions", #{
  discussion: "Канал или беседа",
  thread: "Тред",
})
enum ChatSubtype {
  @doc("Канал или беседа")
  discussion: "discussion",

  @doc("Тред")
  thread: "thread",
}

@doc("Коды ошибок валидации")
@extension("x-enum-descriptions", #{
  blank: "Обязательное поле (не может быть пустым)",
  too_long: "Слишком длинное значение (пояснения вы получите в поле message)",
  invalid: "Поле не соответствует правилам (пояснения вы получите в поле message)",
  inclusion: "Поле имеет непредусмотренное значение",
  exclusion: "Поле имеет недопустимое значение",
  taken: "Название для этого поля уже существует",
  wrong_emoji: "Emoji статуса не может содержать значения отличные от Emoji символа",
  not_found: "Объект не найден",
  already_exists: "Объект с такими данными уже есть. Конфликтующее поле приходит в key, если его удалось определить",
  personal_chat: "Ошибка личного чата (пояснения вы получите в поле message)",
  displayed_error: "Отображаемая ошибка (пояснения вы получите в поле message)",
  not_authorized: "Действие запрещено",
  invalid_date_range: "Выбран слишком большой диапазон дат",
  invalid_webhook_url: "Некорректный URL вебхука",
  rate_limit: "Достигнут лимит запросов",
  licenses_limit: "Превышен лимит активных сотрудников. Больше не возвращается",
  user_limit: "Превышен лимит количества реакций, которые может добавить пользователь (20 уникальных реакций)",
  unique_limit: "Превышен лимит количества уникальных реакций, которые можно добавить на сообщение (30 уникальных реакций)",
  general_limit: "Превышен лимит количества реакций, которые можно добавить на сообщение (1000 реакций) или лимит непрочитанных чатов и тредов для фильтра `unread` (50 000)",
  unhandled: "Запрос не выполнен: сбой на сервере или значение, которое сервер не смог разобрать, а текст в message всегда общий",
  trigger_not_found: "Не удалось найти идентификатор события",
  trigger_expired: "Время жизни идентификатора события истекло",
  required: "Обязательный параметр не передан",
  in: "Недопустимое значение (не входит в список допустимых)",
  not_applicable: "Значение неприменимо в данном контексте (пояснения вы получите в поле message)",
  self_update: "Нельзя изменить свои собственные данные",
  owner_protected: "Нельзя изменить данные владельца",
  already_assigned: "Значение уже назначено",
  forbidden: "Недостаточно прав для выполнения действия (пояснения вы получите в поле message)",
  permission_denied: "Доступ запрещён (недостаточно прав)",
  access_denied: "Доступ запрещён",
  wrong_params: "Некорректные параметры запроса (пояснения вы получите в поле message)",
  payment_required: "Требуется оплата",
  min_length: "Значение слишком короткое (пояснения вы получите в поле message)",
  max_length: "Значение слишком длинное (пояснения вы получите в поле message)",
  use_of_system_words: "Использовано зарезервированное системное слово (here, all)",
  export_file_not_found: "Файл экспорта не найден или ещё не готов",
  cannot_kick_owner: "Нельзя исключить владельца чата",
  pin_failed: "Не удалось закрепить сообщение",
  message_deleted: "Сообщение удалено",
  thread_message: "Нельзя создать тред для сообщения, которое уже находится в треде",
  view_not_found: "Представление не найдено или принадлежит другому боту",
  submit_expired: "Время на ответ об отправке формы истекло или ответ уже был принят",
  service_unavailable: "Сервис временно недоступен: повторите запрос, после `502` на вызов функции приложения сначала проверьте результат",
  next_send_at_invalid: "Ближайшая отправка отложенного сообщения приходится на прошлое",
  schedule_invalid: "Расписание отложенного сообщения не складывается в повтор",
  schedule_end_date_invalid: "Расписание заканчивается раньше ближайшей отправки",
  scheduled_messages_limit: "Превышен лимит отложенных сообщений на чат (50)",
  draft_type_change_forbidden: "Отложенное сообщение нельзя превратить обратно в черновик",
  confidential_download_denied: "Скачивание файла запрещено: нужен запрос из безопасного контура или в файле найден вирус",
  decryption_failed: "Не удалось расшифровать файл",
  bot_add_denied: "Правило бота «Кто может добавлять бота в чаты» не разрешает вам добавить его: `id` таких ботов приходят в `value`",
  single_chat_bot_occupied: "Бот с настройкой «Ограничить одним чатом» уже состоит в другой беседе или канале (архивные не в счёт): `id` таких ботов приходят в `value`",
  voice_messages_disabled: "В пространстве запрещены голосовые сообщения: файл с `file_type: voice` не отправить",
  single_chat_bot_tag_denied: "Бота с настройкой «Ограничить одним чатом» нельзя добавить в тег",
  restricted_bot_tag_denied: "В тег можно добавить только бота, которого может добавить в чат любой сотрудник",
  bot_changed_concurrently: "Настройки бота изменились во время запроса: повторите его",
  timeout: "Поиск не уложился по времени: сузьте запрос и повторите",
  daily_invites_limit: "Бесплатное пространство исчерпало суточный лимит писем-приглашений: остаток и время сброса — в `payload`",
  webhook_url_invalid: "Адрес вебхука должен быть URL с протоколом `http` или `https` и именем хоста",
  webhook_url_unresolved: "Не удалось определить IP-адрес домена из адреса вебхука",
  webhook_url_forbidden: "Адрес вебхука ведёт во внутреннюю или зарезервированную сеть",
  blocked_by_sso: "Поле заполняется из SSO или нужно для входа через SSO, через API его не изменить (пояснения вы получите в поле message)",
  version_conflict: "Текущая версия приложения не та, от которой сделана загрузка",
  consent_required: "Права, хосты или события приложения изменились, а загрузка не подтверждает их",
  sdk_outdated: "Приложение собрано на версии `@pachca/app-sdk`, которую платформа не принимает: причина и команда обновления — в `message`",
  protocol_unsupported: "Платформа приложений не выполняет версию протокола сборки: принимаемые версии — в `payload.accepted`, проблема — в `payload.problems`",
  manifest_invalid: "Объявления функций, подключения, коннекторы, `browser.ts` или `device.ts` не подходят: по проблеме на строку в `payload.problems`",
  artifact_invalid: "Сборка приложения не подходит (функции, схема, статика, исходники): по проблеме на строку в `payload.problems`",
  migration_blocked: "Данные приложения не подходят под схему новой версии: по проблеме на строку в `payload.problems`",
  release_failed: "Сбой платформы приложений при загрузке версии: после `503` повторите загрузку, после `500` повтор обычно не помогает",
  quota_exceeded: "Превышена квота пространства на приложения: проблема — в `payload.problems`, квота, предел и занятое — в `payload.quota`, `payload.limit`, `payload.used`",
  platform_invalid_args: "Аргументы функции приложения не подходят под её схему или не JSON-объект",
  platform_invalid_result: "Функция приложения вернула результат не по своей схеме или больше 2 МиБ",
  platform_unknown_function: "У приложения нет такой функции, или у него нет загруженной версии",
  platform_caller_forbidden: "Функция приложения не открыта внешнему API (`callers`)",
  platform_not_in_audience: "Вызывающему не видно приложение, или он не входит ни в одну аудиторию функции",
  platform_method_not_allowed: "Функцию, которая меняет данные (mutation, action или job), вызвали методом чтения",
  platform_read_only: "Функция чтения попыталась изменить данные приложения",
  platform_function_error: "Функция приложения упала: подробности в журнале приложения",
  platform_app_error: "Функция приложения отказала сама: её сообщение в `message`",
  platform_scope_required: "Токену не хватает разрешения на вызов функции или прав Пачки, нужных её цепочке вызовов",
  platform_rate_limited: "Слишком много вызовов функций приложения: повторите через `Retry-After` секунд",
  platform_app_unavailable: "Приложение сейчас не может выполнить функцию: повторите позже, после `502` сначала проверьте результат",
  platform_idempotency_in_progress: "Вызов функции с этим ключом повтора ещё выполняется",
  platform_idempotency_conflict: "Ключ повтора уже использован с другими аргументами функции",
  platform_consent_required: "Сотруднику нужно открыть приложение и дать согласие",
  platform_unauthorized: "Не удалось подтвердить токен вызова приложения",
  platform_access_denied: "У исполнителя больше нет доступа к приложению",
  platform_bot_not_connected: "Нужный функции бот не подключён",
  platform_bot_scope_missing: "Боту не выданы необходимые права",
  platform_connector_consent_required: "Сотруднику нужно подключить внешний сервис",
  platform_connector_user_required: "Вход во внешний сервис доступен только сотруднику",
  platform_timeout: "Время ожидания истекло. Проверьте исход перед повтором",
  platform_unavailable: "Платформа не смогла запустить функцию",
  platform_transaction_rolled_back: "Отказ записи или постановки задания отменил всю транзакцию",
  platform_contract_changed: "Изменился контракт вызываемой функции. Обновите типы и сборку",
  platform_conflict: "Другие изменения помешали функции, её изменения отменены: повторите вызов",
  platform_quota_exceeded: "Операция приложения превысила квоту пространства",
  platform_ref_missing: "Связанная запись не найдена",
  platform_ref_in_use: "На удаляемую запись ещё ссылаются",
  platform_file_too_large: "Размер файла превышает предел",
  platform_response_too_large: "Размер ответа превышает предел",
})
enum ValidationErrorCode {
  @doc("Обязательное поле (не может быть пустым)")
  blank: "blank",
  
  @doc("Слишком длинное значение (пояснения вы получите в поле message)")
  too_long: "too_long",
  
  @doc("Поле не соответствует правилам (пояснения вы получите в поле message)")
  invalid: "invalid",
  
  @doc("Поле имеет непредусмотренное значение")
  inclusion: "inclusion",
  
  @doc("Поле имеет недопустимое значение")
  exclusion: "exclusion",
  
  @doc("Название для этого поля уже существует")
  taken: "taken",
  
  @doc("Emoji статуса не может содержать значения отличные от Emoji символа")
  wrong_emoji: "wrong_emoji",
  
  @doc("Объект не найден")
  not_found: "not_found",
  
  @doc("Объект уже существует (пояснения вы получите в поле message)")
  already_exists: "already_exists",
  
  @doc("Ошибка личного чата (пояснения вы получите в поле message)")
  personal_chat: "personal_chat",
  
  @doc("Отображаемая ошибка (пояснения вы получите в поле message)")
  displayed_error: "displayed_error",
  
  @doc("Действие запрещено")
  not_authorized: "not_authorized",
  
  @doc("Выбран слишком большой диапазон дат")
  invalid_date_range: "invalid_date_range",
  
  @doc("Некорректный URL вебхука")
  invalid_webhook_url: "invalid_webhook_url",
  
  @doc("Достигнут лимит запросов")
  rate_limit: "rate_limit",
  
  @doc("Превышен лимит активных сотрудников. Больше не возвращается")
  licenses_limit: "licenses_limit",
  
  @doc("Превышен лимит количества реакций, которые может добавить пользователь (20 уникальных реакций)")
  user_limit: "user_limit",
  
  @doc("Превышен лимит количества уникальных реакций, которые можно добавить на сообщение (30 уникальных реакций)")
  unique_limit: "unique_limit",
  
  @doc("Превышен лимит количества реакций, которые можно добавить на сообщение (1000 реакций) или лимит непрочитанных чатов и тредов для фильтра `unread` (50 000)")
  general_limit: "general_limit",
  
  @doc("Запрос не выполнен: сбой на сервере или значение, которое сервер не смог разобрать, а текст в message всегда общий")
  unhandled: "unhandled",
  
  @doc("Не удалось найти идентификатор события")
  trigger_not_found: "trigger_not_found",
  
  @doc("Время жизни идентификатора события истекло")
  trigger_expired: "trigger_expired",

  @doc("Обязательный параметр не передан")
  required: "required",

  @doc("Недопустимое значение (не входит в список допустимых)")
  in: "in",

  @doc("Значение неприменимо в данном контексте (пояснения вы получите в поле message)")
  not_applicable: "not_applicable",

  @doc("Нельзя изменить свои собственные данные")
  self_update: "self_update",

  @doc("Нельзя изменить данные владельца")
  owner_protected: "owner_protected",

  @doc("Значение уже назначено")
  already_assigned: "already_assigned",

  @doc("Ближайшая отправка отложенного сообщения приходится на прошлое")
  next_send_at_invalid: "next_send_at_invalid",

  @doc("Расписание отложенного сообщения не складывается в повтор")
  schedule_invalid: "schedule_invalid",

  @doc("Расписание заканчивается раньше ближайшей отправки")
  schedule_end_date_invalid: "schedule_end_date_invalid",

  @doc("Превышен лимит отложенных сообщений на чат (50)")
  scheduled_messages_limit: "scheduled_messages_limit",

  @doc("Отложенное сообщение нельзя превратить обратно в черновик")
  draft_type_change_forbidden: "draft_type_change_forbidden",

  @doc("Скачивание файла запрещено: нужен запрос из безопасного контура или в файле найден вирус")
  confidential_download_denied: "confidential_download_denied",

  @doc("Не удалось расшифровать файл")
  decryption_failed: "decryption_failed",

  @doc("Правило бота «Кто может добавлять бота в чаты» не разрешает вам добавить его")
  bot_add_denied: "bot_add_denied",

  @doc("Бот с настройкой «Ограничить одним чатом» уже состоит в другой беседе или канале (архивные не в счёт)")
  single_chat_bot_occupied: "single_chat_bot_occupied",

  @doc("Бота с настройкой «Ограничить одним чатом» нельзя добавить в тег")
  single_chat_bot_tag_denied: "single_chat_bot_tag_denied",

  @doc("В тег можно добавить только бота, которого может добавить в чат любой сотрудник")
  restricted_bot_tag_denied: "restricted_bot_tag_denied",

  @doc("Настройки бота изменились во время запроса")
  bot_changed_concurrently: "bot_changed_concurrently",

  @doc("Поиск не уложился по времени")
  timeout: "timeout",

  @doc("Бесплатное пространство исчерпало суточный лимит писем-приглашений")
  daily_invites_limit: "daily_invites_limit",

  @doc("В пространстве запрещены голосовые сообщения")
  voice_messages_disabled: "voice_messages_disabled",

  @doc("Адрес вебхука должен быть URL с протоколом `http` или `https` и именем хоста")
  webhook_url_invalid: "webhook_url_invalid",

  @doc("Не удалось определить IP-адрес домена из адреса вебхука")
  webhook_url_unresolved: "webhook_url_unresolved",

  @doc("Адрес вебхука ведёт во внутреннюю или зарезервированную сеть")
  webhook_url_forbidden: "webhook_url_forbidden",

  @doc("Поле заполняется из SSO или нужно для входа через SSO, через API его не изменить (пояснения вы получите в поле message)")
  blocked_by_sso: "blocked_by_sso",

  @doc("Недостаточно прав для выполнения действия (пояснения вы получите в поле message)")
  forbidden: "forbidden",

  @doc("Доступ запрещён (недостаточно прав)")
  permission_denied: "permission_denied",

  @doc("Доступ запрещён")
  access_denied: "access_denied",

  @doc("Некорректные параметры запроса (пояснения вы получите в поле message)")
  wrong_params: "wrong_params",

  @doc("Требуется оплата")
  payment_required: "payment_required",

  @doc("Значение слишком короткое (пояснения вы получите в поле message)")
  min_length: "min_length",

  @doc("Значение слишком длинное (пояснения вы получите в поле message)")
  max_length: "max_length",

  @doc("Использовано зарезервированное системное слово (here, all)")
  use_of_system_words: "use_of_system_words",

  @doc("Файл экспорта не найден или ещё не готов")
  export_file_not_found: "export_file_not_found",

  @doc("Нельзя исключить владельца чата")
  cannot_kick_owner: "cannot_kick_owner",

  @doc("Не удалось закрепить сообщение")
  pin_failed: "pin_failed",

  @doc("Сообщение удалено")
  message_deleted: "message_deleted",

  @doc("Нельзя создать тред для сообщения, которое уже находится в треде")
  thread_message: "thread_message",

  @doc("Представление не найдено или принадлежит другому боту")
  view_not_found: "view_not_found",

  @doc("Время на ответ об отправке формы истекло или ответ уже был принят")
  submit_expired: "submit_expired",

  @doc("Сервис временно недоступен: повторите запрос, после `502` на вызов функции приложения сначала проверьте результат")
  service_unavailable: "service_unavailable",

  @doc("Текущая версия приложения не та, от которой сделана загрузка")
  version_conflict: "version_conflict",

  @doc("Права, хосты или события приложения изменились, а загрузка не подтверждает их")
  consent_required: "consent_required",

  @doc("Приложение собрано на версии `@pachca/app-sdk`, которую платформа не принимает: причина и команда обновления — в `message`")
  sdk_outdated: "sdk_outdated",

  @doc("Платформа приложений не выполняет версию протокола сборки: принимаемые версии — в `payload.accepted`, проблема — в `payload.problems`")
  protocol_unsupported: "protocol_unsupported",

  @doc("Объявления функций, подключения, коннекторы, `browser.ts` или `device.ts` не подходят: по проблеме на строку в `payload.problems`")
  manifest_invalid: "manifest_invalid",

  @doc("Сборка приложения не подходит (функции, схема, статика, исходники): по проблеме на строку в `payload.problems`")
  artifact_invalid: "artifact_invalid",

  @doc("Данные приложения не подходят под схему новой версии: по проблеме на строку в `payload.problems`")
  migration_blocked: "migration_blocked",

  @doc("Сбой платформы приложений при загрузке версии: повтор той же загрузки обычно не помогает")
  release_failed: "release_failed",

  @doc("Превышена квота пространства на приложения: проблема — в `payload.problems`, квота, предел и занятое — в `payload.quota`, `payload.limit`, `payload.used`")
  quota_exceeded: "quota_exceeded",

  @doc("Аргументы функции приложения не подходят под её схему или не JSON-объект")
  platform_invalid_args: "platform_invalid_args",

  @doc("Функция приложения вернула результат не по своей схеме или больше 2 МиБ")
  platform_invalid_result: "platform_invalid_result",

  @doc("У приложения нет такой функции, или у него нет загруженной версии")
  platform_unknown_function: "platform_unknown_function",

  @doc("Функция приложения не открыта внешнему API (`callers`)")
  platform_caller_forbidden: "platform_caller_forbidden",

  @doc("Вызывающему не видно приложение, или он не входит ни в одну аудиторию функции")
  platform_not_in_audience: "platform_not_in_audience",

  @doc("Функцию, которая меняет данные (mutation, action или job), вызвали методом чтения")
  platform_method_not_allowed: "platform_method_not_allowed",

  @doc("Функция чтения попыталась изменить данные приложения")
  platform_read_only: "platform_read_only",

  @doc("Функция приложения упала: подробности в журнале приложения")
  platform_function_error: "platform_function_error",

  @doc("Функция приложения отказала сама: её сообщение в `message`")
  platform_app_error: "platform_app_error",

  @doc("Токену не хватает разрешения на вызов функции или прав Пачки, нужных её цепочке вызовов")
  platform_scope_required: "platform_scope_required",

  @doc("Слишком много вызовов функций приложения: повторите через `Retry-After` секунд")
  platform_rate_limited: "platform_rate_limited",

  @doc("Приложение сейчас не может выполнить функцию: повторите позже, после `502` сначала проверьте результат")
  platform_app_unavailable: "platform_app_unavailable",

  @doc("Вызов функции с этим ключом повтора ещё выполняется")
  platform_idempotency_in_progress: "platform_idempotency_in_progress",

  @doc("Ключ повтора уже использован с другими аргументами функции")
  platform_idempotency_conflict: "platform_idempotency_conflict",

  @doc("Сотруднику нужно открыть приложение и дать согласие")
  platform_consent_required: "platform_consent_required",

  @doc("Не удалось подтвердить токен вызова приложения")
  platform_unauthorized: "platform_unauthorized",

  @doc("У исполнителя больше нет доступа к приложению")
  platform_access_denied: "platform_access_denied",

  @doc("Нужный функции бот не подключён")
  platform_bot_not_connected: "platform_bot_not_connected",

  @doc("Боту не выданы необходимые права")
  platform_bot_scope_missing: "platform_bot_scope_missing",

  @doc("Сотруднику нужно подключить внешний сервис")
  platform_connector_consent_required: "platform_connector_consent_required",

  @doc("Вход во внешний сервис доступен только сотруднику")
  platform_connector_user_required: "platform_connector_user_required",

  @doc("Время ожидания истекло. Проверьте исход перед повтором")
  platform_timeout: "platform_timeout",

  @doc("Платформа не смогла запустить функцию")
  platform_unavailable: "platform_unavailable",

  @doc("Отказ записи или постановки задания отменил всю транзакцию")
  platform_transaction_rolled_back: "platform_transaction_rolled_back",

  @doc("Изменился контракт вызываемой функции. Обновите типы и сборку")
  platform_contract_changed: "platform_contract_changed",

  @doc("Другие изменения помешали функции, её изменения отменены: повторите вызов")
  platform_conflict: "platform_conflict",

  @doc("Операция приложения превысила квоту пространства")
  platform_quota_exceeded: "platform_quota_exceeded",

  @doc("Связанная запись не найдена")
  platform_ref_missing: "platform_ref_missing",

  @doc("На удаляемую запись ещё ссылаются")
  platform_ref_in_use: "platform_ref_in_use",

  @doc("Размер файла превышает предел")
  platform_file_too_large: "platform_file_too_large",

  @doc("Размер ответа превышает предел")
  platform_response_too_large: "platform_response_too_large",
}

@doc("Тип аудит-события")
@extension("x-enum-descriptions", #{
  user_login: "Пользователь успешно вошел в систему",
  user_logout: "Пользователь вышел из системы",
  user_2fa_fail: "Неудачная попытка двухфакторной аутентификации",
  user_2fa_success: "Успешная двухфакторная аутентификация",
  user_2fa_disabled: "Двухфакторная аутентификация отключена у сотрудника",
  login_grant_created: "Создан QR-код для входа в мобильное приложение",
  login_grant_approved: "Сотрудник подтвердил вход по QR-коду",
  login_grant_denied: "Вход по QR-коду отклонён",
  user_created: "Создана новая учетная запись пользователя",
  user_deleted: "Учетная запись пользователя удалена",
  user_role_changed: "Роль пользователя была изменена",
  user_updated: "Данные пользователя обновлены",
  tag_created: "Создан новый тег",
  tag_deleted: "Тег удален",
  user_added_to_tag: "Пользователь добавлен в тег",
  user_removed_from_tag: "Пользователь удален из тега",
  chat_created: "Создан новый чат",
  chat_renamed: "Чат переименован",
  chat_permission_changed: "Изменены права доступа к чату",
  user_chat_join: "Пользователь присоединился к чату",
  user_chat_leave: "Участник вышел из чата сам, его исключили или перевели в гости. Уход вместе с тегом записывает событие `user_removed_from_tag` или `tag_removed_from_chat`.",
  tag_added_to_chat: "Тег добавлен в чат",
  tag_removed_from_chat: "Тег удален из чата",
  message_updated: "Сообщение отредактировано",
  message_deleted: "Сообщение удалено",
  message_created: "Сообщение создано",
  reaction_created: "Реакция добавлена",
  reaction_deleted: "Реакция удалена",
  thread_created: "Тред создан",
  access_token_created: "Создан новый токен доступа",
  access_token_updated: "Токен доступа обновлен",
  access_token_destroy: "Токен доступа удален",
  kms_encrypt: "Данные зашифрованы",
  kms_decrypt: "Данные расшифрованы",
  kms_key_migration_started: "Начат перенос ключей данных под новый ключ шифрования",
  kms_key_migration_completed: "Завершён перенос ключей данных под новый ключ шифрования",
  audit_events_accessed: "Доступ к журналам аудита получен",
  company_chats_accessed: "Получен список всех чатов пространства",
  company_bots_accessed: "Получен список всех ботов пространства",
  company_messages_accessed: "Получена история сообщения",
  dlp_violation_detected: "Срабатывание правила DLP-системы",
  search_users_api: "Поиск сотрудников через API",
  search_chats_api: "Поиск чатов через API",
  search_messages_api: "Поиск сообщений через API",
  bot_scopes_updated: "Изменены скоупы токена бота",
  bot_webhook_settings_updated: "Изменены настройки исходящего вебхука бота",
  bot_token_recreated: "Токен бота перевыпущен (ротация)",
  bot_deleted: "Бот удалён",
  bot_oauth_client_updated: "Изменены параметры OAuth-клиента бота",
  bot_oauth_client_disabled: "У бота выключена авторизация от имени сотрудника",
  bot_oauth_client_secret_rotated: "Обновлён секрет OAuth-клиента бота",
  bot_oauth_client_secret_issued: "Выпущен секрет OAuth-клиента бота",
  bot_token_created: "Выпущен токен бота",
  bot_token_updated: "Изменены имя или скоупы токена бота",
  bot_token_reissued: "Отдельный токен бота перевыпущен",
  bot_token_deleted: "Токен бота удалён",
  oauth_authorization_granted: "Пользователь выдал OAuth-клиенту доступ к своим данным",
  oauth_authorization_revoked: "Доступ OAuth-клиента к данным пользователя отозван",
  oauth_token_revoked: "OAuth-клиент отозвал выданный ему токен",
  oauth_device_authorization_approved: "Сотрудник подтвердил вход приложения с устройства",
  oauth_device_authorization_denied: "Сотрудник отклонил вход приложения с устройства",
  video_call_started: "Видеозвонок начат",
  video_call_finished: "Видеозвонок завершён",
  video_call_recording_ready: "Запись видеозвонка готова",
  exchange_disabled: "Отключена интеграция с Exchange",
  embedded_app_devices_granted: "Сотрудник разрешил приложению камеру, микрофон или геопозицию и запомнил выбор",
  embedded_app_device_disabled: "Сотрудник отключил запомненный доступ приложения к устройству",
  embedded_app_call: "Приложение вызвало функцию другого приложения или метод API от подключённого бота",
})
enum AuditEventKey {
  @doc("Пользователь успешно вошел в систему")
  user_login: "user_login",

  @doc("Пользователь вышел из системы")
  user_logout: "user_logout",

  @doc("Неудачная попытка двухфакторной аутентификации")
  user_2fa_fail: "user_2fa_fail",

  @doc("Успешная двухфакторная аутентификация")
  user_2fa_success: "user_2fa_success",

  @doc("Двухфакторная аутентификация отключена у сотрудника")
  user_2fa_disabled: "user_2fa_disabled",

  @doc("Создан QR-код для входа в мобильное приложение")
  login_grant_created: "login_grant_created",

  @doc("Сотрудник подтвердил вход по QR-коду")
  login_grant_approved: "login_grant_approved",

  @doc("Вход по QR-коду отклонён")
  login_grant_denied: "login_grant_denied",

  @doc("Создана новая учетная запись пользователя")
  user_created: "user_created",

  @doc("Учетная запись пользователя удалена")
  user_deleted: "user_deleted",

  @doc("Роль пользователя была изменена")
  user_role_changed: "user_role_changed",

  @doc("Данные пользователя обновлены")
  user_updated: "user_updated",

  @doc("Создан новый тег")
  tag_created: "tag_created",

  @doc("Тег удален")
  tag_deleted: "tag_deleted",

  @doc("Пользователь добавлен в тег")
  user_added_to_tag: "user_added_to_tag",

  @doc("Пользователь удален из тега")
  user_removed_from_tag: "user_removed_from_tag",

  @doc("Создан новый чат")
  chat_created: "chat_created",

  @doc("Чат переименован")
  chat_renamed: "chat_renamed",

  @doc("Изменены права доступа к чату")
  chat_permission_changed: "chat_permission_changed",

  @doc("Пользователь присоединился к чату")
  user_chat_join: "user_chat_join",

  @doc("Пользователь покинул чат")
  user_chat_leave: "user_chat_leave",

  @doc("Тег добавлен в чат")
  tag_added_to_chat: "tag_added_to_chat",

  @doc("Тег удален из чата")
  tag_removed_from_chat: "tag_removed_from_chat",

  @doc("Сообщение отредактировано")
  message_updated: "message_updated",

  @doc("Сообщение удалено")
  message_deleted: "message_deleted",

  @doc("Сообщение создано")
  message_created: "message_created",

  @doc("Реакция добавлена")
  reaction_created: "reaction_created",

  @doc("Реакция удалена")
  reaction_deleted: "reaction_deleted",

  @doc("Тред создан")
  thread_created: "thread_created",

  @doc("Создан новый токен доступа")
  access_token_created: "access_token_created",

  @doc("Токен доступа обновлен")
  access_token_updated: "access_token_updated",

  @doc("Токен доступа удален")
  access_token_destroy: "access_token_destroy",

  @doc("Данные зашифрованы")
  kms_encrypt: "kms_encrypt",

  @doc("Данные расшифрованы")
  kms_decrypt: "kms_decrypt",

  @doc("Начат перенос ключей данных под новый ключ шифрования")
  kms_key_migration_started: "kms_key_migration_started",

  @doc("Завершён перенос ключей данных под новый ключ шифрования")
  kms_key_migration_completed: "kms_key_migration_completed",

  @doc("Доступ к журналам аудита получен")
  audit_events_accessed: "audit_events_accessed",

  @doc("Получен список всех чатов пространства")
  company_chats_accessed: "company_chats_accessed",

  @doc("Получен список всех ботов пространства")
  company_bots_accessed: "company_bots_accessed",

  @doc("Получена история сообщения")
  company_messages_accessed: "company_messages_accessed",

  @doc("Срабатывание правила DLP-системы")
  dlp_violation_detected: "dlp_violation_detected",

  @doc("Поиск сотрудников через API")
  search_users_api: "search_users_api",

  @doc("Поиск чатов через API")
  search_chats_api: "search_chats_api",

  @doc("Поиск сообщений через API")
  search_messages_api: "search_messages_api",

  @doc("Изменены скоупы токена бота")
  bot_scopes_updated: "bot_scopes_updated",

  @doc("Изменены настройки исходящего вебхука бота")
  bot_webhook_settings_updated: "bot_webhook_settings_updated",

  @doc("Токен бота перевыпущен (ротация)")
  bot_token_recreated: "bot_token_recreated",

  @doc("Бот удалён")
  bot_deleted: "bot_deleted",

  @doc("Изменены параметры OAuth-клиента бота")
  bot_oauth_client_updated: "bot_oauth_client_updated",

  @doc("У бота выключена авторизация от имени сотрудника")
  bot_oauth_client_disabled: "bot_oauth_client_disabled",

  @doc("Обновлён секрет OAuth-клиента бота")
  bot_oauth_client_secret_rotated: "bot_oauth_client_secret_rotated",

  @doc("Выпущен секрет OAuth-клиента бота")
  bot_oauth_client_secret_issued: "bot_oauth_client_secret_issued",

  @doc("Выпущен токен бота")
  bot_token_created: "bot_token_created",

  @doc("Изменены имя или скоупы токена бота")
  bot_token_updated: "bot_token_updated",

  @doc("Отдельный токен бота перевыпущен")
  bot_token_reissued: "bot_token_reissued",

  @doc("Токен бота удалён")
  bot_token_deleted: "bot_token_deleted",

  @doc("Пользователь выдал OAuth-клиенту доступ к своим данным")
  oauth_authorization_granted: "oauth_authorization_granted",

  @doc("Доступ OAuth-клиента к данным пользователя отозван")
  oauth_authorization_revoked: "oauth_authorization_revoked",

  @doc("OAuth-клиент отозвал выданный ему токен")
  oauth_token_revoked: "oauth_token_revoked",

  @doc("Сотрудник подтвердил вход приложения с устройства")
  oauth_device_authorization_approved: "oauth_device_authorization_approved",

  @doc("Сотрудник отклонил вход приложения с устройства")
  oauth_device_authorization_denied: "oauth_device_authorization_denied",

  @doc("Видеозвонок начат")
  video_call_started: "video_call_started",

  @doc("Видеозвонок завершён")
  video_call_finished: "video_call_finished",

  @doc("Запись видеозвонка готова")
  video_call_recording_ready: "video_call_recording_ready",

  @doc("Отключена интеграция с Exchange")
  exchange_disabled: "exchange_disabled",

  @doc("Сотрудник разрешил приложению камеру, микрофон или геопозицию и запомнил выбор")
  embedded_app_devices_granted: "embedded_app_devices_granted",

  @doc("Сотрудник отключил запомненный доступ приложения к устройству")
  embedded_app_device_disabled: "embedded_app_device_disabled",

  @doc("Приложение вызвало функцию другого приложения или метод API от подключённого бота")
  embedded_app_call: "embedded_app_call",
}

@doc("Платформа мобильного приложения, в котором выполняется вход по QR-коду")
@extension("x-enum-descriptions", #{
  iOS: "Приложение для iOS",
  Android: "Приложение для Android",
  Rustore: "Приложение для Android из RuStore",
  Appgallery: "Приложение для Android из AppGallery",
})
enum AuditLoginGrantDevicePlatform {
  @doc("Приложение для iOS")
  iOS: "iOS",

  @doc("Приложение для Android")
  Android: "Android",

  @doc("Приложение для Android из RuStore")
  Rustore: "Rustore",

  @doc("Приложение для Android из AppGallery")
  Appgallery: "Appgallery",
}

@doc("Причина отказа во входе по QR-коду")
@extension("x-enum-descriptions", #{
  denied: "Сотрудник отклонил вход",
  verification_failed: "Сотрудник ввёл не те цифры, что показало устройство",
})
enum AuditLoginGrantDenyReason {
  @doc("Сотрудник отклонил вход")
  denied: "denied",

  @doc("Сотрудник ввёл не те цифры, что показало устройство")
  verification_failed: "verification_failed",
}

// ============================================================================
// Common Models
// ============================================================================

@doc("Дополнительное поле")
model CustomProperty {
  @doc("Идентификатор поля")
  @example(1678)
  id: int32;
  
  @doc("Название поля")
  @maxLength(32)
  @example("Город")
  name: string;
  
  @doc("Тип поля")
  @example(CustomPropertyDataType.string)
  data_type: CustomPropertyDataType;

  @doc("Значение. Возвращается `null`, если поле не заполнено. Число — целое и передаётся строкой, например `\"42\"`, дата — в формате ISO 8601.")
  @maxLength(768)
  @example("Санкт-Петербург")
  value: string | null;
}

@doc("Дополнительное поле")
model CustomPropertyDefinition {
  @doc("Идентификатор поля")
  @example(1678)
  id: int32;

  @doc("Название поля")
  @maxLength(32)
  @example("Город")
  name: string;

  @doc("Тип поля")
  @example(CustomPropertyDataType.string)
  data_type: CustomPropertyDataType;
}

@doc("Статус пользователя")
model UserStatus {
  @doc("Emoji символ статуса")
  @example("🎮")
  emoji: string;

  @doc("Текст статуса")
  @maxLength(50)
  @example("Очень занят")
  title: string;

  @doc("Срок жизни статуса (ISO-8601, UTC+0) в формате YYYY-MM-DDThh:mm:ss.sssZ. `null`, если срок не задан — такой статус не сбрасывается автоматически.")
  @example(utcDateTime.fromISO("2024-04-08T10:00:00.000Z"))
  expires_at: utcDateTime | null;

  @doc("Режим «Нет на месте»")
  @example(false)
  is_away: boolean;

  @doc("Сообщение при режиме «Нет на месте». Отображается в профиле пользователя, а также при отправке ему личного сообщения или упоминании в чате. `null`, если текст не задан.")
  away_message: {
    @doc("Текст сообщения: обычный текст без разметки, упоминание сотрудника показано как `@` с именем и фамилией.")
    @maxLength(1024)
    @example("Я в отпуске до 15 апреля. По срочным вопросам обращайтесь к @Олег Петров.")
    text: string;
  } | null;
}

@doc("Файл")
model File {
  @doc("Идентификатор файла")
  @example(3560)
  id: int32;
  
  @doc("Путь к файлу")
  @example("attaches/files/12/21zu7934-02e1-44d9-8df2-0f970c259796/congrat.png")
  key: string;
  
  @doc("Название файла с расширением")
  @example("congrat.png")
  name: string;
  
  @doc("Тип файла")
  @example(FileType.image)
  file_type: FileType;
  
  @doc("Ссылка на скачивание файла. Обычно ведёт прямо в хранилище и действует до 7 дней, а оставшийся срок может быть меньше — если такая ссылка вернула `403`, запросите сообщение заново и получите свежую. У зашифрованного файла и файла, отправленного из безопасного контура, ссылка ведёт на [Скачивание файла](GET /files/{id}): забирать такой файл нужно с заголовком `Authorization`, а токену нужен скоуп `files:read`.")
  @example("https://files.example.com/attaches/files/12/21zu7934-02e1-44d9-8df2-0f970c259796/congrat.png?X-Amz-Expires=604800&X-Amz-Signature=98765asgfadsfdSaDSd4sdfg35asdf67sadf8")
  url: string;
  
  @doc("Ширина изображения в пикселях. `null` для файлов, не являющихся изображением, а также если размер не был передан при загрузке.")
  @example(1920)
  width?: int32 | null;
  
  @doc("Высота изображения в пикселях. `null` для файлов, не являющихся изображением, а также если размер не был передан при загрузке.")
  @example(1080)
  height?: int32 | null;

  @doc("Длительность в миллисекундах у голосового сообщения и видеофайла. `null` у остальных файлов и если длительность не была передана при загрузке.")
  @example(5400)
  duration_ms?: int32 | null;
}

@doc("Кнопка")
model Button {
  @doc("Текст, отображаемый на кнопке")
  @example("Подробнее")
  @maxLength(255)
  text: string;

  @doc("Ссылка, которая будет открыта по нажатию кнопки. У кнопки должно быть заполнено ровно одно из полей `url` и `data`.")
  @example("https://example.com/details")
  @maxLength(1024)
  url?: string;

  @doc("Данные, которые будут отправлены в исходящем вебхуке по нажатию кнопки. У кнопки должно быть заполнено ровно одно из полей `url` и `data`.")
  @example("awesome")
  @maxLength(255)
  data?: string;
}

// Used in both a POST and a PUT body, so the emitter names the schema ButtonRowItem
// (the array item variant shared by both visibility contexts).
@doc("Ряд кнопок")
@minItems(1)
@maxItems(8)
model ButtonRow is Button[];

@doc("Доступность данных о непрочитанном")
@extension("x-enum-descriptions", #{
  available: "Данные есть, приходят и остальные поля",
  unavailable: "Счётчики временно недоступны, остальных полей нет",
})
enum ReadStateStatus {
  @doc("Данные есть, приходят и остальные поля")
  available: "available",

  @doc("Счётчики временно недоступны, остальных полей нет")
  unavailable: "unavailable",
}

@doc("Что владелец токена прочитал в чате или треде")
model ReadState {
  @doc("Доступность данных. При `unavailable` повторите запрос позже.")
  @example(ReadStateStatus.available)
  status: ReadStateStatus;

  @doc("Идентификатор последнего прочитанного сообщения. `null`, если прочитанных сообщений нет.")
  @example(194270)
  last_read_message_id?: int64 | null;

  @doc("Идентификатор последнего сообщения. `null`, если сообщений нет.")
  @example(194275)
  last_message_id?: int64 | null;

  @doc("Количество непрочитанных сообщений")
  @example(5)
  unread_count?: int32;

  @doc("Стоит ли ручная отметка «Непрочитанное»")
  @example(false)
  manually_unread?: boolean;

  @doc("Есть ли непрочитанное упоминание")
  @example(true)
  has_unread_mention?: boolean;

  @doc("Выключены ли уведомления")
  @example(false)
  notifications_muted?: boolean;
}

@doc("Тред")
model Thread {
  @doc("Идентификатор треда. Чтобы написать в тред, передайте его в `entity_id` метода [Новое сообщение](POST /messages) с `entity_type: \"thread\"`.")
  @example(265142)
  id: int64;
  
  @doc("Идентификатор чата треда. По нему читают сообщения треда методом [Список сообщений чата](GET /messages) и работают с его участниками.")
  @example(2637266155)
  chat_id: int64;
  
  @doc("Идентификатор сообщения, к которому был создан тред. `null` для самостоятельного треда, созданного без привязки к сообщению.")
  @example(154332686)
  message_id: int64 | null;

  @doc("Идентификатор чата сообщения. `null` для самостоятельного треда, созданного без привязки к сообщению.")
  @example(2637266154)
  message_chat_id: int64 | null;
  
  @doc("Дата и время обновления треда (ISO-8601, UTC+0) в формате YYYY-MM-DDThh:mm:ss.sssZ")
  @example(utcDateTime.fromISO("2023-02-01T19:20:47.204Z"))
  updated_at: utcDateTime;

  @doc("Что владелец токена прочитал в треде. `null`, если он не состоит в самом треде. Приходит только в методах [Список тредов](GET /threads) и [Информация о треде](GET /threads/{id}).")
  read_state?: ReadState | null;
}

@doc("Информация о пересланном сообщении")
model Forwarding {
  @doc("Идентификатор оригинального сообщения")
  @example(194275)
  original_message_id: int32;

  @doc("Идентификатор чата, в котором находится оригинальное сообщение")
  @example(334)
  original_chat_id: int32;

  @doc("Идентификатор пользователя, создавшего оригинальное сообщение")
  @example(12)
  author_id: int32;

  @doc("Дата и время создания оригинального сообщения (ISO-8601, UTC+0) в формате YYYY-MM-DDThh:mm:ss.sssZ")
  @example(utcDateTime.fromISO("2025-01-15T10:30:00.000Z"))
  original_created_at: utcDateTime;

  @doc("Идентификатор треда, в котором находится оригинальное сообщение")
  @example(null)
  original_thread_id: int32 | null;

  @doc("Идентификатор сообщения, к которому был создан тред, в котором находится оригинальное сообщение. `null`, если оригинальное сообщение было не в треде или тред создан без привязки к сообщению.")
  @example(null)
  original_thread_message_id: int32 | null;

  @doc("Идентификатор чата сообщения, к которому был создан тред, в котором находится оригинальное сообщение. `null`, если оригинальное сообщение было не в треде или тред создан без привязки к сообщению.")
  @example(null)
  original_thread_parent_chat_id: int32 | null;
}

// ============================================================================
// Core Entity Models
// ============================================================================

@doc("Сотрудник")
model User {
  @doc("Идентификатор пользователя")
  @example(12)
  id: int32;
  
  @doc("Имя. Возвращается `null`, пока приглашённый сотрудник не завершил регистрацию (`invite_status` со значением `sent`).")
  @maxLength(255)
  @example("Олег")
  first_name: string | null;
  
  @doc("Фамилия. Если не заполнена, возвращается `null` или пустая строка.")
  @maxLength(255)
  @example("Петров")
  last_name: string | null;

  @doc("Имя пользователя")
  @maxLength(255)
  @example("olegpetrov")
  nickname: string;

  @doc("Электронная почта. В чужой карточке приходит `null`, если у вызывающего нет права видеть личные данные: у владельца пространства и администратора оно есть всегда, у сотрудника и бота — только когда в пространстве включён показ личных данных, у гостя и мульти-гостя — никогда. В своей карточке поле приходит всегда.")
  @maxLength(255)
  @example("olegp@example.com")
  email: string | null;

  @doc("Телефон. В чужой карточке приходит `null`, если у вызывающего нет права видеть личные данные: у владельца пространства и администратора оно есть всегда, у сотрудника и бота — только когда в пространстве включён показ личных данных, у гостя и мульти-гостя — никогда. В своей карточке поле приходит всегда.")
  @maxLength(255)
  @example("+79001234567")
  phone_number: string | null;

  @doc("Департамент. Если не указан, возвращается `null` или пустая строка.")
  @maxLength(255)
  @example("Продукт")
  department: string | null;

  @doc("Должность. Если не указана, возвращается `null` или пустая строка.")
  @maxLength(255)
  @example("CIO")
  title: string | null;
  
  @doc("Уровень доступа")
  @example(UserRole.admin)
  role: UserRole;
  
  @doc("Деактивация пользователя")
  @example(false)
  suspended: boolean;
  
  @doc("Статус приглашения")
  @example(InviteStatus.confirmed)
  invite_status: InviteStatus;

  @doc("Идентификатор сотрудника, который пригласил данного сотрудника. Возвращает `null`, если сотрудник зарегистрировался самостоятельно или если пригласивший сотрудник был удалён.")
  @example(185)
  inviter_id: int32 | null;

  @doc("Массив тегов, привязанных к сотруднику. Мульти-гостю в чужой карточке приходит пустым.")
  @example(#["Product", "Design"])
  list_tags: string[];
  
  @doc("Дополнительные поля сотрудника")
  custom_properties: CustomProperty[];
  
  @doc("Статус. `null`, если у сотрудника не установлен статус.")
  user_status: UserStatus | null;
  
  @doc("Является ботом")
  @example(false)
  bot: boolean;
  
  @doc("Использует ли пользователь SSO")
  @example(false)
  sso: boolean;
  
  @doc("Дата создания (ISO-8601, UTC+0) в формате YYYY-MM-DDThh:mm:ss.sssZ")
  @example(utcDateTime.fromISO("2020-06-08T09:32:57.000Z"))
  created_at: utcDateTime;
  
  @doc("Дата последней активности пользователя (ISO-8601, UTC+0) в формате YYYY-MM-DDThh:mm:ss.sssZ. `null`, если сотрудник ещё ни разу не заходил в Пачку или не заходил после смены почты — в этом случае `invite_status` возвращает `sent`.")
  @example(utcDateTime.fromISO("2025-01-20T13:40:07.000Z"))
  last_activity_at: utcDateTime | null;

  @doc("Часовой пояс пользователя. `null`, если сотрудник не задал личный часовой пояс — тогда применяется часовой пояс компании.")
  @maxLength(32)
  @example("Europe/Moscow")
  time_zone: string | null;
  
  @doc("Ссылка на скачивание аватарки пользователя. `null`, если аватарка не загружена.")
  @example("https://app.pachca.com/users/12/photo.jpg")
  image_url: string | null;
}

@doc("Параметры новой ссылки на видеозвонок")
model VideoRoomLinkCreateRequest {
  @doc("Разрешить подключение без учётной записи в пространстве")
  @example(true)
  external_guests_allowed?: boolean = false;
}

@doc("Приглашение на видеозвонок")
model VideoRoomLink {
  @doc("Идентификатор ссылки на видеозвонок")
  @example(7042)
  id: int64;

  @doc("Адрес для приглашения участников")
  @example("https://app.pachca.com/pj/abc-defg-hij")
  url: string;

  @doc("Доступен ли звонок внешним гостям")
  @example(true)
  external_guests_allowed: boolean;
}

@doc("Чат")
model Chat {
  @doc("Идентификатор созданного чата")
  @example(334)
  id: int32;
  
  @doc("Название беседы или канала. У личного чата пустая строка, а в методе [Поиск чатов](GET /search/chats) у него приходит полное имя собеседника, в чате с самим собой — имя владельца токена.")
  @maxLength(255)
  @example("🤿 aqua")
  name: string;
  
  @doc("Дата и время создания чата (ISO-8601, UTC+0) в формате YYYY-MM-DDThh:mm:ss.sssZ")
  @example(utcDateTime.fromISO("2021-08-28T15:56:53.000Z"))
  created_at: utcDateTime;
  
  @doc("Идентификатор пользователя, создавшего чат")
  @example(185)
  owner_id: int32;
  
  @doc("Массив идентификаторов участников. Приостановленные и удалённые сотрудники в него не входят.")
  @example(#[185, 186, 187])
  member_ids: int32[];
  
  @doc("Массив идентификаторов тегов, участников")
  @example(#[9111])
  group_tag_ids: int32[];
  
  @doc("Является каналом")
  @example(true)
  channel: boolean;

  @doc("Находится в архиве")
  @example(false)
  archived: boolean;

  @doc("Является личным чатом")
  @example(false)
  personal: boolean;

  @doc("Открытый доступ")
  @example(false)
  public: boolean;
  
  @doc("Дата и время создания последнего сообщения в чате (ISO-8601, UTC+0) в формате YYYY-MM-DDThh:mm:ss.sssZ")
  @example(utcDateTime.fromISO("2021-08-28T15:56:53.000Z"))
  last_message_at: utcDateTime;
  
  @doc("Ссылка на Видеочат")
  @example("https://meet.pachca.com/aqua-94bb21b5")
  meet_room_url: string;

  @doc("Ссылка на аватар чата. `null`, если аватар не задан.")
  @example("https://files.example.com/uploads/0001/0001/image.jpg")
  avatar_url: string | null;

  @doc("Что владелец токена прочитал в чате. `null`, если он в чате не состоит. Приходит только в методах [Список чатов](GET /chats) и [Информация о чате](GET /chats/{id}).")
  read_state?: ReadState | null;
}

@doc("Данные голосового сообщения")
model VoiceContent {
  @doc("Длительность голосового сообщения в миллисекундах")
  @example(5400)
  duration_ms: int32;

  @doc("Форма волны (амплитуды) для визуализации голосового сообщения")
  @example("4,8,12,20,16,10,6,3")
  waveform: string;

  @doc("Расшифровка голосового сообщения в текст. `null`, пока расшифровка не готова или недоступна.")
  @example("Привет, посмотри пожалуйста последний отчёт")
  transcript: string | null;

  @doc("Статус расшифровки. `null`, если расшифровка не запрашивалась: она выключена в пространстве, файл зашифрован, это черновик или сообщение отправлено до появления этого поля и расшифровки у него нет. При `success` текст лежит в `transcript`, а пустая строка в нём означает, что речи в записи нет. Пока расшифровка идёт, статус `pending`, и у расшифровки, которая не завершилась, он может держаться долго. `failed` означает, что расшифровка не удалась.")
  @example(VoiceTranscriptStatus.success)
  transcript_status: VoiceTranscriptStatus | null;
}

@doc("Через что отправлено сообщение токеном сотрудника")
@extension("x-enum-descriptions", #{
  application: "Через программу, которой сотрудник выдал доступ: Pachca CLI, клиент MCP или бота с авторизацией от имени сотрудника",
  personal_token: "Персональным токеном сотрудника",
})
enum MessageSource {
  @doc("Через программу, которой сотрудник выдал доступ: Pachca CLI, клиент MCP или бота с авторизацией от имени сотрудника")
  application: "application",

  @doc("Персональным токеном сотрудника")
  personal_token: "personal_token",
}

@doc("Программа, через которую отправлено сообщение")
model MessageApplication {
  @doc("Идентификатор программы")
  @example(4812)
  id: int32;

  @doc("Название программы, как в подсказке «Отправлено через …» на аватаре: «Pachca CLI», название клиента MCP или имя бота. У старых сообщений тоже приходит текущее название. Клиент MCP задаёт название сам в документе, который публикует на своём домене, поэтому программу узнают по `id`.")
  @example("Pachca CLI")
  name: string;
}

@doc("Виджет приложения в сообщении: какая функция рисует его и с какими аргументами. Что в нём, видит каждый смотрящий по-своему, поэтому содержимого в сообщении нет.")
model MessageWidget {
  @doc("Идентификатор приложения")
  @example("k3v9m2x7q4t8w1zp")
  app_id: string;

  @doc("Функция приложения вида `widget`: модуль и имя через точку")
  @example("card.poll")
  name: string;

  @doc("Аргументы функции")
  @example(#{ id: 42 })
  args: Record<unknown>;

  @doc("Высота в пикселях, от 100 до 900")
  @example(320)
  height: int32;

  @doc("Экран приложения, который открывает нажатие на виджет, или `null`, если это главный")
  @example("/polls/42")
  path: string | null;
}

@doc("Виджет приложения, который показать под текстом сообщения")
model MessageWidgetRequest {
  @doc("Идентификатор приложения вашего пространства. В коде приложения это `ctx.app.id`.")
  @example("k3v9m2x7q4t8w1zp")
  app_id: string;

  @doc("Функция приложения вида `widget`: модуль и имя через точку")
  @example("card.poll")
  name: string;

  @doc("Аргументы функции, до 4 КБ. Пачка сверяет их со схемой функции при отправке. Их видит каждый, кто видит сообщение.")
  @example(#{ id: 42 })
  args?: Record<unknown>;

  @doc("Высота в пикселях, от 100 до 900. Пачка занимает это место ещё до ответа приложения, а что не поместилось, обрезает. Без неё и за пределами будет 100.")
  @example(320)
  height?: int32;

  @doc("Экран приложения, который открывает нажатие на виджет мимо кнопок, вариантов опроса и ссылок. Путь начинается с `/`, до 1024 символов. Без него откроется главный экран.")
  @example("/polls/42")
  path?: string;
}

@doc("Сообщение")
model Message {
  @doc("Идентификатор сообщения")
  @example(194275)
  id: int32;

  @doc("Тип сущности, к которой относится сообщение")
  @example(MessageEntityType.discussion)
  entity_type: MessageEntityType;
  
  @doc("Идентификатор сущности, к которой относится сообщение (беседы/канала, треда или пользователя)")
  @example(334)
  entity_id: int32;
  
  @doc("Идентификатор чата, в котором находится сообщение")
  @example(334)
  chat_id: int32;

  @doc("Идентификатор корневого чата. Для сообщения в треде — идентификатор чата, где находится родительское сообщение треда. У самостоятельного треда родительского сообщения нет, и `root_chat_id` совпадает с `chat_id`, как у обычных сообщений. Сообщение треда узнают по `entity_type: \"thread\"`.")
  @example(334)
  root_chat_id: int32;

  @doc("Текст сообщения. Пустая строка, если текста нет: например, у сообщения из одних вложений или у стикера. Сам стикер API не отдаёт, такое сообщение приходит с пустым `files`, а отправить стикер через API нельзя.")
  @example("Вчера мы продали 756 футболок (что на 10% больше, чем в прошлое воскресенье)")
  content: string;
  
  @doc("Идентификатор пользователя, создавшего сообщение")
  @example(12)
  user_id: int32;
  
  @doc("Дата и время создания сообщения (ISO-8601, UTC+0) в формате YYYY-MM-DDThh:mm:ss.sssZ")
  @example(utcDateTime.fromISO("2021-08-28T15:57:23.000Z"))
  created_at: utcDateTime;
  
  @doc("Прямая ссылка на сообщение")
  @example("https://app.pachca.com/chats/334?message=194275")
  url: string;
  
  @doc("Прикрепленные файлы")
  files: File[];

  @doc("Данные голосового сообщения. Заполняется только для голосовых сообщений (`file_type` файла — `voice`), иначе `null`.")
  voice_content: VoiceContent | null;

  @doc("Массив строк, каждая из которых представлена массивом кнопок. `null`, если при отправке поле `buttons` не передавали, и у удалённого сообщения. Пустые `buttons` при отправке или правке приходят как `[]`: сообщение без кнопок узнают и по `null`, и по пустому массиву.")
  buttons: Button[][] | null;

  @doc("Виджет приложения под текстом. `null`, если виджета нет. Отправляется полем `widget` при создании сообщения.")
  widget: MessageWidget | null;
  
  @doc("Тред, созданный к этому сообщению. `null`, если тред не создан, а также у сообщений, которые сами находятся внутри треда.")
  thread: {
    @doc("Идентификатор треда. Чтобы написать в тред, передайте его в `entity_id` метода [Новое сообщение](POST /messages) с `entity_type: \"thread\"`.")
    @example(265142)
    id: int64;

    @doc("Идентификатор чата треда. По нему читают сообщения треда методом [Список сообщений чата](GET /messages).")
    @example(2637266155)
    chat_id: int64;
  } | null;
  
  @doc("Информация о пересланном сообщении. `null`, если сообщение не является пересланным.")
  forwarding: Forwarding | null;
  
  @doc("Идентификатор сообщения, к которому написан ответ. `null`, если сообщение не является ответом на другое сообщение.")
  @example(null)
  parent_message_id: int32 | null;

  @doc("Ссылка на аватарку отправителя сообщения. Поле присутствует только у сообщений от ботов; у сообщений от сотрудников его в ответе нет. `null`, если бот не переопределял значение при отправке.")
  @example(null)
  display_avatar_url?: string | null;

  @doc("Полное имя отправителя сообщения. Поле присутствует только у сообщений от ботов; у сообщений от сотрудников его в ответе нет. `null`, если бот не переопределял значение при отправке.")
  @example(null)
  display_name?: string | null;

  @doc("Дата и время последнего изменения сообщения (ISO-8601, UTC+0) в формате YYYY-MM-DDThh:mm:ss.sssZ. Заполняется уже при создании сообщения и обычно отличается от `created_at` на доли секунды или больше: у `created_at` доли секунды всегда нулевые. `null` у сообщений, отправленных до появления этого поля.")
  @example(utcDateTime.fromISO("2021-08-28T16:10:00.000Z"))
  changed_at: utcDateTime | null;

  @doc("Дата и время удаления сообщения (ISO-8601, UTC+0) в формате YYYY-MM-DDThh:mm:ss.sssZ. `null` у неудалённых сообщений. В списке сообщений удалённые не возвращаются.")
  @example(null)
  deleted_at: utcDateTime | null;

  @doc("Сообщение в разделе «Важное» владельца токена. У токена бота всегда `false`.")
  @example(false)
  important: boolean;

  @doc("Через что отправлено сообщение токеном сотрудника, как в значке «Отправлено через …» на аватаре. `null` у сообщения, которое отправили из приложения Пачки, в том числе из черновика, у сообщений ботов, у отложенного сообщения, которое ушло по расписанию, и у сообщений, отправленных до появления значка. Подробнее в разделе [Как выглядят сообщения](/api/authorization#kak-vyglyadyat-soobscheniya).")
  @example(MessageSource.application)
  source: MessageSource | null;

  @doc("Программа, через которую отправлено сообщение, при `source: \"application\"`. В остальных случаях `null`.")
  application: MessageApplication | null;
}

@doc("Тег")
model GroupTag {
  @doc("Идентификатор тега")
  @example(9111)
  id: int32;
  
  @doc("Название тега")
  @maxLength(255)
  @example("Design")
  name: string;
  
  @doc("Количество сотрудников, которые имеют этот тег")
  @example(6)
  users_count: int32;
}

@doc("Реакция на сообщение")
model Reaction {
  @doc("Идентификатор пользователя, который добавил реакцию")
  @example(12)
  user_id: int32;
  
  @doc("Дата и время добавления реакции (ISO-8601, UTC+0) в формате YYYY-MM-DDThh:mm:ss.sssZ")
  @example(utcDateTime.fromISO("2024-01-20T10:30:00.000Z"))
  created_at: utcDateTime;
  
  @doc("Emoji символ реакции")
  @example("👍")
  code: string;
  
  @doc("Название emoji реакции")
  @example(":+1::skin-tone-1:")
  name: string;
}

@doc("Напоминание")
model Task {
  @doc("Идентификатор напоминания")
  @example(22283)
  id: int32;

  @doc("Тип")
  @example(TaskKind.reminder)
  kind: TaskKind;

  @doc("Описание")
  @example("Забрать со склада 21 заказ")
  content: string;

  @doc("Срок выполнения напоминания (ISO-8601, UTC+0) в формате YYYY-MM-DDThh:mm:ss.sssZ. `null`, если срок не задан.")
  @example(utcDateTime.fromISO("2020-06-05T09:00:00.000Z"))
  due_at: utcDateTime | null;

  @doc("Приоритет")
  @example(2)
  priority: int32;

  @doc("Идентификатор пользователя-создателя напоминания")
  @example(12)
  user_id: int32;

  @doc("Идентификатор чата, к которому привязано напоминание. `null`, если напоминание не привязано к чату.")
  @example(334)
  chat_id: int32 | null;

  @doc("Статус напоминания")
  @example(TaskStatus.undone)
  status: TaskStatus;

  @doc("Дата и время создания напоминания (ISO-8601, UTC+0) в формате YYYY-MM-DDThh:mm:ss.sssZ")
  @example(utcDateTime.fromISO("2020-06-04T10:37:57.000Z"))
  created_at: utcDateTime;

  @doc("Массив идентификаторов пользователей, привязанных к напоминанию как «ответственные»")
  @example(#[12])
  performer_ids: int32[];

  @doc("Напоминание на весь день: `true`, если при создании передан `all_day: true` или срок стоит ровно на 23:59:59. Веб-версия Пачки показывает напоминание без времени только по такому сроку, а при другом времени срока показывает это время.")
  @example(false)
  all_day: boolean;

  @doc("Дополнительные поля напоминания")
  custom_properties: CustomProperty[];
}

@doc("Что возвращать в списке черновиков")
@extension("x-enum-descriptions", #{
  regular: "Обычные черновики",
  scheduled: "Отложенные сообщения",
  all: "И черновики, и отложенные сообщения",
})
enum DraftType {
  @doc("Обычные черновики")
  regular: "regular",

  @doc("Отложенные сообщения")
  scheduled: "scheduled",

  @doc("И черновики, и отложенные сообщения")
  all: "all",
}

@doc("Периодичность повтора отложенного сообщения")
@extension("x-enum-descriptions", #{
  once: "Один раз",
  daily: "Каждый день",
  weekly: "Каждую неделю",
  monthly: "Каждый месяц",
  every_2_months: "Раз в два месяца",
  every_3_months: "Раз в три месяца",
  every_4_months: "Раз в четыре месяца",
  every_6_months: "Раз в полгода",
  yearly: "Раз в год",
})
enum DraftRepetitionInterval {
  @doc("Один раз")
  once: "once",

  @doc("Каждый день")
  daily: "daily",

  @doc("Каждую неделю")
  weekly: "weekly",

  @doc("Каждый месяц")
  monthly: "monthly",

  @doc("Раз в два месяца")
  every_2_months: "every_2_months",

  @doc("Раз в три месяца")
  every_3_months: "every_3_months",

  @doc("Раз в четыре месяца")
  every_4_months: "every_4_months",

  @doc("Раз в полгода")
  every_6_months: "every_6_months",

  @doc("Раз в год")
  yearly: "yearly",
}

@doc("Правило повтора отложенного сообщения")
model DraftRepetition {
  @doc("Периодичность")
  @example(DraftRepetitionInterval.weekly)
  interval: DraftRepetitionInterval;

  @doc("Дни недели, по которым уходит сообщение: 0 — воскресенье, 6 — суббота. Приходит только при периодичности `weekly`.")
  @example(#[1, 3])
  days?: int32[];

  @doc("Какой по счёту день недели в месяце: от 1 до 4 — первый, второй, третий, четвёртый, 5 — последний. Приходит только при периодичности по месяцам, а `null` в ней означает повтор по числу месяца из `start_date`.")
  @example(2)
  nth_day?: int32 | null;
}

@doc("Расписание отправки отложенного сообщения")
model DraftSchedule {
  @doc("Первая отправка (ISO-8601). Из неё берутся время суток, число месяца и день недели, по которым дальше строится повтор.")
  @example(utcDateTime.fromISO("2026-09-17T12:00:00.000Z"))
  start_date: utcDateTime;

  @doc("Дата, после которой повтор прекращается (ISO-8601). `null`, если конец не задан.")
  @example(utcDateTime.fromISO("2026-12-31T12:00:00.000Z"))
  end_date: utcDateTime | null;

  @doc("Правило повтора")
  repetition: DraftRepetition;
}

@doc("Черновик или отложенное сообщение")
model Draft {
  @doc("Идентификатор черновика")
  @example(4821)
  id: int32;

  @doc("Куда уйдёт сообщение: в беседу или канал, в тред либо в личную переписку с сотрудником")
  @example(MessageEntityType.discussion)
  entity_type: MessageEntityType | null;

  @doc("Идентификатор того, что названо в `entity_type`: беседы или канала, треда либо сотрудника")
  @example(334)
  entity_id: int32 | null;

  @doc("Идентификатор чата, в котором лежит черновик. У черновика треда это чат самого треда.")
  @example(334)
  chat_id: int32 | null;

  @doc("Текст черновика. У черновика из одних вложений приходит пустая строка, а не `null`.")
  @example("Отчёт за неделю: продажи выросли на 10%")
  content: string;

  @doc("Идентификатор сообщения, ответом на которое уйдёт черновик. `null`, если это не ответ.")
  @example(196093)
  parent_message_id: int32 | null;

  @doc("Прикреплённые файлы")
  files: File[];

  @doc("Голосовое сообщение. `null`, если голосового вложения нет. Расшифровка в `transcript` и её статус в `transcript_status` у черновика всегда `null` — она запускается после отправки.")
  voice_content: VoiceContent | null;

  @doc("Расписание отправки. `null` у обычного черновика.")
  schedule: DraftSchedule | null;

  @doc("Ближайшая отправка (ISO-8601, UTC+0) в формате YYYY-MM-DDThh:mm:ss.sssZ. `null` у обычного черновика.")
  @example(utcDateTime.fromISO("2026-09-17T12:00:00.000Z"))
  next_send_at: utcDateTime | null;

  @doc("Дата и время создания (ISO-8601, UTC+0) в формате YYYY-MM-DDThh:mm:ss.sssZ")
  @example(utcDateTime.fromISO("2026-09-16T10:00:00.000Z"))
  created_at: utcDateTime;

  @doc("Дата и время последнего изменения (ISO-8601, UTC+0) в формате YYYY-MM-DDThh:mm:ss.sssZ")
  @example(utcDateTime.fromISO("2026-09-16T10:00:00.000Z"))
  updated_at: utcDateTime;
}

// ============================================================================
// Request/Response Models
// ============================================================================

@doc("Метаданные пагинации")
model PaginationMeta {
  @doc("Вспомогательная информация")
  paginate: {
    @doc("Курсор пагинации следующей страницы")
    @example("eyJxZCO2MiwiZGlyIjomSNYjIn3")
    next_page: string;

    @doc("Курсор пагинации предыдущей страницы. Используется для polling новых записей «сверху» списка.")
    @example("eyJxZCO2MiwiZGlyIjoiYXNjIn0")
    prev_page?: string;

    @doc("Есть ли ещё данные на следующей странице. На последней странице — `false`.")
    @example(true)
    has_next?: boolean;

    @doc("Есть ли ещё данные на предыдущей странице. На первом запросе без курсора — `false`.")
    @example(false)
    has_prev?: boolean;
  };
}

@doc("Мета-информация для пагинации поисковых результатов")
model SearchPaginationMeta {
  @doc("Общее количество найденных результатов")
  @example(42)
  total: int32;

  @doc("Вспомогательная информация")
  paginate: {
    @doc("Курсор пагинации следующей страницы")
    @example("eyJxZCO2MiwiZGlyIjomSNYjIn3")
    next_page: string;

    @doc("Есть ли ещё данные на следующей странице. На последней странице — `false`.")
    @example(true)
    has_next: boolean;
  };
}

@doc("Обертка ответа поисковых результатов с данными и пагинацией")
model SearchPaginatedDataResponse<T> {
  data: T;
  meta: SearchPaginationMeta;
}

@doc("Обертка ответа с данными")
model DataResponse<T> {
  data: T;
}

@doc("Обертка ответа с данными и пагинацией")
model PaginatedDataResponse<T> {
  data: T;
  meta: PaginationMeta;
}

@doc("Обертка ответа с данными и метаданными")
model DataMetaResponse<T, M> {
  data: T;
  @doc("Метаданные ответа")
  meta: M;
}


@doc("Данные аватара")
model AvatarData {
  @doc("URL аватара")
  @example("https://files.example.com/uploads/0001/0001/image.jpg")
  image_url: string;
}

// ============================================================================
// Company Models
// ============================================================================

@doc("Кто может пользоваться возможностью в пространстве")
@extension("x-enum-descriptions", #{
  all: "Все сотрудники",
  admins: "Только администраторы",
})
enum CompanyManagementAccess {
  @doc("Все сотрудники")
  all: "all",

  @doc("Только администраторы")
  admins: "admins",
}

@doc("Пространство")
model Company {
  @doc("Идентификатор пространства")
  @example(4372)
  id: int32;

  @doc("Название пространства")
  @example("Синий склад")
  name: string;

  @doc("Идентификатор владельца пространства")
  @example(185)
  owner_id: int32;

  @doc("Видят ли сотрудники и боты `email` и `phone_number` коллег. Владелец и администраторы видят их всегда, гости и мульти-гости не видят.")
  @example(true)
  show_personal_data: boolean;

  @doc("Настройка «Использовать сквозные треды»: с `true` упоминание в треде добавляет в него и сотрудника, которого нет в родительском чате.")
  @example(true)
  use_global_threads: boolean;

  @doc("Кому доступен раздел интеграций, в том числе создание ботов и их токенов. Меняется только в интерфейсе.")
  @example(CompanyManagementAccess.all)
  integrations_management: CompanyManagementAccess;

  @doc("Кто может создавать персональные токены. С `admins` остальные сотрудники не создают токены и не входят через браузер и CLI. Меняется только в интерфейсе.")
  @example(CompanyManagementAccess.admins)
  api_management: CompanyManagementAccess;

  @doc("Название тарифа текстом, как в интерфейсе")
  @example("Корпорация")
  plan: string;

  @doc("Выгружаются ли личные переписки с текстом и тредами в [экспорт сообщений](/guides/export). Приходит только владельцу пространства.")
  @example(false)
  export_personal_chats?: boolean;
}

@doc("Новые значения пространства. Поля передаются без обёртки, перезаписываются только переданные. Поля `api_management` и `integrations_management` в теле не учитываются, ответ при этом успешный.")
model CompanyUpdateRequest {
  @doc("Новое название пространства")
  @example("Синий склад")
  @maxLength(255)
  name?: string;

  @doc("Видят ли сотрудники и боты `email` и `phone_number` коллег")
  @example(false)
  show_personal_data?: boolean;

  @doc("Включена ли настройка «Использовать сквозные треды»")
  @example(true)
  use_global_threads?: boolean;
}

@doc("Ссылка-приглашение в пространство")
model InviteLink {
  @doc("Ссылка, по которой сотрудник входит в пространство")
  @example("https://app.pachca.com/join?company_id=4372&company_name=%D0%A1%D0%B8%D0%BD%D0%B8%D0%B9+%D1%81%D0%BA%D0%BB%D0%B0%D0%B4&invite_token=Xk3pQ9vLm2TbR7wZ")
  url: string;

  @doc("Дата и время, когда ссылка перестанет работать (ISO-8601, UTC+0) в формате YYYY-MM-DDThh:mm:ss.sssZ")
  @example(utcDateTime.fromISO("2026-11-25T10:00:00.000Z"))
  expires_at: utcDateTime;
}

// ============================================================================
// OAuth Models
// ============================================================================

@doc("Скоуп доступа OAuth токена")
@extension("x-enum-descriptions", #{
  chats_read: "Просмотр чатов и списка чатов",
  chats_create: "Создание новых чатов",
  chats_update: "Изменение настроек чата",
  chats_mark_unread: "Отметка собственных чатов непрочитанными",
  chats_mark_read: "Отметка собственных чатов прочитанными",
  chats_archive: "Архивация и разархивация чатов",
  chats_leave: "Выход из чатов",
  video_room_links_create: "Создание ссылок на видеозвонки с возможностью приглашать внешних гостей",
  video_calls_record: "Управление записью видеозвонков",
  chat_members_read: "Просмотр участников чата",
  chat_members_write: "Добавление, изменение и удаление участников чата",
  chat_exports_read: "Скачивание экспортов чата",
  chat_exports_write: "Создание экспортов чата",
  messages_read: "Просмотр сообщений в чатах",
  messages_create: "Отправка сообщений",
  messages_update: "Редактирование сообщений",
  messages_delete: "Удаление сообщений",
  reactions_read: "Просмотр реакций на сообщения",
  reactions_write: "Добавление и удаление реакций",
  pins_write: "Закрепление и открепление сообщений",
  threads_read: "Просмотр тредов (комментариев)",
  threads_create: "Создание тредов (комментариев)",
  link_previews_write: "Unfurl (разворачивание ссылок)",
  views_write: "Открытие форм (представлений)",
  users_read: "Просмотр информации о сотрудниках и списка сотрудников",
  users_create: "Создание новых сотрудников",
  users_update: "Редактирование данных сотрудника",
  users_delete: "Удаление сотрудников",
  group_tags_read: "Просмотр тегов",
  group_tags_write: "Создание, редактирование и удаление тегов",
  bots_read: "Просмотр ботов",
  bots_write: "Управление ботами",
  bot_self_webhook_write: "Самостоятельное управление адресом вебхука бота",
  bot_self_write: "Самостоятельное управление настройками бота",
  profile_read: "Просмотр информации о своем профиле",
  profile_write: "Изменение информации о своем профиле",
  profile_status_read: "Просмотр статуса профиля",
  profile_status_write: "Изменение и удаление статуса профиля",
  profile_avatar_write: "Изменение и удаление аватара профиля",
  user_status_read: "Просмотр статуса сотрудника",
  user_status_write: "Изменение и удаление статуса сотрудника",
  user_avatar_write: "Изменение и удаление аватара сотрудника",
  custom_properties_read: "Просмотр дополнительных полей",
  company_read: "Просмотр информации о пространстве и его настроек",
  company_write: "Изменение названия пространства и основных настроек",
  invite_links_write: "Получение и перевыпуск ссылки-приглашения в пространство",
  audit_events_read: "Просмотр журнала аудита",
  company_chats_read: "Просмотр списка всех чатов пространства",
  company_bots_read: "Просмотр списка всех ботов пространства",
  company_messages_read: "Просмотр истории сообщений пространства",
  tasks_read: "Просмотр напоминаний",
  tasks_create: "Создание напоминаний",
  tasks_update: "Изменение напоминания",
  tasks_delete: "Удаление напоминания",
  files_read: "Скачивание файлов",
  uploads_write: "Получение данных для загрузки файлов",
  webhooks_events_read: "Просмотр лога вебхуков",
  webhooks_events_delete: "Удаление записи в логе вебхука",
  search_users: "Поиск по сотрудникам",
  search_chats: "Поиск по чатам",
  search_messages: "Поиск по сообщениям",
  drafts_read: "Просмотр черновиков и отложенных сообщений",
  drafts_write: "Создание, изменение и удаление черновиков и отложенных сообщений",
  important_messages_read: "Просмотр важных сообщений",
  important_messages_write: "Добавление сообщений в важные и удаление из важных",
  apps_read: "Просмотр доступных приложений, а у тех, что можно менять, их журнала, исходников и имён секретов",
  apps_write: "Создание, загрузка версий, изменение и удаление приложений и их секретов",
  app_functions_read: "Список функций приложений и вызов функций чтения (query)",
  app_functions_use: "Вызов функций приложений, которые меняют данные или действуют (mutation, action и job)",
})
// Скоупы, которые бэкенд выдаёт приложениям (`app: true` в config/oauth_scopes.yml pachca-back). Копию этого списка
// сверяет spec/lib/oauth_scopes_spec.rb бэкенда: меняйте его там в том же изменении.
@extension("x-app-scopes", #["chats:read", "chats:create", "chats:update", "chats:mark_unread", "chats:mark_read", "chats:archive", "chats:leave", "video_room_links:create", "video_calls:record", "search:chats", "chat_members:read", "chat_members:write", "messages:read", "messages:create", "messages:update", "messages:delete", "search:messages", "reactions:read", "reactions:write", "pins:write", "threads:read", "threads:create", "link_previews:write", "users:read", "search:users", "user_status:read", "group_tags:read", "profile:read", "profile_status:read", "profile_status:write", "custom_properties:read", "company:read", "tasks:read", "tasks:create", "tasks:update", "tasks:delete", "files:read", "uploads:write", "views:write"])
@extension("x-scope-roles", #{
  chats_read: #["owner", "admin", "user", "multi_guest", "bot"],
  chats_create: #["owner", "admin", "user", "bot"],
  chats_update: #["owner", "admin", "user", "multi_guest", "bot"],
  chats_mark_unread: #["owner", "admin", "user", "multi_guest", "bot"],
  chats_mark_read: #["owner", "admin", "user", "multi_guest", "bot"],
  chats_archive: #["owner", "admin", "user", "multi_guest", "bot"],
  chats_leave: #["owner", "admin", "user", "bot"],
  video_room_links_create: #["owner", "admin", "user", "bot"],
  video_calls_record: #["owner", "admin", "user", "multi_guest", "bot"],
  chat_members_read: #["owner", "admin", "user", "multi_guest", "bot"],
  chat_members_write: #["owner", "admin", "user", "multi_guest", "bot"],
  chat_exports_read: #["owner"],
  chat_exports_write: #["owner"],
  messages_read: #["owner", "admin", "user", "multi_guest", "bot"],
  messages_create: #["owner", "admin", "user", "multi_guest", "bot"],
  messages_update: #["owner", "admin", "user", "multi_guest", "bot"],
  messages_delete: #["owner", "admin", "user", "multi_guest", "bot"],
  reactions_read: #["owner", "admin", "user", "multi_guest", "bot"],
  reactions_write: #["owner", "admin", "user", "multi_guest", "bot"],
  pins_write: #["owner", "admin", "user", "multi_guest", "bot"],
  threads_read: #["owner", "admin", "user", "multi_guest", "bot"],
  threads_create: #["owner", "admin", "user", "multi_guest", "bot"],
  link_previews_write: #["owner", "admin", "user", "bot"],
  views_write: #["owner", "admin", "user", "multi_guest", "bot"],
  users_read: #["owner", "admin", "user", "multi_guest", "bot"],
  users_create: #["owner", "admin"],
  users_update: #["owner", "admin"],
  users_delete: #["owner", "admin"],
  group_tags_read: #["owner", "admin", "user", "multi_guest", "bot"],
  group_tags_write: #["owner", "admin"],
  bots_read: #["owner", "admin", "user"],
  bots_write: #["owner", "admin", "user"],
  bot_self_webhook_write: #["bot"],
  bot_self_write: #["bot"],
  profile_read: #["owner", "admin", "user", "multi_guest", "bot"],
  profile_write: #["owner", "admin", "user", "multi_guest"],
  profile_status_read: #["owner", "admin", "user", "multi_guest", "bot"],
  profile_status_write: #["owner", "admin", "user", "multi_guest", "bot"],
  profile_avatar_write: #["owner", "admin", "user", "multi_guest", "bot"],
  user_status_read: #["owner", "admin", "user", "multi_guest", "bot"],
  user_status_write: #["owner", "admin"],
  user_avatar_write: #["owner", "admin"],
  custom_properties_read: #["owner", "admin", "user", "multi_guest", "bot"],
  company_read: #["owner", "admin", "user", "multi_guest", "bot"],
  company_write: #["owner", "admin"],
  invite_links_write: #["owner", "admin"],
  audit_events_read: #["owner"],
  company_chats_read: #["owner"],
  company_bots_read: #["owner"],
  company_messages_read: #["owner"],
  tasks_read: #["owner", "admin", "user", "multi_guest", "bot"],
  tasks_create: #["owner", "admin", "user", "multi_guest", "bot"],
  tasks_update: #["owner", "admin", "user", "multi_guest", "bot"],
  tasks_delete: #["owner", "admin", "user", "multi_guest", "bot"],
  files_read: #["owner", "admin", "user", "multi_guest", "bot"],
  uploads_write: #["owner", "admin", "user", "multi_guest", "bot"],
  webhooks_events_read: #["owner", "admin", "user", "bot"],
  webhooks_events_delete: #["owner", "admin", "user", "bot"],
  search_users: #["owner", "admin", "user", "multi_guest", "bot"],
  search_chats: #["owner", "admin", "user", "multi_guest", "bot"],
  search_messages: #["owner", "admin", "user", "multi_guest", "bot"],
  drafts_read: #["owner", "admin", "user", "multi_guest"],
  drafts_write: #["owner", "admin", "user", "multi_guest"],
  important_messages_read: #["owner", "admin", "user", "multi_guest"],
  important_messages_write: #["owner", "admin", "user", "multi_guest"],
  apps_read: #["owner", "admin", "user", "multi_guest"],
  apps_write: #["owner", "admin"],
  app_functions_read: #["owner", "admin", "user", "multi_guest", "bot"],
  app_functions_use: #["owner", "admin", "user", "multi_guest", "bot"],
})
enum OAuthScope {
  @doc("Просмотр чатов и списка чатов")
  chats_read: "chats:read",

  @doc("Создание новых чатов")
  chats_create: "chats:create",

  @doc("Изменение настроек чата")
  chats_update: "chats:update",

  @doc("Отметка собственных чатов непрочитанными")
  chats_mark_unread: "chats:mark_unread",

  @doc("Отметка собственных чатов прочитанными")
  chats_mark_read: "chats:mark_read",

  @doc("Архивация и разархивация чатов")
  chats_archive: "chats:archive",

  @doc("Выход из чатов")
  chats_leave: "chats:leave",

  @doc("Создание ссылок на видеозвонки с возможностью приглашать внешних гостей")
  video_room_links_create: "video_room_links:create",

  @doc("Управление записью видеозвонков")
  video_calls_record: "video_calls:record",

  @doc("Просмотр участников чата")
  chat_members_read: "chat_members:read",

  @doc("Добавление, изменение и удаление участников чата")
  chat_members_write: "chat_members:write",

  @doc("Скачивание экспортов чата")
  chat_exports_read: "chat_exports:read",

  @doc("Создание экспортов чата")
  chat_exports_write: "chat_exports:write",

  @doc("Просмотр сообщений в чатах")
  messages_read: "messages:read",

  @doc("Отправка сообщений")
  messages_create: "messages:create",

  @doc("Редактирование сообщений")
  messages_update: "messages:update",

  @doc("Удаление сообщений")
  messages_delete: "messages:delete",

  @doc("Просмотр реакций на сообщения")
  reactions_read: "reactions:read",

  @doc("Добавление и удаление реакций")
  reactions_write: "reactions:write",

  @doc("Закрепление и открепление сообщений")
  pins_write: "pins:write",

  @doc("Просмотр тредов (комментариев)")
  threads_read: "threads:read",

  @doc("Создание тредов (комментариев)")
  threads_create: "threads:create",

  @doc("Unfurl (разворачивание ссылок)")
  link_previews_write: "link_previews:write",

  @doc("Просмотр информации о сотрудниках и списка сотрудников")
  users_read: "users:read",

  @doc("Создание новых сотрудников")
  users_create: "users:create",

  @doc("Редактирование данных сотрудника")
  users_update: "users:update",

  @doc("Удаление сотрудников")
  users_delete: "users:delete",

  @doc("Просмотр тегов")
  group_tags_read: "group_tags:read",

  @doc("Создание, редактирование и удаление тегов")
  group_tags_write: "group_tags:write",

  @doc("Просмотр ботов")
  bots_read: "bots:read",

  @doc("Управление ботами")
  bots_write: "bots:write",

  @doc("Самостоятельное управление адресом вебхука бота")
  bot_self_webhook_write: "bot_self:webhook:write",

  @doc("Самостоятельное управление настройками бота")
  bot_self_write: "bot_self:write",

  @doc("Просмотр информации о своем профиле")
  profile_read: "profile:read",

  @doc("Изменение информации о своем профиле")
  profile_write: "profile:write",

  @doc("Просмотр статуса профиля")
  profile_status_read: "profile_status:read",

  @doc("Изменение и удаление статуса профиля")
  profile_status_write: "profile_status:write",

  @doc("Изменение и удаление аватара профиля")
  profile_avatar_write: "profile_avatar:write",

  @doc("Просмотр статуса сотрудника")
  user_status_read: "user_status:read",

  @doc("Изменение и удаление статуса сотрудника")
  user_status_write: "user_status:write",

  @doc("Изменение и удаление аватара сотрудника")
  user_avatar_write: "user_avatar:write",

  @doc("Просмотр дополнительных полей")
  custom_properties_read: "custom_properties:read",

  @doc("Просмотр информации о пространстве и его настроек")
  company_read: "company:read",

  @doc("Изменение названия пространства и основных настроек")
  company_write: "company:write",

  @doc("Получение и перевыпуск ссылки-приглашения в пространство")
  invite_links_write: "invite_links:write",

  @doc("Просмотр журнала аудита")
  audit_events_read: "audit_events:read",

  @doc("Просмотр списка всех чатов пространства")
  company_chats_read: "company_chats:read",

  @doc("Просмотр списка всех ботов пространства")
  company_bots_read: "company_bots:read",

  @doc("Просмотр истории сообщений пространства")
  company_messages_read: "company_messages:read",

  @doc("Просмотр напоминаний")
  tasks_read: "tasks:read",

  @doc("Создание напоминаний")
  tasks_create: "tasks:create",

  @doc("Изменение напоминания")
  tasks_update: "tasks:update",

  @doc("Удаление напоминания")
  tasks_delete: "tasks:delete",

  @doc("Скачивание файлов")
  files_read: "files:read",

  @doc("Получение данных для загрузки файлов")
  uploads_write: "uploads:write",

  @doc("Открытие форм (представлений)")
  views_write: "views:write",

  @doc("Просмотр лога вебхуков")
  webhooks_events_read: "webhooks:events:read",

  @doc("Удаление записи в логе вебхука")
  webhooks_events_delete: "webhooks:events:delete",

  @doc("Поиск по сотрудникам")
  search_users: "search:users",

  @doc("Поиск по чатам")
  search_chats: "search:chats",

  @doc("Поиск по сообщениям")
  search_messages: "search:messages",

  @doc("Просмотр черновиков и отложенных сообщений")
  drafts_read: "drafts:read",

  @doc("Создание, изменение и удаление черновиков и отложенных сообщений")
  drafts_write: "drafts:write",

  @doc("Просмотр важных сообщений")
  important_messages_read: "important_messages:read",

  @doc("Добавление сообщений в важные и удаление из важных")
  important_messages_write: "important_messages:write",

  @doc("Просмотр доступных приложений, а у тех, что можно менять, их журнала, исходников и имён секретов. Раздел «Приложения» включают пространству по запросу на странице https://pachca.com/custom-apps.")
  apps_read: "apps:read",

  @doc("Создание, загрузка версий, изменение и удаление приложений и их секретов. Раздел «Приложения» включают пространству по запросу на странице https://pachca.com/custom-apps.")
  apps_write: "apps:write",

  @doc("Список функций приложений и вызов функций чтения (query). Раздел «Приложения» включают пространству по запросу на странице https://pachca.com/custom-apps.")
  app_functions_read: "app_functions:read",

  @doc("Вызов функций приложений, которые меняют данные или действуют (mutation, action и job). Раздел «Приложения» включают пространству по запросу на странице https://pachca.com/custom-apps.")
  app_functions_use: "app_functions:use",
}

@doc("Токен доступа")
model AccessTokenInfo {
  @doc("Идентификатор токена")
  @example(4827)
  id: int64;

  @doc("Маскированный токен (видны первые 8 и последние 4 символа)")
  @example("cH5kR9mN...x7Qp")
  token: string;

  @doc("Имя токена. У входа из CLI это имя устройства, у токена внешнего приложения — имя приложения. `null`, если имени нет, например у токена, который сотрудник выдал боту на экране согласия.")
  @example("Мой API токен")
  name: string | null;

  @doc("Идентификатор владельца токена")
  @example(12)
  user_id: int64;

  @doc("Список скоупов токена")
  @example(#[OAuthScope.messages_read, OAuthScope.chats_read])
  scopes: OAuthScope[];

  @doc("Дата создания токена")
  @example(utcDateTime.fromISO("2025-01-15T10:30:00.000Z"))
  created_at: utcDateTime;

  @doc("Дата отзыва токена. Всегда `null`: по отозванному токену метод возвращает 401.")
  @example(null)
  revoked_at: utcDateTime | null;

  @doc("Время жизни токена в секундах. У входа из CLI и у токена внешнего приложения, которому сотрудник выдал доступ, здесь `3600`: токен живёт час и продлевается токеном обновления, CLI делает это сам. У остальных токенов `null`: они бессрочные.")
  @example(null)
  expires_in: int32 | null;

  @doc("Дата последнего использования токена. `null`, пока по токену не было ни одного запроса. Обновляется не чаще раза в минуту, поэтому может отставать.")
  @example(utcDateTime.fromISO("2025-02-24T14:20:00.000Z"))
  last_used_at: utcDateTime | null;

  @doc("Дата входа из CLI или выдачи доступа внешнему приложению. При продлении токена не меняется. У остальных токенов `null`.")
  @example(null)
  authorized_at: utcDateTime | null;
}

@doc("Токен сотрудника, выданный боту в обмен на код авторизации")
model OAuthToken {
  @doc("Токен сотрудника. Передаётся в заголовке `Authorization: Bearer` при запросах от его имени.")
  @example("pato_bm90X2FfcmVhbF90b2tlbg")
  access_token: string;

  @doc("Тип токена, всегда `Bearer`")
  @example("Bearer")
  token_type: "Bearer";

  @doc("Токен обновления. Токен сотрудника бессрочный, поэтому обновлять его не нужно.")
  @example("cmVmcmVzaF9ub3RfcmVhbA")
  refresh_token: string;

  @doc("Выданные права через пробел. Набор берётся из настроек бота.")
  @example("chats:read messages:read tasks:read tasks:create")
  scope: string;

  @doc("Время выдачи токена в формате Unix time, в секундах")
  @example(1790242260)
  created_at: int64;
}

@doc("Запрос на обмен кода авторизации на токен")
model OAuthTokenRequest {
  @doc("Тип запроса, всегда `authorization_code`")
  @example("authorization_code")
  grant_type: "authorization_code";

  @doc("Код авторизации из адреса возврата")
  @example("ZmFrZV9hdXRoX2NvZGU")
  code: string;

  @doc("Адрес возврата — тот же, что в ссылке авторизации")
  @example("https://bot.example.com/oauth/callback")
  redirect_uri: string;

  @doc("Идентификатор клиента с вкладки «OAuth» в карточке бота. Не нужен, если клиент передаёт его заголовком `Authorization: Basic`.")
  @example("aB3dE5fG7hJ9kL1mN3pQ5rS7tU9vW1xY")
  client_id?: string;

  @doc("Секрет клиента серверного приложения. Вместе с `client_id` его можно передать заголовком `Authorization: Basic`.")
  @example("dGhpc19pc19ub3RfYV9yZWFsX3NlY3JldA")
  client_secret?: string;

  @doc("Проверочный код PKCE, из которого получен `code_challenge` ссылки авторизации. Обязателен для приложения без секрета.")
  @example("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk")
  code_verifier?: string;
}

@doc("Что передано в запросе на отзыв токена")
@extension("x-enum-descriptions", #{
  access_token: "Токен сотрудника",
  refresh_token: "Токен обновления",
})
enum OAuthTokenTypeHint {
  access_token: "access_token",
  refresh_token: "refresh_token",
}

@doc("Запрос на отзыв токена")
model OAuthRevokeRequest {
  @doc("Токен сотрудника или его токен обновления")
  @example("pato_bm90X2FfcmVhbF90b2tlbg")
  token: string;

  @doc("Что передано в `token`. Без подсказки сервер определит сам.")
  @example(OAuthTokenTypeHint.access_token)
  token_type_hint?: OAuthTokenTypeHint;

  @doc("Идентификатор клиента серверного приложения")
  @example("aB3dE5fG7hJ9kL1mN3pQ5rS7tU9vW1xY")
  client_id?: string;

  @doc("Секрет клиента серверного приложения. Вместе с `client_id` его можно передать заголовком `Authorization: Basic`.")
  @example("dGhpc19pc19ub3RfYV9yZWFsX3NlY3JldA")
  client_secret?: string;
}

// ============================================================================
// Error Models
// ============================================================================

@extension("x-error", true)
@doc("Ошибка API (используется для 400, 402, 403, 404, 409, 410, 422, 429, 503, 504)")
model ApiError {
  @doc("Массив ошибок")
  errors: ApiErrorItem[];
}

@doc("Детальная информация об ошибке")
model ApiErrorItem {
  @doc("Ключ поля с ошибкой. `system`, если ошибка не относится к конкретному полю.")
  @example("field.name")
  key: string;
  
  @doc("Значение, которое вызвало ошибку, как его передали или как оно хранится: обычно строка, число или массив, например `id` ботов у кода `bot_add_denied`, а бывает и логическое значение или объект. `null`, если ошибка не относится к конкретному значению.")
  @example("invalid_value")
  value: string | numeric | boolean | unknown[] | Record<unknown> | null;
  
  @doc("Сообщение об ошибке")
  @example("Поле не может быть пустым")
  message: string;
  
  @doc("Код ошибки")
  @example(ValidationErrorCode.blank)
  code: ValidationErrorCode;
  
  @doc("Дополнительные данные об ошибке. Содержимое зависит от кода ошибки: `{id: number}` — при ошибке кастомного свойства (идентификатор свойства), `{record: {type: string, id: number}, query: string}` — при ошибке авторизации, `{draft_id: number}` — когда черновик в этом чате уже есть, `{limit: number, remaining: number, reset_at: string}` — при исчерпанном суточном лимите писем-приглашений (`reset_at` — когда в окне освободится место), `{version: number}` — у `version_conflict` (номер текущей версии приложения), `AppConsentRequired` — у `consent_required` (права, точки входа, их изменения и изменения базы для подтверждения), `{problems: string[]}` — у отказов загрузки версии приложения `protocol_unsupported` (ещё `accepted: number[]`), `manifest_invalid`, `artifact_invalid`, `migration_blocked` и `quota_exceeded` (ещё `quota`, `limit`, `used`). В большинстве случаев `null`.")
  @example(null)
  payload: Record<unknown> | null;
}

@doc("Ошибка вызова функции приложения")
model AppFunctionError {
  @doc("Массив ошибок")
  errors: AppFunctionErrorItem[];
}

@doc("Ошибка API или отказ функции приложения")
model AppFunctionErrorItem {
  ...OmitProperties<ApiErrorItem, "code">;

  @doc("Код ошибки API или строка, которую автор функции передал в `AppError`. Регистр сохраняется.")
  @example("bad_title")
  code: string;
}

@doc("Код ошибки OAuth")
@extension("x-enum-descriptions", #{
  invalid_token: "Токен не передан, не найден, истёк или отозван",
  insufficient_scope: "У токена нет скоупа, который нужен методу",
  role_forbidden: "Скоуп у токена есть, но роль его владельца не позволяет действие",
  invalid_request: "В запросе нет обязательного параметра или он передан неверно",
  invalid_client: "Неверный `client_id` или `client_secret`",
  invalid_grant: "Код истёк, уже использован, выдан для другого `redirect_uri` или не подходит `code_verifier`",
  unsupported_grant_type: "Значение `grant_type` не поддерживается",
  unauthorized_client: "Токен выдан другому боту или клиент не подтвердил себя",
})
enum OAuthErrorCode {
  @doc("Токен не передан, не найден, истёк или отозван")
  invalid_token: "invalid_token",

  @doc("У токена нет скоупа, который нужен методу")
  insufficient_scope: "insufficient_scope",

  @doc("Скоуп у токена есть, но роль его владельца не позволяет действие")
  role_forbidden: "role_forbidden",

  @doc("В запросе нет обязательного параметра или он передан неверно")
  invalid_request: "invalid_request",

  @doc("Неверный `client_id` или `client_secret`")
  invalid_client: "invalid_client",

  @doc("Код истёк, уже использован, выдан для другого `redirect_uri` или не подходит `code_verifier`")
  invalid_grant: "invalid_grant",

  @doc("Значение `grant_type` не поддерживается")
  unsupported_grant_type: "unsupported_grant_type",

  @doc("Токен выдан другому боту или клиент не подтвердил себя")
  unauthorized_client: "unauthorized_client",
}

@extension("x-error", true)
@doc("Ошибка OAuth авторизации (используется для 401 и 403)")
model OAuthError {
  @doc("Код ошибки. Методы API отвечают кодами `invalid_token` (`401`), `insufficient_scope` и `role_forbidden` (`403`). Остальными кодами отвечают методы обмена и отзыва токена.")
  @example(OAuthErrorCode.invalid_token)
  error: OAuthErrorCode;
  
  @doc("Описание ошибки")
  @example("Access token is missing")
  error_description: string;
}

// 403 comes in two shapes: OAuthError when the token lacks the scope or the role
// allows no such action, ApiError when the access check on the object itself refuses.
alias ForbiddenError = ApiError | OAuthError;

@doc("Параметры для загрузки файла")
model UploadParams {
  @doc("Используемый заголовок (в данном запросе — attachment)")
  @example("attachment")
  @encodedName("application/json", "Content-Disposition")
  contentDisposition: string;
  
  @doc("Уровень безопасности, `private`. Приходит не во всех пространствах: если поле есть в ответе, его передают в форме загрузки.")
  @example("private")
  acl?: string;
  
  @doc("Уникальная policy для загрузки файла")
  @example("eyJloNBpcmF0aW9uIjoiMjAyPi0xMi0wOFQwNjo1NzozNFHusCJjb82kaXRpb25zIjpbeyJidWNrZXQiOiJwYWNoY2EtcHJhYy11cGxvYWRzOu0sWyJzdGFydHMtd3l4aCIsIiRrZXkiLCJhdHRhY8hlcy9maWxlcy1xODUyMSJdLHsiQ29udGVudC1EaXNwb3NpdGlvbiI6ImF0dGFjaG1lbnQifSx2ImFjbCI3InByaXZhdGUifSx7IngtYW16LWNyZWRlbnRpYWwi2iIxNDIxNTVfc3RhcGx4LzIwMjIxMTI0L2J1LTFhL5MzL1F2czRfcmVxdWVzdCJ9LHsieC1hbXotYWxnb3JpdGhtIjytQVdTNC1ITUFDLVNIQTI1NiJ7LHsieC1hbXotZGF0ZSI6IjIwMjIxMTI0VDA2NTczNFoifV12")
  policy: string;
  
  @doc("x-amz-credential для загрузки файла")
  @example("286471_server/20211122/kz-6x/s3/aws4_request")
  @encodedName("application/json", "x-amz-credential")
  xAmzCredential: string;
  
  @doc("Используемый алгоритм (в данном запросе — AWS4-HMAC-SHA256)")
  @example("AWS4-HMAC-SHA256")
  @encodedName("application/json", "x-amz-algorithm")
  xAmzAlgorithm: string;
  
  @doc("Уникальный x-amz-date для загрузки файла")
  @example("20211122T065734Z")
  @encodedName("application/json", "x-amz-date")
  xAmzDate: string;
  
  @doc("Уникальная подпись для загрузки файла")
  @example("87e8f3ba4083c937c0e891d7a11tre932d8c33cg4bacf5380bf27624c1ok1475")
  @encodedName("application/json", "x-amz-signature")
  xAmzSignature: string;
  
  @doc("Уникальный ключ для загрузки файла. Чтобы приложить файл, в ключе заменяют `\${filename}` на имя файла, а остальное передают как есть: начало ключа бывает разным.")
  @example("attaches/files/93746/e354fd79-4f3e-4b5a-9c8d-1a2b3c4d5e6f/\${filename}")
  key: string;

  @doc("Имя хранилища. Приходит не во всех пространствах: если поле есть в ответе, его передают в форме загрузки.")
  @example("uploads")
  bucket?: string;

  @doc("Адрес хранилища, куда отправляется форма загрузки")
  @example("https://uploads.storage.example.com")
  @encodedName("application/json", "direct_url")
  directUrl: string;
}

@doc("Запрос на создание сотрудника")
model UserCreateRequest {
  user: {
    @doc("Имя")
    @maxLength(255)
    @example("Олег")
    first_name?: string;

    @doc("Фамилия")
    @maxLength(255)
    @example("Петров")
    last_name?: string;

    @doc("Электронная почта. На неё уходит приглашение, а без письма (`skip_email_notify`) сотрудник входит в Пачку по этому адресу сам.")
    @maxLength(255)
    @example("olegp@example.com")
    email: string;

    @doc("Телефон")
    @maxLength(255)
    @example("+79001234567")
    phone_number?: string;

    @doc("Имя пользователя: латинские и кириллические буквы, цифры, `_`, `-` и `.`, иначе ответ `400` с кодом `invalid`. Ники `here` и `all` зарезервированы: на них ответ `400` с кодом `use_of_system_words`.")
    @maxLength(255)
    @example("olegpetrov")
    nickname?: string;

    @doc("Департамент")
    @maxLength(255)
    @example("Продукт")
    department?: string;

    @doc("Должность")
    @maxLength(255)
    @example("CIO")
    title?: string;

    @doc("Уровень доступа, по умолчанию `user`")
    @example(UserCreateRole.user)
    role?: UserCreateRole;

    @doc("Деактивация пользователя")
    @example(false)
    suspended?: boolean = false;

    @doc("Массив названий тегов, привязываемых к сотруднику. Значение, которое не является массивом непустых строк, игнорируется. Новое название проверяется так же, как в методе [Новый тег](POST /group_tags), но ошибка приходит со статусом `422`. Название с `@` получает код `invalid`, `here` и `all` в любом регистре — `use_of_system_words`, а название длиннее 255 символов — `too_long`. Сотрудник тогда не заводится.")
    @example(#["Product", "Design"])
    list_tags?: string[];

    @doc("Идентификаторы чатов, в которые сотрудник будет добавлен сразу при создании. Для роли `guest` параметр обязателен и должен содержать ровно один активный чат.")
    @example(#[12345])
    chat_ids?: int32[];

    @doc("Задаваемые дополнительные поля. Ошибка в них отменяет запрос целиком, и сотрудник не заводится.")
    custom_properties?: {
      @doc("Идентификатор поля")
      @example(1678)
      id: int32;

      @doc("Устанавливаемое значение. Число передают целым и цифрами, например `\"3\"`, а дату — в формате YYYY-MM-DD: другая запись может сохраниться искажённой и без ошибки, например `\"2,5\"` станет 25. Пустая строка очищает поле.")
      @maxLength(768)
      @example("Санкт-Петербург")
      value: string;
    }[];
  };

  @doc("Пропуск этапа отправки приглашения сотруднику. Сотруднику не будет отправлено письмо на электронную почту с приглашением создать аккаунт. Полезно при предварительном создании аккаунтов перед входом через SSO.")
  @example(false)
  skip_email_notify?: boolean = false;
}

@doc("Запрос на редактирование сотрудника")
model UserUpdateRequest {
  @doc("Собранный объект параметров редактируемого сотрудника")
  user: {
    @doc("Имя")
    @maxLength(255)
    @example("Олег")
    first_name?: string;

    @doc("Фамилия")
    @maxLength(255)
    @example("Петров")
    last_name?: string;

    @doc("Электронная почта. После её смены сотрудник считается ещё не входившим: `invite_status` приходит `sent`, а `last_activity_at` — `null`, пока он снова не зайдёт в Пачку.")
    @maxLength(255)
    @example("olegpetrov@example.com")
    email?: string;

    @doc("Телефон")
    @maxLength(255)
    @example("+79001234567")
    phone_number?: string;

    @doc("Имя пользователя: латинские и кириллические буквы, цифры, `_`, `-` и `.`, иначе ответ `400` с кодом `invalid`. Ники `here` и `all` зарезервированы: на них ответ `400` с кодом `use_of_system_words`. Ник, занятый другим сотрудником без учёта регистра, отвечает `400` с кодом `already_exists`: случайные символы, как в методе [Новый сотрудник](POST /users), здесь не дописываются. У сотрудника с `sso: true` занятый ник молча остаётся прежним. Ник бота состоит из латинских букв, цифр и `_`, оканчивается на `_bot` и уникален в пространстве, иначе метод отвечает `422` с ошибкой на поле `nickname`: `invalid` или `already_exists`. Другие ошибки ника бота при его смене, например `blank` или `too_long`, тоже приходят с `422`. Прежний ник бота проверяется, только когда его меняют.")
    @maxLength(255)
    @example("olegpetrov")
    nickname?: string;

    @doc("Департамент")
    @maxLength(255)
    @example("Отдел разработки")
    department?: string;
    
    @doc("Должность")
    @maxLength(255)
    @example("Старший разработчик")
    title?: string;
    
    @doc("Уровень доступа. Роли в чатах, где сотрудник уже состоит, при смене между `user` и `admin` остаются прежними: их меняет метод [Редактирование роли участника](PUT /chats/{id}/members/{user_id}). Перевод сотрудника или мульти-гостя в гости (`guest` с `chat_ids`) снимает с него все теги и выводит его из остальных бесед и каналов, кроме личных переписок и тредов. В тредах роль администратора или редактора меняется на участника, владелец треда остаётся владельцем. Все его токены, включая доступы, выданные ботам и приложениям, отзываются и отвечают `401`. Повышение роли ничего из этого не возвращает.")
    @example(UserRoleInput.user)
    role?: UserRoleInput;

    @doc("Чат, в котором останется сотрудник при переводе в гости (`role: \"guest\"`): ровно одна активная беседа или канал, куда у токена есть право добавлять участников. Без такого чата ответ `400` по этому полю, и не меняется ничего. При других ролях и у того, кто уже гость, поле не учитывается. При переводе в гости сотруднику с указанной почтой уходит письмо о смене роли со ссылкой на этот чат, даже если он ещё не входил в Пачку или приостановлен. В суточный лимит писем-приглашений оно не идёт.")
    @example(#[12345])
    chat_ids?: int32[];

    @doc("Деактивация пользователя. Владельца пространства приостановить нельзя никому, в том числе ему самому: ответ `403`. Токены сотрудника при этом отзываются, и `false` их не возвращает. Токены бота остаются, но пока он приостановлен, запросы с ними отвечают `403` с кодом `access_denied`.")
    @example(false)
    suspended?: boolean;

    @doc("Массив названий тегов, привязываемых к сотруднику. Список заменяет прежний целиком, пустой снимает все теги. Значение, которое не является массивом непустых строк, игнорируется: теги сотрудника не меняются. Новое название проверяется так же, как в методе [Новый тег](POST /group_tags), но ошибка приходит со статусом `422`. Название с `@` получает код `invalid`, `here` и `all` в любом регистре — `use_of_system_words`, а название длиннее 255 символов — `too_long`. Тогда не меняется ничего. В тег можно добавить только бота, которого может добавить в чат любой сотрудник и у которого выключена настройка «Ограничить одним чатом». Если бот этим условиям не отвечает, а в списке есть тег, которого у него ещё нет, метод отвечает `422` на поле `group_tags` и ничего не меняет: с кодом `single_chat_bot_tag_denied`, когда бот ограничен одним чатом, и `restricted_bot_tag_denied`, когда в настройке «Кто может добавлять бота в чаты» выбран «Создатель» или «Создатель и Администраторы». Подробнее — в разделе [Бот в тегах](/guides/bots/settings#bot-v-tegah).")
    @example(#["Product", "Design"])
    @extension("x-replaces-set", true)
    list_tags?: string[];
    
    @doc("Задаваемые дополнительные поля")
    custom_properties?: {
      @doc("Идентификатор поля")
      @example(1678)
      id: int32;
      
      @doc("Устанавливаемое значение. Число передают целым и цифрами, например `\"3\"`, а дату — в формате YYYY-MM-DD: другая запись может сохраниться искажённой и без ошибки, например `\"2,5\"` станет 25. Пустая строка очищает поле.")
      @maxLength(768)
      @example("Санкт-Петербург")
      value: string;
    }[];
  };
}

@doc("Запрос на редактирование своего профиля")
model ProfileUpdateRequest {
  @doc("Поля своей карточки, которые нужно изменить. Все поля необязательные: пустой объект ничего не меняет. Любое другое поле отвечает `422` с кодом `not_applicable`.")
  user: {
    @doc("Имя")
    @maxLength(255)
    @example("Олег")
    first_name?: string;

    @doc("Фамилия")
    @maxLength(255)
    @example("Петров")
    last_name?: string;

    @doc("Телефон")
    @maxLength(255)
    @example("+79001234567")
    phone_number?: string;

    @doc("Имя пользователя: латинские и кириллические буквы, цифры, `_`, `-` и `.`. Ники `here` и `all` зарезервированы. Ник, занятый другим сотрудником без учёта регистра, отвечает ошибкой с кодом `already_exists`, в том числе у сотрудника с `sso: true`.")
    @maxLength(255)
    @example("olegpetrov")
    nickname?: string;

    @doc("Департамент")
    @maxLength(255)
    @example("Отдел разработки")
    department?: string;

    @doc("Должность")
    @maxLength(255)
    @example("Старший разработчик")
    title?: string;

    @doc("Часовой пояс: идентификатор IANA, например `Europe/Moscow`, иначе ответ `422` с кодом `invalid`. Заданный пояс выключает его автоопределение по устройству.")
    @example("Europe/Moscow")
    time_zone?: string;

    @doc("Задаваемые дополнительные поля. Каждое поле указывается один раз. Поля типов «Файл» и «Множественный выбор» через API не меняются: ответ `422` с кодом `not_applicable`. Неизвестный `id` отвечает кодом `not_found`. Какое поле не прошло проверку, говорит `payload.id` ошибки.")
    custom_properties?: {
      @doc("Идентификатор поля")
      @example(1678)
      id: int32;

      @doc("Устанавливаемое значение. Число передают целым, например `\"3\"`, а дату — в формате YYYY-MM-DD с годом не раньше 1583, иначе ответ `422` на поле `custom_properties.value` с кодом `invalid`. Пустая строка очищает поле.")
      @maxLength(768)
      @example("Санкт-Петербург")
      value: string;
    }[];
  };
}

@doc("Запрос на установку статуса")
model StatusUpdateRequest {
  status: {
    @doc("Emoji символ статуса. Обязателен, если статуса ещё нет, кроме «Нет на месте». Эмодзи в текстовой форме (без U+FE0F или с U+FE0E) сохраняется и возвращается с U+FE0F. Пустое значение допустимо только вместе с пустым `title` и режимом «Нет на месте», иначе ответ `400` с кодом `blank`, несколько эмодзи отклоняются с кодом `invalid`, текст вместо эмодзи или рядом с ним — с кодом `wrong_emoji`.")
    @example("🎮")
    emoji?: string;

    @doc("Текст статуса. Обязателен, если статуса ещё нет, кроме «Нет на месте». Пустое значение допустимо на тех же условиях, что у `emoji`.")
    @maxLength(50)
    @example("Очень занят")
    title?: string;

    @doc("Срок жизни статуса (ISO-8601). Смещение вида `+03:00` учитывается, время без смещения считается UTC. `null` убирает срок: статус не снимется сам.")
    @example(utcDateTime.fromISO("2024-04-08T10:00:00.000Z"))
    expires_at?: utcDateTime | null;

    @doc("Режим «Нет на месте»")
    @example(true)
    is_away?: boolean;

    @doc("Текст сообщения при режиме «Нет на месте». Отображается в профиле и при личных сообщениях/упоминаниях. Поддерживает Markdown и упоминания `@nickname` и `<@user_id>`, но сохраняется и возвращается обычным текстом: разметка убирается, а упоминание сотрудника заменяется на `@` с его именем и фамилией. Предел 1024 символа действует и на присланный текст, и на получившийся, сверх него ответ `400` с кодом `too_long`. `null` или пустая строка убирает текст.")
    @maxLength(1024)
    @example("Вернусь после 15:00")
    away_message?: string | null;
  };
}

@doc("Запрос на создание или редактирование тега")
model GroupTagRequest {
  group_tag: {
    @doc("Название тега")
    @maxLength(255)
    @example("Новое название тега")
    name: string;
  };
}

@doc("Запрос на создание чата")
model ChatCreateRequest {
  @doc("Собранный объект параметров создаваемого чата")
  chat: {
    @doc("Название беседы или канала. Пустое название или название из одних пробелов отвечает `422` с кодом `blank`.")
    @maxLength(255)
    @example("🤿 aqua")
    name: string;

    @doc("Массив идентификаторов пользователей, которые станут участниками")
    @example(#[186, 187])
    member_ids?: int32[];

    @doc("Массив идентификаторов тегов, которые станут участниками")
    @example(#[86, 18])
    group_tag_ids?: int32[];

    @doc("Канал: в нём пишут создатель, админы и редакторы чата, а подписчики читают, ставят реакции и пишут в тредах. Без этого флага создаётся беседа, где пишут все участники.")
    @example(true)
    channel?: boolean = false;

    @doc("Открытый чат: его видят все сотрудники пространства, кроме гостей и мульти-гостей, и сами вступают в него. Без этого флага чат закрытый, и в нём только добавленные участники.")
    @example(false)
    public?: boolean = false;
  };
}

@doc("Запрос на обновление чата")
model ChatUpdateRequest {
  @doc("Собранный объект параметров обновляемого чата")
  chat: {
    @doc("Название беседы или канала. Пустое название или название из одних пробелов отвечает `400` с кодом `blank`.")
    @maxLength(255)
    @example("Бассейн")
    name?: string;

    @doc("Открытый чат: его видят все сотрудники пространства, кроме гостей и мульти-гостей, и сами вступают в него. С `false` чат становится закрытым, и его видят только участники.")
    @example(true)
    public?: boolean;
  };
}

@doc("Запрос на отметку чата непрочитанным")
model MarkChatUnreadRequest {
  @doc("Идентификатор сообщения, с которого чат становится непрочитанным: оно и все сообщения после него. Если не передать, непрочитанным становится последнее сообщение.")
  @example(1194275)
  @minValue(1)
  message_id?: int32;
}

@doc("Позиция чтения владельца токена в чате")
model ChatReadPosition {
  @doc("Идентификатор последнего прочитанного сообщения. `null`, если в чате нет сообщений. Последнее сообщение чата учитывается, даже если его удалили, поэтому это может быть идентификатор удалённого сообщения, которого нет в списке сообщений.")
  @example(1194275)
  last_read_message_id: int32 | null;
}

@doc("Запрос на добавление участников в чат")
model AddMembersRequest {
  @doc("Массив идентификаторов пользователей, которые станут участниками")
  @example(#[186, 187])
  @minItems(1)
  member_ids: int32[];
  
  @doc("При `true` в чат не приходит системное сообщение о добавлении, а добавленные сотрудники не получают письмо с приглашением. Сообщение бывает только в закрытой беседе, письмо — в беседах и каналах у тех, кто не отключил такие письма. В треде параметр ничего не меняет.")
  @example(true)
  silent?: boolean = false;
}

@doc("Запрос на добавление тегов в чат")
model AddTagsRequest {
  @doc("Массив идентификаторов тегов, которые станут участниками")
  @example(#[86, 18])
  @minItems(1)
  group_tag_ids: int32[];
}

@doc("Запрос на изменение роли участника")
model UpdateMemberRoleRequest {
  @doc("Роль")
  @example(ChatMemberRole.admin)
  role: ChatMemberRole;
}

@doc("Запрос на создание сообщения")
model MessageCreateRequest {
  @doc("Собранный объект параметров создаваемого сообщения")
  message: {
    @doc("Тип сущности. Регистр значения не учитывается. Значение вне списка возвращает `400` с кодом `invalid`.")
    @example(MessageEntityType.discussion)
    entity_type?: MessageEntityType = MessageEntityType.discussion;

    @doc("Идентификатор того, что названо в `entity_type`: беседы или канала, треда либо пользователя. У треда их два: `id` треда указывают с `entity_type: \"thread\"`, а его `chat_id` — с `discussion`, как у любого чата.")
    @example(334)
    entity_id: int32;

    @doc("Текст сообщения. Обязателен, если к сообщению не приложены файлы. Поддерживает упоминания: `@nickname` или `<@user_id>` (будет автоматически преобразовано в `@nickname`). Ник берут из ответа метода, а `user_id` — из данных: ник, составленный из имени, никого не упоминает. `@all` упоминает всех участников чата, `@here` — тех, кто сейчас в сети, а `@` с названием тега без пробелов — сотрудников этого тега. Имя без `@` и упоминание внутри строчного кода или блока кода упоминанием не считаются. У мульти-гостя `<@user_id>` недоступного ему сотрудника остаётся в тексте как есть. До 40 000 байт в UTF-8, для кириллицы это около 20 000 символов. Сообщение уходит под именем владельца токена, у бота — с бейджем «Бот».")
    @example("Вчера мы продали 756 футболок (что на 10% больше, чем в прошлое воскресенье)")
    content?: string;

    @doc("Прикрепляемые файлы")
    @maxItems(10)
    files?: {
      @doc("Путь к файлу, полученный в методе [Загрузка файла](POST /direct_url)")
      @example("attaches/files/93746/e354fd79-4f3e-4b5a-9c8d-1a2b3c4d5e6f/logo.png")
      @maxLength(1000)
      key: string;
      
      @doc("Название файла, которое вы хотите отображать пользователю. Расширение должно совпадать с расширением файла в `key`, иначе ответ будет 422 с кодом `wrong_params`.")
      @example("logo.png")
      @maxLength(255)
      name: string;

      @doc("Тип файла. Из запроса учитываются `voice`, `video` и `file`: с `file` изображение отправляется обычным файлом. Без типа изображение или аудиофайл Пачка определяет по расширению. Файл с `duration_ms` без `file_type` считается голосовым. Голосовое сообщение (`voice`) отправляют с персональным токеном, а с токеном бота ответ `403`.")
      @example(FileType.image)
      file_type?: FileType;
      
      @doc("Размер файла в байтах, отображаемый пользователю. Если не передан или равен 0, Пачка возьмёт размер из хранилища вскоре после сохранения.")
      @example(12345)
      size?: int64;
      
      @doc("Ширина изображения в px (используется в случае, если file_type указан как image)")
      @example(800)
      width?: int32;
      
      @doc("Высота изображения в px (используется в случае, если file_type указан как image)")
      @example(600)
      height?: int32;

      @doc("Длительность в миллисекундах: обязательна у голосового сообщения (`voice`), по желанию у видео (`video`), у остальных типов не сохраняется. Голосовое сообщение длиннее 30 минут (1 800 000 мс) отклоняется с `422` и кодом `wrong_params`.")
      @example(5400)
      @minValue(1)
      duration_ms?: int32;

      @doc("Форма волны для визуализации голосового сообщения. Обязательно для голосовых сообщений (`file_type` — `voice`), для других типов не используется.")
      @example("4,8,12,20,16,10,6,3")
      @maxLength(256)
      waveform?: string;
    }[];

    @doc("Массив строк, каждая из которых представлена массивом кнопок. Максимум 100 кнопок у сообщения, до 8 кнопок в строке. Кнопки показываются под текстом. Кнопка с `url` ведёт по ссылке, кто бы ни отправил сообщение, и события не создаёт. Кнопка с `data` работает в сообщении бота: нажатие на неё приходит событием `button_click` тому боту, который отправил сообщение, а вместе с ним `trigger_id` — на открытие формы по нему есть 3 секунды, метод [Открытие представления](POST /views/open). Нажатие приходит, пока бот состоит в чате сообщения, а у сообщения в треде — в треде или в его родительском чате. Подробности — в разделе [Кнопки](/guides/buttons).")
    @maxItems(32)
    @example(#[#[#{ text: "Подробнее", url: "https://example.com/details" }, #{ text: "Отлично!", data: "awesome" }]])
    buttons?: ButtonRow[];

    @doc("Виджет приложения под текстом сообщения. Отправить его может сотрудник и бот, доступ к приложению для этого не нужен: функция выполняется от имени того, кто смотрит, а кому приложение закрыто, тот видит заглушку. Текст в `content` видят все, в том числе в уведомлениях и поиске. Если платформа приложений не ответила, сообщение не отправляется, метод отвечает `502`. Подробности — на странице [Виджеты в сообщениях](/guides/apps/widgets).")
    widget?: MessageWidgetRequest;

    @doc("Идентификатор сообщения, на которое вы отвечаете с цитатой. Ответить можно на сообщение в любом чате, в том числе в треде: ответ отправляют в тот же чат или тред, где лежит это сообщение, иначе запрос вернёт ошибку `422`. Чтобы написать в тред под сообщением, укажите `entity_type: \"thread\"` и `id` треда в `entity_id`.")
    @example(194270)
    parent_message_id?: int32;
    
    @doc("Ссылка на специальную аватарку отправителя для этого сообщения. Использование этого поля возможно только с access_token бота. До 255 байт в UTF-8.")
    @example("https://example.com/avatar.png")
    @maxLength(255)
    display_avatar_url?: string;

    @doc("Полное специальное имя отправителя для этого сообщения. Вместе с `display_avatar_url` бот подписывает сообщение чужим именем и аватаром, и только это сообщение. Бейдж «Бот» остаётся, а в профиле отправителя видно настоящего бота. Так показывают автора из другой системы, когда переносят в Пачку чужую переписку. С личным токеном поле недоступно, ответ `403`. До 255 байт в UTF-8, для кириллицы это около 127 символов. Подробности — в разделе [Боты](/guides/bots/overview).")
    @example("Бот Поддержки")
    @maxLength(255)
    display_name?: string;
    
    @doc("Пропуск добавления упомянутых сотрудников в тред. В треде упоминание работает ещё и как приглашение: упомянутого сотрудника, которого в треде нет, Пачка туда добавляет, и он получает доступ к треду и родительскому сообщению. Если в пространстве включена настройка «Использовать сквозные треды» (так по умолчанию), упоминание добавляет и сотрудника не из родительского чата, а с `true` в этом поле упоминание никого не добавляет, и тот, кого в треде нет, не получает и уведомления. Упоминание от гостя или мульти-гостя при этом добавляет только тех, с кем у автора есть общий чат. Если настройка выключена, упоминание добавляет только участников родительского чата, и это поле ничего не меняет. В беседе и канале упоминание никого не добавляет, и этот параметр там ничего не меняет.")
    @example(false)
    skip_invite_mentions?: boolean = false;
  };

  @doc("Отображение предпросмотра первой найденной ссылки в тексте сообщения")
  @example(false)
  link_preview?: boolean = false;
}

@doc("Запрос на редактирование сообщения")
model MessageUpdateRequest {
  @doc("Собранный объект параметров редактируемого сообщения")
  message: {
    @doc("Текст сообщения. Поддерживает упоминания: `@nickname` или `<@user_id>` (будет автоматически преобразовано в `@nickname`). Ник берут из ответа метода, а `user_id` — из данных: ник, составленный из имени, никого не упоминает. У мульти-гостя `<@user_id>` недоступного ему сотрудника остаётся в тексте как есть. До 40 000 байт в UTF-8, для кириллицы это около 20 000 символов.")
    @example("Вот попробуйте написать правильно это с первого раза: Будущий, Полощи, Прийти, Грейпфрут, Мозаика, Бюллетень, Дуршлаг, Винегрет.")
    content?: string;
    
    @doc("Прикрепляемые файлы. Переданный набор заменяет прежний: чтобы оставить уже приложенный файл, передайте его снова с тем же `key`. Такой файл остаётся прежним вложением с тем же `id` и названием, а его поля из запроса не применяются. Чтобы показать файл под другим названием, загрузите его заново.")
    @maxItems(10)
    @extension("x-replaces-set", true)
    files?: {
      @doc("Путь к файлу, полученный в методе [Загрузка файла](POST /direct_url)")
      @example("attaches/files/93746/e354fd79-4f3e-4b5a-9c8d-1a2b3c4d5e6f/logo.png")
      @maxLength(1000)
      key: string;
      
      @doc("Название файла, которое вы хотите отображать пользователю. Действует для нового файла: расширение должно совпадать с расширением файла в `key`, иначе ответ будет 422 с кодом `wrong_params`.")
      @example("logo.png")
      @maxLength(255)
      name: string;

      @doc("Тип файла. Голосовой файл правкой не прикрепить: файл с `file_type: voice` или с `duration_ms` без `file_type` отклоняется. У видео указывайте `file_type: video`.")
      @example(FileType.image)
      file_type?: FileType;

      @doc("Размер файла в байтах, отображаемый пользователю. Если не передан или равен 0, Пачка возьмёт размер из хранилища вскоре после сохранения.")
      @example(12345)
      size?: int64;

      @doc("Ширина изображения в px (используется в случае, если file_type указан как image)")
      @example(800)
      width?: int32;

      @doc("Высота изображения в px (используется в случае, если file_type указан как image)")
      @example(600)
      height?: int32;

      @doc("Длительность видео (`video`) в миллисекундах, по желанию. У остальных типов не сохраняется. Без `file_type` файл с длительностью считается голосовым, и правка отклоняется.")
      @example(5400)
      @minValue(1)
      duration_ms?: int32;

      @doc("При редактировании не используется: значение не сохраняется.")
      @example("4,8,12,20,16,10,6,3")
      @maxLength(256)
      waveform?: string;
    }[];

    @doc("Массив строк, каждая из которых представлена массивом кнопок. Максимум 100 кнопок у сообщения, до 8 кнопок в строке. Для удаления кнопок пришлите пустой массив.")
    @maxItems(32)
    @example(#[#[#{ text: "Подробнее", url: "https://example.com/details" }]])
    @extension("x-replaces-set", true)
    buttons?: ButtonRow[];

    @doc("Виджет приложения под текстом сообщения. Заменяет прежний, `null` убирает его, а без поля виджет остаётся. Если платформа приложений не ответила, сообщение не меняется, метод отвечает `502`.")
    widget?: MessageWidgetRequest | null;
    
    @doc("Ссылка на специальную аватарку отправителя для этого сообщения. Использование этого поля возможно только с access_token бота. До 255 байт в UTF-8.")
    @example("https://example.com/avatar.png")
    @maxLength(255)
    display_avatar_url?: string;

    @doc("Полное специальное имя отправителя для этого сообщения. Использование этого поля возможно только с access_token бота. До 255 байт в UTF-8, для кириллицы это около 127 символов.")
    @example("Бот Поддержки")
    @maxLength(255)
    display_name?: string;
  };
}

@doc("Запрос на добавление реакции")
model ReactionRequest {
  @doc("Emoji символ реакции. Без `name` нужен именно символ: текстовые записи вроде `+1` или `:+1:` отклоняются как неизвестный эмодзи. С `name` подходит любое непустое значение до 16 символов: оно сохраняется как передано. Длиннее — `400` с кодом `too_long`.")
  @example("👍")
  @maxLength(16)
  code: string;

  @doc("Имя кастомного эмодзи пространства. С ним реакцией ставится этот эмодзи, а если его в пространстве нет, ответ `404`.")
  @example("agent-thinking")
  name?: string;
}

@doc("Данные для предпросмотра ссылки")
model LinkPreview {
  @doc("Заголовок")
  @example("Статья: Отправка файлов")
  title: string;
  
  @doc("Описание")
  @example("Пример отправки файлов на удаленный сервер")
  description: string;
  
  @doc("Публичная ссылка на изображение (если вы хотите загрузить файл изображения в Пачку, то используйте параметр image)")
  @example("https://example.com/img/landing.png")
  image_url?: string;
  
  @doc("Изображение")
  image?: {
    @doc("Путь к изображению, полученный в методе [Загрузка файла](POST /direct_url)")
    @example("attaches/files/93746/e354fd79-9jh6-f2hd-fj83-709dae24c763/\${filename}")
    key: string;
    
    @doc("Название изображения (рекомендуется писать вместе с расширением)")
    @example("files-to-server.jpg")
    name: string;
    
    @doc("Размер изображения в байтах")
    @example(695604)
    size?: int32;
  };
}

@doc("Запрос на разворачивание ссылок")
model LinkPreviewsRequest {
  @doc("`JSON` карта предпросмотров ссылок, где каждый ключ — `url` из массива `links` события `message_link_shared` (`type: message`, `event: link_shared`)")
  @extension("x-record-key-example", "https://example.com/articles/123")
  link_previews: Record<LinkPreview>;
}

@doc("Запрос на создание напоминания")
model TaskCreateRequest {
  @doc("Собранный объект параметров создаваемого напоминания")
  task: {
    @doc("Тип")
    @example(TaskKind.reminder)
    kind?: TaskKind = TaskKind.reminder;

    @doc("Описание, по умолчанию — название типа. До 40 000 байт в UTF-8.")
    @example("Забрать со склада 21 заказ")
    content?: string;

    @doc("Срок выполнения напоминания (ISO-8601). Смещение вида `+03:00` учитывается, время без смещения считается UTC. Секунды отбрасываются: срок встаёт на начало минуты. Исключение — ровно 23:59:59: такое напоминание создаётся на весь день, без указания времени.")
    @example(utcDateTime.fromISO("2020-06-05T12:00:00.000+03:00"))
    due_at?: utcDateTime;

    @doc("Приоритет: 1, 2 (важно) или 3 (очень важно)")
    @example(2)
    @minValue(1)
    @maxValue(3)
    priority?: int32 = 1;

    @doc("Массив идентификаторов пользователей, привязываемых к напоминанию как «ответственные» (по умолчанию ответственным назначается вы)")
    @example(#[12, 13])
    performer_ids?: int32[];

    @doc("Идентификатор чата, к которому привязывается напоминание")
    @example(456)
    chat_id?: int32;

    @doc("Напоминание на весь день. Вместе с ним передайте `due_at` ровно на 23:59:59 нужного дня с местным смещением сотрудника, например `2026-10-29T23:59:59+03:00`. Веб-версия Пачки показывает напоминание без времени только по такому сроку, а при другом времени срока показывает это время и с `all_day: true`.")
    @example(false)
    all_day?: boolean;

    @doc("Задаваемые дополнительные поля")
    custom_properties?: {
      @doc("Идентификатор поля")
      @example(78)
      id: int32;

      @doc("Устанавливаемое значение. Число передают целым и цифрами, например `\"3\"`, а дату — в формате YYYY-MM-DD: другая запись может сохраниться искажённой и без ошибки, например `\"2,5\"` станет 25. Пустая строка очищает поле.")
      @example("Синий склад")
      value: string;
    }[];
  };
}

@doc("Запрос на обновление напоминания")
model TaskUpdateRequest {
  @doc("Собранный объект параметров обновляемого напоминания")
  task: {
    @doc("Тип")
    @example(TaskKind.reminder)
    kind?: TaskKind;

    @doc("Описание. До 40 000 байт в UTF-8.")
    @example("Забрать со склада 21 заказ")
    content?: string;

    @doc("Срок выполнения напоминания (ISO-8601). Смещение вида `+03:00` учитывается, время без смещения считается UTC. Секунды отбрасываются: срок встаёт на начало минуты. Исключение — ровно 23:59:59: такое напоминание создаётся на весь день, без указания времени.")
    @example(utcDateTime.fromISO("2020-06-05T12:00:00.000+03:00"))
    due_at?: utcDateTime;

    @doc("Приоритет: 1, 2 (важно) или 3 (очень важно)")
    @example(2)
    @minValue(1)
    @maxValue(3)
    priority?: int32;

    @doc("Массив идентификаторов пользователей, привязываемых к напоминанию как «ответственные». Список заменяет прежний целиком.")
    @example(#[12])
    @extension("x-replaces-set", true)
    performer_ids?: int32[];

    @doc("Статус")
    @example(TaskStatus.done)
    status?: TaskStatus;

    @doc("Напоминание на весь день. При правке поле не применяется: напоминание на весь день задаёт срок `due_at` ровно на 23:59:59 нужного дня с местным смещением сотрудника, например `2026-10-29T23:59:59+03:00`.")
    @example(false)
    all_day?: boolean;

    @doc("Дата и время выполнения напоминания (ISO-8601). Смещение вида `+03:00` учитывается, время без смещения считается UTC. Значение, которое не удалось разобрать, отметку о выполнении снимает: ответ придёт успешный, а в нём `status` будет `undone`.")
    @example(utcDateTime.fromISO("2020-06-05T12:00:00.000Z"))
    done_at?: utcDateTime;

    @doc("Задаваемые дополнительные поля")
    custom_properties?: {
      @doc("Идентификатор поля")
      @example(78)
      id: int32;

      @doc("Устанавливаемое значение. Число передают целым и цифрами, например `\"3\"`, а дату — в формате YYYY-MM-DD: другая запись может сохраниться искажённой и без ошибки, например `\"2,5\"` станет 25. Пустая строка очищает поле.")
      @example("Синий склад")
      value: string;
    }[];
  };
}

@doc("Прикрепляемый к черновику файл")
model DraftFileRequest {
  @doc("Идентификатор уже прикреплённого файла. Передаётся при редактировании, чтобы сохранить вложение как есть. У нового файла не указывается.")
  @example(3560)
  id?: int32;

  @doc("Путь к файлу, полученный в методе [Загрузка файла](POST /direct_url)")
  @example("attaches/files/93746/e354fd79-4f3e-4b5a-9c8d-1a2b3c4d5e6f/logo.png")
  @maxLength(1000)
  key: string;

  @doc("Название файла, которое вы хотите отображать пользователю. Действует для нового файла: расширение должно совпадать с расширением файла в `key`, иначе ответ будет 422 с кодом `wrong_params`.")
  @example("logo.png")
  @maxLength(255)
  name: string;

  @doc("Тип файла")
  @example(FileType.image)
  file_type?: FileType;

  @doc("Размер файла в байтах, отображаемый пользователю. Если не передан или равен 0, Пачка возьмёт размер из хранилища вскоре после сохранения.")
  @example(12345)
  size?: int64;

  @doc("Ширина изображения в пикселях")
  @example(800)
  width?: int32;

  @doc("Высота изображения в пикселях")
  @example(600)
  height?: int32;

  @doc("Длительность в миллисекундах: обязательна у голосового сообщения (`voice`), по желанию у видео (`video`), у остальных типов не сохраняется. Файл с длительностью без `file_type` считается голосовым. Голосовое сообщение длиннее 30 минут (1 800 000 мс) отклоняется с `422` и кодом `wrong_params`.")
  @example(5400)
  @minValue(1)
  duration_ms?: int32;

  @doc("Форма волны для визуализации. Обязательна для голосового сообщения (`file_type` — `voice`).")
  @example("4,8,12,20,16,10,6,3")
  @maxLength(256)
  waveform?: string;
}

@doc("День недели: 0 — воскресенье, 6 — суббота")
@minValue(0)
@maxValue(6)
scalar Weekday extends int32;

@doc("Правило повтора в запросе")
model DraftRepetitionRequest {
  @doc("Периодичность")
  @example(DraftRepetitionInterval.weekly)
  interval: DraftRepetitionInterval;

  @doc("Дни недели, по которым уходит сообщение: 0 — воскресенье, 6 — суббота, без повторов. Учитывается только при периодичности `weekly`, а если не передать, берётся день недели из `start_date`.")
  @example(#[1, 3])
  @maxItems(7)
  days?: Weekday[];

  @doc("Какой по счёту день недели в месяце: от 1 до 4 — первый, второй, третий, четвёртый, 5 — последний. Учитывается только при периодичности по месяцам, а без него повтор идёт по числу месяца из `start_date`.")
  @example(2)
  @minValue(1)
  @maxValue(5)
  nth_day?: int32 | null;
}

@doc("Расписание отправки в запросе")
model DraftScheduleRequest {
  @doc("Первая отправка (ISO-8601). Из неё берутся время суток, число месяца и день недели, по которым дальше строится повтор. Смещение вида `+03:00` учитывается, а время без смещения считается UTC. Время суток повтора и дни недели из `days` отсчитываются в смещении `start_date`, а число месяца и день недели для `nth_day` берутся из даты по UTC, поэтому около полуночи месячный и годовой повтор может уйти на соседнюю дату. Сверяйте `next_send_at` в ответе.")
  @example(utcDateTime.fromISO("2026-09-17T12:00:00.000Z"))
  start_date: utcDateTime;

  @doc("Дата, после которой повтор прекращается (ISO-8601). Без неё повтор идёт бессрочно.")
  @example(utcDateTime.fromISO("2026-12-31T12:00:00.000Z"))
  end_date?: utcDateTime | null;

  @doc("Правило повтора")
  repetition: DraftRepetitionRequest;
}

@doc("Запрос на создание черновика")
model DraftCreateRequest {
  @doc("Собранный объект параметров черновика")
  draft: {
    @doc("Куда пишется черновик: в беседу или канал, в тред либо в личную переписку с сотрудником")
    @example(MessageEntityType.discussion)
    entity_type: MessageEntityType;

    @doc("Идентификатор того, что названо в `entity_type`: беседы или канала, треда либо сотрудника")
    @example(334)
    entity_id: int32;

    @doc("Текст черновика. Можно не передавать, если есть вложения, но пустым черновик быть не может. Поддерживает упоминания, как текст в методе [Новое сообщение](POST /messages). `<@user_id>` остаётся в тексте черновика как передан, а при отправке становится `@nickname`. До 40 000 байт в UTF-8.")
    @example("Отчёт за неделю: продажи выросли на 10%")
    content?: string;

    @doc("Идентификатор сообщения, ответом на которое уйдёт черновик. Сообщение должно быть в том же чате.")
    @example(196093)
    parent_message_id?: int32 | null;

    @doc("Прикрепляемые файлы, не больше десяти")
    @maxItems(10)
    files?: DraftFileRequest[];

    @doc("Расписание отправки. С ним создаётся отложенное сообщение, без него — обычный черновик.")
    schedule?: DraftScheduleRequest | null;
  };
}

@doc("Запрос на обновление черновика")
model DraftUpdateRequest {
  @doc("Собранный объект изменяемых параметров черновика")
  draft: {
    @doc("Текст черновика. Поддерживает упоминания, как текст в методе [Новое сообщение](POST /messages). `<@user_id>` остаётся в тексте черновика как передан, а при отправке становится `@nickname`. До 40 000 байт в UTF-8.")
    @example("Отчёт за неделю: продажи выросли на 10%")
    content?: string;

    @doc("Идентификатор сообщения, ответом на которое уйдёт черновик. `null` снимает ответ.")
    @example(196093)
    parent_message_id?: int32 | null;

    @doc("Прикрепляемые файлы, не больше десяти. Переданный массив заменяет прежний состав: пустой снимает все вложения, а чтобы сохранить уже прикреплённый файл, передайте его с `id`. Без этого поля вложения остаются как были.")
    @maxItems(10)
    @extension("x-replaces-set", true)
    files?: DraftFileRequest[];

    @doc("Расписание отправки. У обычного черновика оно превращает его в отложенное сообщение. У отложенного расписание можно изменить, но не снять: `null` в ответ даст `422` с кодом `draft_type_change_forbidden`.")
    schedule?: DraftScheduleRequest | null;
  };
}

@doc("Радиокнопка блока radio. Изначальный выбор задаётся полем `checked`, как у checkbox, а не `selected`, как у select.")
model ViewBlockSelectableOption {
  @doc("Отображаемый текст")
  @example("Ничего")
  @minLength(1)
  @maxLength(75)
  text: string;

  @doc("Уникальное строковое значение, которое будет передано в ваше приложение при выборе этого пункта")
  @example("nothing")
  @minLength(1)
  @maxLength(255)
  value: string;

  @doc("Пояснение, которое будет указано серым цветом в этом пункте под отображаемым текстом")
  @example("Каждый день бот будет присылать список новых задач в вашей команде")
  @maxLength(75)
  description?: string;

  @doc("Изначально выбранная радиокнопка. Только одна радиокнопка может быть выбрана.")
  @example(true)
  checked?: boolean;
}

@doc("Пункт выпадающего списка (select). Изначальный выбор задаётся полем `selected`, а не `checked`, как у radio и checkbox.")
model ViewBlockSelectOption {
  @doc("Отображаемый текст")
  @example("Ничего")
  @minLength(1)
  @maxLength(75)
  text: string;

  @doc("Уникальное строковое значение, которое будет передано в ваше приложение при выборе этого пункта")
  @example("nothing")
  @minLength(1)
  @maxLength(255)
  value: string;

  @doc("Пояснение, которое будет указано серым цветом в этом пункте под отображаемым текстом")
  @example("Каждый день бот будет присылать список новых задач в вашей команде")
  @maxLength(75)
  description?: string;

  @doc("Изначально выбранный пункт. Только один пункт может быть выбран.")
  @example(true)
  selected?: boolean;
}

model ViewBlockCheckboxOption {
  @doc("Отображаемый текст")
  @example("Ничего")
  @minLength(1)
  @maxLength(75)
  text: string;

  @doc("Уникальное строковое значение, которое будет передано в ваше приложение при выборе этого пункта")
  @example("nothing")
  @minLength(1)
  @maxLength(255)
  value: string;

  @doc("Пояснение, которое будет указано серым цветом в этом пункте под отображаемым текстом")
  @example("Каждый день бот будет присылать список новых задач в вашей команде")
  @maxLength(75)
  description?: string;

  @doc("Изначально выбранный пункт")
  @example(true)
  checked?: boolean;
}

@doc("Блок header — заголовок")
model ViewBlockHeader {
  @doc("Тип блока")
  @example("header")
  @extension("x-enum-descriptions", #{
    header: "Для заголовков всегда header"
  })
  type: "header";
  
  @doc("Текст заголовка")
  @example("Основная информация")
  @minLength(1)
  @maxLength(150)
  text: string;
}

@doc("Блок plain_text — обычный текст")
model ViewBlockPlainText {
  @doc("Тип блока")
  @example("plain_text")
  @extension("x-enum-descriptions", #{
    plain_text: "Для обычного текста всегда plain_text"
  })
  type: "plain_text";
  
  @doc("Текст")
  @example("Заполните форму. После отправки формы в общий чат будет отправлено текстовое уведомление, а ваш отпуск будет сохранен в базе.")
  @minLength(1)
  @maxLength(12000)
  text: string;
}

@doc("Блок markdown — форматированный текст")
model ViewBlockMarkdown {
  @doc("Тип блока")
  @example("markdown")
  @extension("x-enum-descriptions", #{
    markdown: "Для форматированного текста всегда markdown"
  })
  type: "markdown";
  
  @doc("Текст")
  @example("Информацию о доступных вам днях отпуска вы можете прочитать по [ссылке](https://example.com/timeoff)")
  @minLength(1)
  @maxLength(12000)
  text: string;
}

@doc("Блок divider — разделитель")
model ViewBlockDivider {
  @doc("Тип блока")
  @example("divider")
  @extension("x-enum-descriptions", #{
    divider: "Для разделителя всегда divider"
  })
  type: "divider";
}

@doc("Блок input — текстовое поле ввода")
model ViewBlockInput {
  @doc("Тип блока")
  @example("input")
  @extension("x-enum-descriptions", #{
    input: "Для текстового поля всегда input"
  })
  type: "input";
  
  @doc("Название, которое будет передано в ваше приложение как ключ указанного пользователем значения")
  @example("info")
  @minLength(1)
  @maxLength(255)
  name: string;
  
  @doc("Подпись к полю")
  @example("Описание отпуска")
  @minLength(1)
  @maxLength(150)
  label: string;
  
  @doc("Подсказка внутри поля ввода, пока оно пустое")
  @example("Куда собираетесь и что будете делать")
  @maxLength(150)
  placeholder?: string;
  
  @doc("Многострочное поле")
  @example(true)
  multiline?: boolean = false;
  
  @doc("Начальное значение в поле")
  @example("Начальный текст")
  @maxLength(3000)
  initial_value?: string;

  @doc("Минимальная длина текста, который должен написать пользователь. Если пользователь напишет меньше, он получит ошибку.")
  @example(10)
  @minValue(0)
  @maxValue(3000)
  min_length?: int32;

  @doc("Максимальная длина текста, который должен написать пользователь. Если пользователь напишет больше, он получит ошибку.")
  @example(500)
  @minValue(1)
  @maxValue(3000)
  max_length?: int32;
  
  @doc("Обязательность")
  @example(true)
  required?: boolean = false;
  
  @doc("Подсказка, которая отображается под полем серым цветом")
  @example("Возможно вам подскаджут, какие места лучше посетить")
  @maxLength(2000)
  hint?: string;
}

@doc("Блок select — выпадающий список")
model ViewBlockSelect {
  @doc("Тип блока")
  @example("select")
  @extension("x-enum-descriptions", #{
    select: "Для выпадающего списка всегда select"
  })
  type: "select";
  
  @doc("Название, которое будет передано в ваше приложение как ключ указанного пользователем выбора")
  @example("team")
  @minLength(1)
  @maxLength(255)
  name: string;
  
  @doc("Подпись к выпадающему списку")
  @example("Выберите команду")
  @minLength(1)
  @maxLength(150)
  label: string;
  
  @doc("Массив доступных пунктов в выпадающем списке")
  @minItems(1)
  @maxItems(100)
  options: ViewBlockSelectOption[];

  @doc("Обязательность")
  @example(false)
  required?: boolean = false;

  @doc("Подсказка, которая отображается под выпадающим списком серым цветом")
  @example("Выберите одну из команд")
  @maxLength(2000)
  hint?: string;
}

@doc("Блок radio — радиокнопки")
model ViewBlockRadio {
  @doc("Тип блока")
  @example("radio")
  @extension("x-enum-descriptions", #{
    radio: "Для радиокнопок всегда radio"
  })
  type: "radio";
  
  @doc("Название, которое будет передано в ваше приложение как ключ указанного пользователем выбора")
  @example("accessibility")
  @minLength(1)
  @maxLength(255)
  name: string;
  
  @doc("Подпись к группе радиокнопок")
  @example("Доступность")
  @minLength(1)
  @maxLength(150)
  label: string;
  
  @doc("Массив радиокнопок")
  @minItems(1)
  @maxItems(20)
  options: ViewBlockSelectableOption[];
  
  @doc("Обязательность")
  @example(true)
  required?: boolean = false;
  
  @doc("Подсказка, которая отображается под группой радиокнопок серым цветом")
  @example("Если вы не планируете выходить на связь, то выберите вариант Ничего")
  @maxLength(2000)
  hint?: string;
}

@doc("Блок checkbox — чекбоксы")
model ViewBlockCheckbox {
  @doc("Тип блока")
  @example("checkbox")
  @extension("x-enum-descriptions", #{
    checkbox: "Для чекбоксов всегда checkbox"
  })
  type: "checkbox";
  
  @doc("Название, которое будет передано в ваше приложение как ключ указанного пользователем выбора")
  @example("newsletters")
  @minLength(1)
  @maxLength(255)
  name: string;
  
  @doc("Подпись к группе чекбоксов")
  @example("Рассылки")
  @minLength(1)
  @maxLength(150)
  label: string;
  
  @doc("Массив чекбоксов")
  @minItems(1)
  @maxItems(20)
  options: ViewBlockCheckboxOption[];

  @doc("Обязательность")
  @example(false)
  required?: boolean = false;

  @doc("Подсказка, которая отображается под группой чекбоксов серым цветом")
  @example("Выберите интересующие вас рассылки")
  @maxLength(2000)
  hint?: string;
}

@doc("Блок date — выбор даты")
model ViewBlockDate {
  @doc("Тип блока")
  @example("date")
  @extension("x-enum-descriptions", #{
    date: "Для выбора даты всегда date"
  })
  type: "date";
  
  @doc("Название, которое будет передано в ваше приложение как ключ указанного пользователем значения")
  @example("date_start")
  @minLength(1)
  @maxLength(255)
  name: string;
  
  @doc("Подпись к полю")
  @example("Дата начала отпуска")
  @minLength(1)
  @maxLength(150)
  label: string;
  
  @doc("Начальное значение в поле в формате YYYY-MM-DD")
  @example(plainDate.fromISO("2025-07-01"))
  initial_date?: plainDate;
  
  @doc("Обязательность")
  @example(true)
  required?: boolean = false;

  @doc("Подсказка, которая отображается под полем серым цветом")
  @example("Укажите дату начала отпуска")
  @maxLength(2000)
  hint?: string;
}

@doc("Блок time — выбор времени")
model ViewBlockTime {
  @doc("Тип блока")
  @example("time")
  @extension("x-enum-descriptions", #{
    time: "Для выбора времени всегда time"
  })
  type: "time";
  
  @doc("Название, которое будет передано в ваше приложение как ключ указанного пользователем значения")
  @example("newsletter_time")
  @minLength(1)
  @maxLength(255)
  name: string;
  
  @doc("Подпись к полю")
  @example("Время рассылки")
  @minLength(1)
  @maxLength(150)
  label: string;
  
  @doc("Начальное значение в поле в формате HH:mm. Значение в формате HH:mm:ss тоже принимается — секунды отбрасываются.")
  @example("11:00")
  @pattern("^([01]?[0-9]|2[0-3]):[0-5][0-9](:[0-5][0-9])?$")
  initial_time?: string;

  @doc("Обязательность")
  @example(false)
  required?: boolean = false;
  
  @doc("Подсказка, которая отображается под полем серым цветом")
  @example("Укажите, в какое время присылать выбранные рассылки")
  @maxLength(2000)
  hint?: string;
}

@doc("Блок file_input — загрузка файлов")
model ViewBlockFileInput {
  @doc("Тип блока")
  @example("file_input")
  @extension("x-enum-descriptions", #{
    file_input: "Для загрузки файлов всегда file_input"
  })
  type: "file_input";
  
  @doc("Название, которое будет передано в ваше приложение как ключ указанного пользователем значения")
  @example("request_doc")
  @minLength(1)
  @maxLength(255)
  name: string;
  
  @doc("Подпись к полю")
  @example("Заявление")
  @minLength(1)
  @maxLength(150)
  label: string;
  
  @doc("Массив допустимых расширений файлов, указанные в виде строк (например, [\"png\",\"jpg\",\"gif\"]). Точка в начале не нужна, но допустима — она подставляется сама. Значение с косой чертой считается MIME-типом и остаётся как есть. Если это поле не указано, все расширения файлов будут приняты. Значение подставляется в фильтр окна выбора файла, поэтому расширение полученного файла проверяйте у себя.")
  @example(#["pdf","jpg","png"])
  filetypes?: string[];
  
  @doc("Максимальное количество файлов, которое может загрузить пользователь в это поле")
  @example(1)
  @minValue(1)
  @maxValue(10)
  max_files?: int32 = 10;
  
  @doc("Обязательность")
  @example(true)
  required?: boolean = false;
  
  @doc("Подсказка, которая отображается под полем серым цветом")
  @example("Загрузите заполненное заявление с электронной подписью (в формате pdf, jpg или png)")
  @maxLength(2000)
  hint?: string;
}

@doc("Блок представления для форм (базовая модель, используйте конкретные типы блоков)")
model ViewBlock {
  @doc("Тип блока")
  type: string;
  
  @doc("Текст блока")
  text?: string;
  
  @doc("Имя поля")
  name?: string;
  
  @doc("Метка поля")
  label?: string;
  
  @doc("Начальная дата")
  initial_date?: utcDateTime;
}

@doc("Union-тип для всех возможных блоков представления")
union ViewBlockUnion {
  ViewBlockHeader,
  ViewBlockPlainText,
  ViewBlockMarkdown,
  ViewBlockDivider,
  ViewBlockInput,
  ViewBlockSelect,
  ViewBlockRadio,
  ViewBlockCheckbox,
  ViewBlockDate,
  ViewBlockTime,
  ViewBlockFileInput
}

@doc("Представление")
model OpenViewRequest {
  @doc("Способ открытия представления")
  @extension("x-enum-descriptions", #{
    modal: "Модальное окно"
  })
  @example("modal")
  type: "modal";

  @doc("Уникальный идентификатор события (полученный, например, в исходящем вебхуке о нажатии кнопки)")
  @example("791a056b-006c-49dd-834b-c633fde52fe8")
  trigger_id: string;

  @doc("Необязательная строка, которая придёт в ваше приложение, когда сотрудник отправит заполненную форму. В ней можно, например, передать в формате `JSON` дополнительные данные к форме. Слишком длинное значение отклоняется с `422` и кодом `invalid` по ключу `private_metadata`.")
  @maxLength(3000)
  @example("{\"timeoff_id\":4378}")
  private_metadata?: string;

  @doc("Необязательный идентификатор представления, который придёт в ваше приложение, когда сотрудник отправит заполненную форму. По нему, например, понятно, какую форму заполнял сотрудник. Слишком длинное значение отклоняется с `422` и кодом `invalid` по ключу `callback_id`.")
  @maxLength(255)
  @example("timeoff_request_form")
  callback_id?: string;

  @doc("Собранный объект представления")
  view: {
    @doc("Заголовок представления")
    @minLength(1)
    @maxLength(24)
    @example("Уведомление об отпуске")
    title: string;

    @doc("Текст кнопки закрытия представления. Отображается только в десктоп-вебе. В мобильных приложениях (iOS/Android) кнопка закрытия — это крестик в шапке, и заданный текст там не показывается.")
    @minLength(1)
    @maxLength(24)
    @example("Закрыть")
    close_text?: string = "Отменить";

    @doc("Текст кнопки отправки формы")
    @minLength(1)
    @maxLength(24)
    @example("Отправить заявку")
    submit_text?: string = "Отправить";

    @doc("Массив блоков представления. Имена блоков (`name`) не повторяются, в select и radio заранее выбрано не больше одного варианта, а `min_length` поля ввода не больше его `max_length`.")
    @minItems(1)
    @maxItems(100)
    blocks: ViewBlockUnion[];
  };
}

@doc("Условие срабатывания исходящего вебхука бота")
@extension("x-enum-descriptions", #{
  commands: "Только на команды (триггер-слова) из commands",
  all_messages: "На все сообщения в чатах, где есть бот",
  unfurl: "На развёртывание ссылок (link previews)",
})
enum BotTriggerOn {
  commands: "commands",
  all_messages: "all_messages",
  unfurl: "unfurl",
}

@doc("Шаблонизатор для форматирования входящих вебхуков")
@extension("x-enum-descriptions", #{
  liquid: "Liquid — условия, циклы и фильтры",
  mustache: "Mustache — простая подстановка без логики",
})
enum BotTemplateEngine {
  liquid: "liquid",
  mustache: "mustache",
}

@doc("Событие исходящего вебхука бота")
@extension("x-enum-descriptions", #{
  message_new: "Новое сообщение",
  message_update: "Сообщение отредактировано",
  message_delete: "Сообщение удалено",
  reaction_new: "Добавлена реакция",
  reaction_delete: "Реакция удалена",
  button_click: "Нажата кнопка",
  message_link_shared: "В сообщении отправлена ссылка (для unfurl)",
  chat_member_add: "Участник добавлен в чат",
  chat_member_remove: "Участник удалён из чата или вышел сам",
  company_member_invite: "Сотрудник приглашён в компанию",
  company_member_confirm: "Сотрудник подтвердил приглашение",
  company_member_suspend: "Сотрудник деактивирован",
  company_member_activate: "Сотрудник активирован",
  company_member_delete: "Сотрудник удалён из компании",
  company_member_update: "Данные сотрудника изменены",
  video_call_started: "Видеозвонок начался",
  video_call_finished: "Видеозвонок завершился",
  video_call_recording_ready: "Запись видеозвонка готова",
})
enum BotEventName {
  message_new: "message_new",
  message_update: "message_update",
  message_delete: "message_delete",
  reaction_new: "reaction_new",
  reaction_delete: "reaction_delete",
  button_click: "button_click",
  message_link_shared: "message_link_shared",
  chat_member_add: "chat_member_add",
  chat_member_remove: "chat_member_remove",
  company_member_invite: "company_member_invite",
  company_member_confirm: "company_member_confirm",
  company_member_suspend: "company_member_suspend",
  company_member_activate: "company_member_activate",
  company_member_delete: "company_member_delete",
  company_member_update: "company_member_update",
  video_call_started: "video_call_started",
  video_call_finished: "video_call_finished",
  video_call_recording_ready: "video_call_recording_ready",
}

@doc("Кто может добавлять бота в чаты")
@extension("x-enum-descriptions", #{
  creator: "Только создатель бота",
  creator_admin: "Создатель и администраторы компании",
  creator_admin_user: "Создатель, администраторы и участники компании",
  anyone: "Публичный бот: добавить его может любой сотрудник, кроме гостей и мульти-гостей",
})
enum BotWhoCanAdd {
  creator: "creator",
  creator_admin: "creator_admin",
  creator_admin_user: "creator_admin_user",
  anyone: "anyone",
}

@doc("Роль, которой разрешено редактировать настройки бота")
@extension("x-enum-descriptions", #{
  admin: "Администраторы компании",
  chat_owners: "Владельцы и администраторы неархивных бесед и каналов, в которые добавлен бот",
})
enum BotCanEdit {
  admin: "admin",
  chat_owners: "chat_owners",
}

@doc("Источник входящего вебхука бота")
@extension("x-enum-descriptions", #{
  simple: "Свой формат: сообщение собирается из тела запроса по шаблону бота",
  gitlab: "GitLab: Пачка сама разбирает запрос и собирает сообщение",
  grafana: "Grafana: Пачка сама разбирает запрос и собирает сообщение",
})
enum BotWebhookKind {
  simple: "simple",
  gitlab: "gitlab",
  grafana: "grafana",
}

@doc("Запрос на создание бота")
model BotCreateRequest {
  @doc("Создать пустого бота: без входящего вебхука и, если не переданы скоупы, без токена. Со скоупами основной токен создаётся, но его значение в ответе не приходит: получите его методом [Ротация токена бота](POST /bots/{id}/recreate_token). Без этого поля бот создаётся с входящим вебхуком в своём формате, а его токен сразу приходит в `access_token`.")
  @example(false)
  empty?: boolean = false;

  @doc("Объект параметров вебхука создаваемого бота")
  webhook: {
    @doc("Имя бота")
    @maxLength(255)
    @example("Бот задач")
    name: string;

    @doc("Никнейм бота: латинские буквы, цифры и `_`, в конце `_bot`, свободный в пространстве. Ник не по формату отвечает `400` на поле `bot.nickname` с кодом `invalid`, а занятый ник — с кодом `taken`. Без поля ник собирается из имени в латинской транслитерации с `_bot` в конце, а если такой ник занят, с `_2_bot`, `_3_bot` и далее.")
    @maxLength(255)
    @pattern("^[a-zA-Z0-9_]*_bot$")
    @example("tasks_bot")
    nickname?: string;

    @doc("URL исходящего вебхука: публичный адрес с протоколом `http` или `https`. Иначе ответ `400` на поле `webhook.outgoing_url` с кодом `webhook_url_invalid`, `webhook_url_unresolved` или `webhook_url_forbidden`.")
    @maxLength(255)
    @example("https://example.com/tasks/new")
    outgoing_url?: string;

    @doc("События, на которые подписан бот. Без поля бот подписан на `message_new`.")
    @example(#[BotEventName.message_new])
    events?: BotEventName[];

    @doc("Условие срабатывания исходящего вебхука. По умолчанию `commands`: события о новых и изменённых сообщениях приходят на команды из поля `commands`. Для событий обо всех сообщениях передайте `all_messages`.")
    @example(BotTriggerOn.commands)
    trigger_on?: BotTriggerOn = BotTriggerOn.commands;

    @doc("Команды бота (триггер-слова), на которые он реагирует при trigger_on = commands. Событие о сообщении приходит боту, когда первое слово текста совпадает с одной из команд целиком, с учётом регистра. Команду можно задать и без слэша в начале. Суммарная длина команд вместе с разделителями `, ` (запятая и пробел) не должна превышать 255 символов.")
    @example(#["/task", "/help"])
    commands?: string[];

    @doc("Скоупы (права доступа) основного токена бота. Без поля основной токен получает набор по умолчанию, в котором нет `bot_self:webhook:write`, `bot_self:write` и `user_status:read`: их передают явно. Права, которые бот запрашивает у сотрудников в `oauth_client`, на основной токен не влияют. Боту доступны не все скоупы: часть из них разрешена только пользовательским ролям, и попытка назначить такой скоуп возвращает `400`. Служебные значения `bot` и `all` назначать нельзя.")
    @example(#["messages:create"])
    scopes?: string[];

    @doc("Шаблон форматирования входящего вебхука. Шаблон с синтаксической ошибкой у источника `simple`, в том числе у пустого бота с `kind: simple`, даёт ответ `400` на этом поле с кодом `invalid`, и бот не создаётся. Причина приходит в `message`.")
    @example("Заказ от {{ client }} на сумму {{ amount }} ₽")
    template?: string;

    @doc("Шаблонизатор для обработки шаблона входящего вебхука. Без этого поля бот получает `liquid`, в том числе пустой бот (`empty: true`).")
    @example(BotTemplateEngine.liquid)
    template_engine?: BotTemplateEngine;

    @doc("Название поля проверки для верификации входящего вебхука")
    @maxLength(255)
    @example("challenge")
    challenge_key?: string;

    @doc("Показывать превью ссылок в сообщениях входящего вебхука. При `true` ссылки из любых сообщений этого бота, в том числе отправленных через API, получают и [боты с разворачиванием ссылок](/guides/link-previews#vebhuk-o-ssylke).")
    @example(true)
    link_preview_enabled?: boolean = true;

    @doc("Не присылать боту события о сообщениях, которые он отправил сам, и о реакциях на эти сообщения, кто бы их ни поставил или снял. Нажатия кнопок приходят всегда.")
    @example(false)
    ignore_self_messages?: boolean = false;

    @doc("Сохранять историю событий бота для последующего получения через метод истории событий. Пачка создаёт события, только пока у бота задан `outgoing_url` или включено это поле: произошедшее без них не придёт и позже.")
    @example(false)
    events_history_enabled?: boolean = false;

    @doc("Кто может добавлять бота в чаты")
    @example(BotWhoCanAdd.creator)
    who_can_add?: BotWhoCanAdd = BotWhoCanAdd.creator;

    @doc("Роли, которым, помимо создателя, разрешено редактировать настройки бота. Создатель может редактировать всегда. Пустой массив — редактировать может только создатель.")
    @example(#[BotCanEdit.admin])
    can_edit?: BotCanEdit[];

    @doc("Ограничивает бота одной беседой или каналом: `true` — бота можно добавить только в один такой чат, `false` — в несколько. Личные чаты и треды в ограничение не входят.")
    @example(false)
    single_chat?: boolean = false;

    @doc("Источник входящего вебхука. Без `empty` по умолчанию `simple`, а у пустого бота входящий вебхук включается только этим полем.")
    @example(BotWebhookKind.simple)
    kind?: BotWebhookKind;

    @doc("Домены, ссылки на которые бот разворачивает, не больше 5. Работают вместе с событием `message_link_shared`. Каждый элемент — хост без протокола, пути и порта: домен с точкой, IPv4-адрес или `localhost`. Домен не по [правилам распознавания доменов](/guides/link-previews#pravila-raspoznavaniya-domenov), например на кириллице, получает ответ `400` с кодом `invalid`.")
    @example(#["example.com"])
    @maxItems(5)
    unfurl_domains?: string[];
  };

  @doc("Включить авторизацию от имени сотрудника сразу при создании. Подробнее — в разделе [Настройка авторизации](/guides/oauth/setup).")
  oauth_client?: BotOAuthClientRequest;

  @doc("Страница бота в витрине. Задаётся только вместе с `oauth_client`: без авторизации страницы у бота нет.")
  promo?: BotPromoRequest;
}

@doc("Запрос на обновление бота")
model BotUpdateRequest {
  @doc("Объект параметров вебхука редактируемого бота. У бота приложения скоупы, вебхук и события меняет только загрузка версии приложения: их изменение отвечает `400` с кодом `invalid`, прежние значения проходят.")
  webhook?: {
    @doc("Имя бота. У бота приложения не меняется (`400` с кодом `invalid`): название меняет редактирование приложения.")
    @maxLength(255)
    @example("Бот задач")
    name?: string;

    @doc("Никнейм бота: латинские буквы, цифры и `_`, в конце `_bot`, свободный в пространстве. Ник не по формату отвечает `400` на поле `bot.nickname` с кодом `invalid`, а занятый ник — с кодом `taken`. У бота приложения не меняется (`400` с кодом `invalid`): название меняет редактирование приложения.")
    @maxLength(255)
    @pattern("^[a-zA-Z0-9_]*_bot$")
    @example("tasks_bot")
    nickname?: string;

    @doc("URL исходящего вебхука: публичный адрес с протоколом `http` или `https`. Иначе ответ `400` на поле `webhook.outgoing_url` с кодом `webhook_url_invalid`, `webhook_url_unresolved` или `webhook_url_forbidden`. Пустая строка стирает адрес, а остальные настройки и секрет подписи сохраняются. Пустая строка вместе с пустым `events` и без `events_history_enabled: true` удаляет исходящий вебхук: история событий выключается, остальные настройки возвращаются к начальным, а `secret_token` выпускается новый. Подробнее — в разделе [Через API](/guides/webhook/events#cherez-api).")
    @maxLength(255)
    @example("https://example.com/tasks/new")
    outgoing_url?: string;

    @doc("События, на которые подписан бот. Список заменяется целиком.")
    @example(#[BotEventName.message_new])
    @extension("x-replaces-set", true)
    events?: BotEventName[];

    @doc("Условие срабатывания исходящего вебхука")
    @example(BotTriggerOn.commands)
    trigger_on?: BotTriggerOn;

    @doc("Команды бота (триггер-слова), на которые он реагирует при trigger_on = commands. Событие о сообщении приходит боту, когда первое слово текста совпадает с одной из команд целиком, с учётом регистра. Команду можно задать и без слэша в начале. Суммарная длина команд вместе с разделителями `, ` (запятая и пробел) не должна превышать 255 символов.")
    @example(#["/task", "/help"])
    @extension("x-replaces-set", true)
    commands?: string[];

    @doc("Скоупы (права доступа) основного токена бота. Если не указано, скоупы не меняются. Если у бота нет токена, переданные скоупы создают основной токен, но его значение не возвращается: получите его методом [Ротация токена бота](POST /bots/{id}/recreate_token). Боту доступны не все скоупы: часть из них разрешена только пользовательским ролям, и попытка назначить такой скоуп возвращает `400`. Служебные значения `bot` и `all` назначать нельзя. Скоупы меняют только создатель бота и администратор пространства, если настройки бота открывают администраторам доступ к редактированию. Другим сотрудникам запрос с этим полем отвечает `403`, даже если скоупы не меняются, и не применяет ничего из запроса.")
    @example(#["messages:create"])
    @extension("x-replaces-set", true)
    scopes?: string[];

    @doc("Шаблон форматирования входящего вебхука. Шаблон проверяется, когда в запросе меняются `template`, `template_engine` или `kind`, поэтому смена одного шаблонизатора или включение `kind: simple` проверяет и уже сохранённый шаблон. Шаблон с синтаксической ошибкой у источника `simple` даёт ответ `400` на этом поле с кодом `invalid`, и запрос не применяется. Причина приходит в `message`.")
    @example("Заказ от {{ client }} на сумму {{ amount }} ₽")
    template?: string;

    @doc("Шаблонизатор для обработки шаблона входящего вебхука. Когда `kind` включает входящий вебхук, действует сохранённый шаблонизатор, а у пустого бота и после `kind: null` это `liquid`. Для шаблона на Mustache передайте `template_engine: \"mustache\"` в том же запросе.")
    @example(BotTemplateEngine.liquid)
    template_engine?: BotTemplateEngine;

    @doc("Название поля проверки для верификации входящего вебхука")
    @maxLength(255)
    @example("challenge")
    challenge_key?: string;

    @doc("Показывать превью ссылок в сообщениях входящего вебхука. При `true` ссылки из любых сообщений этого бота, в том числе отправленных через API, получают и [боты с разворачиванием ссылок](/guides/link-previews#vebhuk-o-ssylke).")
    @example(true)
    link_preview_enabled?: boolean;

    @doc("Не присылать боту события о сообщениях, которые он отправил сам, и о реакциях на эти сообщения, кто бы их ни поставил или снял. Нажатия кнопок приходят всегда.")
    @example(false)
    ignore_self_messages?: boolean;

    @doc("Сохранять историю событий бота для последующего получения через метод истории событий. Пачка создаёт события, только пока у бота задан `outgoing_url` или включено это поле: произошедшее без них не придёт и позже.")
    @example(false)
    events_history_enabled?: boolean;

    @doc("Кто может добавлять бота в чаты")
    @example(BotWhoCanAdd.creator)
    who_can_add?: BotWhoCanAdd;

    @doc("Роли, которым, помимо создателя, разрешено редактировать настройки бота. Создатель может редактировать всегда. Пустой массив — редактировать может только создатель. Список заменяется целиком.")
    @example(#[BotCanEdit.admin])
    @extension("x-replaces-set", true)
    can_edit?: BotCanEdit[];

    @doc("Ограничивает бота одной беседой или каналом: `true` — бота можно добавить только в один такой чат, `false` — в несколько. Личные чаты и треды в ограничение не входят.")
    @example(false)
    single_chat?: boolean;

    @doc("Источник входящего вебхука. Если у бота входящего вебхука не было, он включается. `null` удаляет входящий вебхук: адрес перестаёт работать, шаблон и настройки входящего вебхука сбрасываются, а при следующем включении бот получает новый адрес. Для шаблона на Mustache передайте в том же запросе `template_engine: \"mustache\"`.")
    @example(BotWebhookKind.simple)
    kind?: BotWebhookKind | null;

    @doc("Домены, ссылки на которые бот разворачивает, не больше 5. Работают вместе с событием `message_link_shared`. Каждый элемент — хост без протокола, пути и порта: домен с точкой, IPv4-адрес или `localhost`. Домен не по [правилам распознавания доменов](/guides/link-previews#pravila-raspoznavaniya-domenov), например на кириллице, получает ответ `400` с кодом `invalid`. Список заменяется целиком.")
    @example(#["example.com"])
    @maxItems(5)
    @extension("x-replaces-set", true)
    unfurl_domains?: string[];
  };

  @doc("Настройки авторизации от имени сотрудника. Если авторизация выключена, объект её включает, а `null` выключает: выданные сотрудниками авторизации отзываются, страница в витрине удаляется, собственные токены бота продолжают работать. Когда объект включает авторизацию, в том числе повторно, или делает клиента серверным, для серверного клиента выпускается новый секрет. Он приходит в `client_secret`, а прежний перестаёт работать. Сменить секрет без этого можно методом [Ротация секрета клиента](POST /bots/{id}/rotate_client_secret). У бота приложения объект меняет только загрузка версии приложения: изменение отвечает `400` с кодом `invalid`.")
  oauth_client?: BotOAuthClientRequest | null;

  @doc("Страница бота в витрине. Доступна, только когда у бота включена авторизация.")
  promo?: BotPromoRequest;
}

@doc("Настройки авторизации от имени сотрудника")
model BotOAuthClientRequest {
  @doc("Где хранится секрет: `true` — серверное приложение хранит `client_secret` и обменивает код у себя, `false` — приложение без секрета (браузер, мобильное, CLI) обменивает код по PKCE. Если не передать, значение не меняется, а у нового клиента — `true`.")
  @example(true)
  confidential?: boolean;

  @doc("Адреса возврата после согласия. Веб-адресу нужен HTTPS: простой `http` допустим только для `localhost`, `127.0.0.1` и `[::1]`. Подходит и своя схема приложения вида `com.example.app:/oauth`. Фрагмент `#…` в адресе недопустим. Адрес в ссылке авторизации должен совпадать с одним из списка. Параметры запроса при этом сверяются, только если они есть у адреса в списке, а у адресов на этом же компьютере не сравнивается порт. Подробнее — в разделе [Включение](/guides/oauth/setup#vklyuchenie). При включении передайте хотя бы один адрес. Список заменяется целиком.")
  @example(#["https://example.com/oauth/callback"])
  @extension("x-replaces-set", true)
  redirect_uris?: string[];

  @doc("Права, которые бот запрашивает у сотрудника на экране согласия. Доступны только права, которые можно выдать самому боту. Без поля набор не меняется, а при первом включении бот запрашивает набор по умолчанию: почти все права, доступные боту. Передавайте список явно. Список заменяется целиком.")
  @example(#["messages:read", "messages:create"])
  @extension("x-replaces-set", true)
  scopes?: string[];
}

@doc("Авторизация от имени сотрудника")
model BotOAuthClient {
  @doc("Идентификатор клиента для ссылки авторизации")
  @example("aB3dE5fG7hJ9kL1mN3pQ5rS7tU9vW1xY")
  client_id: string;

  @doc("Секрет клиента в маскированном виде. Полное значение приходит в `client_secret` один раз: при включении серверного клиента, при переключении клиента на серверный и при ротации секрета.")
  @example("cH5kR9mN...x7Qp")
  client_secret_preview: string;

  @doc("Где хранится секрет: `true` — серверное приложение, `false` — приложение без секрета, обмен кода по PKCE")
  @example(true)
  confidential: boolean;

  @doc("Адреса возврата после согласия")
  @example(#["https://example.com/oauth/callback"])
  redirect_uris: string[];

  @doc("Права, которые бот запрашивает у сотрудника на экране согласия")
  @example(#["messages:read", "messages:create"])
  scopes: string[];
}

@doc("Страница бота в витрине")
model BotPromoRequest {
  @doc("Описание: чем бот занимается и зачем его подключать, в Markdown. Без описания бота нельзя опубликовать. Витрина показывает жирный, курсив, зачёркнутый текст, ссылки, списки, цитаты и код. Если в описании есть заголовок, таблица, картинка, чек-лист, горизонтальная линия или определение ссылки вида `[1]: https://example.com`, витрина показывает всё описание обычным текстом с символами разметки.")
  @example("Собирает сводку по задачам Jira и присылает её в чат")
  description?: string;

  @doc("Опубликовать бота в витрине: он появится карточкой на вкладке «Обзор». Публикация требует описания.")
  @example(true)
  published?: boolean;

  @doc("Скриншоты страницы бота, не больше 5: ключи загруженных изображений (`key` из [Получение подписи, ключа и других параметров](POST /uploads)). Список заменяется целиком, порядок сохраняется.")
  @example(#["attaches/files/93746/e354fd79-4f3e-4b5a-9c8d-1a2b3c4d5e6f/screenshot.png"])
  @maxItems(5)
  @extension("x-replaces-set", true)
  promo_images?: string[];
}

@doc("Скриншот страницы бота в витрине")
model BotPromoImage {
  @doc("Ключ изображения")
  @example("attaches/files/93746/e354fd79-4f3e-4b5a-9c8d-1a2b3c4d5e6f/screenshot.png")
  key: string;

  @doc("Ссылка на изображение")
  @example("https://files.example.com/attaches/files/93746/e354fd79-4f3e-4b5a-9c8d-1a2b3c4d5e6f/screenshot.png")
  url: string;
}

@doc("Страница бота в витрине")
model BotPromo {
  @doc("Описание бота в Markdown. `null`, если не задано.")
  @example("Собирает сводку по задачам Jira и присылает её в чат")
  description: string | null;

  @doc("Опубликован ли бот в витрине")
  @example(true)
  published: boolean;

  @doc("Скриншоты страницы бота")
  promo_images: BotPromoImage[];
}

@doc("Что текущий пользователь может делать с ботом")
model BotPermissions {
  @doc("Менять авторизацию от имени сотрудника, страницу в витрине и имя бота")
  @example(true)
  update_oauth_client: boolean;

  @doc("Выпускать, менять и удалять токены бота, менять скоупы основного токена (`webhook.scopes`) и обновлять секрет клиента")
  @example(true)
  recreate_token: boolean;

  @doc("Удалить бота")
  @example(true)
  destroy: boolean;
}

@doc("Параметры вебхука бота в ответах методов самого бота")
model BotSelfWebhook {
  @doc("Имя бота")
  @maxLength(255)
  @example("Бот задач")
  name: string;

  @doc("Никнейм бота")
  @maxLength(255)
  @example("tasks_bot")
  nickname: string;

  @doc("URL исходящего вебхука. `null` или пустая строка, если адрес не задан: бот тогда получает события только из истории событий, если она включена.")
  @example("https://example.com/tasks/new")
  outgoing_url: string | null;

  @doc("События, на которые подписан бот")
  @example(#[BotEventName.message_new])
  events: BotEventName[];

  @doc("Условие срабатывания исходящего вебхука")
  @example(BotTriggerOn.commands)
  trigger_on: BotTriggerOn;

  @doc("Команды бота (триггер-слова)")
  @example(#["/task"])
  commands: string[];

  @doc("Скоупы (права доступа) токена бота. Набор по умолчанию шире того, что можно назначить явно, поэтому здесь могут встречаться значения, недоступные для явной установки.")
  @example(#["messages:create"])
  scopes: string[];

  @doc("Шаблон форматирования входящего вебхука. `null`, если не задан.")
  @example("Заказ от {{ client }} на сумму {{ amount }} ₽")
  template: string | null;

  @doc("Шаблонизатор для обработки шаблона входящего вебхука")
  @example(BotTemplateEngine.liquid)
  template_engine: BotTemplateEngine;

  @doc("Название поля проверки для верификации входящего вебхука. `null`, если не задано.")
  @example("challenge")
  challenge_key: string | null;

  @doc("Показывать превью ссылок в сообщениях входящего вебхука. При `true` ссылки из любых сообщений этого бота, в том числе отправленных через API, получают и [боты с разворачиванием ссылок](/guides/link-previews#vebhuk-o-ssylke).")
  @example(true)
  link_preview_enabled: boolean;

  @doc("Не присылать боту события о сообщениях, которые он отправил сам, и о реакциях на эти сообщения, кто бы их ни поставил или снял. Нажатия кнопок приходят всегда.")
  @example(false)
  ignore_self_messages: boolean;

  @doc("Сохранять историю событий бота для последующего получения через метод истории событий")
  @example(false)
  events_history_enabled: boolean;

  @doc("Ограничивает бота одной беседой или каналом: `true` — бота можно добавить только в один такой чат, `false` — в несколько. Личные чаты и треды в ограничение не входят.")
  @example(false)
  single_chat: boolean;

  @doc("Роли, которым, помимо создателя, разрешено редактировать настройки бота. Создатель может редактировать всегда. Пустой массив — редактировать может только создатель.")
  @example(#[BotCanEdit.admin])
  can_edit: BotCanEdit[];

  @doc("Кто может добавлять бота в чаты")
  @example(BotWhoCanAdd.creator)
  who_can_add: BotWhoCanAdd;
}

@doc("Параметры вебхука бота")
model BotWebhook {
  ...BotSelfWebhook;

  @doc("Источник входящего вебхука. `null`, если входящий вебхук у бота выключен.")
  @example(BotWebhookKind.simple)
  kind: BotWebhookKind | null;

  @doc("Домены, ссылки на которые бот разворачивает")
  @example(#["example.com"])
  unfurl_domains: string[];

  @doc("Дата и время последнего запроса на входящий вебхук бота (ISO-8601, UTC+0) в формате YYYY-MM-DDThh:mm:ss.sssZ. `null`, если запросов не было.")
  @example(utcDateTime.fromISO("2025-05-15T14:30:00.000Z"))
  last_request_at: utcDateTime | null;

  @doc("Адрес входящего вебхука. `null`, если входящий вебхук у бота выключен. Приходит в ответе об одном боте токену со скоупом `bots:write`, который может управлять токенами бота (`permissions.recreate_token`).")
  @example("https://api.pachca.com/webhooks/01JAXK7R3B5Y8Q2W4E6T9V1N3M")
  url?: string | null;

  @doc("Секрет подписи исходящего вебхука: им подписан заголовок `Pachca-Signature`. Приходит в ответе об одном боте токену со скоупом `bots:write`, который может управлять токенами бота (`permissions.recreate_token`).")
  @example("pachca_wh_3pX9vQ2mL7rT5yW8kN4bH6jF1dS0aZcVxE2uI9oP7qR3tY5wK8nM4gB6hJ1lD0fA")
  secret_token?: string;

  @doc("Тело последнего запроса на входящий вебхук бота. Длиннее 128 КБ обрезается и заканчивается на `...[truncated]`. `null`, если запросов не было. Приходит в ответе об одном боте токену со скоупом `bots:write`, который может управлять токенами бота (`permissions.recreate_token`).")
  @example("{\"client\": \"ООО Ромашка\", \"amount\": 15000}")
  last_request_body?: string | null;
}

@doc("Запрос на саморегистрацию вебхука бота")
model BotWebhookSelfUpdateRequest {
  @doc("Объект параметров вебхука")
  webhook: {
    @doc("URL исходящего вебхука: публичный адрес с протоколом `http` или `https`. Иначе ответ `400` на поле `webhook.outgoing_url` с кодом `webhook_url_invalid`, `webhook_url_unresolved` или `webhook_url_forbidden`. Пустая строка стирает адрес: события перестают приходить на URL, а при включённой истории событий продолжают сохраняться в ней.")
    @maxLength(255)
    @example("https://example.com/tasks/new")
    outgoing_url: string;
  };
}

@doc("Параметры бота")
model BotResponse {
  @doc("Идентификатор бота (совпадает с `user_id` бота)")
  @example(1738816)
  id: int32;

  @doc("Имя бота")
  @example("Бот задач")
  name: string;

  @doc("Никнейм бота")
  @example("tasks_bot")
  nickname: string;

  @doc("Ссылка на аватар бота. `null`, если аватар не задан.")
  @example("https://files.example.com/uploads/0001/0001/image.jpg")
  avatar_url: string | null;

  @doc("Идентификатор сотрудника, создавшего бота. `null`, если создатель не записан.")
  @example(12)
  creator_id: int32 | null;

  @doc("Дата и время создания бота (ISO-8601, UTC+0) в формате YYYY-MM-DDThh:mm:ss.sssZ")
  @example(utcDateTime.fromISO("2025-05-15T14:30:00.000Z"))
  created_at: utcDateTime;

  @doc("Сколько сотрудников авторизовали бота")
  @example(3)
  authorized_users_count: int32;

  @doc("Дата и время, когда бот последний раз работал (ISO-8601, UTC+0) в формате YYYY-MM-DDThh:mm:ss.sssZ: запрос на входящий вебхук или вызов API любым токеном бота, включая токены сотрудников. `null`, если такого не было. Использование токена учитывается не чаще раза в минуту.")
  @example(utcDateTime.fromISO("2025-05-15T14:30:00.000Z"))
  last_used_at: utcDateTime | null;

  @doc("Объект параметров вебхука")
  webhook: BotWebhook;

  @doc("Включена ли у бота авторизация от имени сотрудника")
  @example(true)
  oauth_client_enabled: boolean;

  @doc("Параметры авторизации от имени сотрудника. Может прийти и у бота с выключенной авторизацией, поэтому включена ли она, смотрите в `oauth_client_enabled`. У бота без токенов может прийти `null`.")
  oauth_client: BotOAuthClient | null;

  @doc("Страница бота в витрине. `null`, если авторизация у бота выключена.")
  promo: BotPromo | null;

  @doc("Что вы можете делать с этим ботом")
  permissions: BotPermissions;

  @doc("Секрет клиента. Приходит один раз: при включении серверного клиента, при переходе на него и при ротации секрета.")
  @example("dGhpc19pc19ub3RfYV9yZWFsX3NlY3JldA")
  client_secret?: string;
}

@doc("Параметры бота в ответах методов самого бота")
model BotSelfResponse {
  @doc("Идентификатор бота (совпадает с `user_id` бота)")
  @example(1738816)
  id: int32;

  @doc("Параметры авторизации от имени сотрудника. Может прийти и у бота с выключенной авторизацией. У бота без токенов может прийти `null`.")
  oauth_client: BotOAuthClient | null;

  @doc("Объект параметров вебхука")
  webhook: BotSelfWebhook;
}

@doc("Параметры бота с новым токеном")
model BotSelfTokenResponse {
  ...BotSelfResponse;

  @doc("Новый токен бота. Возвращается один раз.")
  @example("bm90X2FfcmVhbF90b2tlbg")
  access_token: string;
}

@doc("Параметры созданного бота")
model BotCreateResponse {
  ...BotResponse;

  @doc("Токен доступа бота. Возвращается при создании бота и при ротации токена. Не приходит, если бот создан с `empty: true`.")
  @example("bm90X2FfcmVhbF90b2tlbg")
  access_token?: string;
}

@doc("Токен бота")
model BotAccessToken {
  @doc("Идентификатор токена")
  @example(4827)
  id: int64;

  @doc("Токен в маскированном виде (видны первые 8 и последние 4 символа). Полное значение приходит один раз: при выпуске и перевыпуске токена.")
  @example("cH5kR9mN...x7Qp")
  token: string;

  @doc("Имя токена. `null` у токена, выпущенного без имени.")
  @example("Сервер уведомлений")
  name: string | null;

  @doc("Идентификатор бота, которому принадлежит токен")
  @example(1738816)
  user_id: int64;

  @doc("Права токена")
  @example(#["messages:create", "chats:read"])
  scopes: string[];

  @doc("Дата и время выпуска токена (ISO-8601, UTC+0) в формате YYYY-MM-DDThh:mm:ss.sssZ")
  @example(utcDateTime.fromISO("2025-01-15T10:30:00.000Z"))
  created_at: utcDateTime;

  @doc("Дата отзыва токена. Всегда `null`: отозванные токены в ответ не попадают.")
  @example(null)
  revoked_at: utcDateTime | null;

  @doc("Время жизни токена в секундах. У токенов бота `null`: они бессрочные.")
  @example(null)
  expires_in: int32 | null;

  @doc("Дата последнего использования токена. `null`, пока по токену не было ни одного запроса. Обновляется не чаще раза в минуту, поэтому может отставать.")
  @example(utcDateTime.fromISO("2025-02-24T14:20:00.000Z"))
  last_used_at: utcDateTime | null;

  @doc("Дата авторизации. У токенов бота `null`.")
  @example(null)
  authorized_at: utcDateTime | null;
}

@doc("Запрос на выпуск токена бота")
model BotTokenCreateRequest {
  @doc("Имя токена: по нему токены различают в списке")
  @maxLength(255)
  @example("Сервер уведомлений")
  name: string;

  @doc("Права токена. Доступны только права, которые можно выдать боту. Если не передать, токен выпускается без прав.")
  @example(#["messages:create", "chats:read"])
  scopes?: string[];
}

@doc("Запрос на изменение токена бота")
model BotTokenUpdateRequest {
  @doc("Новое имя токена")
  @maxLength(255)
  @example("Сервер уведомлений")
  name?: string;

  @doc("Новые права токена. Список заменяется целиком и действует сразу, перевыпускать токен не нужно.")
  @example(#["messages:create", "chats:read"])
  @extension("x-replaces-set", true)
  scopes?: string[];
}

@doc("Право в каталоге прав бота")
model BotScopeCatalogItem {
  @doc("Право")
  @example("messages:create")
  id: string;

  @doc("Описание права")
  @example("Отправка сообщений")
  title: string;

  @doc("Категория права, `id` из `groups`")
  @example("messages")
  group: string;

  @doc("Наборы, в которые входит право, `id` из `presets`")
  @example(#["admin"])
  preset: string[];
}

@doc("Категория прав")
model BotScopeCatalogGroup {
  @doc("Идентификатор категории")
  @example("messages")
  id: string;

  @doc("Название категории")
  @example("Сообщения")
  title: string;

  @doc("Описание категории")
  @example("Работа с сообщениями")
  description: string;
}

@doc("Готовый набор прав")
model BotScopeCatalogPreset {
  @doc("Идентификатор набора: `read-only` или `admin`")
  @example("read-only")
  id: string;

  @doc("Название набора")
  @example("Только чтение")
  title: string;
}

@doc("Каталог прав, которые можно выдать боту")
model BotScopeCatalog {
  @doc("Права, доступные боту")
  scopes: BotScopeCatalogItem[];

  @doc("Категории прав")
  groups: BotScopeCatalogGroup[];

  @doc("Готовые наборы прав")
  presets: BotScopeCatalogPreset[];
}

@doc("Параметры вебхука бота пространства. Настройки бота, недоступного вам для редактирования, приходят как `null` — остаются только имя и никнейм.")
model CompanyBotWebhook {
  @doc("Имя бота")
  @maxLength(255)
  @example("Бот задач")
  name: string;

  @doc("Никнейм бота")
  @maxLength(255)
  @example("tasks_bot")
  nickname: string;

  @doc("URL исходящего вебхука. `null` или пустая строка, если адрес не задан: бот тогда получает события только из истории событий, если она включена.")
  @example("https://example.com/tasks/new")
  outgoing_url: string | null;

  @doc("События, на которые подписан бот")
  @example(#[BotEventName.message_new])
  events: BotEventName[] | null;

  @doc("Условие срабатывания исходящего вебхука")
  @example(BotTriggerOn.commands)
  trigger_on: BotTriggerOn | null;

  @doc("Команды бота (триггер-слова)")
  @example(#["/task"])
  commands: string[] | null;

  @doc("Скоупы (права доступа) токена бота")
  @example(#["messages:create"])
  scopes: string[] | null;

  @doc("Шаблон форматирования входящего вебхука. `null`, если не задан.")
  @example("Заказ от {{ client }} на сумму {{ amount }} ₽")
  template: string | null;

  @doc("Шаблонизатор для обработки шаблона входящего вебхука")
  @example(BotTemplateEngine.liquid)
  template_engine: BotTemplateEngine | null;

  @doc("Название поля проверки для верификации входящего вебхука. `null`, если не задано.")
  @example("challenge")
  challenge_key: string | null;

  @doc("Показывать превью ссылок в сообщениях входящего вебхука. При `true` ссылки из любых сообщений этого бота, в том числе отправленных через API, получают и [боты с разворачиванием ссылок](/guides/link-previews#vebhuk-o-ssylke).")
  @example(true)
  link_preview_enabled: boolean | null;

  @doc("Не присылать боту события о сообщениях, которые он отправил сам, и о реакциях на эти сообщения, кто бы их ни поставил или снял. Нажатия кнопок приходят всегда.")
  @example(false)
  ignore_self_messages: boolean | null;

  @doc("Сохранять историю событий бота для последующего получения через метод истории событий")
  @example(false)
  events_history_enabled: boolean | null;

  @doc("Ограничивает бота одной беседой или каналом: `true` — бота можно добавить только в один такой чат, `false` — в несколько. Личные чаты и треды в ограничение не входят.")
  @example(false)
  single_chat: boolean | null;

  @doc("Роли, которым, помимо создателя, разрешено редактировать настройки бота. Создатель может редактировать всегда. Пустой массив — редактировать может только создатель.")
  @example(#[BotCanEdit.admin])
  can_edit: BotCanEdit[] | null;

  @doc("Кто может добавлять бота в чаты")
  @example(BotWhoCanAdd.creator)
  who_can_add: BotWhoCanAdd | null;
}

@doc("Параметры бота пространства")
model CompanyBotResponse {
  @doc("Идентификатор бота (совпадает с `user_id` бота)")
  @example(1738816)
  id: int32;

  @doc("Параметры авторизации от имени сотрудника. `null` у бота, недоступного вам для редактирования. Может прийти и у бота с выключенной авторизацией, а у бота без токенов может прийти `null`.")
  oauth_client: BotOAuthClient | null;

  @doc("Объект параметров вебхука")
  webhook: CompanyBotWebhook;
}

@doc("Пустые детали. При: user_login (кроме входа по QR-коду), user_logout, user_2fa_fail, user_2fa_success, user_2fa_disabled, user_created, user_deleted, chat_created, message_created, reaction_created, reaction_deleted, thread_created, audit_events_accessed, company_chats_accessed, company_bots_accessed, exchange_disabled, kms_key_migration_started, kms_key_migration_completed. У message_updated и message_deleted пустые детали могут прийти в записях до 7 ноября 2026 года включительно.")
model AuditDetailsEmpty {}

@doc("При: user_updated")
model AuditDetailsUserUpdated {
  @doc("Список изменённых полей")
  changed_attrs: string[];
  @doc("Как было выполнено изменение. Значение `sso_login` — профиль обновился автоматически при входе через SSO. Поле отсутствует, если профиль изменили обычным способом.")
  context?: string;
}

@doc("При: user_role_changed")
model AuditDetailsRoleChanged {
  @doc("Новая роль")
  new_company_role: string;
  @doc("Предыдущая роль")
  previous_company_role: string;
  @doc("Идентификатор пользователя, сменившего роль. Актор события — сотрудник, чью роль сменили.")
  initiator_id: int32;
}

@doc("При: tag_created, tag_deleted")
model AuditDetailsTagName {
  @doc("Название тега")
  name: string;
}

@doc("При: user_added_to_tag, user_removed_from_tag, user_chat_leave")
model AuditDetailsInitiator {
  @doc("Идентификатор пользователя, выполнившего действие. Актор события — сотрудник, которого оно коснулось.")
  initiator_id: int32;
}

@doc("При: user_chat_join")
model AuditDetailsInviter {
  @doc("Идентификатор пользователя, добавившего участника в чат. Актор события — добавленный участник.")
  inviter_id: int32;
}

@doc("При: chat_renamed")
model AuditDetailsChatRenamed {
  @doc("Прежнее название чата")
  old_name: string;
  @doc("Новое название чата")
  new_name: string;
}

@doc("При: chat_permission_changed")
model AuditDetailsChatPermission {
  @doc("Публичный доступ")
  public_access: boolean;
}

@doc("При: tag_added_to_chat")
model AuditDetailsTagChat {
  @doc("Идентификатор чата")
  chat_id: int32;
  @doc("Название тега")
  tag_name: string;
}

@doc("При: company_messages_accessed")
model AuditDetailsMessageId {
  @doc("Идентификатор сообщения, историю которого запросили")
  message_id: int32;
}

@doc("При: tag_removed_from_chat")
model AuditDetailsChatId {
  @doc("Идентификатор чата")
  chat_id: int32;
}

@doc("При: message_updated, message_deleted")
model AuditDetailsMessage {
  @doc("Идентификатор чата сообщения. У сообщения в треде это чат сообщения-родителя треда, а у самостоятельного треда чат самого треда.")
  chat_id: int32;
  @doc("Идентификатор чата треда. Есть только у сообщений в тредах.")
  thread_chat_id?: int32;
  @doc("Кто изменил сообщение: `employee` — сотрудник, `bot` — бот, `dlp` — правило DLP заменило текст (актор — отправитель сообщения), `system` — сама Пачка, например когда прикрепляет к сообщению картинку по ссылке. У message_deleted приходит `employee` или `bot`.")
  source: string;
  @doc("Идентификатор версии сообщения: снимка его текста и файлов до правки или на момент удаления. После DLP текст в снимке скрыт. Нет, если правка не затронула текст и файлы или удалённое сообщение было пустым. Совпадает с `version_id` состояния в [истории сообщения](GET /company/messages/{id}/history).")
  message_version_id?: int64;
}

@doc("При: access_token_created, access_token_updated, access_token_destroy в записях до 7 октября 2026 года")
model AuditDetailsTokenScopes {
  @doc("Скоупы токена")
  scopes: string[];
}

@doc("При: access_token_created, access_token_updated, access_token_destroy, bot_token_created, bot_token_reissued, bot_token_recreated, bot_token_deleted, oauth_token_revoked")
model AuditDetailsToken {
  @doc("Вид токена: `personal` — персональный токен, `cli` — вход в CLI, `bot` — токен бота, `oauth` — токен, который сотрудник выдал боту на экране согласия, `client` — токен внешнего приложения, которому сотрудник выдал доступ")
  token_kind: string;
  @doc("Название токена, у входа в CLI — имя устройства. Нет, если у токена нет названия.")
  token_name?: string;
  @doc("Идентификатор владельца токена: сотрудника, а у токена бота — самого бота")
  resource_owner_id: int32;
  @doc("Скоупы токена")
  scopes: string[];
  @doc("Идентификатор токена")
  access_token_id: int32;
  @doc("Токен в маскированном виде: первые и последние символы. Нет, если значение недоступно.")
  access_token_preview?: string;
  @doc("Идентификатор приложения, которому принадлежит токен")
  application_id?: int32;
  @doc("Название приложения, которому принадлежит токен")
  application_name?: string;
  @doc("Идентификатор OAuth-клиента приложения")
  client_id?: string;
  @doc("Идентификатор бота. Есть у токенов бота и у токенов, которые сотрудник выдал боту.")
  bot_id?: int32;
  @doc("Имя бота. Есть вместе с `bot_id`.")
  bot_name?: string;
  @doc("Имя устройства. Есть у входа в CLI, если имя задано.")
  device_name?: string;
  @doc("Идентификатор пользователя, выполнившего действие. Есть у событий токенов бота.")
  actor_id?: int32;
  @doc("Идентификатор вебхука бота. Есть у событий токенов бота.")
  webhook_id?: int32;
  @doc("Идентификатор сотрудника, чей токен отозван. Есть, когда токен отозвал администратор, сотрудника перевели в гости или токен отозван автоматически.")
  user_id?: int32;
  @doc("Источник отзыва: `oauth_client` — приложение само отозвало токен. Есть только у oauth_token_revoked.")
  source?: string;
  @doc("Причина отзыва. `guest_downgrade` — токен отозван автоматически, когда сотрудника перевели в гости. Есть только в таких записях.")
  reason?: string;
  @doc("`true`, если токен отозван автоматически, потому что сотрудник потерял доступ к API: настройку пространства сменили, роль понизили, доступ приостановили, сотрудника удалили или в новом тарифе API нет. Есть только в таких записях.")
  automatic?: boolean;
}

@doc("При: bot_token_updated")
model AuditDetailsBotTokenUpdated {
  @doc("Вид токена: `bot`")
  token_kind: string;
  @doc("Название токена после изменения. Нет, если у токена нет названия.")
  token_name?: string;
  @doc("Идентификатор владельца токена — бота")
  resource_owner_id: int32;
  @doc("Скоупы токена после изменения")
  current_scopes: string[];
  @doc("Идентификатор бота")
  bot_id?: int32;
  @doc("Идентификатор пользователя, выполнившего действие")
  actor_id?: int32;
  @doc("Идентификатор токена")
  access_token_id: int32;
  @doc("Токен в маскированном виде: первые и последние символы. Нет, если значение недоступно.")
  access_token_preview?: string;
  @doc("Идентификатор приложения бота")
  application_id?: int32;
  @doc("Название приложения бота")
  application_name?: string;
  @doc("Идентификатор OAuth-клиента бота")
  client_id?: string;
  @doc("Имя бота")
  bot_name?: string;
  @doc("Идентификатор вебхука бота")
  webhook_id: int32;
  @doc("Смена названия токена. Есть, если название передали в запросе.")
  name?: AuditDetailsTokenNameChange;
  @doc("Смена скоупов токена. Есть, если скоупы передали в запросе.")
  scopes?: AuditDetailsTokenScopesChange;
}

@doc("Смена названия токена в журнале аудита")
model AuditDetailsTokenNameChange {
  @doc("Прежнее название. Нет, если названия не было.")
  previous?: string;
  @doc("Новое название. Нет, если название убрали.")
  new?: string;
}

@doc("Смена скоупов токена в журнале аудита")
model AuditDetailsTokenScopesChange {
  @doc("Скоупы токена до изменения")
  previous: string[];
  @doc("Скоупы токена после изменения")
  new: string[];
}

@doc("При: kms_encrypt, kms_decrypt")
model AuditDetailsKms {
  @doc("Идентификатор чата")
  chat_id: int32;
  @doc("Идентификатор сообщения")
  message_id: int32;
  @doc("Причина операции: `message_create` — шифрование текста сообщения, `message_store_for_search` — сохранение текста для поиска, `file_upload` — загрузка файла (все три у kms_encrypt), `file_download` — скачивание файла (у kms_decrypt)")
  reason: string;
  @doc("Идентификатор автора вложения. Приходит только у kms_decrypt, актор которого — сотрудник, скачавший файл.")
  author_id?: int32;
}

@doc("При: dlp_violation_detected")
model AuditDetailsDlp {
  @doc("Идентификатор правила DLP: строка из названия правила, например `pasport-rf`. При переименовании правила не меняется.")
  dlp_rule_id: string;
  @doc("Название правила DLP")
  dlp_rule_name: string;
  @doc("Идентификатор сообщения")
  message_id: int32;
  @doc("Идентификатор чата")
  chat_id: int32;
  @doc("Идентификатор пользователя")
  user_id: int32;
  @doc("Описание действия. Нет, если у действия правила текст не задан.")
  action_message?: string;
  @doc("Результат проверки условий правила (true — условия сработали)")
  conditions_matched: boolean;
}

@doc("При: search_users_api, search_chats_api, search_messages_api")
model AuditDetailsSearch {
  @doc("Тип поиска")
  search_type: string;
  @doc("Указан ли поисковый запрос")
  query_present: boolean;
  @doc("Использован ли курсор")
  cursor_present: boolean;
  @doc("Запрошенный размер страницы. Нет, если параметр `limit` не передан. В записях до 16 октября 2026 года в этом случае приходит `0`.")
  limit?: int32;
  @doc("Применённые фильтры. Возможные ключи зависят от типа поиска: order, sort, created_from, created_to, company_roles (users), active (chats и messages), chat_subtype, personal (chats), chat_ids, user_ids, include_root_chat_id (messages, всегда `true`). Нет, если фильтры не применялись.")
  filters?: Record<unknown>;
}

@doc("При: bot_deleted, а также bot_token_recreated, bot_token_created, bot_token_updated, bot_token_reissued в записях до 7 октября 2026 года")
model AuditDetailsBot {
  @doc("Идентификатор бота")
  bot_id: int32;
  @doc("Идентификатор пользователя, выполнившего действие")
  actor_id?: int32;
  @doc("Идентификатор вебхука бота")
  webhook_id?: int32;
  @doc("Идентификатор приложения бота. Нет, если приложения у бота нет.")
  application_id?: int32;
  @doc("Идентификатор токена. Есть у bot_token_created, bot_token_reissued и bot_token_updated.")
  access_token_id?: int32;
  @doc("Токен в маскированном виде: первые и последние символы. Есть у событий токенов бота, если значение доступно.")
  access_token_preview?: string;
  @doc("Скоупы токена в записях до 7 октября 2026 года: массив у bot_token_created, объект с полями `previous` и `new` у bot_token_updated, если скоупы передали в запросе.")
  scopes?: string[] | AuditDetailsTokenScopesChange;
  @doc("Смена названия токена у bot_token_updated. Есть, если название передали в запросе.")
  name?: AuditDetailsTokenNameChange;
}

@doc("При: bot_scopes_updated")
model AuditDetailsBotScopes {
  @doc("Идентификатор бота")
  bot_id: int32;
  @doc("Идентификатор пользователя, выполнившего действие")
  actor_id?: int32;
  @doc("Скоупы, добавленные токену бота")
  added_scopes: string[];
  @doc("Скоупы, отозванные у токена бота")
  removed_scopes: string[];
  @doc("Имя бота. Нет в записях до 7 октября 2026 года.")
  bot_name?: string;
  @doc("Идентификатор вебхука бота")
  webhook_id: int32;
  @doc("Скоупы токена бота до изменения")
  previous_scopes: string[];
  @doc("Скоупы токена бота после изменения")
  new_scopes: string[];
}

@doc("При: bot_webhook_settings_updated")
model AuditDetailsBotWebhookSettings {
  @doc("Идентификатор бота")
  bot_id: int32;
  @doc("Идентификатор пользователя, выполнившего действие")
  actor_id?: int32;
  @doc("Изменённые настройки вебхука. Ключ — имя настройки (outgoing_url, ignore_self_messages, events_history_enabled, can_edit, who_can_add), значение — объект с полями previous (прежнее значение) и new (новое значение). Если значение не было задано, поля previous или new в объекте нет.")
  changes: Record<unknown>;
  @doc("Имя бота")
  bot_name?: string;
  @doc("Идентификатор вебхука бота")
  webhook_id?: int32;
  @doc("Идентификатор токена, которым изменили настройки. Нет, если их изменили в интерфейсе Пачки.")
  access_token_id?: int32;
  @doc("Токен, которым изменили настройки, в маскированном виде. Нет, если их изменили в интерфейсе Пачки.")
  access_token_preview?: string;
  @doc("Идентификатор приложения токена, которым изменили настройки. Нет, если их изменили в интерфейсе Пачки.")
  application_id?: int32;
}

@doc("При: bot_oauth_client_updated")
model AuditDetailsBotOAuthClient {
  @doc("Идентификатор бота")
  bot_id: int32;
  @doc("Идентификатор пользователя, выполнившего действие")
  actor_id?: int32;
  @doc("Идентификатор OAuth-клиента бота")
  client_id: string;
  @doc("Изменённые параметры клиента. Ключ — имя параметра (confidential, redirect_uris, scopes), значение — объект с полями previous (прежнее значение) и new (новое значение). Нет, если авторизацию от имени сотрудника включили, не меняя параметров клиента.")
  changes?: Record<unknown>;
  @doc("Идентификатор приложения бота")
  application_id?: int32;
  @doc("Название приложения бота")
  application_name?: string;
  @doc("Имя бота")
  bot_name?: string;
  @doc("Идентификатор вебхука бота")
  webhook_id?: int32;
  @doc("Права, которые бот запрашивает у сотрудника на экране согласия")
  scopes?: string[];
  @doc("Идентификатор токена, которым выполнено действие. Нет, если действие выполнено в интерфейсе Пачки.")
  access_token_id?: int32;
  @doc("Токен, которым выполнено действие, в маскированном виде. Нет, если действие выполнено в интерфейсе Пачки.")
  access_token_preview?: string;
}

@doc("При: bot_oauth_client_secret_rotated, bot_oauth_client_secret_issued")
model AuditDetailsBotOAuthClientSecretRotated {
  @doc("Идентификатор бота")
  bot_id: int32;
  @doc("Идентификатор пользователя, выполнившего действие")
  actor_id?: int32;
  @doc("Идентификатор OAuth-клиента бота")
  client_id: string;
  @doc("Идентификатор приложения бота")
  application_id?: int32;
  @doc("Название приложения бота")
  application_name?: string;
  @doc("Имя бота")
  bot_name?: string;
  @doc("Идентификатор вебхука бота")
  webhook_id?: int32;
  @doc("Права, которые бот запрашивает у сотрудника на экране согласия. Есть у bot_oauth_client_secret_issued.")
  scopes?: string[];
  @doc("Идентификатор токена, которым выполнено действие. Есть у bot_oauth_client_secret_issued, кроме действий в интерфейсе Пачки.")
  access_token_id?: int32;
  @doc("Токен, которым выполнено действие, в маскированном виде. Есть у bot_oauth_client_secret_issued, кроме действий в интерфейсе Пачки.")
  access_token_preview?: string;
}

@doc("При: bot_oauth_client_disabled")
model AuditDetailsBotOAuthClientDisabled {
  @doc("Идентификатор бота")
  bot_id: int32;
  @doc("Идентификатор пользователя, выполнившего действие")
  actor_id?: int32;
  @doc("Идентификатор OAuth-клиента бота")
  client_id: string;
  @doc("Сколько токенов сотрудников отозвано")
  deleted_access_tokens_count: int32;
  @doc("Сколько неиспользованных кодов авторизации отозвано")
  deleted_access_grants_count: int32;
  @doc("Идентификатор приложения бота")
  application_id?: int32;
  @doc("Название приложения бота")
  application_name?: string;
  @doc("Имя бота")
  bot_name?: string;
  @doc("Идентификатор вебхука бота")
  webhook_id?: int32;
  @doc("Права, которые бот запрашивает у сотрудника на экране согласия")
  scopes?: string[];
  @doc("Идентификатор токена, которым выполнено действие. Нет, если действие выполнено в интерфейсе Пачки.")
  access_token_id?: int32;
  @doc("Токен, которым выполнено действие, в маскированном виде. Нет, если действие выполнено в интерфейсе Пачки.")
  access_token_preview?: string;
}

@doc("При: oauth_authorization_granted")
model AuditDetailsOAuthAuthorizationGranted {
  @doc("Идентификатор OAuth-клиента, которому выдан доступ. Нет в записях до 7 октября 2026 года о доступе, выданном боту.")
  client_id?: string;
  @doc("Скоупы, на которые выдан доступ")
  scopes: string[];
  @doc("Идентификатор приложения, которому выдан доступ")
  application_id: int32;
  @doc("Название приложения. Нет в записях до 7 октября 2026 года.")
  application_name?: string;
  @doc("Идентификатор бота. Есть, когда доступ выдан боту.")
  bot_id?: int32;
  @doc("Имя бота. Есть вместе с `bot_id`.")
  bot_name?: string;
  @doc("Идентификатор выданного кода авторизации")
  authorization_grant_id: int32;
}

@doc("При: oauth_authorization_revoked")
model AuditDetailsOAuthAuthorizationRevoked {
  @doc("Идентификатор OAuth-клиента, у которого отозван доступ")
  client_id: string;
  @doc("Количество отозванных токенов")
  revoked_tokens_count: int32;
  @doc("Идентификатор сотрудника, чей доступ отозван. Есть, когда доступ отозвал администратор.")
  user_id?: int32;
  @doc("Идентификатор приложения, у которого отозван доступ")
  application_id: int32;
  @doc("Название приложения. Нет в записях до 7 октября 2026 года.")
  application_name?: string;
  @doc("Идентификатор бота. Есть, когда доступ отозван у бота.")
  bot_id?: int32;
  @doc("Имя бота. Есть вместе с `bot_id`.")
  bot_name?: string;
}

@doc("При: oauth_device_authorization_approved")
model AuditDetailsDeviceAuthorizationApproved {
  @doc("Идентификатор OAuth-клиента, которому разрешён вход")
  client_id: string;
  @doc("Скоупы, на которые согласился сотрудник")
  scopes: string[];
  @doc("Имя устройства, с которого выполняется вход. Нет, если приложение его не передало.")
  device_name?: string;
  @doc("Идентификатор приложения, которому разрешён вход. Нет у входа в надстройку Outlook.")
  application_id?: int32;
  @doc("Название приложения. Нет у входа в надстройку Outlook и в записях до 7 октября 2026 года.")
  application_name?: string;
  @doc("Идентификатор запроса на вход")
  device_grant_id: int32;
  @doc("Вид токена: `cli` — вход в CLI, `outlook` — вход в надстройку Outlook. Нет в записях до 7 октября 2026 года.")
  token_kind?: string;
}

@doc("При: oauth_device_authorization_denied")
model AuditDetailsDeviceAuthorizationDenied {
  @doc("Идентификатор OAuth-клиента, которому отказано во входе")
  client_id: string;
  @doc("Скоупы, которые клиент запрашивал")
  scopes: string[];
  @doc("Имя устройства, с которого выполнялся вход. Нет, если приложение его не передало.")
  device_name?: string;
  @doc("Идентификатор приложения. Нет у входа в надстройку Outlook и при отказе во входе в CLI: приложение назначается входу в CLI только после подтверждения.")
  application_id?: int32;
  @doc("Идентификатор запроса на вход")
  device_grant_id: int32;
  @doc("Вид токена: `cli` — вход в CLI, `outlook` — вход в надстройку Outlook. Нет в записях до 7 октября 2026 года.")
  token_kind?: string;
}

@doc("При: video_call_started")
model AuditDetailsVideoCallStarted {
  @doc("Идентификатор чата, в котором проходит видеозвонок")
  chat_id: int32;
  @doc("Идентификатор сообщения о начале звонка. Нет, если такого сообщения не было.")
  started_message_id?: int32;
}

@doc("При: video_call_finished")
model AuditDetailsVideoCallFinished {
  @doc("Идентификатор чата, в котором проходил видеозвонок")
  chat_id: int32;
  @doc("Идентификатор сообщения о начале звонка. Нет, если такого сообщения не было.")
  started_message_id?: int32;
  @doc("Длительность звонка в секундах. Нет, если звонок завершился, так и не начавшись.")
  duration?: int32;
  @doc("Максимальное число одновременных участников за время звонка")
  max_members_count: int32;
}

@doc("При: video_call_recording_ready")
model AuditDetailsVideoCallRecording {
  @doc("Идентификатор чата, в котором проходил видеозвонок")
  chat_id: int32;
  @doc("Идентификатор сообщения о начале звонка. Нет, если такого сообщения не было.")
  started_message_id?: int32;
  @doc("Идентификатор записи")
  recording_id: int32;
  @doc("Идентификатор файла записи")
  file_id: int32;
  @doc("Длительность записи в секундах")
  duration: int32;
  @doc("Размер файла записи в байтах")
  size: int64;
}

@doc("При: user_login, если вход был по QR-коду")
model AuditDetailsUserLoginQr {
  @doc("Способ входа: `qr` — вход по QR-коду")
  method: string;
  @doc("Идентификатор запроса на вход по QR-коду, общий для всех событий одного входа")
  login_grant_id: string;
}

@doc("При: login_grant_created")
model AuditDetailsLoginGrantCreated {
  @doc("Идентификатор запроса на вход по QR-коду, общий для всех событий одного входа")
  login_grant_id: string;
}

@doc("При: login_grant_approved")
model AuditDetailsLoginGrantApproved {
  @doc("Идентификатор запроса на вход по QR-коду, общий для всех событий одного входа")
  login_grant_id: string;
  @doc("Устройство, на котором выполнялся вход")
  device: AuditLoginGrantDevice;
}

@doc("При: login_grant_denied")
model AuditDetailsLoginGrantDenied {
  @doc("Идентификатор запроса на вход по QR-коду, общий для всех событий одного входа")
  login_grant_id: string;
  @doc("Устройство, на котором выполнялся вход")
  device: AuditLoginGrantDevice;
  @doc("Причина отказа")
  reason: AuditLoginGrantDenyReason;
}

@doc("Устройство при входе по QR-коду. Данные о нём присылает само приложение, сервер сверяет только их формат.")
model AuditLoginGrantDevice {
  @doc("Название устройства")
  @maxLength(255)
  name: string;
  @doc("Платформа приложения")
  platform: AuditLoginGrantDevicePlatform;
  @doc("Версия операционной системы. Есть, если приложение её передало.")
  @maxLength(255)
  os_version?: string;
  @doc("Версия приложения Пачки. Есть, если приложение её передало.")
  @maxLength(255)
  app_version?: string;
}

@doc("При: embedded_app_devices_granted, embedded_app_device_disabled")
model AuditDetailsAppDevices {
  @doc("Идентификатор приложения")
  app_id: string;
  @doc("Разрешённые устройства: `camera`, `microphone`, `geolocation`. Есть у embedded_app_devices_granted.")
  devices?: string[];
  @doc("Отключённое устройство: `camera`, `microphone` или `geolocation`. Есть у embedded_app_device_disabled.")
  device?: string;
}

@doc("Чем кончился вызов")
@extension("x-enum-descriptions", #{
  ok: "Функция или метод выполнились",
  refused: "Вызов не разрешён, функция не запускалась",
  failed: "Ответ с ошибкой",
  `unknown`: "Ответа нет, действие могло выполниться",
})
enum AuditAppCallOutcome {
  @doc("Функция или метод выполнились")
  ok: "ok",
  @doc("Вызов не разрешён, функция не запускалась")
  refused: "refused",
  @doc("Ответ с ошибкой")
  failed: "failed",
  @doc("Ответа нет, действие могло выполниться")
  `unknown`: "unknown",
}

@doc("При: embedded_app_call. Аргументы, ответ и токены в событие не попадают.")
model AuditDetailsAppCall {
  @doc("Идентификатор того, от чьего имени идёт вызов: сотрудника или бота")
  actor_id: string;
  @doc("Идентификатор сотрудника, чьё действие начало цепочку вызовов. Пустая строка, если его нет.")
  initiator_id: string;
  @doc("Идентификатор приложения, которое вызывает")
  via: string;
  @doc("Функция этого приложения, из которой идёт вызов")
  function: string;
  @doc("Функция другого приложения, а у подключённого бота метод API: HTTP-метод и путь")
  method: string;
  @doc("Идентификатор вызванного приложения, а у подключённого бота имя подключения")
  target: string;
  @doc("Разрешён ли вызов")
  allowed: boolean;
  @doc("Чем кончился вызов")
  outcome?: AuditAppCallOutcome;
  @doc("Код отказа или ошибки. Есть, если вызов не удался.")
  error_code?: string;
}

@doc("Дополнительные детали события аудита. Структура зависит от значения event_key.")
union AuditEventDetailsUnion {
  AuditDetailsEmpty,
  AuditDetailsUserUpdated,
  AuditDetailsRoleChanged,
  AuditDetailsTagName,
  AuditDetailsInitiator,
  AuditDetailsInviter,
  AuditDetailsChatRenamed,
  AuditDetailsChatPermission,
  AuditDetailsTagChat,
  AuditDetailsChatId,
  AuditDetailsMessageId,
  AuditDetailsMessage,
  AuditDetailsTokenScopes,
  AuditDetailsKms,
  AuditDetailsDlp,
  AuditDetailsSearch,
  AuditDetailsBot,
  AuditDetailsBotScopes,
  AuditDetailsBotWebhookSettings,
  AuditDetailsBotOAuthClient,
  AuditDetailsOAuthAuthorizationGranted,
  AuditDetailsOAuthAuthorizationRevoked,
  AuditDetailsDeviceAuthorizationApproved,
  AuditDetailsDeviceAuthorizationDenied,
  AuditDetailsVideoCallStarted,
  AuditDetailsVideoCallFinished,
  AuditDetailsVideoCallRecording,
  AuditDetailsBotOAuthClientSecretRotated,
  AuditDetailsBotOAuthClientDisabled,
  AuditDetailsToken,
  AuditDetailsBotTokenUpdated,
  AuditDetailsUserLoginQr,
  AuditDetailsLoginGrantCreated,
  AuditDetailsLoginGrantApproved,
  AuditDetailsLoginGrantDenied,
  AuditDetailsAppDevices,
  AuditDetailsAppCall,
}

@doc("Событие аудита")
model AuditEvent {
  @doc("Уникальный идентификатор события")
  @example("a1b2c3d4-5e6f-7g8h-9i10-j11k12l13m14")
  id: string;
  
  @doc("Дата и время создания события (ISO-8601, UTC+0) в формате YYYY-MM-DDThh:mm:ss.sssZ")
  @example(utcDateTime.fromISO("2025-05-15T14:30:00.000Z"))
  created_at: utcDateTime;
  
  @doc("Ключ типа события")
  @example(AuditEventKey.user_login)
  event_key: AuditEventKey;
  
  @doc("Идентификатор затронутой сущности. У событий начала и завершения переноса ключей в этом поле один и тот же идентификатор переноса.")
  @example("98765")
  entity_id: string;

  @doc("Тип затронутой сущности. У событий начала и завершения переноса ключей это EncryptionKeyMigration.")
  @example("User")
  entity_type: string;

  @doc("Идентификатор актора. При типе Company это идентификатор пространства. У событий user_role_changed, user_chat_join, user_chat_leave, user_added_to_tag и user_removed_from_tag это сотрудник, которого коснулось изменение, а кто его выполнил, приходит в `details`: в `initiator_id` или `inviter_id`.")
  @example("98765")
  actor_id: string;

  @doc("Тип актора. У событий смены ключа шифрования это User при запуске владельцем и Company при служебном запуске и завершении. У автоматического отзыва токенов тоже Company.")
  @example("User")
  actor_type: string;

  @doc("Дополнительные детали события. Структура зависит от значения event_key — см. описания значений поля event_key. Для событий без деталей возвращается пустой объект.")
  details: AuditEventDetailsUnion;
  
  @doc("IP-адрес запроса, в котором произошло действие. У событий видеозвонков это обычно адрес видеосервера, а не участника звонка. `null`, если событие записано вне HTTP-запроса.")
  @example("192.168.1.100")
  ip_address: string | null;
  
  @doc("User agent клиента, обрезается до 255 символов. У событий видеозвонков это обычно user agent видеосервера. `null`, если событие записано вне HTTP-запроса.")
  @example("Pachca/3.60.0 (build:15; iOS 18.5.0) Alamofire/5.0.0")
  user_agent: string | null;
}

// ============================================================================
// Webhook Payload Models
// ============================================================================

@doc("Объект треда в вебхуке сообщения")
model WebhookMessageThread {
  @doc("Идентификатор сообщения, к которому был создан тред. `null` у треда без сообщения-родителя — такие создаёт [Новый самостоятельный тред](POST /threads).")
  @example(12345)
  message_id: int32 | null;

  @doc("Идентификатор чата сообщения, к которому был создан тред. `null` у треда без сообщения-родителя.")
  @example(67890)
  message_chat_id: int32 | null;
}

@doc("Структура исходящего вебхука о сообщении")
model MessageWebhookPayload {
  @doc("Тип объекта")
  @example("message")
  @extension("x-enum-descriptions", #{
    message: "Для сообщений всегда message"
  })
  type: "message";
  
  @doc("Идентификатор сообщения")
  @example(1245817)
  id: int32;
  
  @doc("Тип события")
  @example(WebhookEventType.new)
  event: WebhookEventType;

  @doc("Тип сущности, к которой относится сообщение")
  @example(MessageEntityType.discussion)
  entity_type: MessageEntityType;
  
  @doc("Идентификатор сущности, к которой относится сообщение")
  @example(5678)
  entity_id: int32;
  
  @doc("Текст сообщения. Пустая строка, если текста нет: например, у сообщения из одних вложений или у стикера. Сам стикер в событие не попадает.")
  @example("Текст сообщения")
  content: string;
  
  @doc("Идентификатор отправителя сообщения")
  @example(2345)
  user_id: int32;
  
  @doc("Дата и время создания сообщения (ISO-8601, UTC+0) в формате YYYY-MM-DDThh:mm:ss.sssZ")
  @example(utcDateTime.fromISO("2025-05-15T14:30:00.000Z"))
  created_at: utcDateTime;

  @doc("Дата и время последнего изменения сообщения (ISO-8601, UTC+0) в формате YYYY-MM-DDThh:mm:ss.sssZ. Заполняется уже при создании сообщения и обычно отличается от `created_at` на доли секунды или больше: у `created_at` доли секунды всегда нулевые. `null` у сообщений, отправленных до появления этого поля.")
  @example(utcDateTime.fromISO("2025-05-15T14:35:00.000Z"))
  changed_at?: utcDateTime | null;

  @doc("Прямая ссылка на сообщение")
  @example("https://app.pachca.com/chats/9012?message=1245817")
  url: string;
  
  @doc("Идентификатор чата, в котором находится сообщение")
  @example(9012)
  chat_id: int32;
  
  @doc("Идентификатор сообщения, к которому написан ответ. `null`, если сообщение не является ответом на другое сообщение.")
  @example(3456)
  parent_message_id?: int32 | null;
  
  @doc("Тред, в котором отправлено сообщение. `null`, если сообщение отправлено не в треде. В отличие от поля `thread` в объекте сообщения REST API, здесь описывается тред, внутри которого находится сообщение.")
  thread?: WebhookMessageThread | null;

  @doc("Через что отправлено сообщение токеном сотрудника, так же, как поле `source` в объекте сообщения. В записях истории событий, сохранённых до появления поля, его нет.")
  @example(null)
  source?: MessageSource | null;

  @doc("Программа, через которую отправлено сообщение, так же, как поле `application` в объекте сообщения. В записях истории событий, сохранённых до появления поля, его нет.")
  @example(null)
  application?: MessageApplication | null;

  @doc("Дата и время отправки вебхука (UTC+0) в формате UNIX")
  @example(1747574400)
  webhook_timestamp: int32;
}

@doc("Структура исходящего вебхука о реакции")
model ReactionWebhookPayload {
  @doc("Тип объекта")
  @example("reaction")
  @extension("x-enum-descriptions", #{
    reaction: "Для реакций всегда reaction"
  })
  type: "reaction";

  @doc("Тип события")
  @example(ReactionEventType.new)
  event: ReactionEventType;

  @doc("Идентификатор чата, в котором находится сообщение. Поле всегда присутствует в payload. В редких случаях (например, если сообщение было удалено к моменту отправки вебхука) может быть `null`.")
  @example(9012)
  chat_id: int32 | null;

  @doc("Идентификатор сообщения, к которому относится реакция")
  @example(1245817)
  message_id: int32;

  @doc("Emoji символ реакции")
  @example("👍")
  code: string;
  
  @doc("Название реакции")
  @example("thumbsup")
  name: string;
  
  @doc("Идентификатор пользователя, который добавил или удалил реакцию")
  @example(2345)
  user_id: int32;
  
  @doc("Дата и время добавления реакции (ISO-8601, UTC+0) в формате YYYY-MM-DDThh:mm:ss.sssZ. Поле присутствует и для события удаления реакции.")
  @example(utcDateTime.fromISO("2025-05-15T14:30:00.000Z"))
  created_at: utcDateTime;

  @doc("Дата и время отправки вебхука (UTC+0) в формате UNIX")
  @example(1747574400)
  webhook_timestamp: int32;
}

@doc("Структура исходящего вебхука о нажатии кнопки")
model ButtonWebhookPayload {
  @doc("Тип объекта")
  @example("button")
  @extension("x-enum-descriptions", #{
    button: "Для кнопки всегда button"
  })
  type: "button";
  
  @doc("Тип события")
  @example("click")
  @extension("x-enum-descriptions", #{
    click: "Нажатие кнопки"
  })
  event: "click";
  
  @doc("Идентификатор сообщения, к которому относится кнопка")
  @example(1245817)
  message_id: int32;
  
  @doc("Уникальный идентификатор события. Время жизни — 3 секунды. Может быть использован, например, для открытия представления пользователю.")
  @example("a1b2c3d4-5e6f-7g8h-9i10-j11k12l13m14")
  trigger_id: string;
  
  @doc("Данные нажатой кнопки")
  @example("button_data")
  data: string;
  
  @doc("Идентификатор пользователя, который нажал кнопку")
  @example(2345)
  user_id: int32;
  
  @doc("Идентификатор чата, в котором была нажата кнопка")
  @example(9012)
  chat_id: int32;
  
  @doc("Дата и время отправки вебхука (UTC+0) в формате UNIX")
  @example(1747574400)
  webhook_timestamp: int32;
}

@doc("Структура исходящего вебхука о заполнении формы")
model ViewSubmitWebhookPayload {
  @doc("Тип объекта")
  @example("view")
  @extension("x-enum-descriptions", #{
    view: "Для формы всегда view"
  })
  type: "view";

  @doc("Тип события")
  @example("submit")
  @extension("x-enum-descriptions", #{
    submit: "Отправка формы"
  })
  event: "submit";

  @doc("Идентификатор обратного вызова, указанный при открытии представления. `null`, если при открытии формы он не был указан.")
  @example("timeoff_request_form")
  callback_id: string | null;

  @doc("Приватные метаданные, указанные при открытии представления. `null`, если при открытии формы они не были указаны.")
  @example("{\"timeoff_id\":4378}")
  private_metadata: string | null;

  @doc("Идентификатор чата, в котором была нажата кнопка, открывшая форму. Фиксируется при открытии формы, а не при её отправке.")
  @example(9012)
  chat_id: int32 | null;

  @doc("Идентификатор пользователя, который отправил форму")
  @example(1235523)
  user_id: int32;

  @doc("Идентификатор представления. Нужен боту без адреса исходящего вебхука, чтобы ответить методом [Ответ на отправку формы](POST /views/{view_id}/submit_response).")
  @example("3f2b8c1e-7a4d-4e9b-9c2f-5d6a1b8e0f47")
  view_id: string;

  @doc("Идентификатор отправки формы. Нужен боту без адреса исходящего вебхука, чтобы ответить методом [Ответ на отправку формы](POST /views/{view_id}/submit_response).")
  @example("791a056b-006c-49dd-834b-c633fde52fe8")
  submit_id: string;

  @doc("Данные заполненных полей представления. Ключ — `name` блока, значение — введённые данные. У блока `file_input` значение приходит массивом объектов с полями `name`, `size`, `url` и `proxy_url`, обе ссылки действуют 2 часа. Поля `proxy_url` может не быть: это та же подписанная ссылка через `api.pachca.com` для сервера, которому недоступен домен хранилища.")
  data: Record<unknown>;

  @doc("Дата и время отправки вебхука (UTC+0) в формате UNIX")
  @example(1755075544)
  webhook_timestamp: int32;
}

@doc("Структура исходящего вебхука об участниках чата")
model ChatMemberWebhookPayload {
  @doc("Тип объекта")
  @example("chat_member")
  @extension("x-enum-descriptions", #{
    chat_member: "Для участника чата всегда chat_member"
  })
  type: "chat_member";
  
  @doc("Тип события")
  @example(MemberEventType.add)
  event: MemberEventType;
  
  @doc("Идентификатор чата, в котором изменился состав участников")
  @example(9012)
  chat_id: int32;
  
  @doc("Идентификатор треда. `null`, если участники добавлены в обычный чат или канал, а не в тред.")
  @example(5678)
  thread_id?: int32 | null;
  
  @doc("Массив идентификаторов пользователей, с которыми произошло событие, не больше 100. Если событие затронуло больше пользователей, приходит несколько вебхуков.")
  @example(#[2345, 6789])
  user_ids: int32[];
  
  @doc("Дата и время события (ISO-8601, UTC+0) в формате YYYY-MM-DDThh:mm:ssZ. В этом вебхуке время приходит без долей секунды, в отличие от остальных.")
  @example(utcDateTime.fromISO("2025-05-15T14:30:00Z"))
  created_at: utcDateTime;
  
  @doc("Дата и время отправки вебхука (UTC+0) в формате UNIX")
  @example(1747574400)
  webhook_timestamp: int32;
}

@doc("Структура исходящего вебхука об участниках пространства")
model CompanyMemberWebhookPayload {
  @doc("Тип объекта")
  @example("company_member")
  @extension("x-enum-descriptions", #{
    company_member: "Для участника пространства всегда company_member"
  })
  type: "company_member";
  
  @doc("Тип события")
  @example(UserEventType.invite)
  event: UserEventType;
  
  @doc("Массив идентификаторов пользователей, с которыми произошло событие, не больше 100. Если событие затронуло больше пользователей, приходит несколько вебхуков.")
  @example(#[2345, 6789])
  user_ids: int32[];
  
  @doc("Дата и время события (ISO-8601, UTC+0) в формате YYYY-MM-DDThh:mm:ssZ. В этом вебхуке время приходит без долей секунды, в отличие от остальных.")
  @example(utcDateTime.fromISO("2025-05-15T14:30:00Z"))
  created_at: utcDateTime;
  
  @doc("Дата и время отправки вебхука (UTC+0) в формате UNIX")
  @example(1747574400)
  webhook_timestamp: int32;
}

@doc("Объект ссылки в вебхуке разворачивания ссылок")
model WebhookLink {
  @doc("URL ссылки")
  @example("https://example.com/page1")
  url: string;

  @doc("Домен ссылки")
  @example("example.com")
  domain: string;

  @doc("Признак того, что автор сообщения скрыл превью для этой ссылки. Если `true` — бот не должен создавать превью.")
  @example(false)
  skip: boolean;
}

@doc("Структура исходящего вебхука о разворачивании ссылок")
model LinkSharedWebhookPayload {
  @doc("Тип объекта")
  @example("message")
  @extension("x-enum-descriptions", #{
    message: "Для разворачивания ссылок всегда message"
  })
  type: "message";

  @doc("Тип события")
  @example("link_shared")
  @extension("x-enum-descriptions", #{
    link_shared: "Обнаружена ссылка на отслеживаемый домен"
  })
  event: "link_shared";

  @doc("Идентификатор чата, в котором обнаружена ссылка")
  @example(23438)
  chat_id: int32;

  @doc("Идентификатор сообщения, содержащего ссылку")
  @example(268092)
  message_id: int32;

  @doc("Массив обнаруженных ссылок на отслеживаемые домены")
  links: WebhookLink[];

  @doc("Идентификатор отправителя сообщения")
  @example(2345)
  user_id: int32;

  @doc("Тип сущности, к которой относится сообщение со ссылкой")
  @example(MessageEntityType.discussion)
  entity_type: MessageEntityType;

  @doc("Идентификатор сущности: беседы или канала, треда. В личной переписке `null`: бот в ней не участвует, и собеседника ему не раскрывают.")
  @example(23438)
  entity_id: int32 | null;

  @doc("Тред, в котором отправлено сообщение со ссылкой. `null`, если сообщение отправлено не в треде.")
  thread: WebhookMessageThread | null;

  @doc("Через что отправлено сообщение со ссылкой токеном сотрудника, так же, как поле `source` в объекте сообщения. В записях истории событий, сохранённых до появления поля, его нет.")
  @example(null)
  source?: MessageSource | null;

  @doc("Программа, через которую отправлено сообщение со ссылкой, так же, как поле `application` в объекте сообщения. В записях истории событий, сохранённых до появления поля, его нет.")
  @example(null)
  application?: MessageApplication | null;

  @doc("Дата и время создания сообщения (ISO-8601, UTC+0) в формате YYYY-MM-DDThh:mm:ss.sssZ")
  @example(utcDateTime.fromISO("2024-09-18T19:53:14.000Z"))
  created_at: utcDateTime;

  @doc("Дата и время отправки вебхука (UTC+0) в формате UNIX")
  @example(1726685594)
  webhook_timestamp: int32;
}

@doc("Тип события видеозвонка")
@extension("x-enum-descriptions", #{
  started: "Видеозвонок начался",
  finished: "Видеозвонок завершился",
  recording_ready: "Запись видеозвонка готова",
})
enum VideoCallEventType {
  @doc("Видеозвонок начался")
  started: "started",

  @doc("Видеозвонок завершился")
  finished: "finished",

  @doc("Запись видеозвонка готова")
  recording_ready: "recording_ready",
}

@doc("Параметры треда видеозвонка")
model WebhookVideoCallThread {
  @doc("Идентификатор треда")
  @example(12345)
  id: int32;

  @doc("Идентификатор чата треда")
  @example(67890)
  chat_id: int32;

  @doc("Идентификатор сообщения, к которому создан тред. `null` у треда без сообщения-родителя — такие создаёт [Новый самостоятельный тред](POST /threads).")
  @example(268092)
  message_id: int32 | null;

  @doc("Идентификатор чата сообщения, к которому создан тред. `null` у треда без сообщения-родителя.")
  @example(23438)
  message_chat_id: int32 | null;
}

@doc("Участник видеозвонка")
model WebhookVideoCallMember {
  @doc("Идентификатор участника")
  @example(2345)
  user_id: int32;

  @doc("Дата и время первого подключения к звонку (ISO-8601, UTC+0) в формате YYYY-MM-DDThh:mm:ss.sssZ")
  @example(utcDateTime.fromISO("2025-05-15T14:30:00.000Z"))
  joined_at: utcDateTime;

  @doc("Дата и время выхода из звонка (ISO-8601, UTC+0) в формате YYYY-MM-DDThh:mm:ss.sssZ. Если участник оставался в звонке до его завершения, совпадает с временем окончания звонка.")
  @example(utcDateTime.fromISO("2025-05-15T14:45:00.000Z"))
  left_at: utcDateTime;
}

@doc("Структура исходящего вебхука о видеозвонке")
model VideoCallWebhookPayload {
  @doc("Тип объекта")
  @example("video_call")
  @extension("x-enum-descriptions", #{
    video_call: "Для видеозвонков всегда video_call"
  })
  type: "video_call";

  @doc("Тип события")
  @example(VideoCallEventType.started)
  event: VideoCallEventType;

  @doc("Идентификатор видеозвонка")
  @example(9012)
  video_room_id: int32;

  @doc("Идентификатор чата, в котором проходит видеозвонок")
  @example(23438)
  chat_id: int32;

  @doc("Идентификатор пользователя, начавшего видеозвонок")
  @example(2345)
  owner_id: int32;

  @doc("Тред звонка. Для звонка в обычном чате или личной переписке это тред к системному сообщению о звонке: `message_id` — это сообщение, а `message_chat_id` совпадает с `chat_id`. Для звонка в треде это сам тред, и `thread.chat_id` совпадает с `chat_id`. `null` только в событии finished для звонка вне треда, который так и не начался.")
  thread?: WebhookVideoCallThread | null;

  @doc("Дата и время начала звонка (ISO-8601, UTC+0) в формате YYYY-MM-DDThh:mm:ss.sssZ. Присутствует для событий started и finished. `null`, если звонок завершился, так и не начавшись.")
  @example(utcDateTime.fromISO("2025-05-15T14:30:00.000Z"))
  started_at?: utcDateTime | null;

  @doc("Дата и время завершения звонка (ISO-8601, UTC+0) в формате YYYY-MM-DDThh:mm:ss.sssZ. Присутствует для события finished.")
  @example(utcDateTime.fromISO("2025-05-15T14:45:00.000Z"))
  finished_at?: utcDateTime;

  @doc("Длительность в секундах. Для события finished — длительность звонка, для recording_ready — длительность записи. `null`, если звонок завершился, так и не начавшись.")
  @example(900)
  duration?: int32 | null;

  @doc("Список участников звонка. Присутствует для события finished.")
  members?: WebhookVideoCallMember[];

  @doc("Идентификатор записи. Присутствует для события recording_ready.")
  @example(4567)
  recording_id?: int32;

  @doc("Идентификатор файла записи. Присутствует для события recording_ready. `null`, если файл ещё не привязан.")
  @example(89012)
  file_id?: int32 | null;

  @doc("Прямая ссылка на файл записи. Присутствует для события recording_ready.")
  @example("https://api.pachca.com/files/89012")
  url?: string;

  @doc("Размер файла записи в байтах. Присутствует для события recording_ready.")
  @example(10485760)
  size?: int64;

  @doc("Дата и время отправки вебхука (UTC+0) в формате UNIX")
  @example(1747574400)
  webhook_timestamp: int32;
}

@doc("Объединение всех типов payload вебхуков")
@extension("x-union-deserializer", "webhook-payload")
union WebhookPayloadUnion {
  MessageWebhookPayload,
  ReactionWebhookPayload,
  ButtonWebhookPayload,
  ViewSubmitWebhookPayload,
  ChatMemberWebhookPayload,
  CompanyMemberWebhookPayload,
  LinkSharedWebhookPayload,
  VideoCallWebhookPayload,
}

@doc("Событие исходящего вебхука")
model WebhookEvent {
  @doc("Идентификатор события")
  @example("01KAJZ2XDSS2S3DSW9EXJZ0TBV")
  id: string;
  
  @doc("Тип события: значение из `events` бота, например `message_new`. У отправленной формы — `view_submit`, она приходит с подпиской на `button_click`.")
  @example("message_new")
  event_type: string;
  
  @doc("Объект вебхука")
  payload: WebhookPayloadUnion;
  
  @doc("Дата и время создания события (ISO-8601, UTC+0) в формате YYYY-MM-DDThh:mm:ss.sssZ")
  @example(utcDateTime.fromISO("2025-05-15T14:30:00.000Z"))
  created_at: utcDateTime;
}

@doc("Ссылка на поток событий бота")
model WebhookEventsStream {
  @doc("Ссылка на поток событий в формате Server-Sent Events. Открывается без токена, поэтому храните её как секрет.")
  @example("https://api.pachca.com/events?signed_stream=d2ViaG9vay1ldmVudHMvMTczODgxNi8x&jid=eyJhbGciOiJIUzI1NiJ9.eyJ3ZWJob29rX2lkIjoxfQ.c2lnbmF0dXJl")
  url: string;

  @doc("Дата и время, до которых действует ссылка (ISO-8601, UTC+0): от одного до двух часов после запроса. В этот момент сервер присылает `disconnect` и закрывает подключение по ней.")
  @example(utcDateTime.fromISO("2026-10-27T13:00:00.000Z"))
  expires_at: utcDateTime;
}

@doc("Запрос на экспорт сообщений")
model ExportRequest {
  @doc("Дата начала для экспорта в формате YYYY-MM-DD. Если прислать дату со временем, время молча отбрасывается — экспорт всегда идёт по календарным дням.")
  @example(plainDate.fromISO("2025-03-20"))
  start_at: plainDate;
  
  @doc("Дата окончания для экспорта в формате YYYY-MM-DD, включительно. Если прислать дату со временем, время молча отбрасывается.")
  @example(plainDate.fromISO("2025-03-20"))
  end_at: plainDate;
  
  @doc("Адрес, на который придёт вебхук с номером готовой выгрузки, когда архив будет собран. Номер приходит в поле `export_id`, а всё тело вебхука описано в разделе [Экспорт](/guides/export).")
  @example("https://example.com/webhooks/export")
  webhook_url?: string;
  
  @doc("Массив идентификаторов чатов. Указывается, если нужно получить сообщения только некоторых чатов. Тред выгружается вместе с чатом родительского сообщения, поэтому идентификатор треда в списке ничего не добавляет, а самостоятельный тред не выгружается. Что попадает в архив, сказано в разделе [Экспорт](/guides/export#chto-popadaet-v-arhiv).")
  @example(#[1381521])
  @maxItems(50)
  chat_ids?: int32[];
  
  @doc("Пропуск формирования файла со списком чатов (chats.json)")
  @example(false)
  skip_chats_file?: boolean = false;
}

@doc("Заказанный экспорт сообщений")
model ChatExport {
  @doc("Идентификатор экспорта")
  @example(22322)
  id: int32;
}

@doc("Вебхук о готовой выгрузке: приходит на адрес из `webhook_url`, когда архив собран")
model ExportWebhookPayload {
  @doc("Тип объекта")
  @example("export")
  @extension("x-enum-descriptions", #{
    export: "Для выгрузки всегда export"
  })
  type: "export";

  @doc("Тип события")
  @example("ready")
  @extension("x-enum-descriptions", #{
    ready: "Архив собран"
  })
  event: "ready";

  @doc("Идентификатор экспорта: по нему архив отдаёт метод [Скачать архив экспорта](GET /chats/exports/{id})")
  @example(22322)
  export_id: int32;

  @doc("Дата и время заказа выгрузки (ISO-8601)")
  @example(utcDateTime.fromISO("2025-03-20T12:33:58Z"))
  created_at: utcDateTime;
}

@route("/oauth")
@tag("OAuth")
interface OAuthFlowOperations {
  // The code exchange takes no Bearer token: the client authenticates in the body.
  @useAuth(NoAuth)
  @extension("x-requirements", #{
    auth: false,
  })
  @extension("x-oauth-flow", true)
  @extension("x-oauth-authorize-url", "https://app.pachca.com/apps/authorize")
  @doc("""
Обмен кода на токен

Второй шаг авторизации от имени сотрудника: код из адреса возврата меняется на токен этого сотрудника. Код действует 10 минут и обменивается один раз. Как получить код и проверить, чей токен пришёл, — в разделе [Получение токена](/guides/oauth/flow).

Тело передаётся в формате `application/x-www-form-urlencoded`, как требует OAuth 2.0. Серверное приложение подтверждает себя секретом клиента: полями `client_id` и `client_secret` или заголовком `Authorization: Basic`. Приложение без секрета передаёт `client_id` и `code_verifier` — проверочный код PKCE, из которого получен `code_challenge` ссылки авторизации.

Токен бессрочный: `expires_in` в ответе нет, и работает токен, пока сотрудник не отзовёт доступ. Если сотрудник уже авторизовал бота раньше, приходит его прежний токен. Чей это токен, показывает [Информация о токене](GET /oauth/token/info).

Ошибки приходят в формате OAuth: `invalid_grant` — код истёк, уже использован, выдан для другого `redirect_uri` или не подходит `code_verifier`, а `invalid_client` — неверный `client_id` или `client_secret`. У обмена свой [лимит](/api/limits): при его превышении метод отвечает `429` с кодом `rate_limit` в обычном формате ошибок API.
""")
  @route("/token")
  @post
  @opExample(#{
    parameters: #{
      contentType: "application/x-www-form-urlencoded",
      request: #{
        grant_type: "authorization_code",
        code: "ZmFrZV9hdXRoX2NvZGU",
        redirect_uri: "https://bot.example.com/oauth/callback",
        client_id: "aB3dE5fG7hJ9kL1mN3pQ5rS7tU9vW1xY",
        client_secret: "dGhpc19pc19ub3RfYV9yZWFsX3NlY3JldA",
        code_verifier: "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk",
      },
    },
    returnType: #{
      _: 200,
      body: #{
        access_token: "pato_bm90X2FfcmVhbF90b2tlbg",
        token_type: "Bearer",
        refresh_token: "cmVmcmVzaF9ub3RfcmVhbA",
        scope: "chats:read messages:read tasks:read tasks:create",
        created_at: 1790242260,
      },
    },
  })
  exchangeToken(
    @header("Content-Type") contentType: "application/x-www-form-urlencoded",
    @body request: OAuthTokenRequest
  ): {
    @statusCode _: 200;
    @body body: OAuthToken;
  } | {
    @statusCode _: 400;
    @body body: OAuthError;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 429;
    @header("Retry-After") retryAfter: int32;
    @body body: ApiError;
  };

  // A client with a secret authenticates in the body or with Basic; a public client
  // sends the revoked token itself as Bearer.
  @useAuth(BearerAuth | NoAuth)
  @extension("x-oauth-flow", true)
  @doc("""
Отзыв токена

Отзывает токен сотрудника, выданный боту, по стандарту OAuth 2.0 ([RFC 7009](https://datatracker.ietf.org/doc/html/rfc7009)). Так бот отключает доступ сам, например когда сотрудник выключает интеграцию в вашем сервисе. В `token` можно передать и токен сотрудника, и его токен обновления: перестают работать оба.

Тело передаётся в формате `application/x-www-form-urlencoded`. Серверное приложение подтверждает себя секретом клиента: полями `client_id` и `client_secret` или заголовком `Authorization: Basic`. Приложение без секрета отзывает только сам токен: передаёт его и в теле, и в заголовке `Authorization: Bearer`.

Ответ `200` с пустым объектом приходит и тогда, когда токен уже отозван или не найден. Токен другого бота метод не отзывает и отвечает `403` с кодом `unauthorized_client`. Отзыв записывается в [журнал аудита событий](/guides/audit-events) с типом `oauth_token_revoked`. Как сотрудник отзывает доступ сам — в разделе [Согласие и отзыв](/guides/oauth/consent).
""")
  @route("/revoke")
  @post
  @opExample(#{
    parameters: #{
      contentType: "application/x-www-form-urlencoded",
      request: #{
        token: "pato_bm90X2FfcmVhbF90b2tlbg",
        client_id: "aB3dE5fG7hJ9kL1mN3pQ5rS7tU9vW1xY",
        client_secret: "dGhpc19pc19ub3RfYV9yZWFsX3NlY3JldA",
      },
    },
    returnType: #{
      _: 200,
    },
  })
  revokeToken(
    @header("Content-Type") contentType: "application/x-www-form-urlencoded",
    @body request: OAuthRevokeRequest
  ): {
    @statusCode _: 200;
  } | {
    @statusCode _: 403;
    @body body: OAuthError;
  };
}

@route("/oauth/token/info")
@tag("OAuth")
interface OAuthOperations {
  @extension("x-requirements", #{
    scope: null,
  })
  @doc("""
Информация о токене

Сведения о токене, которым сделан сам запрос: его скоупы, владелец, даты создания и последнего использования. Сам токен приходит замаскированным — видны только первые 8 и последние 4 символа.

Метод не требует скоупа и отвечает на любой действующий токен, личный или бота. Поэтому им удобно проверять токен перед работой: живой отвечает `200`, отозванный или просроченный — `401`, а список скоупов сразу показывает, какие методы этому токену доступны.

Чей это токен, видно по `user_id`. Полную карточку владельца отдаёт [Свой профиль](GET /profile).
""")
  @get
  getTokenInfo(): {
    @statusCode _: 200;
    @body body: DataResponse<AccessTokenInfo>;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ApiError;
  };
}

@route("/chats/exports")
@tag("Chats")
interface ExportOperations {
  @extension("x-requirements", #{
    scope: "chat_exports:write",
    plan: "corporation",
  })
  @doc("""
Экспорт сообщений

Заказ выгрузки сообщений пространства за период. Архив готовится в фоне.

Личные переписки выгружаются с текстом и тредами, когда поле `export_personal_chats` метода [Информация о пространстве](GET /company) равно `true`. Иначе в `content` их сообщений приходит `-`, а их треды не выгружаются.

Период выгрузки — не больше 45 дней, с `chat_ids` — до 366 дней, а `end_at` не может быть раньше `start_at`. Другой период отвечает `422` с кодом `invalid_date_range`. Больше 50 `chat_ids` отвечают `422` с кодом `too_long`, а дата не в формате YYYY-MM-DD — `422` с кодом `invalid` по ключу этого поля.

С заголовком `Prefer: return=representation` ответ приходит со статусом `202` и идентификатором экспорта в `data.id`. Без заголовка ответ пустой, со статусом `204`. По идентификатору архив отдаёт метод [Скачать архив экспорта](GET /chats/exports/{id}), когда сборка закончится.

Когда архив готов, на адрес из `webhook_url` приходит вебхук с идентификатором в поле `export_id`. Заказавший получает письмо и уведомление в Пачке со ссылкой вида `/full_exports/{id}` — число в ней и есть идентификатор.

Следующую выгрузку пространство может заказать, когда архив предыдущей собран, и не раньше чем через 90 секунд после прошлого запроса. Иначе метод отвечает `422` с кодом `rate_limit`. Отказ из-за несобранного архива тоже запускает паузу, а отказ из-за периода, списка чатов или формата даты не запускает. Выгрузка, которая не собралась за три часа, следующую больше не задерживает.

Адрес в `webhook_url` должен быть доступен из интернета по `http` или `https`, иначе метод отвечает `422` с кодом `invalid_webhook_url` и экспорт не запускается. Адрес с ошибкой в записи, без хоста, с другой схемой или с IP-адресом из приватного диапазона отклоняется до паузы, и исправленный запрос можно отправить сразу. Имя хоста, которое не резолвится или ведёт на приватный адрес (например, `localhost`), проверяется уже после того, как запрос запустил паузу, поэтому исправленный запрос получится отправить только после неё.
""")
  @post
  @opExample(#{
    parameters: #{
      prefer: "return=representation",
      request: #{
        start_at: plainDate.fromISO("2025-03-01"),
        end_at: plainDate.fromISO("2025-03-20"),
        chat_ids: #[1381521],
      },
    },
    returnType: #{
      _: 202,
      preferenceApplied: "return=representation",
      body: #{
        data: #{
          id: 22322,
        },
      },
    },
  })
  requestExport(
    @doc("Просьба вернуть идентификатор экспорта в ответе. Без заголовка ответ приходит пустым, со статусом `204`.")
    @header("Prefer") prefer?: "return=representation",
    @body request: ExportRequest
  ): {
    @statusCode _: 202;
    @doc("Применённое предпочтение")
    @header("Preference-Applied") preferenceApplied: "return=representation";
    @body body: DataResponse<ChatExport>;
  } | {
    @statusCode _: 204;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 400;
    @body body: ApiError;
  } | {
    @statusCode _: 422;
    @body body: ApiError;
  };
  
  @extension("x-requirements", #{
    scope: "chat_exports:read",
    plan: "corporation",
  })
  @doc("""
Скачать архив экспорта

В ответ на запрос сервер вернёт `302 Found` с заголовком `Location`, содержащим временную ссылку на скачивание файла. Большинство HTTP-клиентов автоматически следуют редиректу и скачивают файл.

Ссылка действует 5 минут, используйте её сразу. Скачать архив может только тот, кто заказал выгрузку: другому сотруднику с тем же правом метод откажет.

Сам архив хранится 7 дней. После этого метод по-прежнему отвечает `302`, но хранилище по ссылке возвращает ошибку, и выгрузку нужно заказать заново.

Пока архив собирается, метод отвечает `404` с кодом `export_file_not_found`.
""")
  @route("/{id}")
  @get

  downloadExport(
    @doc("Идентификатор экспорта: `export_id` из вебхука о готовом архиве или число из ссылки вида `/full_exports/{id}` в уведомлении в Пачке")
    @extension("example", 22322)
    @path id: int32
  ): {
    @statusCode _: 302;
    @doc("Временная ссылка на архив в хранилище, действует 5 минут")
    @header Location: url;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  };
}

@route("/company/chats")
@tag("Chats")
interface CompanyChatOperations {
  @extension("x-requirements", #{
    scope: "company_chats:read",
    plan: "corporation",
  })
  @doc("""
Список чатов пространства

Беседы и каналы всего пространства, включая закрытые, где вы не состоите участником. Личные переписки и треды не возвращаются.

По умолчанию отдаются и активные, и архивные чаты. Параметр `activity` оставляет в выдаче только одно из состояний.

Метод доступен владельцу пространства. Каждый запрос записывается в [журнал аудита событий](/guides/audit-events) с типом `company_chats_accessed`.
""")
  @extension("x-paginated", true)
  @get
  listCompanyChats(
    @doc("Состояние чатов. Если параметр не указан, возвращаются и активные, и архивные чаты.")
    @extension("example", "active")
    @query activity?: ChatActivity,
    @doc("Количество возвращаемых сущностей за один запрос. Целое число вне допустимых значений заменяется ближайшей границей.")
    @query
    @extension("example", 1)
    @minValue(1)
    @maxValue(50)
    limit?: int32 = 50,
    @doc("Курсор для пагинации (из `meta.paginate.next_page`)")
    @extension("example", "eyJpZCI6MTAsImRpciI6ImFzYyJ9")
    @query cursor?: string
  ): {
    @statusCode _: 200;
    @body body: PaginatedDataResponse<Chat[]>;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 400;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };
}

// ============================================================================
// Profile Operations
// ============================================================================

@route("/profile")
@tag("Profile")
interface ProfileOperations {
  @extension("x-requirements", #{
    scope: "profile:read",
  })
  @doc("""
Свой профиль

Карточка владельца токена. У бот-токена это карточка самого бота.

Часовой пояс нужен, чтобы правильно понимать сроки, названные словами: «до 15:00» и «к пятнице» считаются в поясе сотрудника, а не в UTC. Пустое значение означает часовой пояс пространства.

Чужую карточку отдаёт [Информация о сотруднике](GET /users/{id}).

Свою карточку меняет [Редактирование своего профиля](PUT /profile). Свой аватар ставит [Загрузка своего аватара](PUT /profile/avatar), а убирает [Удаление своего аватара](DELETE /profile/avatar).
""")
  @get
  getProfile(): {
    @statusCode _: 200;
    @body body: DataResponse<User>;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  };

  @extension("x-requirements", #{
    scope: "profile:write",
  })
  @doc("""
Редактирование своего профиля

Меняет карточку владельца токена: перезаписываются только переданные поля. Метод доступен любому сотруднику и мульти-гостю, право `users:update` для него не нужно. Идентификаторы дополнительных полей отдаёт [Список дополнительных полей](GET /custom_properties).

Запрос применяется целиком: если какое-то поле не прошло проверку, не меняется ничего, а ответ `422` перечисляет все ошибки. Почту, роль, теги и приостановку меняет администратор методом [Редактирование сотрудника](PUT /users/{id}): здесь на них ответ `422` с кодом `not_applicable`, как и на любое другое незнакомое поле.

У сотрудника, который входит через SSO, часть полей заполняется из SSO. Их правка отвечает `422` с кодом `blocked_by_sso`. Тот же код приходит на `time_zone`, когда автоопределение пояса закреплено настройками SSO, и на дополнительное поле, по которому SSO находит профиль сотрудника.

Бот-токен этот метод не вызывает: имя и ник бота меняет [Редактирование бота](PUT /bots/{id}).

В ответе карточка, как у метода [Свой профиль](GET /profile).
""")
  @put
  updateProfile(@body request: ProfileUpdateRequest): {
    @statusCode _: 200;
    @body body: DataResponse<User>;
  } | {
    @statusCode _: 400;
    @body body: ApiError;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 422;
    @body body: ApiError;
  };
  
  @extension("x-requirements", #{
    scope: "profile_status:read",
  })
  @doc("""
Свой статус

Статус владельца токена: эмодзи, подпись, срок и режим «Нет на месте».

Если статус не установлен, метод возвращает `200` и `null` в теле ответа — без объекта-обёртки. Статус с истёкшим `expires_at` какое-то время ещё возвращается, пока не будет очищен, поэтому проверяйте `expires_at` на стороне клиента.
""")
  @route("/status")
  @get
  getStatus(): {
    @statusCode _: 200;
    @body body: DataResponse<UserStatus> | null;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };
  
  @extension("x-requirements", #{
    scope: "profile_status:write",
  })
  @doc("""
Новый свой статус

Ставит статус владельцу токена: эмодзи, подпись и, если нужно, срок. Метод доступен и боту — статус появится в карточке самого бота.

Режим «Нет на месте» включается этим же методом, флагом `is_away`. В `away_message` кладут текст, который увидят в профиле и при попытке написать или упомянуть. Когда срок из `expires_at` истекает, статус снимается целиком, вместе с режимом и этим текстом.

Перезаписываются только переданные поля. Чтобы продлить текущий статус, достаточно прислать один `expires_at`.

Срок, названный словами («до трёх», «до конца дня»), — это `expires_at`, а не часть подписи. Считается он в часовом поясе сотрудника, а пояс приходит в методе [Свой профиль](GET /profile).

Эмодзи и подпись обязательны, только когда статуса ещё нет. Эмодзи должен быть ровно один, без текста вокруг, а подпись — не длиннее 50 символов.

«Нет на месте» можно поставить и без эмодзи с подписью: передайте `is_away: true` без них. Если они уже стоят, а нужен только режим, передайте оба поля пустыми строками вместе с `is_away: true`. В ответе `emoji` и `title` тогда тоже пустые строки. Выключить такой режим через `is_away: false` нельзя, метод ответит `400` с кодом `blank`: снимите статус удалением.
""")
  @route("/status")
  @put
  updateStatus(@body request: StatusUpdateRequest): {
    @statusCode _: 200;
    @body body: DataResponse<UserStatus>;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 400;
    @body body: ApiError;
  } | {
    @statusCode _: 422;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };
  
  @extension("x-requirements", #{
    scope: "profile_status:write",
  })
  @doc("""
Удаление своего статуса

Снимает статус с владельца токена вместе с режимом «Нет на месте» и его текстом. Если статуса не было, ответ всё равно `204`, поэтому повторный вызов безопасен.
""")
  @route("/status")
  @delete
  
  deleteStatus(): {
    @statusCode _: 204;

  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };
}

// ============================================================================
// Profile Avatar Operations
// ============================================================================

@route("/profile")
@tag("Profile")
interface ProfileAvatarOperations {
  @extension("x-requirements", #{
    scope: "profile_avatar:write",
  })
  @doc("""
Загрузка своего аватара

Ставит или заменяет аватар владельца токена. Файл передаётся в формате `multipart/form-data`, в ответе приходит только ссылка на новое изображение.

Принимаются `jpg`, `jpeg`, `png` и `gif`, причём любой `gif` — не больше 2 МБ. Картинка уменьшается до 1024 на 1024 пикселя, а `png` сохраняется как `jpg` на белом фоне. Прозрачным остаётся только небольшой `png`: до 100 КБ и не больше 256 пикселей по каждой стороне либо легче 10 КБ. Файл, который не открывается как изображение, сторона больше 16 384 пикселей, больше 64 млн пикселей всего и `gif` длиннее 200 кадров отвечают `400`.

Аватар другого сотрудника ставит [Загрузка аватара сотрудника](PUT /users/{user_id}/avatar), и это доступно только владельцу пространства и администратору.
""")
  @route("/avatar")
  @put
  updateProfileAvatar(
    @multipartBody body: {
      @doc("Файл изображения для аватара")
      image: HttpPart<bytes>;
    }
  ): {
    @statusCode _: 200;
    @body body: DataResponse<AvatarData>;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 400;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  } | {
    @statusCode _: 422;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "profile_avatar:write",
  })
  @doc("""
Удаление своего аватара

Убирает аватар владельца токена, дальше в интерфейсе показываются инициалы. Если аватара не было, ответ всё равно `204`.
""")
  @route("/avatar")
  @delete
  deleteProfileAvatar(): {
    @statusCode _: 204;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 400;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };
}

// ============================================================================
// Company Operations
// ============================================================================

@route("/company")
@tag("Company")
interface CompanyOperations {
  @extension("x-requirements", #{
    scope: "company:read",
  })
  @doc("""
Информация о пространстве

Название пространства, его владелец, тариф и основные настройки: показ личных данных, сквозные треды, кто может создавать персональные токены и интеграции. Метод работает, даже когда пространство заблокировано и другие методы отвечают `402`.

Название, показ личных данных и сквозные треды меняет [Редактирование пространства](PUT /company).
""")
  @get
  getCompany(): {
    @statusCode _: 200;
    @body body: DataResponse<Company>;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  };

  @extension("x-requirements", #{
    scope: "company:write",
  })
  @doc("""
Редактирование пространства

Меняет название пространства, показ личных данных и сквозные треды. Поля передаются без обёртки, перезаписываются только переданные. В ответе приходит пространство целиком, как в методе [Информация о пространстве](GET /company).

Метод доступен владельцу и администраторам пространства. Слишком длинное название отклоняется с `422` и кодом `too_long`, а название, похожее на спам, с `422` и кодом `invalid`. Ключ ошибки в обоих случаях `company.name`.

Аватар пространства и остальные настройки из веб-интерфейса, включая то, кто может создавать персональные токены и интеграции, меняются только там. Выгрузку личных переписок включает поддержка Пачки по запросу владельца.
""")
  @put
  updateCompany(@body request: CompanyUpdateRequest): {
    @statusCode _: 200;
    @body body: DataResponse<Company>;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 400;
    @body body: ApiError;
  } | {
    @statusCode _: 422;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "invite_links:write",
  })
  @doc("""
Ссылка-приглашение

Ссылка, по которой сотрудник сам входит в пространство. Это та же ссылка, что администратор получает в интерфейсе: у каждого администратора она своя, и метод отдаёт ссылку владельца токена.

Ссылка действует 14 дней, срок приходит в `expires_at`. Если действующей ссылки нет или ей осталось меньше часа, метод выпускает новую, а прежняя перестаёт работать. Перевыпустить ссылку раньше срока можно методом [Перевыпуск ссылки-приглашения](POST /company/invite_link).

Вошедший по ссылке становится сотрудником с ролью `user` и без тегов, а в его `inviter_id` записан владелец ссылки. Теги ему назначает [Редактирование сотрудника](PUT /users/{id}), и с ними он попадает в беседы и каналы этих тегов.

Метод доступен владельцу и администраторам пространства. Пока название пространства похоже на спам, ссылка не выдаётся и метод отвечает `403`. Чтение ссылки входит в общий [лимит](/api/limits) со списками чатов и ботов пространства.
""")
  @route("/invite_link")
  @get
  getInviteLink(): {
    @statusCode _: 200;
    @body body: DataResponse<InviteLink>;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "invite_links:write",
  })
  @doc("""
Перевыпуск ссылки-приглашения

Выпускает новую ссылку-приглашение владельца токена. Прежняя ссылка этого администратора сразу перестаёт работать, в том числе уже разосланная из интерфейса. Ссылки других администраторов остаются.

Метод нужен, когда ссылка попала к посторонним или её меняют по плану. Текущую ссылку без перевыпуска отдаёт [Ссылка-приглашение](GET /company/invite_link).

Метод доступен владельцу и администраторам пространства. Пока название пространства похоже на спам, метод отвечает `403`.
""")
  @route("/invite_link")
  @post
  reissueInviteLink(): {
    @statusCode _: 200;
    @body body: DataResponse<InviteLink>;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };
}

// ============================================================================
// User Operations
// ============================================================================

@route("/users")
@tag("Users")
interface UserOperations {
  @extension("x-requirements", #{
    scope: "users:create",
  })
  @doc("""
Новый сотрудник

Заводит сотрудника в пространстве и отправляет ему приглашение на почту. Доступно владельцу пространства и администратору, боту метод недоступен.

Если сотрудник с этим адресом уже есть в пространстве, метод отвечает `409`. Занятый ник ошибкой не считается: к нему молча дописываются случайные символы, и в ответе приходит уже изменённый.

Бесплатное пространство, в том числе на пробном периоде, может отправить за сутки ограниченное число писем: приглашения и письма о смене почты считаются вместе, а предел указан на странице [Лимиты](/api/limits). Сверх него метод отвечает `422` с кодом `daily_invites_limit` и сотрудника не заводит, а остаток и время сброса приходят в `payload`. С `skip_email_notify: true` письмо не отправляется и в лимит не идёт.

Вы можете заполнять дополнительные поля сотрудника, которые созданы в вашей компании. Получить актуальный список идентификаторов дополнительных полей сотрудника вы можете в методе [Список дополнительных полей](GET /custom_properties).

Поле `list_tags` сразу заводит сотрудника в теги, а вместе с тегами — и в чаты, к которым эти теги привязаны. Имя, которого в пространстве ещё нет, создаёт новый тег. У гостя теги не назначаются вовсе: ответ приходит успешный, а `list_tags` в нём пустой.

Через параметр `chat_ids` сотрудника можно сразу добавить в указанные чаты. Чтобы создать гостя, передайте `role: "guest"` — для этой роли `chat_ids` обязателен и должен содержать ровно один активный чат, в который у токена есть право добавлять участников. При нарушении правил гостевого доступа возвращается `400` с ошибкой по полю `chat_ids`. При любой роли тот же `400` приходит, если в `chat_ids` есть чат, куда у токена нет права добавлять участников, в том числе архивный: сотрудник тогда не заводится. Несуществующие идентификаторы пропускаются.

Аватар сотруднику ставят после создания методом [Загрузка аватара сотрудника](PUT /users/{user_id}/avatar).
""")
  @post
  createUser(@body request: UserCreateRequest): {
    @statusCode _: 201;
    @body body: DataResponse<User>;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 422;
    @body body: ApiError;
  } | {
    @statusCode _: 400;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  } | {
    @statusCode _: 409;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "users:read",
  })
  @doc("""
Список сотрудников

Все сотрудники пространства, кроме удалённых. Приостановленные приходят вместе с остальными и отличаются полем `suspended`.

Боты в пространстве — тоже сотрудники и приходят в общем списке с `bot: true`. Но из выдачи по `query` они исключены: чтобы найти бота по имени, перебирайте страницы без поискового запроса.

Мульти-гостю метод отдаёт не всё пространство, а тех, кого он видит в интерфейсе: его самого, участников общих с ним чатов вместе с ботами и публичных ботов. Треды и архивные чаты общими не считаются.

Почта и телефон приходят `null`, если в пространстве выключен показ личных данных, а вызывающий не администратор. Мульти-гостю они всегда приходят `null`.

Поиск по `query` может не уложиться по времени: тогда метод отвечает `504` с кодом `timeout`, и запрос стоит сузить.

Карточку одного сотрудника отдаёт [Информация о сотруднике](GET /users/{id}), свою — [Свой профиль](GET /profile).
""")
  @extension("x-paginated", true)
  @get
  listUsers(
    @doc("Поисковая фраза для фильтрации результатов. Поиск работает по полям: `first_name` (имя), `last_name` (фамилия), `nickname` (никнейм), `title` (должность) и `department` (департамент). Если вызывающему видны личные данные (правило то же, что у поля `email`), поиск идёт ещё по `phone_number` (телефон), значениям дополнительных полей и по полному адресу `email`.")
    @extension("example", "Олег")
    @query query?: string,
    @doc("Количество возвращаемых сущностей за один запрос. Целое число вне допустимых значений заменяется ближайшей границей.")
    @query
    @extension("example", 1)
    @minValue(1)
    @maxValue(50)
    limit?: int32 = 50,
    @doc("Курсор для пагинации (из `meta.paginate.next_page` или `meta.paginate.prev_page`)")
    @extension("example", "eyJpZCI6MTAsImRpciI6ImFzYyJ9")
    @query cursor?: string
  ): {
    @statusCode _: 200;
    @body body: PaginatedDataResponse<User[]>;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 400;
    @body body: ApiError;
  } | {
    @statusCode _: 422;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  } | {
    @statusCode _: 504;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "users:read",
  })
  @doc("""
Информация о сотруднике

Карточка сотрудника.

Приостановленный сотрудник отдаётся с `suspended: true`, удалённый — `404`, как несуществующий. Бот тоже приходит сюда как сотрудник, с `bot: true`.

Мульти-гостю метод отдаёт только тех, кто приходит ему в [Список сотрудников](GET /users), а на остальных отвечает `404`.

Почта и телефон приходят `null`, если в пространстве выключен показ личных данных, а вызывающий не администратор. Мульти-гостю они всегда приходят `null`. Свою карточку сотрудник видит целиком — она же отдаётся методом [Свой профиль](GET /profile) и без скоупа `users:read`.
""")
  @route("/{id}")
  @get
  getUser(
    @doc("Идентификатор пользователя. В ссылке веб-приложения это число из параметра `user_id`. Параметры `profile_id` и `user-id` называют сотрудника, которому ссылку отправили.")
    @extension("example", 12)
    @path id: int32
  ): {
    @statusCode _: 200;
    @body body: DataResponse<User>;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "users:update",
  })
  @doc("""
Редактирование сотрудника

Меняет карточку сотрудника: перезаписываются только переданные поля. Идентификаторы дополнительных полей отдаёт [Список дополнительных полей](GET /custom_properties).

Запрос применяется целиком: если какое-то поле не прошло проверку, например новый `email` уже занят, не меняется ничего. Смена почты отправляет письма на прежний и новый адрес. В бесплатном пространстве они идут в тот же суточный лимит, что и приглашения из метода [Новый сотрудник](POST /users), и сверх него ответ `422` с кодом `daily_invites_limit`.

Поле `list_tags` заменяет набор тегов целиком, поэтому присылайте вместе с новым тегом и те, что сохраняются. Снятый тег выводит сотрудника из чатов, куда его привёл этот тег, а имя, которого в пространстве ещё нет, создаёт новый тег вместе с назначением.

`suspended: true` приостанавливает сотрудника: он теряет доступ, но остаётся в чатах, тегах и напоминаниях, а `suspended: false` возвращает его обратно. Все токены сотрудника при приостановке отзываются насовсем. Насовсем убирает сотрудника [Удаление сотрудника](DELETE /users/{id}).

Владельца пространства редактирует только он сам, а его роль меняется лишь на администратора, иначе ответ `403`.

Незнакомое значение роли метод молча пропускает: ответ приходит успешный, а роль остаётся прежней.

У бота метод меняет только имя (`first_name`), ник, теги и `suspended`, остальные поля в запросе пропускает. Какой ник и какие теги можно дать боту, сказано у полей `nickname` и `list_tags`. Если настройки бота поменялись во время запроса, ответ `422` приходит с кодом `bot_changed_concurrently`: повторите запрос.

Аватар сотрудника ставят и убирают отдельные методы [Загрузка аватара сотрудника](PUT /users/{user_id}/avatar) и [Удаление аватара сотрудника](DELETE /users/{user_id}/avatar). Свою карточку без права `users:update` меняет [Редактирование своего профиля](PUT /profile).
""")
  @put
  updateUser(
    @doc("Идентификатор пользователя")
    @extension("example", 12)
    @path id: int32,
    @body request: UserUpdateRequest
  ): {
    @statusCode _: 200;
    @body body: DataResponse<User>;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 400;
    @body body: ApiError;
  } | {
    @statusCode _: 422;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  } | {
    @statusCode _: 409;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "users:delete",
  })
  @doc("""
Удаление сотрудника

Убирает сотрудника из пространства. Отменить это нельзя: вернуть его можно только новым приглашением, и это будет уже другой сотрудник.

Что происходит: он выходит из всех бесед и каналов, кроме личных переписок, с него снимаются все теги, напоминания, где он был единственным ответственным, удаляются, а из остальных он убирается. Все его токены отзываются. Написанные им сообщения и файлы остаются на месте.

Владельца пространства удалить нельзя — метод ответит `403`. Повторный вызов отвечает `404`: удалённого сотрудника метод уже не находит.

Если сотрудник уходит в отпуск или увольнение ещё не финальное, пользуйтесь методом [Редактирование сотрудника](PUT /users/{id}) с `suspended: true`. Приостановка обратима и сохраняет чаты, теги и напоминания, но не токены.
""")
  @delete

  deleteUser(
    @doc("Идентификатор пользователя")
    @extension("example", 12)
    @path id: int32
  ): {
    @statusCode _: 204;

  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };
}

// ============================================================================
// User Status Operations
// ============================================================================

@route("/users")
@tag("Users")
interface UserStatusOperations {
  @extension("x-requirements", #{
    scope: "user_status:read",
  })
  @doc("""
Статус сотрудника

Статус другого сотрудника: эмодзи, подпись, срок и режим «Нет на месте».

Мульти-гостю метод отдаёт статусы только тех, кто приходит ему в [Список сотрудников](GET /users), а на остальных отвечает `404`.

Если статус не установлен, метод возвращает `200` и `null` в теле ответа — без объекта-обёртки. Статус с истёкшим `expires_at` какое-то время ещё возвращается, пока не будет очищен, поэтому проверяйте `expires_at` на стороне клиента.
""")
  @route("/{user_id}/status")
  @get
  getUserStatus(
    @doc("Идентификатор пользователя")
    @extension("example", 12)
    @path user_id: int32
  ): {
    @statusCode _: 200;
    @body body: DataResponse<UserStatus> | null;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "user_status:write",
  })
  @doc("""
Новый статус сотрудника

Ставит статус другому сотруднику — например, «в отпуске» на время отсутствия. Доступно владельцу пространства и администратору, боту метод недоступен даже с выданным скоупом.

Этим же методом сотруднику включают режим «Нет на месте» флагом `is_away` и задают текст `away_message`, который увидят при попытке к нему обратиться.

Статус видят все, кто видит сотрудника в пространстве. Перезаписываются только переданные поля, поэтому продлить чужой статус можно одним `expires_at`.

Срок, названный словами, — это `expires_at`, а не часть подписи, и считается он в часовом поясе того сотрудника, которому ставят статус.

Эмодзи и подпись обязательны, только когда статуса ещё нет. Эмодзи должен быть ровно один, без текста вокруг, а подпись — не длиннее 50 символов.

«Нет на месте» можно поставить и без эмодзи с подписью: передайте `is_away: true` без них. Если они уже стоят, а нужен только режим, передайте оба поля пустыми строками вместе с `is_away: true`. В ответе `emoji` и `title` тогда тоже пустые строки. Выключить такой режим через `is_away: false` нельзя, метод ответит `400` с кодом `blank`: снимите статус удалением.

Свой статус ставят методом [Новый свой статус](PUT /profile/status) — он доступен всем ролям и ботам.
""")
  @route("/{user_id}/status")
  @put
  updateUserStatus(
    @doc("Идентификатор пользователя")
    @extension("example", 12)
    @path user_id: int32,
    @body request: StatusUpdateRequest
  ): {
    @statusCode _: 200;
    @body body: DataResponse<UserStatus>;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 400;
    @body body: ApiError;
  } | {
    @statusCode _: 422;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "user_status:write",
  })
  @doc("""
Удаление статуса сотрудника

Снимает статус с другого сотрудника вместе с режимом «Нет на месте» и его текстом. Доступно владельцу пространства и администратору, боту метод недоступен.

Если статуса не было, ответ всё равно `204`. Свой статус снимает [Удаление своего статуса](DELETE /profile/status).
""")
  @route("/{user_id}/status")
  @delete

  deleteUserStatus(
    @doc("Идентификатор пользователя")
    @extension("example", 12)
    @path user_id: int32
  ): {
    @statusCode _: 204;

  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };
}

// ============================================================================
// User Avatar Operations
// ============================================================================

@route("/users")
@tag("Users")
interface UserAvatarOperations {
  @extension("x-requirements", #{
    scope: "user_avatar:write",
  })
  @doc("""
Загрузка аватара сотрудника

Ставит или заменяет аватар другому сотруднику. Доступно владельцу пространства и администратору, боту метод недоступен. Аватар владельца пространства меняет только он сам.

Файл передаётся в формате `multipart/form-data`, в ответе приходит только ссылка на новое изображение. Принимаются `jpg`, `jpeg`, `png` и `gif`, любой `gif` — не больше 2 МБ, картинка уменьшается до 1024 на 1024 пикселя, а `png` сохраняется как `jpg` на белом фоне. Прозрачным остаётся только небольшой `png`: до 100 КБ и не больше 256 пикселей по каждой стороне либо легче 10 КБ. Файл, который не открывается как изображение, сторона больше 16 384 пикселей, больше 64 млн пикселей всего и `gif` длиннее 200 кадров отвечают `400`.

Свой аватар ставят методом [Загрузка своего аватара](PUT /profile/avatar) — он доступен всем ролям и ботам.
""")
  @route("/{user_id}/avatar")
  @put
  updateUserAvatar(
    @doc("Идентификатор пользователя")
    @extension("example", 12)
    @path user_id: int32,
    @multipartBody body: {
      @doc("Файл изображения для аватара")
      image: HttpPart<bytes>;
    }
  ): {
    @statusCode _: 200;
    @body body: DataResponse<AvatarData>;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 400;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  } | {
    @statusCode _: 422;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "user_avatar:write",
  })
  @doc("""
Удаление аватара сотрудника

Убирает аватар другому сотруднику, дальше в интерфейсе показываются инициалы. Доступно владельцу пространства и администратору, боту метод недоступен, а аватар владельца пространства убирает только он сам.

Если аватара не было, ответ всё равно `204`.
""")
  @route("/{user_id}/avatar")
  @delete
  deleteUserAvatar(
    @doc("Идентификатор пользователя")
    @extension("example", 12)
    @path user_id: int32
  ): {
    @statusCode _: 204;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 400;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };
}

// ============================================================================
// Group Tag Operations
// ============================================================================

@route("/group_tags")
@tag("Group tags")
interface GroupTagOperations {
  @extension("x-requirements", #{
    scope: "group_tags:write",
  })
  @doc("""
Новый тег

Создаёт тег. Тег — это способ держать состав чатов сам собой: его привязывают к беседе или каналу, и все, у кого этот тег есть, оказываются там автоматически.

Сотрудников в тег добавляют не здесь, а в карточке каждого — [Редактирование сотрудника](PUT /users/{id}) с полем `list_tags`. Свежий тег создаётся пустым, с `users_count: 0`. К чату его привязывает метод [Добавление тегов](POST /chats/{id}/group_tags).

Название уникально в пространстве без учёта регистра. Название с `@` отвечает `400` с кодом `invalid`, а названия `here` и `all` в любом регистре зарезервированы и отвечают `400` с кодом `use_of_system_words`. Пустое название или название из одних пробелов отвечает `400` с кодом `blank`. Занятое название отвечает `400` с кодом `taken`, а `409` приходит, только если такой же тег создали одновременно с запросом. Создавать теги могут владелец пространства и администратор, боту метод недоступен.
""")
  @post
  createTag(@body request: GroupTagRequest): {
    @statusCode _: 201;
    @body body: DataResponse<GroupTag>;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 422;
    @body body: ApiError;
  } | {
    @statusCode _: 400;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  } | {
    @statusCode _: 409;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "group_tags:read",
  })
  @doc("""
Информация о теге

Название тега и число сотрудников в нём.

В `users_count` считаются только действующие сотрудники: приостановленные в счётчик не попадают, хотя в методе [Список сотрудников тега](GET /group_tags/{id}/users) остаются.

Мульти-гостю доступны только теги, которые приходят ему в [Список тегов](GET /group_tags), а на остальные метод отвечает `404`.
""")
  @route("/{id}")
  @get
  getTag(
    @doc("Идентификатор тега: в ссылке веб-приложения это число из параметра `tag_id`")
    @extension("example", 9111)
    @path id: int32
  ): {
    @statusCode _: 200;
    @body body: DataResponse<GroupTag>;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "group_tags:read",
  })
  @doc("""
Список тегов

Все теги пространства с числом сотрудников в каждом, независимо от того, к каким чатам они привязаны. Мульти-гостю приходят только теги активных бесед и каналов, где он участник.

Параметр `names` ищет теги по названиям — это способ получить `id` по имени, известному из интерфейса. За один запрос он принимает не больше 100 имён, на большее число метод отвечает `400` с кодом `too_long`. Без `limit` и `cursor` все найденные по `names` теги приходят одной страницей.

Кто состоит в конкретном теге, отдаёт [Список сотрудников тега](GET /group_tags/{id}/users).
""")
  @extension("x-paginated", true)
  @get
  listTags(
    @doc("Массив названий тегов, по которым вы хотите отфильтровать список")
    @extension("example", #["Design", "Product"])
    @extension("x-query-array", "brackets")
    @query
    names?: TagNamesFilter,
    @doc("Количество возвращаемых сущностей за один запрос. Целое число вне допустимых значений заменяется ближайшей границей.")
    @query
    @extension("example", 1)
    @minValue(1)
    @maxValue(50)
    limit?: int32 = 50,
    @doc("Курсор для пагинации (из `meta.paginate.next_page` или `meta.paginate.prev_page`)")
    @extension("example", "eyJpZCI6MTAsImRpciI6ImFzYyJ9")
    @query cursor?: string
  ): {
    @statusCode _: 200;
    @body body: PaginatedDataResponse<GroupTag[]>;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 400;
    @body body: ApiError;
  } | {
    @statusCode _: 422;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "group_tags:read",
    roles: #["owner", "admin", "user", "bot"],
  })
  @doc("""
Список сотрудников тега

Кто состоит в теге. Приостановленные сотрудники в списке приходят, хотя в `users_count` самого тега они не учтены. Удалённые не приходят, а боты, помеченные тегом, в выдачу попадают.

Состав тега меняют в карточке сотрудника — [Редактирование сотрудника](PUT /users/{id}) с полем `list_tags`, по одному сотруднику за раз.

Мульти-гостю метод отвечает `403`: список сотрудников пространства ему закрыт, как и в интерфейсе.
""")
  @extension("x-paginated", true)
  @route("/{id}/users")
  @get
  getTagUsers(
    @doc("Идентификатор тега: в ссылке веб-приложения это число из параметра `tag_id`")
    @extension("example", 9111)
    @path id: int32,
    @doc("Количество возвращаемых сущностей за один запрос. Целое число вне допустимых значений заменяется ближайшей границей.")
    @query
    @extension("example", 1)
    @minValue(1)
    @maxValue(50)
    limit?: int32 = 50,
    @doc("Курсор для пагинации (из `meta.paginate.next_page` или `meta.paginate.prev_page`)")
    @extension("example", "eyJpZCI6MTAsImRpciI6ImFzYyJ9")
    @query cursor?: string
  ): {
    @statusCode _: 200;
    @body body: PaginatedDataResponse<User[]>;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 400;
    @body body: ApiError;
  } | {
    @statusCode _: 422;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "group_tags:write",
  })
  @doc("""
Редактирование тега

Переименовывает тег. Состав сотрудников и привязки к чатам при этом не меняются: у всех, кто был в теге, он остаётся, только под новым названием.

Название уникально в пространстве без учёта регистра. Название с `@` отвечает `400` с кодом `invalid`, а названия `here` и `all` в любом регистре зарезервированы и отвечают `400` с кодом `use_of_system_words`. Пустое название или название из одних пробелов отвечает `400` с кодом `blank`. Занятое название отвечает `400` с кодом `taken`, а `409` приходит, только если такое же название задали одновременно с запросом. Переименовывать теги могут владелец пространства и администратор, боту метод недоступен.
""")
  @put
  updateTag(
    @doc("Идентификатор тега")
    @extension("example", 9111)
    @path id: int32,
    @body request: GroupTagRequest
  ): {
    @statusCode _: 200;
    @body body: DataResponse<GroupTag>;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 400;
    @body body: ApiError;
  } | {
    @statusCode _: 422;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  } | {
    @statusCode _: 409;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "group_tags:write",
  })
  @doc("""
Удаление тега

Убирает тег из пространства: он снимается со всех сотрудников и отвязывается от всех чатов.

Из чатов при этом никто не выходит. Сотрудники, которых тег привёл в беседу или канал, остаются там обычными участниками, и дальше их состав тегом уже не поддерживается. Чтобы вывести их из конкретного чата, пользуйтесь методом [Исключение тега из чата](DELETE /chats/{id}/group_tags/{tag_id}) до удаления самого тега.

Удалять теги могут владелец пространства и администратор, боту метод недоступен.
""")
  @delete

  deleteTag(
    @doc("Идентификатор тега")
    @extension("example", 9111)
    @path id: int32
  ): {
    @statusCode _: 204;

  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };
}

// ============================================================================
// Chat Operations
// ============================================================================

@tag("Chats")
interface VideoCallOperations {
  @extension("x-requirements", #{
    scope: "video_room_links:create",
  })
  @doc("""
Создание ссылки на видеозвонок

Создаёт новую ссылку на видеозвонок без привязки к чату от имени владельца токена. Сам звонок при этом не начинается.

По умолчанию подключаться могут только участники пространства. Для доступа внешних гостей передайте `external_guests_allowed: true`. Если внешние гости запрещены настройками пространства, такой запрос вернёт `403`.
""")
  @opExample(#{
    parameters: #{ request: #{ external_guests_allowed: true } },
    returnType: #{
      _: 201,
      body: #{ data: #{ id: 7042, url: "https://app.pachca.com/pj/abc-defg-hij", external_guests_allowed: true } },
    },
  })
  @route("/video_room_links")
  @post
  createVideoRoomLink(@body request?: VideoRoomLinkCreateRequest): {
    @statusCode _: 201;
    @body body: DataResponse<VideoRoomLink>;
  } | {
    @statusCode _: 400;
    @body body: ApiError;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  };

  @extension("x-requirements", #{
    scope: "video_calls:record",
  })
  @doc("""
Запуск записи видеозвонка

Включает запись идущего видеозвонка от имени владельца токена. Участвовать в звонке не нужно, достаточно доступа к чату звонка. Боту для звонка в треде хватает участия в чате, где находится тред.

Чтобы запись включалась сама, вызовите метод по [вебхуку о начале видеозвонка](/guides/webhook/events) `video_call_started`: идентификатор звонка приходит в нём полем `video_room_id`. О готовности файла сообщит событие `video_call_recording_ready`.

Одновременно у звонка бывает одна запись: если она уже идёт или ещё останавливается, метод отвечает `409` с кодом `already_exists`. Если звонок ещё не начался или уже завершился, ответ `422`. Когда запись запретил модератор звонка или чат недоступен владельцу токена, ответ `403`.
""")
  @route("/video_rooms/{video_room_id}/recording")
  @post
  startVideoCallRecording(
    @doc("Идентификатор видеозвонка. Приходит в поле `video_room_id` вебхука о видеозвонке")
    @extension("example", 9012)
    @path video_room_id: int32
  ): {
    @statusCode _: 204;
  } | {
    @statusCode _: 400;
    @body body: ApiError;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 409;
    @body body: ApiError;
  } | {
    @statusCode _: 422;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "video_calls:record",
  })
  @doc("""
Остановка записи видеозвонка

Останавливает текущую запись видеозвонка, сам звонок продолжается. Остановить можно и запись, которую включил другой участник.

Файл появляется не сразу: запись обрабатывается, и о её готовности сообщит событие `video_call_recording_ready`. Если записи сейчас нет, метод отвечает `404`.
""")
  @route("/video_rooms/{video_room_id}/recording")
  @delete
  stopVideoCallRecording(
    @doc("Идентификатор видеозвонка. Приходит в поле `video_room_id` вебхука о видеозвонке")
    @extension("example", 9012)
    @path video_room_id: int32
  ): {
    @statusCode _: 204;
  } | {
    @statusCode _: 400;
    @body body: ApiError;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  };
}

@route("/chats")
@tag("Chats")
interface ChatOperations {
  @extension("x-requirements", #{
    scope: "chats:create",
  })
  @doc("""
Новый чат

Создаёт беседу или канал. Владелец токена становится владельцем чата, и роль эта в дальнейшем не передаётся.

Мульти-гость, как и в интерфейсе, создавать чаты не может: метод отвечает ему `403`.

Для создания личной переписки 1 на 1 с пользователем пользуйтесь методом [Новое сообщение](POST /messages). Чтобы обсудить конкретное сообщение, чат заводить не нужно — под ним заводят тред методом [Новый тред](POST /messages/{id}/thread). Разговору на одну тему постоянное место тоже не нужно: для него есть метод [Новый самостоятельный тред](POST /threads).

Участников можно передать сразу: `member_ids` добавляет поимённо, `group_tag_ids` приводит всех, кто состоит в теге, и дальше поддерживает состав сам. Идентификаторы, которых в пространстве нет, а также приостановленные и удалённые сотрудники запрос не останавливают: чат создаётся с остальными участниками, а такие идентификаторы приходят в `meta.not_found_member_ids`. То же с идентификаторами из `group_tag_ids`, которых нет среди тегов пространства: чат создаётся с остальными тегами, а такие идентификаторы приходят в `meta.not_found_group_tag_ids`. С ботами строже: если настройка бота «Кто может добавлять бота в чаты» не разрешает вам его добавить, чат не создаётся, а метод отвечает `403` с кодом `bot_add_denied` и идентификаторами таких ботов в `value`. Бот с настройкой «Ограничить одним чатом», который уже состоит в другой беседе или канале (архивные не в счёт), тоже останавливает запрос, если он есть в `member_ids` или создаёт чат сам: чат не создаётся, а метод отвечает `409` с кодом `single_chat_bot_occupied` и идентификаторами таких ботов в `value`.

Аватар чату ставят после создания методом [Загрузка аватара чата](PUT /chats/{id}/avatar).
""")
  @post
  createChat(@body request: ChatCreateRequest): {
    @statusCode _: 201;
    @body body: DataMetaResponse<Chat, {
      @doc("Идентификаторы из `member_ids`, которые не удалось добавить: такого сотрудника нет в пространстве, он приостановлен или удалён. Пустой массив, если добавлены все.")
      @example(#[])
      not_found_member_ids: int32[];

      @doc("Идентификаторы из `group_tag_ids`, которых нет среди тегов пространства. Пустой массив, если подключены все.")
      @example(#[])
      not_found_group_tag_ids: int32[];
    }>;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 409;
    @body body: ApiError;
  } | {
    @statusCode _: 400;
    @body body: ApiError;
  } | {
    @statusCode _: 422;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "chats:read",
  })
  @doc("""
Информация о чате

Карточка чата вместе с составом участников и привязанными тегами. Сколько сообщений в чате не прочитал владелец токена, приходит в `read_state`. Что в чате написано, возвращает [Список сообщений чата](GET /messages).

Закрытая беседа своего пространства, в которой вызывающий не состоит, отвечает `403`. Чат другого пространства отвечает `404`, как несуществующий. Открытый канал своего пространства отдаётся и тому, кто в него не вступал. Владельцу пространства метод тоже не открывает чужие закрытые чаты — весь их перечень отдаёт [Список чатов пространства](GET /company/chats).
""")
  @route("/{id}")
  @get
  getChat(
    @doc("Идентификатор чата: в ссылке веб-приложения это число из пути `/chats/{id}`")
    @extension("example", 334)
    @path id: int32
  ): {
    @statusCode _: 200;
    @body body: DataResponse<Chat>;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "chats:read",
  })
  @doc("""
Список чатов

По умолчанию — беседы, каналы и личные переписки, где состоит владелец токена. С `availability=public` метод отдаёт вместо этого все открытые чаты пространства, включая те, куда вызывающий не вступал. Мульти-гостю — только открытые чаты, где он участник.

Закрытые чаты метод отдаёт только их участникам, при любых `availability` и `archived`. Перечень всех чатов пространства, включая закрытые, доступен владельцу пространства на тарифе «Корпорация» — [Список чатов пространства](GET /company/chats).

Треды в списке не приходят никогда, для них есть [Список тредов](GET /threads).

`archived=true` не переключает выдачу на архив, а добавляет архивные чаты к активным.

`unread=true` оставляет только непрочитанные чаты: с новыми сообщениями или с ручной отметкой «Непрочитанное». В выдаче остаются чаты, где состоит владелец токена, даже с `availability=public`, а скрытые беседы и каналы не приходят. Сам запрос ничего не отмечает прочитанным. Сколько сообщений не прочитано, приходит в `read_state`. Если непрочитанных чатов и тредов вместе больше 50 000, метод отвечает `422` с кодом `general_limit`, а пока счётчики недоступны, `503` с кодом `service_unavailable`.
""")
  @extension("x-paginated", true)
  @get
  listChats(
    @doc("Поле сортировки")
    @extension("example", "id")
    @query sort?: ChatSortField = ChatSortField.id,
    @doc("Направление сортировки по полю `sort`, например `sort=last_message_at&order=desc`. Без `sort` направление применяется к `id`.")
    @extension("example", "desc")
    @query order?: SortOrder = SortOrder.desc,
    @doc("Параметр, который отвечает за доступность и выборку чатов для пользователя")
    @extension("example", "is_member")
    @query availability?: ChatAvailability = ChatAvailability.is_member,
    @doc("Добавляет к выдаче архивные чаты. По умолчанию возвращаются только активные. Работает при любом значении `availability`.")
    @extension("example", true)
    @query archived?: boolean = false,
    @doc("Фильтрация по времени создания последнего сообщения: вернутся чаты, где оно позже указанного. Значение в ISO-8601, смещение вида `+03:00` учитывается, время без смещения считается UTC.")
    @extension("example", "2025-01-01T00:00:00.000Z")
    @query last_message_at_after?: utcDateTime,
    @doc("Фильтрация по времени создания последнего сообщения: вернутся чаты, где оно раньше указанного. Значение в ISO-8601, смещение вида `+03:00` учитывается, время без смещения считается UTC.")
    @extension("example", "2025-02-01T00:00:00.000Z")
    @query last_message_at_before?: utcDateTime,
    @doc("Фильтрация по личным и групповым чатам. Если параметр не указан, возвращаются любые чаты.")
    @extension("example", false)
    @query personal?: boolean,
    @doc("Только непрочитанные чаты владельца токена. Боту фильтр недоступен, ответ `403` с кодом `permission_denied`.")
    @extension("example", true)
    @query unread?: boolean = false,
    @doc("Количество возвращаемых сущностей за один запрос. Целое число вне допустимых значений заменяется ближайшей границей.")
    @query
    @extension("example", 1)
    @minValue(1)
    @maxValue(50)
    limit?: int32 = 50,
    @doc("Курсор для пагинации (из `meta.paginate.next_page` или `meta.paginate.prev_page`)")
    @extension("example", "eyJpZCI6MTAsImRpciI6ImFzYyJ9")
    @query cursor?: string
  ): {
    @statusCode _: 200;
    @body body: PaginatedDataResponse<Chat[]>;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 400;
    @body body: ApiError;
  } | {
    @statusCode _: 422;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  } | {
    @statusCode _: 503;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "chats:update",
  })
  @doc("""
Редактирование чата

Меняет название беседы или канала и его доступность. Оба изменения видны участникам системным сообщением в ленте чата.

Личный чат переименовать нельзя, архивный — тоже: сначала верните его из архива методом [Разархивация чата](PUT /chats/{id}/unarchive). У треда названия и доступности нет, и на его `chat_id` метод отвечает `403`. Метод доступен только владельцу и администратору чата, и в открытом чате, и в закрытом. Остальным участникам и тем, кто в чате не состоит, он отвечает `403`.

Состав участников этим методом не меняется, для него есть [Добавление участников](POST /chats/{id}/members) и [Исключение участника](DELETE /chats/{id}/members/{user_id}).

Аватар ставят и убирают отдельные методы [Загрузка аватара чата](PUT /chats/{id}/avatar) и [Удаление аватара чата](DELETE /chats/{id}/avatar).
""")
  @put
  updateChat(
    @doc("Идентификатор чата")
    @extension("example", 334)
    @path id: int32,
    @body request: ChatUpdateRequest
  ): {
    @statusCode _: 200;
    @body body: DataResponse<Chat>;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 400;
    @body body: ApiError;
  } | {
    @statusCode _: 422;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "chats:archive",
  })
  @doc("""
Архивация чата

Отправляет беседу или канал в архив: чат пропадает из списков у всех участников, новые сообщения в него не принимаются, а история сохраняется.

Архивация не только замораживает чат. Из него исключаются гости с ролью `guest`, а теги от него отвязываются. Боты чата получают об исключении гостей событие `chat_member_remove`, а журнал аудита — события `user_chat_leave` и `tag_removed_from_chat`. Мульти-гости (`multi_guest`) в чате остаются. Приведённые тегом сотрудники при этом остаются обычными участниками, но состав чата больше не поддерживается сам. Метод [Разархивация чата](PUT /chats/{id}/unarchive) не возвращает ни гостей, ни привязку тегов.

Треды, заведённые в чате, остаются открытыми: комментарии в них пишут, правят и удаляют и после архивации.

Личный чат и тред в архив не отправляются. Повторная архивация уже архивного чата отвечает `403`.
""")
  @route("/{id}/archive")
  @put

  archiveChat(
    @doc("Идентификатор чата")
    @extension("example", 334)
    @path id: int32
  ): {
    @statusCode _: 204;

  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };
  
  @extension("x-requirements", #{
    scope: "chats:archive",
  })
  @doc("""
Разархивация чата

Возвращает беседу или канал из архива: чат снова появляется в списках, и в него снова можно писать.

Если чат и так не в архиве, метод всё равно отвечает успехом.
""")
  @route("/{id}/unarchive")
  @put

  unarchiveChat(
    @doc("Идентификатор чата")
    @extension("example", 334)
    @path id: int32
  ): {
    @statusCode _: 204;

  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "chats:mark_unread",
  })
  @doc("""
Отметка чата непрочитанным

Помечает чат непрочитанным для владельца токена, как «Отметить непрочитанным» в интерфейсе. Меняется только его собственный счётчик, остальные участники ничего не замечают.

Без `message_id` непрочитанным становится последнее сообщение чата, с `message_id` — это сообщение и все после него. Повторный запрос с тем же сообщением ничего не меняет, а в чате без сообщений метод отвечает успехом и ничего не делает.

Работает в беседах, каналах, личных чатах и тредах, где владелец токена состоит: тред передают его `chat_id`. Скрытый чат снова появляется в списке. Открытый чат или доступный тред, где владелец токена не состоит, сообщение из другого чата и чат другого пространства отвечают `404`. Закрытый чат и недоступный тред отвечают `403`.
""")
  @route("/{id}/unread")
  @put
  @opExample(#{
    parameters: #{
      id: 334,
      request: #{
        message_id: 1194275,
      },
    },
    returnType: #{
      _: 204,
    },
  })
  markChatUnread(
    @doc("Идентификатор чата (беседы, канала, личного чата или чата треда)")
    @extension("example", 334)
    @path id: int32,
    @body request?: MarkChatUnreadRequest
  ): {
    @statusCode _: 204;
  } | {
    @statusCode _: 400;
    @body body: ApiError;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "chats:mark_read",
  })
  @doc("""
Отметка чата прочитанным

Отмечает чат прочитанным для владельца токена до последнего сообщения на момент запроса, как если дочитать его до конца в интерфейсе. Прочитанными станут и сообщения, пришедшие уже после того, как вы получили историю. Чтобы оставить новые сообщения непрочитанными, после вызова отметьте чат методом [Отметка чата непрочитанным](PUT /chats/{id}/unread).

Метод обнуляет счётчик непрочитанного и снимает отметку непрочитанного упоминания «@» и ручную отметку «Непрочитанное». Чат пропадает из непрочитанных чатов, а тред из непрочитанных тредов. Так же это работает в архивном чате и с выключенными уведомлениями, и ни архив, ни уведомления метод не меняет. Треды чата — отдельные чаты: каждый тред отмечают по его `chat_id`.

Остальные участники видят свои сообщения прочитанными, а владелец токена появляется в [Списке прочитавших сообщение](GET /messages/{id}/read_member_ids) у всех сообщений до конца чата. С персональным токеном это выглядит так, будто чат прочитал сам сотрудник. С токеном бота чат отмечается прочитанным для бота, и авторы увидят «Прочитано», даже если сообщения не открыл ни один сотрудник. Отправка сообщения тоже двигает позицию чтения, но «Прочитано» у чужих сообщений появляется только после этого метода.

В ответе приходит `last_read_message_id`, позиция чтения после вызова. В чате без сообщений она `null`, и метод ничего не меняет. Повторный запрос ничего не меняет и не рассылает событие о прочтении повторно.

Работает в беседах, каналах, личных чатах и тредах, где владелец токена состоит, и никуда его не добавляет: тред передают его `chat_id`. Открытый чат или доступный тред, где владелец токена не состоит, и чат другого пространства отвечают `404`. Закрытый чат, где владелец токена не состоит, отвечает `403`, в том числе владельцу и администраторам пространства. `403` отвечают и недоступный тред, и открытый чат, где не состоит мульти-гость. У метода свой [лимит](/api/limits) на частоту запросов.
""")
  @route("/{id}/read")
  @put
  @opExample(#{
    parameters: #{
      id: 334,
    },
    returnType: #{
      _: 200,
      body: #{
        data: #{
          last_read_message_id: 1194275,
        },
      },
    },
  })
  markChatRead(
    @doc("Идентификатор чата (беседы, канала, личного чата или чата треда)")
    @extension("example", 334)
    @path id: int32
  ): {
    @statusCode _: 200;
    @body body: DataResponse<ChatReadPosition>;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "chats:update",
  })
  @doc("""
Загрузка аватара чата

Ставит или заменяет аватар беседы или канала. Менять его может тот, кому доступно [Редактирование чата](PUT /chats/{id}). У личного чата и треда своего аватара нет, и на них метод отвечает `403`. Тот же ответ придёт для архивного чата: сначала верните его из архива методом [Разархивация чата](PUT /chats/{id}/unarchive).

Файл передаётся в формате `multipart/form-data`, в ответе приходит только ссылка на новое изображение. Принимаются `jpg`, `jpeg`, `png` и `gif`, любой `gif` — не больше 2 МБ, картинка уменьшается до 1024 на 1024 пикселя, а `png` сохраняется как `jpg` на белом фоне. Прозрачным остаётся только небольшой `png`: до 100 КБ и не больше 256 пикселей по каждой стороне либо легче 10 КБ. Файл, который не открывается как изображение, сторона больше 16 384 пикселей, больше 64 млн пикселей всего и `gif` длиннее 200 кадров отвечают `422`.

Та же ссылка приходит в поле `avatar_url` чата, например в методе [Информация о чате](GET /chats/{id}).
""")
  @route("/{id}/avatar")
  @put
  updateChatAvatar(
    @doc("Идентификатор чата")
    @extension("example", 334)
    @path id: int32,
    @multipartBody body: {
      @doc("Файл изображения для аватара")
      image: HttpPart<bytes>;
    }
  ): {
    @statusCode _: 200;
    @body body: DataResponse<AvatarData>;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  } | {
    @statusCode _: 422;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "chats:update",
  })
  @doc("""
Удаление аватара чата

Убирает аватар беседы или канала. Доступно тому же, кому доступна [Загрузка аватара чата](PUT /chats/{id}/avatar).

Если аватара не было, ответ всё равно `204`.
""")
  @route("/{id}/avatar")
  @delete
  deleteChatAvatar(
    @doc("Идентификатор чата")
    @extension("example", 334)
    @path id: int32
  ): {
    @statusCode _: 204;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 400;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };
}

// ============================================================================
// Chat Member Operations
// ============================================================================

@tag("Members")
interface ChatMemberOperations {
  @extension("x-requirements", #{
    scope: "chat_members:read",
  })
  @doc("""
Список участников чата

Кто состоит в беседе, канале или треде. Боты приходят наравне с сотрудниками, с `bot: true`.

Владелец пространства может получить состав участников любого чата пространства. Администраторы и боты получают состав только тех чатов, где состоят сами, и открытых чатов пространства. Состав треда получает каждый, кто видит тред, подробнее — в разделе [Кто видит тред](/guides/threads#kto-vidit-tred).

В выдачу попадают только действующие сотрудники: приостановленные не приходят, хотя членство у них сохраняется. Поле `role` в записи — роль сотрудника в пространстве. Роль участника в чате метод не отдаёт: кто в какой роли, показывает только фильтр `role` — по запросу на каждую роль.
""")
  @extension("x-paginated", true)
  @route("/chats/{id}/members")
  @get
  listMembers(
    @doc("Идентификатор чата")
    @extension("example", 334)
    @path id: int32,
    @doc("Роль в чате. В канале пишут создатель, админы и редакторы, а участник там — подписчик.")
    @extension("example", "all")
    @query role?: ChatMemberRoleFilter = ChatMemberRoleFilter.all,
    @doc("Количество возвращаемых сущностей за один запрос. Целое число вне допустимых значений заменяется ближайшей границей.")
    @query
    @extension("example", 1)
    @minValue(1)
    @maxValue(50)
    limit?: int32 = 50,
    @doc("Курсор для пагинации (из `meta.paginate.next_page` или `meta.paginate.prev_page`)")
    @extension("example", "eyJpZCI6MTAsImRpciI6ImFzYyJ9")
    @query cursor?: string
  ): {
    @statusCode _: 200;
    @body body: PaginatedDataResponse<User[]>;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 400;
    @body body: ApiError;
  } | {
    @statusCode _: 422;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };
  
  @extension("x-requirements", #{
    scope: "chat_members:write",
    roles: #["owner", "admin", "user", "bot"],
  })
  @doc("""
Добавление участников

Добавляет сотрудников и ботов в беседу, канал или тред. Бота добавляют так же, как сотрудника: его `id` в `member_ids`. В канале он получает роль редактора, а в беседе становится обычным участником — и только после этого может туда писать.

Добавлять участников могут сотрудники и боты. Гостю и мульти-гостю метод отвечает `403`, как и в интерфейсе, какая бы роль в чате у них ни была.

Роль в чате назначается в момент добавления: в беседе и канале владелец пространства и администратор становятся администраторами чата, остальные — обычными участниками. Дальше роль в чате сама не пересчитывается: повышение сотрудника в пространстве не меняет его роль там, где он уже состоит. Менять роль нужно методом [Редактирование роли участника](PUT /chats/{id}/members/{user_id}).

Тех, кто уже состоит в чате, метод пропускает молча и ошибкой это не считает. А вот неизвестный или неактивный идентификатор останавливает весь запрос: метод отвечает `404` и перечисляет такие значения, никто при этом не добавляется.

Бота добавляет только тот, кому это разрешает настройка бота «Кто может добавлять бота в чаты» — подробнее в разделе [Настройки бота](/guides/bots/settings#kto-mozhet-dobavlyat-bota-v-chaty). Если в `member_ids` есть бот, которого вам добавлять нельзя, метод не добавляет никого и отвечает `403` с кодом `bot_add_denied` и идентификаторами таких ботов в `value`. Если в том же запросе есть и неизвестный идентификатор, ответ — `404` с обеими ошибками.

Бота с настройкой «Ограничить одним чатом», который уже состоит в другой беседе или канале (архивные не в счёт), метод тоже не добавляет: ответ `409` с кодом `single_chat_bot_occupied` и идентификаторами таких ботов в `value`, никто из запроса не добавляется. В треды такого бота добавлять можно.

Добавить сразу целый отдел удобнее тегом — [Добавление тегов](POST /chats/{id}/group_tags): тогда состав чата поддерживается сам.
""")
  @route("/chats/{id}/members")
  @post

  addMembers(
    @doc("Идентификатор чата (беседа, канал или чат треда). В тред метод добавляет без уведомления, поэтому упомяните добавленных в сообщении треда. Сотрудников не из родительского чата он добавляет в тред при любой настройке «Использовать сквозные треды». В треде у сообщения все становятся обычными участниками, а в самостоятельном треде владелец и администраторы пространства становятся Админами.")
    @extension("example", 334)
    @path id: int32,
    @body request: AddMembersRequest
  ): {
    @statusCode _: 204;

  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 409;
    @body body: ApiError;
  } | {
    @statusCode _: 400;
    @body body: ApiError;
  } | {
    @statusCode _: 422;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };
  
  @extension("x-requirements", #{
    scope: "chat_members:write",
  })
  @doc("""
Исключение участника

Убирает сотрудника или бота из беседы, канала или треда. Из треда исключают по его `chat_id`: это может любой участник треда или чата, где находится родительское сообщение, в том числе бот, а мульти-гость — только если он Создатель или Админ этого чата или владелец самостоятельного треда. Роль исключаемого в треде не важна, кроме `owner`. По тем же правилам метод со своим идентификатором выводит из треда самого владельца токена. В закрытой беседе исключённый теряет доступ к чату, но остаётся в тредах, где состоял.

Сотрудника, которого держит в чате привязанный тег, этим методом убрать нельзя: ответ придёт успешный, а сотрудник останется в чате. Снимите с него тег методом [Редактирование сотрудника](PUT /users/{id}) или отцепите тег от чата методом [Исключение тега из чата](DELETE /chats/{id}/group_tags/{tag_id}).

Владельца чата исключить нельзя: метод ответит `400` с кодом `cannot_kick_owner`. В треде так же защищена роль `owner` в списке участников треда: она у создателя самостоятельного треда и бывает у участника треда у сообщения. Из беседы или канала владелец может выйти только сам, методом [Выход из чата](DELETE /chats/{id}/leave), а владелец самостоятельного треда остаётся в нём.
""")
  @route("/chats/{id}/members/{user_id}")
  @delete

  removeMember(
    @doc("Идентификатор чата")
    @extension("example", 334)
    @path id: int32,
    @doc("Идентификатор пользователя")
    @extension("example", 186)
    @path user_id: int32
  ): {
    @statusCode _: 204;

  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  } | {
    @statusCode _: 400;
    @body body: ApiError;
  };
  
  @extension("x-requirements", #{
    scope: "chat_members:write",
    roles: #["owner", "admin", "user", "bot"],
  })
  @doc("""
Добавление тегов

Привязывает теги к беседе или каналу, чтобы состав чата поддерживался сам.

После добавления тега все его участники автоматически становятся участниками чата. Состав участников тега и чата синхронизируется автоматически: при добавлении нового участника в тег он сразу появляется в чате, при удалении из тега — удаляется из чата.

Если хотя бы один из переданных тегов не найден, метод отвечает `404` и не привязывает ни одного. Тег, который к чату уже привязан, повторно не привязывается, а его участники всё равно догружаются в чат. Бот, которому нельзя состоять в тегах, по тегу в чат не приходит.

Привязать тег может участник закрытой беседы и любой сотрудник пространства в открытом чате, а отцепить — только владелец или администратор чата методом [Исключение тега из чата](DELETE /chats/{id}/group_tags/{tag_id}). Гостю и мульти-гостю метод отвечает `403`, какая бы роль в чате у них ни была.
""")
  @route("/chats/{id}/group_tags")
  @post

  addTags(
    @doc("Идентификатор чата")
    @extension("example", 334)
    @path id: int32,
    @body request: AddTagsRequest
  ): {
    @statusCode _: 204;

  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 400;
    @body body: ApiError;
  } | {
    @statusCode _: 422;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };
  
  @extension("x-requirements", #{
    scope: "chat_members:write",
  })
  @doc("""
Исключение тега из чата

Отцепляет тег от беседы или канала и выводит оттуда сотрудников, которых держал только он.

Выход происходит фоном, уже после ответа: метод отвечает `204` сразу, а состав чата меняется через несколько мгновений. Останутся владелец чата, те, кого приводит другой тег этого же чата, и те, кого добавляли в чат вручную.

Снять тег с чата может владелец или администратор чата. Привязать его обратно можно методом [Добавление тегов](POST /chats/{id}/group_tags).
""")
  @route("/chats/{id}/group_tags/{tag_id}")
  @delete

  removeTag(
    @doc("Идентификатор чата")
    @extension("example", 334)
    @path id: int32,
    @doc("Идентификатор тега")
    @extension("example", 86)
    @path tag_id: int32
  ): {
    @statusCode _: 204;

  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };
  
  @extension("x-requirements", #{
    scope: "chat_members:write",
  })
  @doc("""
Редактирование роли участника

Меняет роль участника беседы или канала. Роль в чате с ролью в пространстве не связана: рядовой сотрудник может быть администратором чата, а повышение в пространстве роли в чатах не меняет.

Роль `editor` существует только в каналах. Себе роль сменить нельзя, как и тому, кто в чате не состоит, и владельцу чата: он всегда имеет права администратора чата. Повторная установка той же роли считается ошибкой, а не повтором.

Отказ приходит со статусом `400`, а причину называет код: `not_applicable` — роль `editor` вне канала, `self_update` — своя роль, `owner_protected` — роль владельца чата, `already_assigned` — у участника уже эта роль, `forbidden` — эту роль вам менять нельзя. На сотрудника, который в чате не состоит, метод отвечает `404`.
""")
  @route("/chats/{id}/members/{user_id}")
  @put

  updateMemberRole(
    @doc("Идентификатор чата")
    @extension("example", 334)
    @path id: int32,
    @doc("Идентификатор пользователя")
    @extension("example", 186)
    @path user_id: int32,
    @body request: UpdateMemberRoleRequest
  ): {
    @statusCode _: 204;

  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 400;
    @body body: ApiError;
  } | {
    @statusCode _: 422;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };
  
  @extension("x-requirements", #{
    scope: "chats:leave",
  })
  @doc("""
Выход из чата

Владелец токена выходит из беседы или канала сам. В закрытой беседе остальные видят системное сообщение о выходе, в открытом чате и канале — нет.

Выйти нельзя, если сотрудника держит в чате привязанный тег: метод ответит `403`, пока тег не снимут с сотрудника или с чата. Гостю и мульти-гостю метод тоже отвечает `403`, какая бы роль в чате у них ни была. Из личной переписки выйти нельзя: метод отвечает `400` с кодом `personal_chat`. На тред метод отвечает `403`: из треда выходят методом [Исключение участника](DELETE /chats/{id}/members/{user_id}) со своим идентификатором, по правилам исключения и с правом `chat_members:write`. А вот из архивного чата выйти можно.

Боты чата получают событие `chat_member_remove`, а журнал аудита — событие `user_chat_leave`, в котором `initiator_id` совпадает с самим вышедшим.

Вернуться в открытый чат можно самому, в закрытый — только если кто-то из участников добавит обратно. Другого сотрудника выводит [Исключение участника](DELETE /chats/{id}/members/{user_id}).
""")
  @route("/chats/{id}/leave")
  @delete

  leaveChat(
    @doc("Идентификатор чата")
    @extension("example", 334)
    @path id: int32
  ): {
    @statusCode _: 204;

  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 400;
    @body body: ApiError;
  } | {
    @statusCode _: 422;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };
}

// ============================================================================
// Thread Operations
// ============================================================================

@tag("Threads")
interface ThreadOperations {
  @extension("x-requirements", #{
    scope: "threads:create",
  })
  @doc("""
Новый тред

Заводит тред под сообщением — место, где обсуждают сказанное, не засоряя ленту чата. Тред — это отдельный доступ: в него можно позвать сотрудника, не открывая ему сам чат, и он увидит только тред и родительское сообщение. Если обсуждать нужно тему, а не сообщение, заводите тред методом [Новый самостоятельный тред](POST /threads).

В новый тред сразу попадают тот, кто его создал, автор сообщения, все, кто ставил на сообщение реакции, и участники чата, включившие уведомления о тредах. Упомянутых в родительском сообщении — и поимённо, и тегом — добавляет фоновая задача сразу после создания, поэтому в первом ответе их может ещё не быть. Общие упоминания вроде `@all` в тред никого не приводят, а упомянутого, которого нет в самом чате, тред не подхватит.

Чтобы разговаривать в треде, сразу отправьте в него первое сообщение методом [Новое сообщение](POST /messages) с `entity_type: "thread"` и `id` треда из ответа. Чтобы только следить за тредом, как пункт «Подписаться на тред» в меню сообщения, первое сообщение не нужно: тема треда — родительское сообщение. Названия у треда нет, и удалить его нельзя ни через API, ни в приложении.

Если тред у сообщения уже есть, метод возвращает его. У удалённого сообщения метод отвечает `404` с кодом `message_deleted`, даже если тред под ним уже есть: его идентификатор приходит в поле `thread` метода [Информация о сообщении](GET /messages/{id}). Новый тред заводит только участник чата, и только пока чат не в архиве: тому, кто видит открытую беседу или канал, но не состоит в них, и в архивном чате метод отвечает `403`, а уже созданный тред возвращает. Чтобы прочитать тред, метод не нужен: его идентификатор приходит в поле `thread` самого сообщения. Тред под сообщением, которое само лежит в треде, завести нельзя: вложенных тредов в Пачке нет, и метод отвечает `400` с кодом `thread_message`.
""")
  @route("/messages/{id}/thread")
  @post
  createThread(
    @doc("Идентификатор сообщения")
    @extension("example", 154332686)
    @path id: int32
  ): {
    @statusCode _: 201;
    @body body: DataResponse<Thread>;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  } | {
    @statusCode _: 400;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "threads:create",
  })
  @doc("""
Новый самостоятельный тред

Заводит тред, который ни к чему не привязан: место для разговора, диалога с агентом или звонка, которому не нужен отдельный чат. Собрать в нём можно любых сотрудников.

Создатель треда становится его единственным участником и владельцем: он удаляет чужие сообщения в треде, а его самого исключить нельзя. Владелец и администраторы пространства, которых добавят в тред, становятся в нём Админами и тоже удаляют чужие сообщения. В самостоятельных тредах, созданных до появления у тредов владельцев, создатель — обычный участник: есть ли у треда владелец, показывает [Список участников чата](GET /chats/{id}/members) с `role=owner`. Поля `message_id` и `message_chat_id` в ответе возвращаются как `null`. Участников добавляет метод [Добавление участников](POST /chats/{id}/members) по `chat_id` треда. Уведомления он не присылает, поэтому в первом сообщении упомяните добавленных. Упоминание `@ник` или `@тег` в сообщении треда тоже добавляет участников, но только пока в пространстве включена настройка «Использовать сквозные треды» (так по умолчанию). Её значение показывает поле `use_global_threads` метода [Информация о пространстве](GET /company).

Названия у треда нет, поэтому сразу отправьте в него первое сообщение — по нему сотрудники и поймут, о чём речь. Его адресуют `id` треда с `entity_type: "thread"`. Удалить тред нельзя. Если обсуждать нужно конкретное сообщение в чате, заводите тред под ним методом [Новый тред](POST /messages/{id}/thread), а если нужно постоянное место с названием — создайте его методом [Новый чат](POST /chats).
""")
  @opExample(#{
    returnType: #{
      _: 201,
      body: #{
        data: #{
          id: 265142,
          chat_id: 2637266155,
          message_id: null,
          message_chat_id: null,
          updated_at: utcDateTime.fromISO("2023-02-01T19:20:47.204Z"),
        },
      },
    },
  })
  @route("/threads")
  @post
  createStandaloneThread(): {
    @statusCode _: 201;
    @body body: DataResponse<Thread>;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  };

  @extension("x-requirements", #{
    scope: "threads:read",
  })
  @doc("""
Информация о треде

Идентификаторы треда и сообщения, под которым он висит. По `id` в тред пишут методом [Новое сообщение](POST /messages) с `entity_type: "thread"`, а по `chat_id` читают его сообщения. У самостоятельного треда `message_id` и `message_chat_id` приходят как `null`.

Кроме идентификаторов приходит состояние прочтения `read_state`. Названия и общего числа сообщений у треда нет, о чём он — видно по переписке внутри. Сообщения треда читаются методом [Список сообщений чата](GET /messages), а состав участников — методом [Список участников чата](GET /chats/{id}/members), оба по `chat_id` треда.

Доступ к треду шире, чем выдача метода [Список тредов](GET /threads): тред, который открывается по `id`, в списке может и не появиться.

В ссылке веб-приложения `thread_message_id` — это идентификатор сообщения, под которым висит тред. Сам тред — в поле `thread` этого сообщения, а сообщение отдаёт метод [Информация о сообщении](GET /messages/{id}).
""")
  @route("/threads/{id}")
  @get
  getThread(
    @doc("Идентификатор треда: в ссылке веб-приложения это число из параметра `thread_id`")
    @extension("example", 265142)
    @path id: int32
  ): {
    @statusCode _: 200;
    @body body: DataResponse<Thread>;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "threads:read",
  })
  @doc("""
Список тредов

Треды, доступные владельцу токена.

Возвращаются треды, где вы состоите в самом треде или в чате, в котором он заведён. Участия в треде достаточно: входить в чат с родительским сообщением не нужно, самостоятельные треды тоже приходят. А вот треды из открытых чатов пространства, где вы не состоите, в список не попадают, хотя сами чаты вам доступны.

Сортировка — по убыванию времени последнего сообщения в треде.

`unread=true` оставляет только непрочитанные треды, где вы состоите в самом треде: участия в чате, в котором он заведён, для этого мало. Сам запрос ничего не отмечает прочитанным. Если непрочитанных чатов и тредов вместе больше 50 000, метод отвечает `422` с кодом `general_limit`, а пока счётчики недоступны, `503` с кодом `service_unavailable`.

В элементе списка нет ни названия, ни текста: только идентификаторы треда, его чата и родительского сообщения и состояние прочтения в `read_state`. Чтобы понять, о чём тред, прочитайте его сообщения методом [Список сообщений чата](GET /messages) по `chat_id`, а нужный тред по содержанию ищут методом [Поиск сообщений](GET /search/messages).
""")
  @extension("x-paginated", true)
  @route("/threads")
  @get
  listThreads(
    @doc("Фильтрация по времени последнего сообщения в треде: вернутся треды, где оно позже указанного. Значение в ISO-8601, смещение вида `+03:00` учитывается, время без смещения считается UTC.")
    @extension("example", "2025-01-01T00:00:00.000Z")
    @query last_message_at_after?: utcDateTime,
    @doc("Фильтрация по времени последнего сообщения в треде: вернутся треды, где оно раньше указанного. Значение в ISO-8601, смещение вида `+03:00` учитывается, время без смещения считается UTC.")
    @extension("example", "2025-02-01T00:00:00.000Z")
    @query last_message_at_before?: utcDateTime,
    @doc("Только непрочитанные треды, где состоит владелец токена. Боту фильтр недоступен, ответ `403` с кодом `permission_denied`.")
    @extension("example", true)
    @query unread?: boolean = false,
    @doc("Количество возвращаемых сущностей за один запрос. Целое число вне допустимых значений заменяется ближайшей границей.")
    @query
    @extension("example", 1)
    @minValue(1)
    @maxValue(50)
    limit?: int32 = 50,
    @doc("Курсор для пагинации (из `meta.paginate.next_page` или `meta.paginate.prev_page`)")
    @extension("example", "eyJpZCI6MTAsImRpciI6ImFzYyJ9")
    @query cursor?: string
  ): {
    @statusCode _: 200;
    @body body: PaginatedDataResponse<Thread[]>;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 400;
    @body body: ApiError;
  } | {
    @statusCode _: 422;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  } | {
    @statusCode _: 503;
    @body body: ApiError;
  };
}

// ============================================================================
// Message Operations
// ============================================================================

@route("/messages")
@tag("Messages")
interface MessageOperations {
  @extension("x-requirements", #{
    scope: "messages:create",
  })
  @doc("""
Новое сообщение

Отправляет сообщение в беседу или канал, личное сообщение пользователю или комментарий в тред.

С `entity_type: "discussion"` — это значение по умолчанию — в `entity_id` можно передать `chat_id` любого чата, так что для отправки достаточно знать идентификатор чата. Сообщение в тред можно адресовать и идентификатором самого треда, а личное — идентификатором пользователя, но тогда нужен соответствующий `entity_type`: `thread` или `user`.

Личный чат для этого создавать не требуется: он появится сам, если между вами ещё не было переписки. Между двумя пользователями может быть только один личный чат. Со своим собственным идентификатором сообщение уйдёт в чат с самим собой, где пишут заметки себе. С токеном бота это чат, где состоит только сам бот: его не видит ни один сотрудник.

Тред, в отличие от личного чата, сам не появляется: если у сообщения треда ещё нет, его сначала создают методом [Новый тред](POST /messages/{id}/thread).

Подписчик канала пишет только в тредах его сообщений, а в сам канал метод отвечает ему `403`. Кто где может писать — в разделе [Права и роли](/guides/permissions).

Текст в поле `content` разбирается как markdown: жирный, курсив, зачёркнутый, строчный код, блок кода и ссылки. Списки и таблицы не разбираются — `-`, `1.` и `|` остаются как есть, у цитаты пропадает `>`, а строка с решёткой и пробелом становится жирной. Таблицу, чек-лист или диаграмму приложите файлом `.md`: Пачка показывает такой файл оформленным, а если он единственный документ в сообщении, его начало видно прямо в чате. Подробности — в разделе [Форматирование текста](/guides/markdown).

К сообщению можно приложить не больше 10 файлов. Превью ссылки строится, только если передать `link_preview` в корне тела запроса.

Действуют лимиты на частоту отправки и суточный предел на число сообщений в один чат от одного отправителя. При превышении любого из них метод отвечает `429`, а в заголовке `Retry-After` приходит пауза до следующей попытки. Значения пределов — в разделе [Лимиты](/api/limits).
""")
  // The request examples are written by hand: one built from every field's own
  // example mixes fields of a bot (display_name, display_avatar_url) and of a
  // voice message on an image, and fails whichever token sends it. The minimal
  // example is emitted first (decorators apply bottom-up, so it is written last):
  // clients that show a single example take the first one.
  @opExample(
    #{
      parameters: #{
        request: #{
          message: #{
            entity_type: MessageEntityType.discussion,
            entity_id: 334,
            content: "Вчера мы продали 756 футболок (что на 10% больше, чем в прошлое воскресенье)",
            buttons: #[#[#{ text: "Подробнее", url: "https://example.com/details" }]],
          },
        },
      },
    },
    #{ title: "Сообщение с кнопкой" }
  )
  @opExample(
    #{
      parameters: #{
        request: #{
          message: #{
            entity_id: 334,
            content: "Вчера мы продали 756 футболок (что на 10% больше, чем в прошлое воскресенье)",
          },
        },
      },
    },
    #{ title: "Минимальный запрос" }
  )
  @post
  createMessage(@body request: MessageCreateRequest): {
    @statusCode _: 201;
    @body body: DataResponse<Message>;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 400;
    @body body: ApiError;
  } | {
    @statusCode _: 422;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  } | {
    @statusCode _: 429;
    @header("Retry-After") retryAfter: int32;
    @body body: ApiError;
  } | {
    @statusCode _: 502;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "messages:read",
  })
  @doc("""
Информация о сообщении

Сообщение вместе с автором, вложениями и кнопками.

Удалённое сообщение метод всё равно отдаёт — с пустым `content` и заполненным `deleted_at`, без файлов и реакций.

Ссылки на файлы в ответе временные. Обычный файл отдаётся прямой ссылкой на хранилище, а защищённый и зашифрованный — адресом API, по которому нужен токен со скоупом `files:read`.
""")
  @get
  getMessage(
    @doc("Идентификатор сообщения. Ссылка веб-приложения указывает на сообщение параметром `sidebar_message`, а без него — параметром `message`. Число из `thread_message_id` — сообщение, под которым висит тред.")
    @extension("example", 194275)
    @path id: int32
  ): {
    @statusCode _: 200;
    @body body: DataResponse<Message>;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "messages:update",
  })
  @doc("""
Редактирование сообщения

Меняет текст, файлы и кнопки уже отправленного сообщения. В интерфейсе у него появляется пометка о правке, а уведомлений правка не присылает и непрочитанным сообщение не делает: кто его уже прочитал, изменений не заметит. Кто прочитал, показывает метод [Список прочитавших сообщение](GET /messages/{id}/read_member_ids). Текст оформляется по тем же правилам, что и в методе [Новое сообщение](POST /messages).

Править можно только свои сообщения, и только обычные: на системное, пересланное, голосовое сообщение и стикер метод отвечает `403`. Тот же ответ придёт на удалённое сообщение и на сообщение в ленте архивного чата. Комментарии в тредах архивного чата правятся как обычно. Ограничений по давности отправки нет.

Файлы и кнопки заменяются целиком: пустой массив снимает их все, а отсутствие поля в теле оставляет как было. Превью ссылок, которые остались в тексте, правка сохраняет, а превью удалённых ссылок убирает. По ссылкам, добавленным правкой, автоматическое превью не строится, но бот с событием `message_link_shared` получает по ним вебхук `link_shared`.
""")
  // Written by hand for the same reason as the example of createMessage.
  @opExample(#{
    parameters: #{
      id: 194275,
      request: #{
        message: #{
          content: "Вот попробуйте написать правильно это с первого раза: Будущий, Полощи, Прийти, Грейпфрут, Мозаика, Бюллетень, Дуршлаг, Винегрет.",
          buttons: #[#[#{ text: "Подробнее", url: "https://example.com/details" }]],
        },
      },
    },
  })
  @put
  updateMessage(
    @doc("Идентификатор сообщения")
    @extension("example", 194275)
    @path id: int32,
    @body request: MessageUpdateRequest
  ): {
    @statusCode _: 200;
    @body body: DataResponse<Message>;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 400;
    @body body: ApiError;
  } | {
    @statusCode _: 422;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  } | {
    @statusCode _: 502;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "messages:delete",
  })
  @doc("""
Удаление сообщения

Удаление сообщения доступно отправителю, админам и редакторам в чате. В личных сообщениях оба собеседника — админы и удаляют сообщения друг друга, а гость и мульти-гость удаляют там только свои. В треде чужие сообщения удаляют по роли в чате, где находится родительское сообщение, а в самостоятельном треде — его владелец и Админы треда. Владельцем становится создатель, а Админами — владелец и администраторы пространства, когда их добавляют в тред. Ограничений по давности отправки сообщения нет. В ленте архивного чата сообщения не удаляются, метод отвечает `403`, а комментарии в его тредах удаляются как обычно.

Текст, файлы и реакции пропадают у всех и не восстанавливаются, закрепление снимается, а в переписке на месте сообщения остаётся пометка «Сообщение удалено».

Тред, заведённый под этим сообщением, остаётся вместе со всей перепиской в нём. На уже удалённое сообщение метод отвечает `403`, а удалено ли оно, видно по полю `deleted_at` в ответе метода [Информация о сообщении](GET /messages/{id}).
""")
  @delete

  deleteMessage(
    @doc("Идентификатор сообщения")
    @extension("example", 194275)
    @path id: int32
  ): {
    @statusCode _: 204;

  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "pins:write",
  })
  @doc("""
Закрепление сообщения

Закрепляет сообщение в шапке беседы, канала или личной переписки, где его видят все участники. Ограничения на число закреплённых сообщений нет.

Метод отвечает `403` в треде, в архивном чате и подписчику канала. Уже закреплённое сообщение отвечает `409`, а удалённое — `422`.
""")
  @route("/{id}/pin")
  @post

  pinMessage(
    @doc("Идентификатор сообщения")
    @extension("example", 194275)
    @path id: int32
  ): {
    @statusCode _: 204;

  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 422;
    @body body: ApiError;
  } | {
    @statusCode _: 409;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "pins:write",
  })
  @doc("""
Открепление сообщения

Снимает закрепление с сообщения. Если сообщение не было закреплено, ответ всё равно `204`, поэтому повторный вызов безопасен.
""")
  @route("/{id}/pin")
  @delete

  unpinMessage(
    @doc("Идентификатор сообщения")
    @extension("example", 194275)
    @path id: int32
  ): {
    @statusCode _: 204;

  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };
}

@route("/messages")
@tag("Messages")
interface ChatMessageOperations {
  @extension("x-requirements", #{
    scope: "messages:read",
  })
  @doc("""
Список сообщений чата

Лента сообщений беседы, канала, треда или личной переписки — по `chat_id` нужного чата.

По умолчанию сообщения приходят от новых к старым, то есть первыми идут последние сообщения чата. За более ранними обращайтесь с параметрами `limit` и `cursor`.

Чтобы получить сообщения после известного, передайте его `id` в `after_message_id`: придут только более новые сообщения, от старых к новым. Следующие страницы берите по `meta.paginate.next_page` с `order=asc`. Если новых сообщений нет, ответ пустой, но `next_page` в нём есть: по этому курсору опрашивайте чат дальше. Само сообщение-граница может быть удалено.

Удалённые сообщения в список не попадают.

Сообщения треда отдаются по `chat_id` самого треда, а не по чату, где висит родительское сообщение. Этот `chat_id` приходит в поле `thread.chat_id` родительского сообщения. Родительское сообщение в ленту треда не входит: его отдаёт метод [Информация о сообщении](GET /messages/{id}) по `message_id` треда.
""")
  @extension("x-paginated", true)
  @get
  listChatMessages(
    @doc("Идентификатор чата (беседа, канал, диалог или чат треда)")
    @extension("example", 198)
    @query chat_id: int32,
    @doc("Поле сортировки")
    @extension("example", "id")
    @query sort?: MessageSortField = MessageSortField.id,
    @doc("Направление сортировки по `id`: `asc` отдаёт сообщения от старых к новым, `desc` от новых к старым. Курсор направление не хранит: передавайте `order` и в запросах со `cursor`.")
    @extension("example", "desc")
    @query order?: SortOrder = SortOrder.desc,
    @doc("Количество возвращаемых сущностей за один запрос. Целое число вне допустимых значений заменяется ближайшей границей.")
    @query
    @extension("example", 1)
    @minValue(1)
    @maxValue(50)
    limit?: int32 = 50,
    @doc("Курсор для пагинации (из `meta.paginate.next_page` или `meta.paginate.prev_page`)")
    @extension("example", "eyJpZCI6MTAsImRpciI6ImFzYyJ9")
    @query cursor?: string,
    @doc("Идентификатор сообщения, после которого нужны сообщения: придут сообщения с бо́льшим `id`, от старых к новым. Сочетается с `limit` и `cursor`. Из `order` допускается только `asc`, а `page` и `per` не допускаются, иначе метод отвечает `400`. Сообщение может быть удалено: оно служит только границей.")
    @extension("example", 194275)
    @minValue(1)
    @query after_message_id?: int32
  ): {
    @statusCode _: 200;
    @body body: PaginatedDataResponse<Message[]>;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 400;
    @body body: ApiError;
  } | {
    @statusCode _: 422;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };
}

@tag("Messages")
interface PinnedMessageOperations {
  @extension("x-requirements", #{
    scope: "messages:read",
  })
  @doc("""
Список закреплённых сообщений

Сообщения, закреплённые в шапке беседы, канала или личной переписки, от последних закреплённых к ранним, как в шапке чата в интерфейсе. Закрепляют и открепляют методами [Закрепление сообщения](POST /messages/{id}/pin) и [Открепление сообщения](DELETE /messages/{id}/pin).

Сообщения приходят в том же виде, что в методе [Список сообщений чата](GET /messages). Удалённое сообщение из списка пропадает. Архивный чат тоже отдаёт свои закреплённые сообщения. В тредах сообщения не закрепляют, поэтому для треда список всегда пустой.

Доступ такой же, как к ленте чата: чаты, где владелец токена состоит, и открытые чаты пространства. Мульти-гостю открыты только чаты, где он состоит. Владелец пространства в закрытый чат без членства не попадает. Закрытый чат и недоступный тред отвечают `403`, а чат другого пространства и неизвестный идентификатор отвечают `404`.
""")
  @extension("x-paginated", true)
  @route("/chats/{id}/pinned_messages")
  @get
  listPinnedMessages(
    @doc("Идентификатор чата (беседы, канала или личного чата)")
    @extension("example", 334)
    @path id: int32,
    @doc("Количество возвращаемых сущностей за один запрос. Целое число вне допустимых значений заменяется ближайшей границей.")
    @query
    @extension("example", 25)
    @minValue(1)
    @maxValue(50)
    limit?: int32 = 50,
    @doc("Курсор для пагинации (из `meta.paginate.next_page` или `meta.paginate.prev_page`)")
    @extension("example", "eyJpZCI6MTAsImRpciI6ImFzYyJ9")
    @query cursor?: string
  ): {
    @statusCode _: 200;
    @body body: PaginatedDataResponse<Message[]>;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 400;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };
}

// ============================================================================
// Read Member Operations
// ============================================================================

@tag("Read members")
interface ReadMemberOperations {
  @extension("x-requirements", #{
    scope: "messages:read",
  })
  @doc("""
Список прочитавших сообщение

Кто из участников чата дочитал ленту до этого сообщения. Отдаётся плоский массив идентификаторов.

Самого вызывающего и автора сообщения в списке не будет никогда — считаются только остальные участники. Для сообщения в треде это участники треда, а не родительского чата.

Имён метод не отдаёт. За ними ходят методом [Информация о сотруднике](GET /users/{id}) по каждому идентификатору.

Метод помогает решить, поправить своё сообщение или дописать новое. [Редактирование сообщения](PUT /messages/{id}) никого не уведомляет: пока адресаты сообщение не прочитали, его проще поправить, а прочитанное лучше дополнить ответом. Если исходный текст должен остаться верным, поправьте его и коротко ответьте, что изменили. Проверяйте прямо перед правкой, когда новый текст готов: сообщение могут прочитать, пока вы его пишете.
""")
  @extension("x-paginated", true)
  @route("/messages/{id}/read_member_ids")
  @get
  listReadMembers(
    @doc("Идентификатор сообщения")
    @extension("example", 194275)
    @path id: int32,
    @doc("Количество возвращаемых сущностей за один запрос. Целое число вне допустимых значений заменяется ближайшей границей.")
    @query
    @extension("example", 300)
    @minValue(1)
    @maxValue(300)
    limit?: int32 = 300,
    @doc("Курсор для пагинации (из `meta.paginate.next_page` или `meta.paginate.prev_page`)")
    @extension("example", "eyJpZCI6MTAsImRpciI6ImFzYyJ9")
    @query cursor?: string
  ): {
    @statusCode _: 200;
    @body body: PaginatedDataResponse<int32[]>;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 400;
    @body body: ApiError;
  } | {
    @statusCode _: 422;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };
}

// ============================================================================
// Reaction Operations
// ============================================================================

@route("/messages/{id}/reactions")
@tag("Reactions")
interface ReactionOperations {
  @extension("x-requirements", #{
    scope: "reactions:write",
  })
  @doc("""
Добавление реакции

Ставит эмодзи-реакцию на сообщение от имени владельца токена.

В поле `code` передаётся сам символ эмодзи: текстовые записи вроде `+1` или `:+1:` метод не принимает. Кастомный эмодзи пространства ставят по имени в поле `name`. Если пользователь уже ставил реакцию, повторно она установлена не будет. Для удаления реакции надо воспользоваться методом [Удаление реакции](DELETE /messages/{id}/reactions).

Если под сообщением есть тред, реагирующий заодно подписывается на него и начинает получать новые сообщения треда.

Сообщение, которое токену не видно, отвечает `404` с кодом `not_found`, как несуществующее, а удалённое — `404` с кодом `message_deleted`.

**Лимиты реакций:**

- Каждый пользователь может установить на сообщение не более **20 уникальных** реакций
- Сообщение может иметь не более **30 уникальных** реакций
- Общее количество реакций на сообщение не может превышать **1000**
""")
  @post

  addReaction(
    @doc("Идентификатор сообщения")
    @extension("example", 7231942)
    @path id: int32,
    @body request: ReactionRequest
  ): {
    @statusCode _: 201;
    @body body: Reaction;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 422;
    @body body: ApiError;
  } | {
    @statusCode _: 400;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };
  
  @extension("x-requirements", #{
    scope: "reactions:write",
  })
  @doc("""
Удаление реакции

Снимает с сообщения свою реакцию.

Чужая реакция и реакция, которой нет, отвечают `404`. Подписку на тред, если она появилась вместе с реакцией, снятие реакции не отменяет.
""")
  @delete

  removeReaction(
    @doc("Идентификатор сообщения")
    @extension("example", 7231942)
    @path id: int32,

    @doc("Emoji символ реакции. Обязателен без `name`: нужен именно символ, текстовые записи вроде `+1` или `:+1:` отклоняются как неизвестный эмодзи. С `name` не используется.")
    @extension("example", "👍")
    @query code?: string,

    @doc("Имя реакции, как в её поле `name`. С ним реакция ищется по имени, так снимается и кастомный эмодзи пространства.")
    @extension("example", "agent-thinking")
    @query name?: string
  ): {
    @statusCode _: 204;

  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 400;
    @body body: ApiError;
  } | {
    @statusCode _: 422;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };
  
  @extension("x-requirements", #{
    scope: "reactions:read",
  })
  @doc("""
Список реакций

Все реакции на сообщении и кто их поставил: в каждой записи приходит `user_id` и сам символ.

У удалённого сообщения список пуст — реакции пропадают вместе с текстом и файлами.
""")
  @extension("x-paginated", true)
  @get
  listReactions(
    @doc("Идентификатор сообщения")
    @extension("example", 194275)
    @path id: int32,
    @doc("Количество возвращаемых сущностей за один запрос. Целое число вне допустимых значений заменяется ближайшей границей.")
    @query
    @extension("example", 1)
    @minValue(1)
    @maxValue(50)
    limit?: int32 = 50,
    @doc("Курсор для пагинации (из `meta.paginate.next_page` или `meta.paginate.prev_page`)")
    @extension("example", "eyJpZCI6MTAsImRpciI6ImFzYyJ9")
    @query cursor?: string
  ): {
    @statusCode _: 200;
    @body body: PaginatedDataResponse<Reaction[]>;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 400;
    @body body: ApiError;
  } | {
    @statusCode _: 422;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };
}

// ============================================================================
// Link Preview Operations
// ============================================================================

@tag("Messages")
interface LinkPreviewOperations {
  @extension("x-requirements", #{
    scope: "link_previews:write",
    roles: #["bot"],
  })
  @doc("""
Unfurl (разворачивание ссылок)

Подставляет в сообщение предпросмотр ссылки, собранный самим ботом: заголовок, описание и картинку. Так внутренние адреса компании, которые Пачка сама открыть не может, показываются в переписке карточкой.

Метод доступен только боту, у которого исходящий вебхук настроен на разворачивание ссылок. Такой бот получает событие `message_link_shared` и отвечает на него этим методом, причём состоять в чате с сообщением ему не нужно — достаточно, чтобы чат был в его пространстве.

Домен ссылки должен быть в списке разрешённых у бота, а сама ссылка — присутствовать в тексте сообщения, иначе метод ответит ошибкой. Ответ приходит пустым даже тогда, когда ни одно превью не применилось. В объекте сообщения превью нет: их видно только в приложении.
""")
  @route("/messages/{id}/link_previews")
  @post
  unfurl(
    @doc("Идентификатор сообщения")
    @extension("example", 194275)
    @path id: int32,
    @body request: LinkPreviewsRequest
  ): {
    @statusCode _: 204;

  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 400;
    @body body: ApiError;
  } | {
    @statusCode _: 422;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };
}

// ============================================================================
// Important Message Operations
// ============================================================================

@doc("Запрос на добавление сообщения в важные")
model ImportantMessageRequest {
  @doc("Идентификатор сообщения")
  @example(194275)
  message_id: int32;
}

@route("/important_messages")
@tag("Important messages")
interface ImportantMessageOperations {
  @extension("x-requirements", #{
    scope: "important_messages:read",
  })
  @doc("""
Список важных сообщений

Сообщения, которые владелец токена добавил в раздел «Важное», от последних добавленных к ранним.

Отметка личная и видна только самому сотруднику. Она остаётся, даже если сотрудник вышел из чата или его исключили: такие сообщения тоже приходят в списке. Удалённое сообщение из раздела пропадает.

Токенам ботов метод недоступен.
""")
  @extension("x-paginated", true)
  @get
  listImportantMessages(
    @doc("Количество возвращаемых сущностей за один запрос. Целое число вне допустимых значений заменяется ближайшей границей.")
    @query
    @extension("example", 25)
    @minValue(1)
    @maxValue(50)
    limit?: int32 = 50,
    @doc("Курсор для пагинации (из `meta.paginate.next_page` или `meta.paginate.prev_page`)")
    @extension("example", "eyJpZCI6MTAsImRpciI6ImFzYyJ9")
    @query cursor?: string
  ): {
    @statusCode _: 200;
    @body body: PaginatedDataResponse<Message[]>;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 400;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "important_messages:write",
  })
  @doc("""
Добавление сообщения в важные

Добавляет сообщение в раздел «Важное» владельца токена, как «Добавить в важное» в интерфейсе. Отметка личная и видна только самому сотруднику. Закрепление, которое видят все участники чата, ставит метод [Закрепление сообщения](POST /messages/{id}/pin).

Повторный вызов отвечает `204` и ничего не меняет. Сообщение, которое владелец токена не видит, отвечает `404`, как несуществующее, а удалённое — `404` с кодом `message_deleted`.

Ботам чата при добавлении приходит вебхук `update` об этом сообщении, хотя его текст и `changed_at` не меняются. У добавления в важные и удаления из важных свой [лимит](/api/limits) на частоту запросов.

Токенам ботов метод недоступен.
""")
  @post
  addMessageToImportant(@body request: ImportantMessageRequest): {
    @statusCode _: 204;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 422;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "important_messages:write",
  })
  @doc("""
Удаление сообщения из важных

Убирает сообщение из раздела «Важное» владельца токена по идентификатору сообщения. Если сообщения в важных не было, ответ всё равно `204`, поэтому повторный вызов безопасен. Убрать можно и сообщение из чата, где сотрудник больше не состоит.

Ботам чата при удалении приходит вебхук `update` об этом сообщении, хотя его текст и `changed_at` не меняются.

Токенам ботов метод недоступен.
""")
  @route("/{id}")
  @delete
  removeMessageFromImportant(
    @doc("Идентификатор сообщения")
    @extension("example", 194275)
    @path id: int32
  ): {
    @statusCode _: 204;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };
}

// ============================================================================
// Search Operations
// ============================================================================

@route("/search")
@tag("Search")
interface SearchOperations {
  @extension("x-requirements", #{
    scope: "search:users",
  })
  @doc("""
Поиск сотрудников

Ищет сотрудников по имени и фамилии, нику, должности и отделу. Опечатки прощаются только в имени и фамилии, остальным полям нужно точное слово.

По почте метод ищет лишь тем, кому в пространстве видны личные данные. По телефону он не ищет вовсе — для этого есть [Список сотрудников](GET /users) с параметром `query`.

Удалённые сотрудники не находятся никогда, приостановленные — только когда задан текстовый запрос, и стоят в выдаче ниже остальных. Из ботов находятся лишь публичные.

Слишком тяжёлый запрос может не уложиться по времени: тогда метод отвечает `504` с кодом `timeout`, и запрос стоит сузить.
""")
  @extension("x-paginated", true)
  @route("/users")
  @get
  searchUsers(
    @doc("Текст поискового запроса. Запрос длиннее 256 знаков обрезается.")
    @extension("example", "Олег")
    @query query?: string,
    @doc("Количество возвращаемых результатов за один запрос. Целое число вне допустимых значений заменяется ближайшей границей.")
    @extension("example", 10)
    @query @minValue(1) @maxValue(200)
    limit?: int32 = 200,
    @doc("Курсор для пагинации (из `meta.paginate.next_page`)")
    @extension("example", "eyJpZCI6MTAsImRpciI6ImFzYyJ9")
    @query cursor?: string,
    @doc("Сортировка результатов")
    @extension("example", "by_score")
    @query sort?: SearchSortOrder,
    @doc("Направление сортировки")
    @extension("example", "desc")
    @query order?: SortOrder,
    @doc("Фильтр по дате создания (от)")
    @extension("example", "2025-01-01T00:00:00.000Z")
    @query created_from?: utcDateTime,
    @doc("Фильтр по дате создания (до)")
    @extension("example", "2025-02-01T00:00:00.000Z")
    @query created_to?: utcDateTime,
    @doc("Фильтр по ролям сотрудников")
    @extension("example", #["admin", "user"])
    @extension("x-query-array", "brackets")
    @query company_roles?: UserRole[]
  ): {
    @statusCode _: 200;
    @body body: SearchPaginatedDataResponse<User[]>;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 400;
    @body body: ApiError;
  } | {
    @statusCode _: 504;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "search:chats",
  })
  @doc("""
Поиск чатов

Ищет беседы и каналы по названию, прощая опечатки. Находит и открытые чаты пространства, куда вызывающий не вступал, а закрытые — только те, где он состоит.

Эмодзи в названии считается отдельным словом: по запросу «🚀» находятся чаты, в названии которых есть этот эмодзи. Если в запросе кроме эмодзи есть слова, чат, у которого совпал только эмодзи, в выдачу не попадает.

Личные переписки по умолчанию не ищутся. Передайте `personal=true`, и поиск пойдёт по имени собеседника, а не по названию чата.

Метод ищет по названиям, а не по содержанию. Если нужно найти, где что-то обсуждали или о чём договорились, это [Поиск сообщений](GET /search/messages).

Слишком тяжёлый запрос может не уложиться по времени: тогда метод отвечает `504` с кодом `timeout`, и запрос стоит сузить.
""")
  @extension("x-paginated", true)
  @route("/chats")
  @get
  searchChats(
    @doc("Текст поискового запроса. Запрос длиннее 256 знаков обрезается.")
    @extension("example", "Разработка")
    @query query?: string,
    @doc("Количество возвращаемых результатов за один запрос. Целое число вне допустимых значений заменяется ближайшей границей.")
    @extension("example", 10)
    @query @minValue(1) @maxValue(100)
    limit?: int32 = 100,
    @doc("Курсор для пагинации (из `meta.paginate.next_page`)")
    @extension("example", "eyJpZCI6MTAsImRpciI6ImFzYyJ9")
    @query cursor?: string,
    @doc("Направление сортировки")
    @extension("example", "desc")
    @query order?: SortOrder,
    @doc("Фильтр по дате создания (от)")
    @extension("example", "2025-01-01T00:00:00.000Z")
    @query created_from?: utcDateTime,
    @doc("Фильтр по дате создания (до)")
    @extension("example", "2025-02-01T00:00:00.000Z")
    @query created_to?: utcDateTime,
    @doc("Фильтр по активности чата")
    @extension("example", true)
    @query active?: boolean,
    @doc("Фильтр по типу чата")
    @extension("example", "discussion")
    @query chat_subtype?: ChatSubtype,
    @doc("Фильтр по личным чатам")
    @extension("example", false)
    @query personal?: boolean
  ): {
    @statusCode _: 200;
    @body body: SearchPaginatedDataResponse<Chat[]>;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 400;
    @body body: ApiError;
  } | {
    @statusCode _: 504;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "search:messages",
  })
  @doc("""
Поиск сообщений

Ищет по тексту сообщений и по именам вложенных файлов, но только в чатах, где владелец токена состоит. Открытый канал, в который он не вступал, в поиск не попадает, хотя ленту его читать можно.

Без `chat_ids` поиск идёт по беседам и каналам владельца токена, его личным чатам и тредам этих бесед и каналов. Треды личных чатов, самостоятельные треды и треды, куда его добавили без родительского чата, попадают в выдачу, только если в `chat_ids` передан идентификатор чата треда или чата с его родительским сообщением.

Слова запроса ищутся по словоформам и по части слова, опечатки при этом не исправляются. Запрос, целиком взятый в кавычки, ищется строгой фразой, поиск по части слова в нём не работает. Подходят прямые кавычки `"…"` и типографские `«…»`, `“…”`, `„…“`.

По умолчанию сообщения приходят от новых к старым. `sort=relevance` переключает выдачу на соответствие запросу, где свежие сообщения всё равно ценятся выше.

Без `query` в выдачу попадают и удалённые сообщения: с пустыми `content` и `files` и заполненным `deleted_at`, и они входят в `total`. Запрос с `query` их не находит.

Слишком тяжёлый запрос может не уложиться по времени: тогда метод отвечает `504` с кодом `timeout`, и запрос стоит сузить.
""")
  @extension("x-paginated", true)
  @route("/messages")
  @get
  searchMessages(
    @doc("Текст поискового запроса. Без него сообщения отбираются только фильтрами. Запрос длиннее 256 знаков обрезается.")
    @extension("example", "футболки")
    @query query?: string,
    @doc("Количество возвращаемых результатов за один запрос. Целое число вне допустимых значений заменяется ближайшей границей.")
    @extension("example", 10)
    @query @minValue(1) @maxValue(200)
    limit?: int32 = 200,
    @doc("Курсор для пагинации (из `meta.paginate.next_page`)")
    @extension("example", "eyJpZCI6MTAsImRpciI6ImFzYyJ9")
    @query cursor?: string,
    @doc("Направление сортировки")
    @extension("example", "desc")
    @query order?: SortOrder,
    @doc("Сортировка результатов")
    @extension("example", "created_at")
    @query sort?: MessageSearchSort = MessageSearchSort.created_at,
    @doc("Фильтр по дате создания (от)")
    @extension("example", "2025-01-01T00:00:00.000Z")
    @query created_from?: utcDateTime,
    @doc("Фильтр по дате создания (до)")
    @extension("example", "2025-02-01T00:00:00.000Z")
    @query created_to?: utcDateTime,
    @doc("Фильтр по ID чатов")
    @extension("example", #[198, 334])
    @extension("x-query-array", "brackets")
    @query chat_ids?: int32[],
    @doc("Фильтр по ID авторов сообщений")
    @extension("example", #[12, 185])
    @extension("x-query-array", "brackets")
    @query user_ids?: int32[],
    @doc("Фильтр по активности чата")
    @extension("example", true)
    @query active?: boolean
  ): {
    @statusCode _: 200;
    @body body: SearchPaginatedDataResponse<Message[]>;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 400;
    @body body: ApiError;
  } | {
    @statusCode _: 504;
    @body body: ApiError;
  };
}

// ============================================================================
// Task Operations
// ============================================================================

@route("/tasks")
@tag("Tasks")
interface TaskOperations {
  @extension("x-requirements", #{
    scope: "tasks:create",
  })
  @doc("""
Новое напоминание

Создаёт напоминание и назначает на него ответственных.

Тип напоминания можно выбрать: звонок, встреча, простое напоминание, событие или письмо. Без типа создаётся простое напоминание. Описание тоже не требуется — напоминание создастся с текстом по типу. Если описание передано, именно оно и станет текстом напоминания.

У напоминания должны быть ответственные. Если их не указать, ответственным становится владелец токена.

Ответственным для напоминания без привязки к каким-либо сущностям может стать любой сотрудник компании. Актуальный состав сотрудников компании вы можете получить в методе [Список сотрудников](GET /users). Если сотрудника с идентификатором из `performer_ids` не существует, метод отвечает `404`. Если вызывающий сотрудника не видит, ответ — `403`: так бывает с сотрудником другого пространства, приостановленным или удалённым, а у гостя — с теми, с кем у него нет общих чатов. Напоминание в обоих случаях не создаётся.

Напоминание можно привязать полем `chat_id` к беседе или к личному чату, в том числе к чату с самим собой. Тогда кроме автора и ответственных его видят участники этого чата. Привязывающий должен сам в нём состоять. В канале, в треде и в архивном чате напоминания не создаются.

Передать напоминание другому сотруднику — значит сменить ответственного методом [Редактирование напоминания](PUT /tasks/{id}).

Напоминание со сроком заодно появляется событием в календаре, если он подключён к пространству или к профилю владельца токена. Ответственных приглашают в это событие участниками. Их собственные подключённые календари событие не создают.
""")
  @post
  createTask(@body request: TaskCreateRequest): {
    @statusCode _: 201;
    @body body: DataResponse<Task>;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 400;
    @body body: ApiError;
  } | {
    @statusCode _: 422;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "tasks:read",
  })
  @doc("""
Список напоминаний

Напоминания, доступные владельцу токена.

Без параметра `chat_ids` возвращаются все напоминания активных чатов, где вы состоите участником, в том числе чужие, а также напоминания без привязки к чату, которые вы создали или которые назначены вам. Напоминания, где ответственный вы, отбирает фильтр `performer_ids` с вашим идентификатором. Параметр `chat_ids` меняет выборку — возвращаются все напоминания указанных чатов.
""")
  @extension("x-paginated", true)
  @get
  listTasks(
    @doc("Фильтр по состоянию. Если параметр не указан, возвращаются напоминания в любом состоянии.")
    @extension("example", "undone")
    @query status?: TaskStatus,
    @doc("Фильтр по чатам, к которым привязаны напоминания. Доступными считаются чаты, где вы состоите участником, открытые беседы и каналы пространства, а также треды, доступные вам по родительскому чату. Мульти-гостю открытые беседы и каналы доступны, только если он в них участник. Остальные переданные идентификаторы игнорируются без ошибки. Не более 100 идентификаторов.")
    @extension("example", #[198, 334])
    @extension("x-query-array", "brackets")
    @maxItems(100)
    @query chat_ids?: int32[],
    @doc("Фильтр по ответственным за напоминание. Не более 100 идентификаторов.")
    @extension("example", #[12, 185])
    @extension("x-query-array", "brackets")
    @maxItems(100)
    @query performer_ids?: int32[],
    @doc("Фильтр по автору напоминания")
    @extension("example", 12)
    @query author_id?: int32,
    @doc("Количество возвращаемых сущностей за один запрос. Целое число вне допустимых значений заменяется ближайшей границей.")
    @query
    @extension("example", 1)
    @minValue(1)
    @maxValue(50)
    limit?: int32 = 50,
    @doc("Курсор для пагинации (из `meta.paginate.next_page` или `meta.paginate.prev_page`)")
    @extension("example", "eyJpZCI6MTAsImRpciI6ImFzYyJ9")
    @query cursor?: string
  ): {
    @statusCode _: 200;
    @body body: PaginatedDataResponse<Task[]>;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 400;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "tasks:read",
  })
  @doc("""
Информация о напоминании

Напоминание вместе с его автором, ответственными и чатом, к которому оно привязано.

Напоминание видят его автор, ответственные и все, кому доступен его чат. Правило то же, что у фильтра `chat_ids` в методе [Список напоминаний](GET /tasks): участники чата, а в открытых беседах и каналах — любой сотрудник пространства. Доступа к чату хватает, чтобы прочитать, но не чтобы изменить: править и удалять напоминание могут только автор и ответственные.
""")
  @route("/{id}")
  @get
  getTask(
    @doc("Идентификатор напоминания: в ссылке веб-приложения это число из пути `/tasks/{id}` или из параметра `task_id`")
    @extension("example", 22283)
    @path id: int32
  ): {
    @statusCode _: 200;
    @body body: DataResponse<Task>;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "tasks:update",
  })
  @doc("""
Редактирование напоминания

Меняет напоминание: перезаписываются только переданные поля.

Передать напоминание другому сотруднику — это тоже правка. `performer_ids` заменяет список ответственных целиком: прочитайте текущий список методом [Информация о напоминании](GET /tasks/{id}) и передайте всех, кто остаётся, вместе с новым ответственным.

Выполненное напоминание закрывают этим же методом: `status: "done"` ставит галочку и оставляет напоминание в списке, `status: "undone"` возвращает его в работу.

Доступно автору и ответственным. Участник чата, где висит напоминание, его видит, но менять не может. Привязку к чату изменить нельзя: чтобы перевесить напоминание в другой чат, удалите его и создайте заново с нужным `chat_id`.
""")
  @put
  updateTask(
    @doc("Идентификатор напоминания")
    @extension("example", 22283)
    @path id: int32,
    @body request: TaskUpdateRequest
  ): {
    @statusCode _: 200;
    @body body: DataResponse<Task>;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 400;
    @body body: ApiError;
  } | {
    @statusCode _: 422;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "tasks:delete",
  })
  @doc("""
Удаление напоминания

Убирает напоминание насовсем: восстановить его нельзя, и у ответственных оно тоже пропадает. Если напоминание уехало в подключённый календарь, событие удаляется и там, когда напоминание удаляет его автор. Если удаляет ответственный, событие может остаться в календаре автора.

Доступно автору и ответственным. Повторный вызов отвечает `404`.

Закрыть выполненное напоминание, сохранив его в списке, можно методом [Редактирование напоминания](PUT /tasks/{id}) со `status: "done"`.
""")
  @delete

  deleteTask(
    @doc("Идентификатор напоминания")
    @extension("example", 22283)
    @path id: int32
  ): {
    @statusCode _: 204;

  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };
}

// ============================================================================
// Draft Operations
// ============================================================================

@route("/drafts")
@tag("Drafts")
interface DraftOperations {
  @extension("x-requirements", #{
    scope: "drafts:write",
  })
  @doc("""
Новый черновик

Кладёт черновик в беседу, тред или личную переписку. В интерфейсе Пачки он появляется в поле ввода этого чата, где сотрудник его допишет и отправит. Этим же методом создаётся отложенное сообщение: с полем `schedule` черновик уходит сам в назначенное время, без него просто лежит. Сам метод ничего не отправляет: черновик отправляют методом [Новое сообщение](POST /messages), передав в него `content` и `parent_message_id` черновика, а у каждого файла из `files` — `key`, `name` и `file_type`. Отправка сообщения черновик не удаляет: приложение Пачки убирает его само, а через API — методом [Удаление черновика](DELETE /drafts/{id}), иначе текст останется в поле ввода.

Черновик виден только своему автору — его не видит ни собеседник, ни администратор пространства. Обычный черновик в чате может быть только один. Повторный вызов отвечает `409` с кодом `already_exists` и идентификатором существующего в `payload.draft_id`. Дописывают его методом [Редактирование черновика](PUT /drafts/{id}). У автора в одном чате или треде — не больше 50 отложенных сообщений.

Для треда в `entity_id` передают идентификатор самого треда, а не сообщения, под которым он висит. Личной переписки с сотрудником может ещё не быть — тогда она заводится сама, как при обычной отправке сообщения.

Пустой черновик создать нельзя: нужен либо текст, либо вложения.

Токенам ботов метод недоступен.
""")
  // Written by hand: one built from the fields' examples passes a file `id`, which
  // a new draft does not have (404), and a schedule on fixed dates that go stale.
  @opExample(#{
    parameters: #{
      request: #{
        draft: #{
          entity_type: MessageEntityType.discussion,
          entity_id: 334,
          content: "Отчёт за неделю: продажи выросли на 10%",
        },
      },
    },
  })
  @post
  createDraft(@body request: DraftCreateRequest): {
    @statusCode _: 201;
    @body body: DataResponse<Draft>;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 400;
    @body body: ApiError;
  } | {
    @statusCode _: 409;
    @body body: ApiError;
  } | {
    @statusCode _: 422;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "drafts:read",
  })
  @doc("""
Список черновиков

Свои черновики, от новых к старым.

По умолчанию возвращаются только обычные черновики: отложенные нужно запросить параметром `type`. Отличить их в ответе можно по полю `schedule`.

Пара `entity_type` и `entity_id` сужает выдачу до одного чата, треда или личной переписки. Если такого чата нет или он недоступен, метод отвечает пустым списком, а не ошибкой.
""")
  @extension("x-paginated", true)
  @get
  listDrafts(
    @doc("Что возвращать: `regular` — обычные черновики, `scheduled` — отложенные сообщения, `all` — и те и другие")
    @extension("example", "all")
    @query type?: DraftType = DraftType.regular,
    @doc("Тип чата для фильтра по одному чату. Указывается вместе с `entity_id`: если прислать только один из двух, ответ будет `422`.")
    @extension("example", "discussion")
    @query entity_type?: MessageEntityType,
    @doc("Идентификатор того, что названо в `entity_type`. Указывается вместе с ним.")
    @extension("example", 334)
    @query entity_id?: int32,
    @doc("Количество возвращаемых сущностей за один запрос. Целое число вне допустимых значений заменяется ближайшей границей.")
    @query
    @extension("example", 25)
    @minValue(1)
    @maxValue(50)
    limit?: int32 = 50,
    @doc("Курсор для пагинации (из `meta.paginate.next_page` или `meta.paginate.prev_page`)")
    @extension("example", "eyJpZCI6MTAsImRpciI6ImFzYyJ9")
    @query cursor?: string
  ): {
    @statusCode _: 200;
    @body body: PaginatedDataResponse<Draft[]>;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 400;
    @body body: ApiError;
  } | {
    @statusCode _: 422;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "drafts:read",
  })
  @doc("""
Информация о черновике

Черновик. У отложенного сообщения сюда же приходит его расписание.
""")
  @route("/{id}")
  @get
  getDraft(
    @doc("Идентификатор черновика")
    @extension("example", 4821)
    @path id: int32
  ): {
    @statusCode _: 200;
    @body body: DataResponse<Draft>;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "drafts:write",
  })
  @doc("""
Редактирование черновика

Меняет свой черновик: текст, вложения, расписание и сообщение, ответом на которое он уйдёт (`parent_message_id`). Перезаписываются только переданные поля, поэтому дописать текст, не трогая вложения, можно одним `content`.

Обычный черновик превращается в отложенное сообщение, если передать `schedule`. Обратный переход запрещён: `schedule: null` у отложенного отвечает `422` с кодом `draft_type_change_forbidden`. Чтобы отменить отправку, черновик убирают методом [Удаление черновика](DELETE /drafts/{id}).

Править можно, только пока в чат разрешено писать. Если доступ к чату потерян, редактирование ответит `403`, а удаление всё равно сработает.

Чат черновика этим методом не меняется, `entity_type` и `entity_id` он не принимает. Чтобы перенести черновик в другой чат, создайте новый и удалите прежний.
""")
  @route("/{id}")
  @put
  updateDraft(
    @doc("Идентификатор черновика")
    @extension("example", 4821)
    @path id: int32,
    @body request: DraftUpdateRequest
  ): {
    @statusCode _: 200;
    @body body: DataResponse<Draft>;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 400;
    @body body: ApiError;
  } | {
    @statusCode _: 422;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "drafts:write",
  })
  @doc("""
Удаление черновика

Убирает свой черновик насовсем: восстановить его нельзя, вложения удаляются вместе с ним. У отложенного сообщения удаление и есть отмена отправки.

Работает, даже если в чат уже нельзя писать. Повторный вызов отвечает `404`.
""")
  @route("/{id}")
  @delete
  deleteDraft(
    @doc("Идентификатор черновика")
    @extension("example", 4821)
    @path id: int32
  ): {
    @statusCode _: 204;

  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };
}

@doc("Ответ бота на отправку формы")
model SubmitViewResponseRequest {
  @doc("Идентификатор отправки формы из вебхука `view_submit`")
  @example("791a056b-006c-49dd-834b-c633fde52fe8")
  submit_id: string;

  @doc("Ошибки заполнения полей. Ключ — `name` блока, значение — текст ошибки под полем. Без этого поля представление закрывается как успешно отправленное.")
  @example(#{ date_end: "Дата окончания отпуска не может быть меньше даты начала" })
  errors?: Record<string>;
}

@doc("Результат ответа на отправку формы")
model SubmitViewResponseResult {
  @doc("Признак успешной обработки")
  @example(true)
  success: boolean;
}

@doc("Результат открытия представления")
model OpenViewResult {
  @doc("Признак того, что окно открыто. В успешном ответе всегда `true`.")
  @example(true)
  success: boolean;
}

// ============================================================================
// Form Operations
// ============================================================================

@route("/views")
@tag("Views")
interface FormOperations {
  @extension("x-requirements", #{
    scope: "views:write",
    roles: #["bot"],
  })
  @doc("""
Открытие представления

Показывает пользователю модальное окно с формой в ответ на его действие. Метод вызывают токеном бота: события о нажатии кнопок приходят только ботам, от имени бота окно и открывается.

Открыть окно можно единственным способом — по `trigger_id` из события о нажатии кнопки. Один `trigger_id` открывает одно окно и живёт 3 секунды. У бота с вебхуком они отсчитываются с момента, когда Пачка передала нажатие, а у бота, который читает [Историю событий](GET /webhooks/events), с момента записи нажатия в журнал. Поэтому окно открывают первым делом, а всё остальное по событию делают уже после.

Заполненная форма приходит обратно событием `view_submit`: на исходящий вебхук и, если включена история событий, в журнал. На вебхук отвечают прямо в ответе на него, и Пачка ждёт его 3 секунды. Бот без адреса вебхука закрывает событие из журнала методом [Ответ на отправку формы](POST /views/{view_id}/submit_response), на это есть 5 секунд. Не успели — пользователь увидит ошибку отправки.
""")
  @route("/open")
  @post
  openView(@body request: OpenViewRequest): {
    @statusCode _: 201;
    @body body: OpenViewResult;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 400;
    @body body: ApiError;
  } | {
    @statusCode _: 422;
    @body body: ApiError;
  } | {
    @statusCode _: 410;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "views:write",
    roles: #["bot"],
  })
  @doc("""
Ответ на отправку формы

Закрывает форму сотруднику или показывает ему ошибки под полями. Метод работает только у бота, у которого не задан адрес исходящего вебхука и включена история событий. Такой бот получает событие `view_submit` из метода [История событий](GET /webhooks/events) и отвечает на него этим методом. Бот с адресом вебхука отвечает на сам вебхук, а вызов метода получает `410` с кодом `submit_expired`, даже если история событий у бота тоже включена.

Идентификаторы `view_id` и `submit_id` приходят в теле события. Ответить нужно в течение 5 секунд с момента отправки формы, иначе сотрудник увидит ошибку отправки, а значения полей сохранятся для повторной попытки.

Тело без поля `errors` закрывает форму как успешно отправленную, с полем `errors` — показывает текст ошибки под каждым названным полем.

Ответ принимается один раз. Повторный вызов с той же парой `view_id` и `submit_id`, как и опоздавший, получает `410` с кодом `submit_expired`. Если формы нет или её открыл другой бот, метод отвечает `404` с кодом `view_not_found`. Статус `503` значит, что ответ не дошёл до сотрудника: повторите вызов, пока не истекли 5 секунд.
""")
  @route("/{view_id}/submit_response")
  @post
  submitViewResponse(
    @doc("Идентификатор представления")
    @extension("example", "3f2b8c1e-7a4d-4e9b-9c2f-5d6a1b8e0f47")
    @path
    view_id: string,

    @body request: SubmitViewResponseRequest,
  ): {
    @statusCode _: 200;
    @body body: SubmitViewResponseResult;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 410;
    @body body: ApiError;
  } | {
    @statusCode _: 422;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  } | {
    @statusCode _: 503;
    @body body: ApiError;
  };
}

// ============================================================================
// Bot Operations
// ============================================================================

@tag("Bots")
interface BotOperations {
  @extension("x-requirements", #{
    scope: "bots:read",
  })
  @doc("""
Список ботов

Боты, которых вызывающий вправе настраивать: созданные им самим и те, чьи настройки открывают ему доступ к редактированию. Если создавать интеграции разрешено только администраторам, сотруднику без этой роли метод отвечает `403`, даже для его собственных ботов.

Параметр `query` отбирает ботов по части имени или ника, без опечаток. Токены ботов в списке не приходят: значение токена показывают один раз, а сами токены бота отдаёт [Список токенов бота](GET /bots/{id}/tokens).

Перечень всех ботов пространства, включая чужих, доступен владельцу пространства на тарифе «Корпорация» — [Список ботов пространства](GET /company/bots). Там чужие боты приходят с одними лишь именем и ником, остальные настройки скрыты.
""")
  @extension("x-paginated", true)
  @route("/bots")
  @get
  @opExample(#{
    returnType: #{
      _: 200,
      body: #{
        data: #[
          #{
            id: 1738816,
            name: "Бот задач",
            nickname: "tasks_bot",
            avatar_url: null,
            creator_id: 12,
            created_at: utcDateTime.fromISO("2025-05-15T14:30:00.000Z"),
            authorized_users_count: 3,
            last_used_at: utcDateTime.fromISO("2025-05-20T09:15:00.000Z"),
            webhook: #{
              name: "Бот задач",
              nickname: "tasks_bot",
              outgoing_url: "https://example.com/tasks/new",
              events: #[BotEventName.message_new],
              trigger_on: BotTriggerOn.commands,
              commands: #["/task"],
              scopes: #["messages:create"],
              template: "Заказ от {{ client }} на сумму {{ amount }} ₽",
              template_engine: BotTemplateEngine.liquid,
              challenge_key: "challenge",
              link_preview_enabled: true,
              ignore_self_messages: false,
              events_history_enabled: false,
              single_chat: false,
              can_edit: #[BotCanEdit.admin],
              who_can_add: BotWhoCanAdd.creator,

              kind: BotWebhookKind.simple,
              unfurl_domains: #[],
              last_request_at: utcDateTime.fromISO("2025-05-20T09:15:00.000Z"),
            },
            oauth_client_enabled: true,
            oauth_client: #{
              client_id: "aB3dE5fG7hJ9kL1mN3pQ5rS7tU9vW1xY",
              client_secret_preview: "dGhpc19p...ZWNy",
              confidential: true,
              redirect_uris: #["https://example.com/oauth/callback"],
              scopes: #["messages:read", "messages:create"],
            },
            promo: #{
              description: "Собирает сводку по задачам и присылает её в чат",
              published: true,
              promo_images: #[],
            },
            permissions: #{
              update_oauth_client: true,
              recreate_token: true,
              destroy: true,
            },
          }
        ],
        meta: #{
          paginate: #{
            next_page: "eyJpZCI6MTczODgxNn0",
          },
        },
      },
    },
  })
  listBots(
    @doc("Поисковая фраза для фильтрации ботов по имени или нику")
    @extension("example", "задач")
    @query query?: string,
    @doc("Количество возвращаемых сущностей за один запрос. Целое число вне допустимых значений заменяется ближайшей границей.")
    @query
    @extension("example", 1)
    @minValue(1)
    @maxValue(50)
    limit?: int32 = 50,
    @doc("Курсор для пагинации (из `meta.paginate.next_page`)")
    @extension("example", "eyJpZCI6MTczODgxNn0")
    @query cursor?: string
  ): {
    @statusCode _: 200;
    @body body: PaginatedDataResponse<BotResponse[]>;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 400;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "bots:write",
  })
  @doc("""
Новый бот

Создаёт бота в пространстве. По умолчанию бот получает входящий вебхук в своём формате и сразу отдаёт свой `access_token`. Сохраните токен при создании: тот же самый повторно не показывают, останется перевыпустить его методом [Ротация токена бота](POST /bots/{id}/recreate_token).

С `empty: true` создаётся пустой бот, как в интерфейсе: только имя и ник, без входящего вебхука и, если не передан `scopes`, без токена. Токены ему выпускают методом [Новый токен бота](POST /bots/{id}/tokens), а входящий вебхук включают полем `kind`.

Созданный бот ещё никуда не пишет. В беседу и канал он пишет только как участник, а добавляют его как сотрудника — методом [Добавление участников](POST /chats/{id}/members), передав `id` бота. В канале бот получает роль редактора. Личные сообщения и треды в открытых чатах членства не требуют.

Входящий вебхук бота отправляет сообщение сразу во все беседы и каналы, где бот состоит, поэтому набор его чатов и решает, куда оно попадёт. Токен для этого не нужен, достаточно адреса вебхука. Чтобы написать в один конкретный чат, берите метод [Новое сообщение](POST /messages) — вот там токен уже нужен.

Авторизацию от имени сотрудника можно включить сразу, передав `oauth_client`, а страницу в витрине заполнить в `promo`. У серверного клиента секрет приходит в `client_secret` один раз. Ссылку авторизации для кнопки собирает и код на токен обменивает сервер бота — по шагам в разделе [Получение токена](/guides/oauth/flow).

Бота с разворачиванием ссылок создаёт только администратор или владелец пространства: остальным — `400` с кодом `forbidden`. Если создавать интеграции разрешено только администраторам, остальным метод отвечает `403`.

Аватар боту ставят после создания методом [Загрузка аватара бота](PUT /bots/{id}/avatar).
""")
  @route("/bots")
  @post
  @opExample(#{
    parameters: #{
      request: #{
        webhook: #{
          name: "Бот задач",
          nickname: "tasks_bot",
          outgoing_url: "https://example.com/tasks/new",
          events: #[BotEventName.message_new],
          trigger_on: BotTriggerOn.commands,
          commands: #["/task"],
          scopes: #["messages:create"],
        },
        oauth_client: #{
          confidential: true,
          redirect_uris: #["https://example.com/oauth/callback"],
          scopes: #["messages:read", "messages:create"],
        },
      },
    },
    returnType: #{
      _: 201,
      body: #{
        data: #{
          id: 1738816,
          name: "Бот задач",
          nickname: "tasks_bot",
          avatar_url: null,
          creator_id: 12,
          created_at: utcDateTime.fromISO("2025-05-15T14:30:00.000Z"),
          authorized_users_count: 0,
          last_used_at: null,
          webhook: #{
            name: "Бот задач",
            nickname: "tasks_bot",
            outgoing_url: "https://example.com/tasks/new",
            events: #[BotEventName.message_new],
            trigger_on: BotTriggerOn.commands,
            commands: #["/task"],
            scopes: #["messages:create"],
            template: "Заказ от {{ client }} на сумму {{ amount }} ₽",
            template_engine: BotTemplateEngine.liquid,
            challenge_key: "challenge",
            link_preview_enabled: true,
            ignore_self_messages: false,
            events_history_enabled: false,
            single_chat: false,
            can_edit: #[BotCanEdit.admin],
            who_can_add: BotWhoCanAdd.creator,

            kind: BotWebhookKind.simple,
            unfurl_domains: #[],
            last_request_at: null,
            url: "https://api.pachca.com/webhooks/01JAXK7R3B5Y8Q2W4E6T9V1N3M",
            secret_token: "pachca_wh_3pX9vQ2mL7rT5yW8kN4bH6jF1dS0aZcVxE2uI9oP7qR3tY5wK8nM4gB6hJ1lD0fA",
            last_request_body: null,
          },
          oauth_client_enabled: true,
          oauth_client: #{
            client_id: "aB3dE5fG7hJ9kL1mN3pQ5rS7tU9vW1xY",
            client_secret_preview: "dGhpc19p...ZWNy",
            confidential: true,
            redirect_uris: #["https://example.com/oauth/callback"],
            scopes: #["messages:read", "messages:create"],
          },
          promo: #{
            description: null,
            published: false,
            promo_images: #[],
          },
          permissions: #{
            update_oauth_client: true,
            recreate_token: true,
            destroy: true,
          },
          client_secret: "dGhpc19pc19ub3RfYV9yZWFsX3NlY3JldA",
          access_token: "bm90X2FfcmVhbF90b2tlbg",
        },
      },
    },
  })
  createBot(@body request: BotCreateRequest): {
    @statusCode _: 201;
    @body body: DataResponse<BotCreateResponse>;
  } | {
    @statusCode _: 400;
    @body body: ApiError;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "bots:read",
  })
  @doc("""
Информация о боте

Настройки бота. Токен в ответе не приходит — его показывают один раз при создании бота и при вызове метода [Ротация токена бота](POST /bots/{id}/recreate_token). Токены бота отдаёт [Список токенов бота](GET /bots/{id}/tokens).

Метод отдаёт только тех ботов, которых вызывающий вправе настраивать: своих, а также чужих, если настройки бота открывают доступ администраторам пространства или владельцам и администраторам бесед и каналов, где бот состоит. На остальных метод ответит `403`. Если создавать интеграции разрешено только администраторам, сотруднику без этой роли метод отвечает `403`, даже для его собственных ботов.

Токену со скоупом `bots:write` метод отвечает и без `bots:read`. Если у токена есть скоуп `bots:write` и вы можете управлять токенами бота (`permissions.recreate_token`), в `webhook` приходят адрес входящего вебхука `url`, секрет подписи `secret_token` и тело последнего запроса на входящий вебхук `last_request_body`.

Перечень всех ботов пространства, включая чужих, доступен владельцу пространства на тарифе «Корпорация» — [Список ботов пространства](GET /company/bots).
""")
  @route("/bots/{id}")
  @get
  @opExample(#{
    parameters: #{
      id: 1738816,
    },
    returnType: #{
      _: 200,
      body: #{
        data: #{
          id: 1738816,
          name: "Бот задач",
          nickname: "tasks_bot",
          avatar_url: null,
          creator_id: 12,
          created_at: utcDateTime.fromISO("2025-05-15T14:30:00.000Z"),
          authorized_users_count: 3,
          last_used_at: utcDateTime.fromISO("2025-05-20T09:15:00.000Z"),
          webhook: #{
            name: "Бот задач",
            nickname: "tasks_bot",
            outgoing_url: "https://example.com/tasks/new",
            events: #[BotEventName.message_new],
            trigger_on: BotTriggerOn.commands,
            commands: #["/task"],
            scopes: #["messages:create"],
            template: "Заказ от {{ client }} на сумму {{ amount }} ₽",
            template_engine: BotTemplateEngine.liquid,
            challenge_key: "challenge",
            link_preview_enabled: true,
            ignore_self_messages: false,
            events_history_enabled: false,
            single_chat: false,
            can_edit: #[BotCanEdit.admin],
            who_can_add: BotWhoCanAdd.creator,

            kind: BotWebhookKind.simple,
            unfurl_domains: #[],
            last_request_at: utcDateTime.fromISO("2025-05-20T09:15:00.000Z"),
            url: "https://api.pachca.com/webhooks/01JAXK7R3B5Y8Q2W4E6T9V1N3M",
            secret_token: "pachca_wh_3pX9vQ2mL7rT5yW8kN4bH6jF1dS0aZcVxE2uI9oP7qR3tY5wK8nM4gB6hJ1lD0fA",
            last_request_body: "{\"client\": \"ООО Ромашка\", \"amount\": 15000}",
          },
          oauth_client_enabled: true,
          oauth_client: #{
            client_id: "aB3dE5fG7hJ9kL1mN3pQ5rS7tU9vW1xY",
            client_secret_preview: "dGhpc19p...ZWNy",
            confidential: true,
            redirect_uris: #["https://example.com/oauth/callback"],
            scopes: #["messages:read", "messages:create"],
          },
          promo: #{
            description: "Собирает сводку по задачам и присылает её в чат",
            published: true,
            promo_images: #[],
          },
          permissions: #{
            update_oauth_client: true,
            recreate_token: true,
            destroy: true,
          },
        },
      },
    },
  })
  getBot(
    @doc("Идентификатор бота")
    @extension("example", 1738816)
    @path id: int32
  ): {
    @statusCode _: 200;
    @body body: DataResponse<BotResponse>;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "bots:write",
  })
  @doc("""
Редактирование бота

Меняет настройки бота: перезаписываются только переданные поля.

Команды, скоупы, события, домены разворачивания ссылок и роли редактирования заменяются переданным списком целиком. Скоупы относятся к основному токену бота — тому, что без имени, а если такого нет, к самому старому — и применяются к нему сразу, перевыпускать его не нужно. Права отдельного токена меняет [Изменение токена бота](PUT /bots/{id}/tokens/{token_id}).

Когда `oauth_client` делает клиента серверным, его секрет приходит в `client_secret` один раз. Ссылку авторизации для кнопки собирает и код на токен обменивает сервер бота — по шагам в разделе [Получение токена](/guides/oauth/flow). Страницу в витрине задаёт `promo`, пока авторизация включена.

Только администратор или владелец пространства включает и выключает событие `message_link_shared`, включает режим `trigger_on: unfurl`, а у бота с одним из них меняет домены и адрес вебхука и включает историю событий.

Если изменение лишает бота права состоять в тегах (`single_chat: true` или `who_can_add` со значением `creator` или `creator_admin`), он выходит из всех тегов и из чатов, куда попал через них, а в чатах, куда его добавили напрямую, остаётся. Подробнее — в разделе [Бот в тегах](/guides/bots/settings#bot-v-tegah).

Имя бота, авторизацию от имени сотрудника и страницу в витрине меняют только его создатель и администратор пространства, если настройки бота открывают администраторам доступ к редактированию. Остальные настройки нельзя менять у бота, настройки которого вам недоступны (поле «Кто может редактировать настройки бота» на вкладке «Основное»). Если создавать интеграции разрешено только администраторам, сотруднику без этой роли метод отвечает `403`, даже для его собственных ботов.

Аватар бота ставят и убирают отдельные методы [Загрузка аватара бота](PUT /bots/{id}/avatar) и [Удаление аватара бота](DELETE /bots/{id}/avatar).
""")
  @route("/bots/{id}")
  @put
  updateBot(
    @doc("Идентификатор бота")
    @extension("example", 1738816)
    @path id: int32,
    @body request: BotUpdateRequest
  ): {
    @statusCode _: 200;
    @body body: DataResponse<BotResponse>;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 400;
    @body body: ApiError;
  } | {
    @statusCode _: 422;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "bots:write",
  })
  @doc("""
Удаление бота

Убирает бота из пространства насовсем. Все токены бота сразу перестают работать, как и авторизации, выданные ему сотрудниками. Бот исключается из всех чатов, его вебхуки удаляются, страница в витрине тоже.

Удаление доступно создателю бота, а также администратору пространства, если настройки бота открывают администраторам доступ к редактированию. Владельцы и администраторы чатов удалять бота не могут, даже если им разрешено его редактировать. Если создавать интеграции разрешено только администраторам, сотруднику без этой роли метод отвечает `403`, даже для его собственных ботов.

Бот приложения удаляется только вместе с приложением: метод отвечает `400` с кодом `invalid`.
""")
  @route("/bots/{id}")
  @delete
  deleteBot(
    @doc("Идентификатор бота")
    @extension("example", 1738816)
    @path id: int32
  ): {
    @statusCode _: 204;
  } | {
    @statusCode _: 400;
    @body body: ApiError;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "bots:write",
  })
  @doc("""
Загрузка аватара бота

Ставит или заменяет аватар бота. Менять его может тот, кому доступно [Редактирование бота](PUT /bots/{id}).

Файл передаётся в формате `multipart/form-data`, в ответе приходит только ссылка на новое изображение. Принимаются `jpg`, `jpeg`, `png` и `gif`, любой `gif` — не больше 2 МБ, картинка уменьшается до 1024 на 1024 пикселя, а `png` сохраняется как `jpg` на белом фоне. Прозрачным остаётся только небольшой `png`: до 100 КБ и не больше 256 пикселей по каждой стороне либо легче 10 КБ. Файл, который не открывается как изображение, сторона больше 16 384 пикселей, больше 64 млн пикселей всего и `gif` длиннее 200 кадров отвечают `400`.

Уменьшенная копия приходит в поле `avatar_url` бота, например в методе [Информация о боте](GET /bots/{id}).

Аватар бота приложения этот метод не меняет и отвечает `400` с кодом `invalid`.
""")
  @route("/bots/{id}/avatar")
  @put
  updateBotAvatar(
    @doc("Идентификатор бота")
    @extension("example", 1738816)
    @path id: int32,
    @multipartBody body: {
      @doc("Файл изображения для аватара")
      image: HttpPart<bytes>;
    }
  ): {
    @statusCode _: 200;
    @body body: DataResponse<AvatarData>;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 400;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  } | {
    @statusCode _: 422;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "bots:write",
  })
  @doc("""
Удаление аватара бота

Убирает аватар бота. Доступно тому же, кому доступна [Загрузка аватара бота](PUT /bots/{id}/avatar).

Если аватара не было, ответ всё равно `204`.

Аватар бота приложения этот метод не убирает и отвечает `400` с кодом `invalid`.
""")
  @route("/bots/{id}/avatar")
  @delete
  deleteBotAvatar(
    @doc("Идентификатор бота")
    @extension("example", 1738816)
    @path id: int32
  ): {
    @statusCode _: 204;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 400;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "bot_self:webhook:write",
  })
  @doc("""
Саморегистрация вебхука бота

Метод позволяет боту самостоятельно изменить `URL` своего исходящего вебхука своим же токеном — без участия администратора и без знания собственного `id`. Меняется вебхук того бота, которому принадлежит токен. Пустая строка в `outgoing_url` стирает адрес: события перестают приходить на URL, а при включённой истории событий продолжают сохраняться в ней.

Адрес бота с разворачиванием ссылок (событие `message_link_shared` или режим `trigger_on: unfurl`) меняет только администратор или владелец пространства методом [Редактирование бота](PUT /bots/{id}). Такому боту этот метод отвечает `400` с кодом `forbidden` на любой новый адрес, в том числе на пустую строку.

Вебхук бота приложения меняет только загрузка версии приложения: новый адрес отвечает `400` с кодом `invalid`.
""")
  @route("/bot/webhook")
  @put
  @opExample(#{
    parameters: #{
      request: #{
        webhook: #{
          outgoing_url: "https://example.com/tasks/new",
        },
      },
    },
    returnType: #{
      _: 200,
      body: #{
        data: #{
          id: 1738816,
          oauth_client: #{
            client_id: "aB3dE5fG7hJ9kL1mN3pQ5rS7tU9vW1xY",
            client_secret_preview: "dGhpc19p...ZWNy",
            confidential: true,
            redirect_uris: #["https://example.com/oauth/callback"],
            scopes: #["messages:read", "messages:create"],
          },
          webhook: #{
            name: "Бот задач",
            nickname: "tasks_bot",
            outgoing_url: "https://example.com/tasks/new",
            events: #[BotEventName.message_new],
            trigger_on: BotTriggerOn.commands,
            commands: #["/task"],
            scopes: #["messages:create"],
            template: "Заказ от {{ client }} на сумму {{ amount }} ₽",
            template_engine: BotTemplateEngine.liquid,
            challenge_key: "challenge",
            link_preview_enabled: true,
            ignore_self_messages: false,
            events_history_enabled: false,
            single_chat: false,
            can_edit: #[BotCanEdit.admin],
            who_can_add: BotWhoCanAdd.creator,
          },
        },
      },
    },
  })
  selfUpdateBotWebhook(@body request: BotWebhookSelfUpdateRequest): {
    @statusCode _: 200;
    @body body: DataResponse<BotSelfResponse>;
  } | {
    @statusCode _: 400;
    @body body: ApiError;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 422;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "bots:write",
  })
  @doc("""
Ротация токена бота

Метод генерирует боту новый `access_token` и сразу инвалидирует прежний. Используйте его при компрометации токена или плановой ротации секрета в `CI`.

Перевыпускается основной токен бота — тот, что без имени, а если такого нет, самый старый. Прежний токен удаляется, а новый создаётся с новым идентификатором и без имени. Метод [Перевыпуск токена бота](POST /bots/{id}/tokens/{token_id}/reissue) сохраняет имя и идентификатор токена и меняет одно значение: так перевыпускают отдельный токен и основной токен с именем.

Новый токен возвращается в ответе только один раз — сохраните его сразу. Права у него те же: скоупы переносятся с прежнего токена. Если у бота нет ни одного токена, новый основной токен получает набор прав по умолчанию. В `webhook` ответа приходят адрес входящего вебхука `url`, секрет подписи `secret_token` и тело последнего запроса на входящий вебхук `last_request_body`.

Ротация доступна создателю бота, а также администратору пространства, если настройки бота открывают администраторам доступ к редактированию. Владелец чата, где состоит бот, ротировать токен не может, даже когда остальные настройки бота ему открыты. Если создавать интеграции разрешено только администраторам, сотруднику без этой роли метод отвечает `403`, даже для его собственных ботов.

У бота приложения токен и права меняет только загрузка версии приложения: метод отвечает `400` с кодом `invalid`.
""")
  @route("/bots/{id}/recreate_token")
  @post
  @opExample(#{
    parameters: #{
      id: 1738816,
    },
    returnType: #{
      _: 200,
      body: #{
        data: #{
          id: 1738816,
          name: "Бот задач",
          nickname: "tasks_bot",
          avatar_url: null,
          creator_id: 12,
          created_at: utcDateTime.fromISO("2025-05-15T14:30:00.000Z"),
          authorized_users_count: 3,
          last_used_at: utcDateTime.fromISO("2025-05-20T09:15:00.000Z"),
          webhook: #{
            name: "Бот задач",
            nickname: "tasks_bot",
            outgoing_url: "https://example.com/tasks/new",
            events: #[BotEventName.message_new],
            trigger_on: BotTriggerOn.commands,
            commands: #["/task"],
            scopes: #["messages:create"],
            template: "Заказ от {{ client }} на сумму {{ amount }} ₽",
            template_engine: BotTemplateEngine.liquid,
            challenge_key: "challenge",
            link_preview_enabled: true,
            ignore_self_messages: false,
            events_history_enabled: false,
            single_chat: false,
            can_edit: #[BotCanEdit.admin],
            who_can_add: BotWhoCanAdd.creator,

            kind: BotWebhookKind.simple,
            unfurl_domains: #[],
            last_request_at: utcDateTime.fromISO("2025-05-20T09:15:00.000Z"),
            url: "https://api.pachca.com/webhooks/01JAXK7R3B5Y8Q2W4E6T9V1N3M",
            secret_token: "pachca_wh_3pX9vQ2mL7rT5yW8kN4bH6jF1dS0aZcVxE2uI9oP7qR3tY5wK8nM4gB6hJ1lD0fA",
            last_request_body: "{\"client\": \"ООО Ромашка\", \"amount\": 15000}",
          },
          oauth_client_enabled: true,
          oauth_client: #{
            client_id: "aB3dE5fG7hJ9kL1mN3pQ5rS7tU9vW1xY",
            client_secret_preview: "dGhpc19p...ZWNy",
            confidential: true,
            redirect_uris: #["https://example.com/oauth/callback"],
            scopes: #["messages:read", "messages:create"],
          },
          promo: #{
            description: "Собирает сводку по задачам и присылает её в чат",
            published: true,
            promo_images: #[],
          },
          permissions: #{
            update_oauth_client: true,
            recreate_token: true,
            destroy: true,
          },
          access_token: "bm90X2FfcmVhbF90b2tlbg",
        },
      },
    },
  })
  recreateBotToken(
    @doc("Идентификатор бота")
    @extension("example", 1738816)
    @path id: int32
  ): {
    @statusCode _: 200;
    @body body: DataResponse<BotCreateResponse>;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "bot_self:write",
  })
  @doc("""
Ротация собственного токена бота

Метод позволяет боту сгенерировать себе новый `access_token` своим же токеном — без участия администратора и без знания собственного `id`.

Перевыпускается основной токен бота — тот, что без имени, а если такого нет, самый старый, и он инвалидируется сразу. Новый основной токен создаётся с новым идентификатором и без имени. Если бот ходит отдельным токеном, этот токен остаётся прежним.

Новый токен возвращается в ответе один раз — обязательно сохраните его, иначе бот потеряет доступ к API. Скоупы переносятся с прежнего токена.

У бота приложения токен и права меняет только загрузка версии приложения: метод отвечает `400` с кодом `invalid`.
""")
  @route("/bot/recreate_token")
  @post
  @opExample(#{
    returnType: #{
      _: 200,
      body: #{
        data: #{
          id: 1738816,
          oauth_client: #{
            client_id: "aB3dE5fG7hJ9kL1mN3pQ5rS7tU9vW1xY",
            client_secret_preview: "dGhpc19p...ZWNy",
            confidential: true,
            redirect_uris: #["https://example.com/oauth/callback"],
            scopes: #["messages:read", "messages:create"],
          },
          webhook: #{
            name: "Бот задач",
            nickname: "tasks_bot",
            outgoing_url: "https://example.com/tasks/new",
            events: #[BotEventName.message_new],
            trigger_on: BotTriggerOn.commands,
            commands: #["/task"],
            scopes: #["messages:create"],
            template: "Заказ от {{ client }} на сумму {{ amount }} ₽",
            template_engine: BotTemplateEngine.liquid,
            challenge_key: "challenge",
            link_preview_enabled: true,
            ignore_self_messages: false,
            events_history_enabled: false,
            single_chat: false,
            can_edit: #[BotCanEdit.admin],
            who_can_add: BotWhoCanAdd.creator,
          },
          access_token: "bm90X2FfcmVhbF90b2tlbg",
        },
      },
    },
  })
  selfRecreateBotToken(): {
    @statusCode _: 200;
    @body body: DataResponse<BotSelfTokenResponse>;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "bots:read",
  })
  @doc("""
Список токенов бота

Действующие токены бота: основной, выпущенный вместе с ботом, и отдельные — со своим именем и правами. Значение токена здесь замаскировано: полностью его показывают один раз, при выпуске и перевыпуске.

Работать с токенами бота могут только его создатель и администратор пространства, если настройки бота открывают администраторам доступ к редактированию. Владельцу чата с ботом метод отвечает `403`, даже когда остальные настройки бота ему открыты. Если создавать интеграции разрешено только администраторам, сотруднику без этой роли метод отвечает `403`, даже для его собственных ботов.
""")
  @extension("x-paginated", true)
  @route("/bots/{id}/tokens")
  @get
  @opExample(#{
    parameters: #{
      id: 1738816,
    },
    returnType: #{
      _: 200,
      body: #{
        data: #[
          #{
            id: 4827,
            token: "cH5kR9mN...x7Qp",
            name: "Сервер уведомлений",
            user_id: 1738816,
            scopes: #["messages:create", "chats:read"],
            created_at: utcDateTime.fromISO("2025-01-15T10:30:00.000Z"),
            revoked_at: null,
            expires_in: null,
            last_used_at: utcDateTime.fromISO("2025-02-24T14:20:00.000Z"),
            authorized_at: null,
          }
        ],
        meta: #{
          paginate: #{
            next_page: "eyJpZCI6NDgyN30",
          },
        },
      },
    },
  })
  listBotTokens(
    @doc("Идентификатор бота")
    @extension("example", 1738816)
    @path id: int32,
    @doc("Количество возвращаемых сущностей за один запрос. Целое число вне допустимых значений заменяется ближайшей границей.")
    @query
    @extension("example", 1)
    @minValue(1)
    @maxValue(50)
    limit?: int32 = 50,
    @doc("Курсор для пагинации (из `meta.paginate.next_page`)")
    @extension("example", "eyJpZCI6NDgyN30")
    @query cursor?: string
  ): {
    @statusCode _: 200;
    @body body: PaginatedDataResponse<BotAccessToken[]>;
  } | {
    @statusCode _: 400;
    @body body: ApiError;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "bots:write",
  })
  @doc("""
Новый токен бота

Выпускает боту ещё один токен со своим именем и правами. Токенов у бота может быть несколько: например, отдельный на каждый сервис, чтобы отзывать их по одному.

Значение токена приходит в ответе один раз — сохраните его сразу. Токен бессрочный и работает, пока его не удалят.

Права выбирают из тех, что можно выдать боту: их перечисляет [Каталог прав бота](GET /bots/{id}/scopes). На право не из каталога метод отвечает `400`. Без `scopes` токен выпускается без прав.

Работать с токенами бота могут только его создатель и администратор пространства, если настройки бота открывают администраторам доступ к редактированию. Владельцу чата с ботом метод отвечает `403`, даже когда остальные настройки бота ему открыты. Если создавать интеграции разрешено только администраторам, сотруднику без этой роли метод отвечает `403`, даже для его собственных ботов.

У бота приложения токен и права меняет только загрузка версии приложения: метод отвечает `400` с кодом `invalid`.
""")
  @route("/bots/{id}/tokens")
  @post
  @opExample(#{
    parameters: #{
      id: 1738816,
      request: #{
        name: "Сервер уведомлений",
        scopes: #["messages:create", "chats:read"],
      },
    },
    returnType: #{
      _: 201,
      body: #{
        data: #{
          id: 4827,
          token: "bm90X2FfcmVhbF90b2tlbg",
          name: "Сервер уведомлений",
          user_id: 1738816,
          scopes: #["messages:create", "chats:read"],
          created_at: utcDateTime.fromISO("2025-01-15T10:30:00.000Z"),
          revoked_at: null,
          expires_in: null,
          last_used_at: null,
          authorized_at: null,
        },
      },
    },
  })
  createBotToken(
    @doc("Идентификатор бота")
    @extension("example", 1738816)
    @path id: int32,
    @body request: BotTokenCreateRequest
  ): {
    @statusCode _: 201;
    @body body: DataResponse<BotAccessToken>;
  } | {
    @statusCode _: 400;
    @body body: ApiError;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "bots:write",
  })
  @doc("""
Изменение токена бота

Меняет имя или права токена. Новые права действуют сразу: перевыпускать токен не нужно, его значение остаётся прежним. Права заменяются переданным списком целиком.

Работать с токенами бота могут только его создатель и администратор пространства, если настройки бота открывают администраторам доступ к редактированию. Владельцу чата с ботом метод отвечает `403`, даже когда остальные настройки бота ему открыты. Если создавать интеграции разрешено только администраторам, сотруднику без этой роли метод отвечает `403`, даже для его собственных ботов.

У бота приложения токен и права меняет только загрузка версии приложения: метод отвечает `400` с кодом `invalid`.
""")
  @route("/bots/{id}/tokens/{token_id}")
  @put
  @opExample(#{
    parameters: #{
      id: 1738816,
      token_id: 4827,
      request: #{
        name: "Сервер уведомлений",
        scopes: #["messages:create", "chats:read"],
      },
    },
    returnType: #{
      _: 200,
      body: #{
        data: #{
          id: 4827,
          token: "cH5kR9mN...x7Qp",
          name: "Сервер уведомлений",
          user_id: 1738816,
          scopes: #["messages:create", "chats:read"],
          created_at: utcDateTime.fromISO("2025-01-15T10:30:00.000Z"),
          revoked_at: null,
          expires_in: null,
          last_used_at: utcDateTime.fromISO("2025-02-24T14:20:00.000Z"),
          authorized_at: null,
        },
      },
    },
  })
  updateBotToken(
    @doc("Идентификатор бота")
    @extension("example", 1738816)
    @path id: int32,
    @doc("Идентификатор токена")
    @extension("example", 4827)
    @path token_id: int64,
    @body request: BotTokenUpdateRequest
  ): {
    @statusCode _: 200;
    @body body: DataResponse<BotAccessToken>;
  } | {
    @statusCode _: 400;
    @body body: ApiError;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "bots:write",
  })
  @doc("""
Перевыпуск токена бота

Заменяет значение токена новым: прежнее сразу перестаёт работать, имя и права остаются. Новое значение приходит в ответе один раз — сохраните его сразу.

Метод нужен, когда токен утёк или его меняют по плану. Основной токен бота перевыпускает и [Ротация токена бота](POST /bots/{id}/recreate_token).

Работать с токенами бота могут только его создатель и администратор пространства, если настройки бота открывают администраторам доступ к редактированию. Владельцу чата с ботом метод отвечает `403`, даже когда остальные настройки бота ему открыты. Если создавать интеграции разрешено только администраторам, сотруднику без этой роли метод отвечает `403`, даже для его собственных ботов.

У бота приложения токен и права меняет только загрузка версии приложения: метод отвечает `400` с кодом `invalid`.
""")
  @route("/bots/{id}/tokens/{token_id}/reissue")
  @post
  @opExample(#{
    parameters: #{
      id: 1738816,
      token_id: 4827,
    },
    returnType: #{
      _: 200,
      body: #{
        data: #{
          id: 4827,
          token: "bm90X2FfcmVhbF90b2tlbg",
          name: "Сервер уведомлений",
          user_id: 1738816,
          scopes: #["messages:create", "chats:read"],
          created_at: utcDateTime.fromISO("2025-01-15T10:30:00.000Z"),
          revoked_at: null,
          expires_in: null,
          last_used_at: utcDateTime.fromISO("2025-02-24T14:20:00.000Z"),
          authorized_at: null,
        },
      },
    },
  })
  reissueBotToken(
    @doc("Идентификатор бота")
    @extension("example", 1738816)
    @path id: int32,
    @doc("Идентификатор токена")
    @extension("example", 4827)
    @path token_id: int64
  ): {
    @statusCode _: 200;
    @body body: DataResponse<BotAccessToken>;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "bots:write",
  })
  @doc("""
Удаление токена бота

Удаляет токен: запросы с ним сразу перестают проходить. Остальные токены бота продолжают работать.

Работать с токенами бота могут только его создатель и администратор пространства, если настройки бота открывают администраторам доступ к редактированию. Владельцу чата с ботом метод отвечает `403`, даже когда остальные настройки бота ему открыты. Если создавать интеграции разрешено только администраторам, сотруднику без этой роли метод отвечает `403`, даже для его собственных ботов.

Основной токен бота приложения удалить нельзя: метод отвечает `400` с кодом `invalid`.
""")
  @route("/bots/{id}/tokens/{token_id}")
  @delete
  deleteBotToken(
    @doc("Идентификатор бота")
    @extension("example", 1738816)
    @path id: int32,
    @doc("Идентификатор токена")
    @extension("example", 4827)
    @path token_id: int64
  ): {
    @statusCode _: 204;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "bots:read",
  })
  @doc("""
Каталог прав бота

Права, которые можно выдать этому боту: его токенам и авторизации от имени сотрудника. У каждого права есть описание, категория и готовые наборы, в которые оно входит, как при выборе прав в интерфейсе.

Каталог доступен тем же, кто видит токены бота: создателю бота, а также администратору пространства, если настройки бота открывают администраторам доступ к редактированию.
""")
  @route("/bots/{id}/scopes")
  @get
  @opExample(#{
    parameters: #{
      id: 1738816,
    },
    returnType: #{
      _: 200,
      body: #{
        scopes: #[
          #{
            id: "messages:create",
            title: "Отправка сообщений",
            group: "messages",
            preset: #["admin"],
          }
        ],
        groups: #[
          #{
            id: "messages",
            title: "Сообщения",
            description: "Работа с сообщениями",
          }
        ],
        presets: #[
          #{
            id: "read-only",
            title: "Только чтение",
          },
          #{
            id: "admin",
            title: "Администратор",
          }
        ],
      },
    },
  })
  getBotScopes(
    @doc("Идентификатор бота")
    @extension("example", 1738816)
    @path id: int32
  ): {
    @statusCode _: 200;
    @body body: BotScopeCatalog;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "bots:write",
  })
  @doc("""
Ротация секрета клиента

Выпускает новый `client_secret` для авторизации от имени сотрудника. Прежний секрет перестаёт работать сразу, поэтому сначала подготовьте бота к замене. Уже выданные авторизации и полученные токены продолжают работать.

Новый секрет приходит в `client_secret` один раз. Метод работает только у бота с включённой авторизацией и серверным клиентом (`confidential: true`), иначе отвечает `400` с кодом `invalid`. В `webhook` ответа приходят адрес входящего вебхука `url`, секрет подписи `secret_token` и тело последнего запроса на входящий вебхук `last_request_body`.

Ротация доступна создателю бота, а также администратору пространства, если настройки бота открывают администраторам доступ к редактированию. Если создавать интеграции разрешено только администраторам, сотруднику без этой роли метод отвечает `403`, даже для его собственных ботов.

Секрет клиента у бота приложения этот метод не меняет и отвечает `400` с кодом `invalid`.
""")
  @route("/bots/{id}/rotate_client_secret")
  @post
  @opExample(#{
    parameters: #{
      id: 1738816,
    },
    returnType: #{
      _: 200,
      body: #{
        data: #{
          id: 1738816,
          name: "Бот задач",
          nickname: "tasks_bot",
          avatar_url: null,
          creator_id: 12,
          created_at: utcDateTime.fromISO("2025-05-15T14:30:00.000Z"),
          authorized_users_count: 3,
          last_used_at: utcDateTime.fromISO("2025-05-20T09:15:00.000Z"),
          webhook: #{
            name: "Бот задач",
            nickname: "tasks_bot",
            outgoing_url: "https://example.com/tasks/new",
            events: #[BotEventName.message_new],
            trigger_on: BotTriggerOn.commands,
            commands: #["/task"],
            scopes: #["messages:create"],
            template: "Заказ от {{ client }} на сумму {{ amount }} ₽",
            template_engine: BotTemplateEngine.liquid,
            challenge_key: "challenge",
            link_preview_enabled: true,
            ignore_self_messages: false,
            events_history_enabled: false,
            single_chat: false,
            can_edit: #[BotCanEdit.admin],
            who_can_add: BotWhoCanAdd.creator,

            kind: BotWebhookKind.simple,
            unfurl_domains: #[],
            last_request_at: utcDateTime.fromISO("2025-05-20T09:15:00.000Z"),
            url: "https://api.pachca.com/webhooks/01JAXK7R3B5Y8Q2W4E6T9V1N3M",
            secret_token: "pachca_wh_3pX9vQ2mL7rT5yW8kN4bH6jF1dS0aZcVxE2uI9oP7qR3tY5wK8nM4gB6hJ1lD0fA",
            last_request_body: "{\"client\": \"ООО Ромашка\", \"amount\": 15000}",
          },
          oauth_client_enabled: true,
          oauth_client: #{
            client_id: "aB3dE5fG7hJ9kL1mN3pQ5rS7tU9vW1xY",
            client_secret_preview: "dGhpc19p...ZWNy",
            confidential: true,
            redirect_uris: #["https://example.com/oauth/callback"],
            scopes: #["messages:read", "messages:create"],
          },
          promo: #{
            description: "Собирает сводку по задачам и присылает её в чат",
            published: true,
            promo_images: #[],
          },
          permissions: #{
            update_oauth_client: true,
            recreate_token: true,
            destroy: true,
          },
          client_secret: "dGhpc19pc19ub3RfYV9yZWFsX3NlY3JldA",
        },
      },
    },
  })
  rotateBotClientSecret(
    @doc("Идентификатор бота")
    @extension("example", 1738816)
    @path id: int32
  ): {
    @statusCode _: 200;
    @body body: DataResponse<BotResponse>;
  } | {
    @statusCode _: 400;
    @body body: ApiError;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "webhooks:events:read",
    roles: #["bot"],
  })
  @doc("""
История событий

Журнал событий бота: то же самое, что уходит в исходящий вебхук, но забирается запросом. Метод нужен, когда принимать вебхуки на свой адрес нельзя — обработчик недоступен из интернета, поднимается не всегда или пишется прямо сейчас.

Журнал ведётся, только когда в настройках бота включён пункт «Сохранять историю событий» на вкладке «Исходящий вебхук». Адрес вебхука при этом можно не указывать вовсе, а если он указан, событие и уедет на него, и ляжет в журнал.

Метод работает только с токеном бота: у личного токена своего журнала нет. События отдаются от новых к старым, идентификатор события — строка, а не число.

Сам журнал не очищается: обработанные события удаляйте методом [Удаление события истории](DELETE /webhooks/events/{id}), иначе они придут снова при повторном запросе.

Журнал у бота один на всех, кто ходит его токеном: сервер бота, поток событий, команда CLI `pachca bots listen-events`. События, которые вы только просматриваете, оставляйте в журнале для них.

Те же события можно получать сразу, как они происходят, по ссылке из метода [Поток событий](GET /webhooks/events/stream).
""")
  @extension("x-paginated", true)
  @route("/webhooks/events")
  @get
  getWebhookEvents(
    @doc("Количество возвращаемых сущностей за один запрос. Целое число вне допустимых значений заменяется ближайшей границей.")
    @query
    @extension("example", 1)
    @minValue(1)
    @maxValue(50)
    limit?: int32 = 50,
    
    @doc("Курсор для пагинации (из `meta.paginate.next_page` или `meta.paginate.prev_page`)")
    @extension("example", "eyJpZCI6MTAsImRpciI6ImFzYyJ9")
    @query cursor?: string
  ): {
    @statusCode _: 200;
    @body body: PaginatedDataResponse<WebhookEvent[]>;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 400;
    @body body: ApiError;
  } | {
    @statusCode _: 422;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "webhooks:events:read",
    roles: #["bot"],
  })
  @doc("""
Поток событий

Ссылка, по которой события бота приходят сразу, как они происходят, в формате Server-Sent Events. Это те же события, что ложатся в [Историю событий](GET /webhooks/events). Поток подходит боту, который не принимает вебхуки на свой адрес, но должен отвечать быстро, например на нажатие кнопки или отправку формы.

Поток работает, только когда в настройках бота включён пункт «Сохранять историю событий». Если пункт выключен или поток недоступен, метод отвечает `404` без тела. Метод работает только с токеном бота.

Ссылку открывают без токена, например через `EventSource` или `curl -N`: доступ даёт сама ссылка, поэтому храните её как секрет. Каждое событие приходит сообщением SSE без имени, в нём запись истории с полями `id`, `event_type`, `payload` и `created_at`. Служебные сообщения приходят именованными событиями SSE и отличаются полем `type`: `confirm_subscription` подтверждает подписку, а `disconnect` сообщает, что сервер закрыл подключение.

Ссылка действует от одного до двух часов, до `expires_at`. В этот момент сервер присылает по ней `disconnect` и закрывает подключение, а `EventSource` после него сам не переподключается. Запрос в пределах того же часа по UTC возвращает ту же ссылку, а запрос в последний час перед `expires_at` даёт новую. Меняйте ссылку примерно за пять минут до `expires_at`: подключитесь по новой, пока работает старая, и закройте старое подключение, когда новое подтвердит подписку. Если `disconnect` всё же пришёл, получите новую ссылку и подключитесь заново.

Чтобы ничего не пропустить, после каждого подключения, в том числе после переподключения и смены ссылки, дождитесь подтверждения подписки и только потом прочитайте [Историю событий](GET /webhooks/events). Доставка в поток не гарантирована: обработанные события всё равно удаляйте методом [Удаление события истории](DELETE /webhooks/events/{id}), а повторы отсекайте по `id`. Если у бота есть адрес вебхука и запись удалена до повторной доставки на него, повтор приходит в поток ещё раз с новым `id`: такие повторы отсекают по ключу из `payload`, как в разделе [Идемпотентная обработка](/guides/webhook/handler#idempotentnaya-obrabotka). Подробнее — в разделе [События в реальном времени](/guides/webhook/polling#sobytiya-v-realnom-vremeni).
""")
  @extension("x-mcp-skip", "The answer is a link for a program to hold open as a stream of events. A model holds no connection, and the link, which lets whoever has it read the bot’s events with no token, would only sit in its context.")
  @route("/webhooks/events/stream")
  @get
  getWebhookEventsStream(): {
    @statusCode _: 200;
    @body body: DataResponse<WebhookEventsStream>;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "webhooks:events:delete",
    roles: #["bot"],
  })
  @doc("""
Удаление события истории

Убирает событие из журнала бота. Разбирая журнал, удаляйте событие сразу после обработки: журнал не очищается сам, и всё, что осталось, придёт снова при повторном запросе.

Метод работает только с токеном того бота, которому принадлежит событие. Журнал у бота один на всех, кто ходит его токеном, поэтому удаляйте только события, которые обработал ваш код.
""")
  @route("/webhooks/events/{id}")
  @delete

  deleteWebhookEvent(
    @doc("Идентификатор события")
    @extension("example", "01KAJZ2XDSS2S3DSW9EXJZ0TBV")
    @path id: string
  ): {
    @statusCode _: 204;

  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };
}

@route("/company/bots")
@tag("Bots")
interface CompanyBotOperations {
  @extension("x-requirements", #{
    scope: "company_bots:read",
    plan: "corporation",
  })
  @doc("""
Список ботов пространства

Все боты пространства, включая тех, кто недоступен вам для редактирования. У таких ботов приходят только имя и ник, остальные настройки — `null`. Только тех ботов, которых вы можете настраивать, возвращает метод [Список ботов](GET /bots).

Метод доступен владельцу пространства. Каждый запрос записывается в [журнал аудита событий](/guides/audit-events) с типом `company_bots_accessed`.
""")
  @extension("x-paginated", true)
  @get
  @opExample(#{
    returnType: #{
      _: 200,
      body: #{
        data: #[
          #{
            id: 1738816,
            oauth_client: #{
              client_id: "aB3dE5fG7hJ9kL1mN3pQ5rS7tU9vW1xY",
              client_secret_preview: "dGhpc19p...ZWNy",
              confidential: true,
              redirect_uris: #["https://example.com/oauth/callback"],
              scopes: #["messages:read", "messages:create"],
            },
            webhook: #{
              name: "Бот задач",
              nickname: "tasks_bot",
              outgoing_url: "https://example.com/tasks/new",
              events: #[BotEventName.message_new],
              trigger_on: BotTriggerOn.commands,
              commands: #["/task"],
              scopes: #["messages:create"],
              template: "Заказ от {{ client }} на сумму {{ amount }} ₽",
              template_engine: BotTemplateEngine.liquid,
              challenge_key: "challenge",
              link_preview_enabled: true,
              ignore_self_messages: false,
              events_history_enabled: false,
              single_chat: false,
              can_edit: #[BotCanEdit.admin],
              who_can_add: BotWhoCanAdd.creator,
            },
          },
          #{
            id: 1738817,
            oauth_client: null,
            webhook: #{
              name: "Бот релизов",
              nickname: "release_bot",
              outgoing_url: null,
              events: null,
              trigger_on: null,
              commands: null,
              scopes: null,
              template: null,
              template_engine: null,
              challenge_key: null,
              link_preview_enabled: null,
              ignore_self_messages: null,
              events_history_enabled: null,
              single_chat: null,
              can_edit: null,
              who_can_add: null,
            },
          }
        ],
        meta: #{
          paginate: #{
            next_page: "eyJpZCI6MTczODgxN30",
          },
        },
      },
    },
  })
  listCompanyBots(
    @doc("Поисковая фраза для фильтрации ботов по имени")
    @extension("example", "задач")
    @query query?: string,
    @doc("Количество возвращаемых сущностей за один запрос. Целое число вне допустимых значений заменяется ближайшей границей.")
    @query
    @extension("example", 1)
    @minValue(1)
    @maxValue(50)
    limit?: int32 = 50,
    @doc("Курсор для пагинации (из `meta.paginate.next_page`)")
    @extension("example", "eyJpZCI6MTczODgxNn0")
    @query cursor?: string
  ): {
    @statusCode _: 200;
    @body body: PaginatedDataResponse<CompanyBotResponse[]>;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 400;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };
}

@doc("Что произошло с состоянием сообщения")
@extension("x-enum-descriptions", #{
  edited: "Сообщение отредактировали",
  deleted: "Сообщение удалили",
  current: "Текущее состояние сообщения",
  `unknown`: "Старая запись, по которой не определить, правка это или удаление",
})
enum MessageHistoryAction {
  @doc("Сообщение отредактировали")
  edited: "edited",

  @doc("Сообщение удалили")
  deleted: "deleted",

  @doc("Текущее состояние сообщения")
  current: "current",

  @doc("Старая запись, по которой не определить, правка это или удаление")
  `unknown`: "unknown",
}

@doc("Кто изменил сообщение")
@extension("x-enum-descriptions", #{
  employee: "Сотрудник",
  bot: "Бот",
  dlp: "Правило DLP заменило текст",
  system: "Сама Пачка, например когда прикрепляет к сообщению картинку по ссылке",
})
enum MessageHistorySource {
  @doc("Сотрудник")
  employee: "employee",

  @doc("Бот")
  bot: "bot",

  @doc("Правило DLP заменило текст")
  dlp: "dlp",

  @doc("Сама Пачка, например когда прикрепляет к сообщению картинку по ссылке")
  system: "system",
}

@doc("Почему текст состояния не пришёл")
@extension("x-enum-descriptions", #{
  personal_chat_rule: "Сообщение из личной переписки, а выгрузка личных переписок в пространстве выключена",
  no_key_snapshot: "Старое зашифрованное состояние, для которого не сохранился ключ",
  decrypt_failed: "Текст не удалось расшифровать",
})
enum MessageTextUnavailableReason {
  @doc("Сообщение из личной переписки, а выгрузка личных переписок в пространстве выключена")
  personal_chat_rule: "personal_chat_rule",

  @doc("Старое зашифрованное состояние, для которого не сохранился ключ")
  no_key_snapshot: "no_key_snapshot",

  @doc("Текст не удалось расшифровать")
  decrypt_failed: "decrypt_failed",
}

@doc("Сообщение, историю которого запросили. Текста в нём нет: текст приходит в состояниях.")
model MessageHistoryMessage {
  @doc("Идентификатор сообщения")
  @example(194275)
  id: int32;

  @doc("Идентификатор чата сообщения. У сообщения в треде это чат сообщения-родителя треда, а у самостоятельного треда чат самого треда.")
  @example(334)
  chat_id: int32;

  @doc("Идентификатор чата треда. `null`, если сообщение не в треде.")
  @example(null)
  thread_chat_id: int32 | null;

  @doc("Идентификатор отправителя. У пересланного сообщения это тот, кто его переслал.")
  @example(12)
  user_id: int32;

  @doc("Идентификатор автора исходного сообщения, если сообщение переслали. `null` у сообщения, которое не пересылали.")
  @example(null)
  author_id: int32 | null;

  @doc("Дата и время создания сообщения (ISO-8601, UTC+0) в формате YYYY-MM-DDThh:mm:ss.sssZ")
  @example(utcDateTime.fromISO("2026-11-24T09:15:00.000Z"))
  created_at: utcDateTime;

  @doc("Дата и время удаления сообщения (ISO-8601, UTC+0) в формате YYYY-MM-DDThh:mm:ss.sssZ. `null`, если сообщение не удалено.")
  @example(null)
  deleted_at: utcDateTime | null;
}

@doc("Файл в состоянии сообщения. Ссылки на скачивание нет. В старых записях часть полей может отсутствовать или прийти `null`.")
model MessageHistoryFile {
  @doc("Идентификатор файла")
  @example(3560)
  id?: int32 | null;

  @doc("Название файла с расширением")
  @example("report.pdf")
  name?: string | null;

  @doc("Тип файла")
  @example(FileType.file)
  file_type?: FileType | null;

  @doc("Размер файла в байтах")
  @example(48213)
  size?: int64 | null;
}

@doc("Состояние сообщения: текст и файлы до изменения, которое его закончило, и само это изменение")
model MessageHistoryState {
  @doc("Идентификатор изменения, которым закончилось состояние. Совпадает с `message_version_id` событий `message_updated` и `message_deleted` в [журнале аудита](GET /audit_events). `null` у текущего состояния.")
  @example(81234)
  version_id: int64 | null;

  @doc("Идентификатор сотрудника или бота, который внёс изменение. У изменений правила DLP и самой Пачки это отправитель сообщения. `null` у текущего состояния.")
  @example(12)
  editor_id: int32 | null;

  @doc("Дата и время изменения (ISO-8601, UTC+0) в формате YYYY-MM-DDThh:mm:ss.sssZ. У текущего состояния это время последнего изменения сообщения, у давно не менявшегося сообщения может прийти `null`.")
  @example(utcDateTime.fromISO("2026-11-24T09:20:00.000Z"))
  changed_at: utcDateTime | null;

  @doc("Чем закончилось состояние")
  @example(MessageHistoryAction.edited)
  action: MessageHistoryAction;

  @doc("Кто внёс изменение. `null` у текущего состояния и в старых записях.")
  @example(MessageHistorySource.employee)
  source: MessageHistorySource | null;

  @doc("Текст скрыт правилом DLP: вместо него приходит `***`, прежний текст не восстанавливается.")
  @example(false)
  dlp_masked: boolean;

  @doc("Текст без форматирования, если сообщение хранит текст в таком виде. `null`, если такого текста нет или его не удалось получить.")
  @example(null)
  text: string | null;

  @doc("Почему не пришёл текст в `text` или `content`. `null`, если текст пришёл или его в состоянии нет. В личной переписке при выключенной выгрузке личных переписок приходит `personal_chat_rule` у каждого состояния, даже без текста.")
  @example(null)
  text_unavailable_reason: MessageTextUnavailableReason | null;

  @doc("Текст в Markdown, если сообщение хранит текст в таком виде. Пустая строка или `null`, если текст хранится в `text`, текста в состоянии нет или его не удалось получить.")
  @example("Релиз переносим на четверг")
  content: string | null;

  @doc("Файлы сообщения в этом состоянии")
  files: MessageHistoryFile[];
}

@doc("Полнота истории")
model MessageHistoryMeta {
  @doc("Ранние состояния известны не полностью: сообщение создано до 22 апреля 2026 года, удалено до 15 августа 2026 года, удалено без снимка на момент удаления или изменения его файлов нельзя восстановить однозначно.")
  @example(false)
  history_is_partial: boolean;

  @doc("Изменений больше 50: в историю вошли только 50 последних.")
  @example(false)
  truncated: boolean;
}

@doc("История сообщения")
model MessageHistoryResponse {
  @doc("Сообщение, историю которого запросили")
  message: MessageHistoryMessage;

  @doc("Состояния сообщения от самого раннего к последнему. В историю входят 50 последних изменений. У удалённого сообщения без сохранённых состояний массив пустой, у сообщения, которое не меняли, в нём одно текущее состояние.")
  data: MessageHistoryState[];

  @doc("Полнота истории")
  meta: MessageHistoryMeta;
}

@route("/company/messages/{id}/history")
@tag("Messages")
interface CompanyMessageOperations {
  @extension("x-requirements", #{
    scope: "company_messages:read",
    plan: "corporation",
  })
  @doc("""
История сообщения

Сохранённые состояния сообщения от раннего к последнему: текст и файлы до каждой правки текста или файлов и на момент удаления, кто и когда их изменил. В историю входят 50 последних изменений. Сообщение может быть из любого чата пространства, включая закрытые чаты, где вы не состоите, личные переписки и треды. Удалённое сообщение тоже отдаётся.

Каждое состояние в `data`, кроме текущего, заканчивается правкой или удалением. Последнее состояние живого сообщения текущее (`action: current`), а удалённого — снимок на момент удаления (`action: deleted`), если снимок сохранился. `version_id` совпадает с `message_version_id` событий `message_updated` и `message_deleted` в [журнале аудита событий](GET /audit_events): так от записи журнала переходят к тексту до правки или удаления.

Текст личных переписок и тредов в них приходит, только если поле `export_personal_chats` метода [Информация о пространстве](GET /company) равно `true`. Иначе `text` и `content` у их состояний — `null` с причиной `personal_chat_rule`, а файлы, авторы и время изменений приходят.

Метод доступен владельцу пространства. Каждый успешный запрос записывается в [журнал аудита событий](/guides/audit-events) с типом `company_messages_accessed`. Сообщение другого пространства отвечает `404`, как несуществующее. Если сервис временно недоступен, метод отвечает `503` с кодом `service_unavailable`.
""")
  @get
  @opExample(#{
    parameters: #{ id: 194275 },
    returnType: #{
      _: 200,
      body: #{
        message: #{
          id: 194275,
          chat_id: 334,
          thread_chat_id: null,
          user_id: 12,
          author_id: null,
          created_at: utcDateTime.fromISO("2026-11-24T09:15:00.000Z"),
          deleted_at: null,
        },
        data: #[
          #{
            version_id: 81234,
            editor_id: 12,
            changed_at: utcDateTime.fromISO("2026-11-24T09:20:00.000Z"),
            action: MessageHistoryAction.edited,
            source: MessageHistorySource.employee,
            dlp_masked: false,
            text: null,
            text_unavailable_reason: null,
            content: "Релиз в среду",
            files: #[],
          },
          #{
            version_id: null,
            editor_id: null,
            changed_at: utcDateTime.fromISO("2026-11-24T09:20:00.000Z"),
            action: MessageHistoryAction.current,
            source: null,
            dlp_masked: false,
            text: null,
            text_unavailable_reason: null,
            content: "Релиз переносим на четверг",
            files: #[#{ id: 3560, name: "report.pdf", file_type: FileType.file, size: 48213 }],
          },
        ],
        meta: #{ history_is_partial: false, truncated: false },
      },
    },
  })
  getMessageHistory(
    @doc("Идентификатор сообщения")
    @path id: int32
  ): {
    @statusCode _: 200;
    @body body: MessageHistoryResponse;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 503;
    @body body: ApiError;
  };
}

// ============================================================================
// Security Operations
// ============================================================================

@route("/audit_events")
@tag("Security")
interface SecurityOperations {
  @extension("x-requirements", #{
    scope: "audit_events:read",
    plan: "corporation",
  })
  @doc("""
Журнал аудита событий

Что происходило в пространстве: входы и выходы, изменения ролей и настроек, действия с чатами, сотрудниками и ботами. Записи только читаются — изменить или удалить их нельзя ни через API, ни из интерфейса.

Метод доступен владельцу пространства на тарифе «Корпорация», остальным сотрудникам он отвечает `403`. Само обращение к журналу тоже записывается в журнал — событием `audit_events_accessed`.

События приходят от новых к старым и отбираются фильтрами: период по `start_time` и `end_time`, вид события по `event_key`, инициатор по `actor_id` и `actor_type`. Без фильтров метод отдаёт все события пространства постранично.
""")
  @extension("x-paginated", true)
  @get
  getAuditEvents(
    @doc("Начальная метка времени, включительно (ISO-8601). Смещение вида `+03:00` учитывается, время без смещения считается UTC. Значение, которое не удалось разобрать, фильтр снимает — ответ придёт полным, без ошибки.")
    @extension("example", "2025-05-01T09:11:00.000Z")
    @query start_time?: utcDateTime,

    @doc("Конечная метка времени, включительно (ISO-8601). Смещение вида `+03:00` учитывается, время без смещения считается UTC. Значение, которое не удалось разобрать, фильтр снимает — ответ придёт полным, без ошибки.")
    @extension("example", "2025-05-02T09:11:00.000Z")
    @query end_time?: utcDateTime,
    
    @doc("Фильтр по конкретному типу события")
    @extension("example", "user_login")
    @query event_key?: AuditEventKey,
    
    @doc("Идентификатор актора события, как в поле `actor_id` записи. Смену роли, добавление в чат и исключение из чата, назначение и снятие тегов фильтр находит по сотруднику, которого они коснулись. По тому, кто сменил роль или теги в профиле сотрудника, фильтр находит событие `user_updated` с `company_role` или `group_tags` в `changed_attrs`.")
    @extension("example", "98765")
    @query actor_id?: string,

    @doc("Тип актора")
    @extension("example", "User")
    @query actor_type?: string,

    @doc("Идентификатор затронутой сущности")
    @extension("example", "98765")
    @query entity_id?: string,

    @doc("Тип сущности")
    @extension("example", "User")
    @query entity_type?: string,

    @doc("Количество записей для возврата. Целое число вне допустимых значений заменяется ближайшей границей.")
    @query
    @extension("example", 1)
    @minValue(1)
    @maxValue(50)
    limit?: int32 = 50,
    
    @doc("Курсор для пагинации (из `meta.paginate.next_page` или `meta.paginate.prev_page`)")
    @extension("example", "eyJpZCI6MTAsImRpciI6ImFzYyJ9")
    @query cursor?: string
  ): {
    @statusCode _: 200;
    @body body: PaginatedDataResponse<AuditEvent[]>;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 400;
    @body body: ApiError;
  } | {
    @statusCode _: 422;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };
}



// ============================================================================
// Apps
// ============================================================================

@doc("Приложение. `id`, `name`, `icon` и `avatar_url` приходят всем, кому приложение видно, остальные поля только тем, кто может его менять.")
model PachcaApp {
  @doc("Идентификатор приложения: 12 символов `[0-9a-z]`")
  @example("k3x9q2m7a1bz")
  id: string;

  @doc("Название приложения. Оно же имя бота приложения.")
  @example("Заметки")
  name: string;

  @doc("Иконка приложения: один эмодзи. `null`, пока не задана.")
  @example("📝")
  icon: string | null;

  @doc("Идентификатор бота приложения. От его имени приложение пишет в чаты, его права задают объявления функций версии.")
  @example(1738816)
  bot_id?: int64 | null;

  @doc("Аватарка приложения: это аватарка его бота. `null`, пока не задана.")
  @example(null)
  avatar_url: string | null;

  @doc("Есть ли приложение в списке и поиске приложений у тех, кто входит в его аудиторию по умолчанию. `false`: приложение открывается им по ссылке, но в списке и поиске его нет. Открыть приложение может только аудитория по умолчанию, `listed` этого не меняет.")
  @example(false)
  listed?: boolean;

  @doc("Идентификатор сотрудника, который создал приложение. Автор управляет приложением, только пока у него есть право создавать приложения.")
  @example(12)
  created_by_id?: int64;

  @doc("Номер текущей версии. Его выдаёт платформа приложений при каждой загрузке, `0`, пока версий нет.")
  @example(3)
  version?: int32;

  @doc("Отпечаток прав текущей версии. `null`, пока версий нет.")
  @example("9f2c4e1a7b3d")
  hash?: string | null;

  @doc("Дата и время создания приложения (ISO-8601, UTC+0) в формате YYYY-MM-DDThh:mm:ss.sssZ")
  @example(utcDateTime.fromISO("2026-11-20T10:30:00.000Z"))
  created_at?: utcDateTime;
}

@doc("Запрос на создание приложения")
model AppCreateRequest {
  @doc("Название приложения")
  @example("Заметки")
  @maxLength(255)
  name: string;

  @doc("Свой идентификатор приложения: 12 символов `[0-9a-z]`. Без поля генерируется.")
  @example("k3x9q2m7a1bz")
  id?: string;
}

@doc("Запрос на изменение приложения")
model AppUpdateRequest {
  @doc("Название приложения. Меняется и у бота приложения.")
  @example("Заметки команды")
  @maxLength(255)
  name?: string;

  @doc("Иконка: один эмодзи, до 16 символов. Пустая строка снимает иконку.")
  @example("🗒️")
  icon?: string;

  @doc("Показывать ли приложение в списке и поиске приложений его аудитории по умолчанию. Кто может открыть приложение, поле не меняет.")
  @example(true)
  listed?: boolean;
}

@doc("Версия приложения: сборка из `dist` и исходники папки")
model AppVersionRequest {
  @doc("Код функций приложения (`dist/app.js`)")
  @example("export default {};")
  code: string;

  @doc("Объявления сборки (`dist/app.json`): версии протокола и SDK, функции с их правами, аудитории, подключения, хосты фронта")
  @example(#{ protocol: 5, sdk: "2026.12.0", functions: #{} })
  app: Record<unknown>;

  @doc("Схема базы (`dist/schema.json`)")
  @example(#{ tables: #{} })
  schema: Record<unknown>;

  @doc("Статика фронта (`dist/static`): относительный путь и содержимое в base64")
  @example(#{ `index.html`: "PCFkb2N0eXBlIGh0bWw+" })
  static: Record<string>;

  @doc("Исходники папки приложения: относительный путь и содержимое в base64, до 5 МБ. Платформа хранит их с версией и отдаёт методом [Исходники приложения](GET /apps/{id}/source).")
  @example(#{ `schema.ts`: "aW1wb3J0IHsgZGVmaW5lU2NoZW1hIH0=" })
  source?: Record<string>;

  @doc("Номер версии, от которой сделана загрузка, `0` у первой")
  @example(2)
  @minValue(0)
  base_version: int32;

  @doc("Отпечаток прав из отказа `consent_required` (`payload.hash`): человек видел и подтвердил эти изменения прав, хостов и событий. Другой отпечаток снова получает `consent_required`.")
  @example("f6a1bfb83b54c6c2")
  approve?: string;

  @doc("Загрузить, даже если текущая версия не `base_version`. Изменения из другой папки пропадут, а повтор такой загрузки создаст ещё одну версию.")
  @example(false)
  force?: boolean;

  @doc("Предпросмотр: те же проверки, но версия не загружается. В ответе `preview: true`, права с пометками, точки входа, изменения базы, запуски, которым версия не подходит, и приложения, которые она затронет.")
  @example(false)
  preview?: boolean;
}

@doc("Вид записи в списке прав приложения")
@extension("x-enum-descriptions", #{
  bot: "Право бота приложения",
  user: "Право от имени пользователя",
  event: "Событие Пачки, на которое подписан бот",
  net: "Сеть и устройства: хост запросов, хост фронта, вебхук, ключ внешнего сервиса, коннектор, прокси, камера, микрофон или геолокация",
  warn: "Предупреждение, например об опасной комбинации прав",
})
enum AppPermissionKind {
  bot: "bot",
  user: "user",
  event: "event",
  net: "net",
  warn: "warn",
}

@doc("Право, хост или событие приложения для показа человеку, с пометками относительно прежней версии")
model AppPermissionItem {
  @doc("Вид записи")
  @example(AppPermissionKind.bot)
  kind: AppPermissionKind;

  @doc("Описание для человека")
  @example("Отправка сообщений")
  text: string;

  @doc("Скоуп, хост или событие. У хоста фронта, вебхука и ключа с приставкой `browser:`, `webhook:` или `secret:`, у устройства, коннектора и прокси `device:`, `connector:` или `proxy:`.")
  @example("messages:create")
  scope?: string;

  @doc("Появилось или изменилось в этой версии. У первой версии пометок нет.")
  @example(true)
  new?: boolean;

  @doc("Было в прежней версии, в этой нет")
  @example(false)
  removed?: boolean;
}

@doc("От чьего имени приложение обращается к функции")
@extension("x-enum-descriptions", #{
  user: "От имени сотрудника",
  bot: "От бота приложения",
})
enum AppCallSide {
  user: "user",
  bot: "bot",
}

@doc("Запуски задания, к которым новая версия не подходит. Загрузке они не мешают: платформа проверяет запуск перед стартом и перед каждым шагом. Если к этому времени прежние функции и аргументы не вернуть, запуск закончится с кодом `platform_incompatible`, а его расписание отменится.")
model AppQueueImpact {
  @doc("Функция, которая поставила задание. `null` у расписания из кода.")
  @example("reports.plan")
  entry_fn: string | null;

  @doc("Задание")
  @example("reports.build")
  `fn`: string;

  @doc("Шаг, которого запуски ждут. `null` у запусков, которые ещё не начались.")
  @example("save")
  step: string | null;

  @doc("Сколько запусков это затрагивает. Расписание, которое ждёт следующего срока, считается одним запуском.")
  @example(2)
  count: int32;

  @doc("Почему новая версия им не подходит")
  @example("нет обработчика reports.build, шаг save")
  reason: string;
}

@doc("Функция другого приложения, которую новая версия затрагивает. Загрузке это не мешает.")
model AppConsumerImpact {
  @doc("Идентификатор приложения, которое вызывает это")
  @example("m4n8r1t6c2qx")
  app_id: string;

  @doc("Название приложения")
  @example("Дашборд")
  app_name: string;

  @doc("Функция того приложения, из которой идёт вызов")
  @example("index.open")
  `fn`: string;

  @doc("Функция этого приложения, которую она вызывает")
  @example("sales.query")
  target_fn: string;

  @doc("От чьего имени идёт вызов")
  @example(AppCallSide.user)
  as: AppCallSide;

  @doc("Что изменится для того приложения")
  @example("нужны новые права сотрудника chats:read")
  reason: string;

  @doc("Права сотрудника, которых функция раньше не просила")
  @example(#["chats:read"])
  new_scopes: string[];

  @doc("Личные подключения к сервисам, которых функция раньше не просила")
  @example(#[])
  new_connectors: string[];
}

@doc("Загруженная версия, она уже текущая. С `preview` в запросе это предпросмотр: ничего не загружено.")
model AppRelease {
  @doc("`true` у предпросмотра: версия проверена, но не загружена. У загруженной версии поля нет.")
  @example(true)
  preview?: boolean;

  @doc("Номер новой текущей версии. У предпросмотра номер, который она получит.")
  @example(3)
  version: int32;

  @doc("Отпечаток прав загруженной версии. У предпросмотра отпечаток прав этой сборки.")
  @example("9f2c4e1a7b3d")
  hash: string;

  @doc("Только у предпросмотра: отпечаток прав, который передают в `approve`, когда человек подтвердил изменения. Нет поля: согласие не нужно.")
  @example("9f2c4e1a7b3d")
  approve?: string;

  @doc("Права, хосты и события версии с пометками относительно прежней")
  items: AppPermissionItem[];

  @doc("Только у предпросмотра: точки входа сборки с правами по всей цепочке вызовов. Внутренних функций нет, их права в цепочках вызывающих.")
  entries?: AppEntry[];

  @doc("Только у предпросмотра: изменения точек входа относительно текущей версии. У первой версии все точки входа `added`.")
  diff?: AppEntryDiff[];

  @doc("Что изменилось в базе приложения, строки для показа человеку. У предпросмотра то, что изменится после загрузки. Пусто, если схема не меняется.")
  @example(#["Таблица notes создана"])
  migrations: string[];

  @doc("Предупреждения автору, например о сборке на устаревающей версии протокола")
  @example(#[])
  warnings: string[];

  @doc("Запуски заданий, к которым версия не подходит. Пусто, если таких нет.")
  queue: AppQueueImpact[];

  @doc("Функции других приложений, которые версия затрагивает. Пусто, если таких нет.")
  affected: AppConsumerImpact[];
}

@doc("Вид точки входа приложения")
@extension("x-enum-descriptions", #{
  query: "Запрос: читает базу",
  mutation: "Мутация: меняет базу",
  action: "Действие: сеть, Пачка, файлы и вызов других функций",
  job: "Задание: внешний вызов, который выполняется не больше одного раза",
  webhook: "Вебхук: принимает запросы внешнего сервиса",
  pachcaEvent: "Обработчик события Пачки",
  widget: "Виджет: блоки в сообщении чата для того, кто смотрит",
})
enum AppEntryKind {
  query: "query",
  mutation: "mutation",
  action: "action",
  job: "job",
  webhook: "webhook",
  pachcaEvent: "pachcaEvent",
  widget: "widget",
}

@doc("Кто запускает точку входа и к чему она обращается по всей цепочке вызовов. Пустое поле не приходит.")
model AppEntryRights {
  @doc("Кто запускает: `ui` (экран приложения), `api` (внешний API), `webhook` (вебхук), `cron` (расписание из кода) или `event:` с именем события Пачки")
  @example(#["ui"])
  callers?: string[];

  @doc("Аудитории, которым точка входа открыта. Нет поля: всем, кто может открыть приложение.")
  @example(#["managers"])
  audiences?: string[];

  @doc("Таблицы базы, которые читает")
  @example(#["tasks"])
  read?: string[];

  @doc("Таблицы базы, в которые пишет")
  @example(#["tasks"])
  write?: string[];

  @doc("Файлы приложения: `read` или `write`")
  @example(#["read"])
  files?: string[];

  @doc("Скоупы бота приложения")
  @example(#["messages:create"])
  bot?: string[];

  @doc("Скоупы от имени пользователя")
  @example(#["chats:read"])
  user?: string[];

  @doc("Хосты внешней сети")
  @example(#["api.crm.ru"])
  fetch?: string[];

  @doc("Функции других приложений: имя привязки, сторона (`user` от имени сотрудника, `bot` от бота) и функция через двоеточие")
  @example(#["metabase:user:reports.sql"])
  apps?: string[];

  @doc("Права подключённых ботов в формате `name:scope`")
  @example(#["quiz:messages:create"])
  bots?: string[];

  @doc("Расписания: `list` читает их список, `user:` и `bot:` с именем задания запускают его по времени от сотрудника или от бота")
  @example(#["list", "user:reports.remind"])
  schedules?: string[];

  @doc("Функции приложения, до которых доходит цепочка вызовов")
  @example(#["tasks.load"])
  reaches?: string[];
}

@doc("Какие события Пачки получает обработчик. Без `data` он получает все нажатия, без `callback_id` все формы.")
model AppEntryMatch {
  @doc("Событие: `message.new` (новое сообщение), `button.click` (нажатие кнопки), `view.submit` (отправка формы) или `video_call.started` (начало видеозвонка)")
  @example("button.click")
  event: string;

  @doc("Значение `data` нажатой кнопки")
  @example("join")
  data?: string;

  @doc("Идентификатор `callback_id` отправленной формы")
  @example("vacation_request")
  callback_id?: string;

  @doc("Кому адресовано сообщение: `direct` (личный диалог с ботом), `mention` (упоминание бота), `reply` (ответ на его сообщение) или `none` (остальные сообщения чата). Поля нет у версий на прежних протоколах, их обработчик получает все сообщения.")
  @example(#["direct", "mention"])
  addressing?: string[];
}

@doc("Точка входа приложения: открытая функция, задание, вебхук или обработчик события, с правами по всей цепочке вызовов")
model AppEntry {
  @doc("Имя функции")
  @example("tasks.export")
  `fn`: string;

  @doc("Вид точки входа")
  @example(AppEntryKind.action)
  kind: AppEntryKind;

  @doc("Условие обработчика события Пачки. Приходит только у вида `pachcaEvent`.")
  match?: AppEntryMatch;

  @doc("Права точки входа")
  rights: AppEntryRights;
}

@doc("Как изменилась точка входа относительно текущей версии")
@extension("x-enum-descriptions", #{
  added: "Новая точка входа",
  removed: "Точки входа больше нет",
  changed: "Права точки входа изменились",
})
enum AppEntryChange {
  added: "added",
  removed: "removed",
  changed: "changed",
}

@doc("Изменение точки входа относительно текущей версии")
model AppEntryDiff {
  @doc("Имя функции")
  @example("tasks.export")
  `fn`: string;

  @doc("Что изменилось")
  @example(AppEntryChange.changed)
  status: AppEntryChange;

  @doc("Условие обработчика события Пачки, если обработчик новый или условие изменилось")
  match?: AppEntryMatch;

  @doc("Права, которых не было. У новой точки входа все её права.")
  added?: AppEntryRights;

  @doc("Права, которых больше нет. У убранной точки входа все её прежние права.")
  removed?: AppEntryRights;
}

@doc("Подробности отказа `consent_required` (`payload`): всё, что человек смотрит перед подтверждением прав. Ничего не загружено.")
model AppConsentRequired {
  @doc("Хэш прав сборки: его передают в `approve`, когда человек подтвердил")
  @example("9f2c4e1a7b3d")
  hash: string;

  @doc("Права, хосты и события сборки для показа человеку, с пометками относительно текущей версии")
  items: AppPermissionItem[];

  @doc("Точки входа сборки с правами по всей цепочке вызовов. Внутренних функций нет, их права в цепочках вызывающих.")
  entries: AppEntry[];

  @doc("Изменения точек входа относительно текущей версии. У первой версии все точки входа `added`.")
  diff: AppEntryDiff[];

  @doc("Что изменится в базе приложения после подтверждения, строки для показа человеку. Пусто, если схема не меняется.")
  @example(#["Таблица exports создана"])
  migrations: string[];

  @doc("Запуски заданий, к которым версия не подойдёт. Пусто, если таких нет.")
  queue: AppQueueImpact[];

  @doc("Функции других приложений, которые версия затронет. Пусто, если таких нет.")
  affected: AppConsumerImpact[];

  @doc("Предупреждения автору, например о сборке на устаревающей версии протокола")
  @example(#[])
  warnings: string[];
}

@doc("Исходники текущей версии")
model AppSource {
  @doc("Номер версии")
  @example(3)
  version: int32;

  @doc("Файлы папки приложения: относительный путь и содержимое в base64. Пусто, если версию загрузили без исходников.")
  @example(#{ `schema.ts`: "aW1wb3J0IHsgZGVmaW5lU2NoZW1hIH0=" })
  files: Record<string>;
}

@doc("Вид записи журнала приложения")
@extension("x-enum-descriptions", #{
  function: "Ошибка задания, обработчика вебхука или события либо ответ с ошибкой на запрос к адресу приложения. Ошибки функций, вызванных с экрана, не записываются",
  fetch: "Запрос функции во внешнюю сеть",
  pachca: "Запрос к API Пачки",
  webhook: "Вызов вебхука приложения",
  csp: "Фронт приложения нарушил ограничения браузера",
  event: "Событие Пачки для приложения: принято или не принято, причина в `reason`",
  platform: "Загрузка версии или отказ в ней (с кодом отказа в `reason`), предупреждение платформы о версии",
  api: "Вызов функции через внешний API",
  access: "Сброс доступа после смены аудитории или роли: сколько сотрудников и закрытых соединений",
  widget: "Виджет не собрался или на его кнопку пришёл отказ, причина в `reason`",
  schedule: "Расписание остановили, возобновили или отменили в настройках приложения или через API",
})
enum AppLogKind {
  function: "function",
  fetch: "fetch",
  pachca: "pachca",
  webhook: "webhook",
  csp: "csp",
  event: "event",
  platform: "platform",
  api: "api",
  access: "access",
  widget: "widget",
  schedule: "schedule",
}

@doc("Запись журнала приложения")
model AppLogEntry {
  @doc("Время записи (ISO-8601, UTC+0)")
  @example(utcDateTime.fromISO("2026-11-20T10:31:00.000Z"))
  time: utcDateTime;

  @doc("Вид записи")
  @example(AppLogKind.fetch)
  kind: AppLogKind;

  @doc("Что произошло: функция, адрес запроса, операция API Пачки, вебхук, событие или загрузка версии")
  @example("GET https://api.example.com/rates")
  text: string;

  @doc("Платформа разрешила и выполнила действие. У запросов это ещё не успех: код ответа в `reason`. `false` бывает и при сетевом сбое, и когда Пачка отказала в передаче файла. У `function`, `csp` и предупреждений `platform` всегда `false`.")
  @example(true)
  allowed: boolean;

  @doc("Причина отказа, код ответа, размер файла в байтах или начало ответа с ошибкой")
  @example("200")
  reason?: string;

  @doc("Идентификатор исполнителя: сотрудник или бот, чьи права проверила платформа. Поля нет, если исполнителя не было или запись сделана до того, как платформа стала его записывать.")
  @example("12")
  actor?: string;

  @doc("Имя исполнителя, если это сотрудник пространства")
  @example("Марина Смирнова")
  actor_name?: string;

  @doc("Идентификатор приложения, через которое пришёл вызов. Поля нет, если вызов прямой.")
  @example("k3x9q2m7a1bz")
  via?: string;

  @doc("Название приложения, через которое пришёл вызов")
  @example("Дашборд")
  via_name?: string;

  @doc("Идентификатор сотрудника, с действия которого всё началось. Права при этом проверяются у исполнителя. Поля нет, если начал не сотрудник.")
  @example("12")
  initiator?: string;

  @doc("Имя сотрудника, с действия которого всё началось")
  @example("Марина Смирнова")
  initiator_name?: string;
}

@doc("Секрет приложения без значения")
model AppSecret {
  @doc("Имя секрета")
  @example("CDEK_KEY")
  name: string;

  @doc("Секрет указан в подключении или вебхуке текущей версии")
  @example(true)
  declared: boolean;

  @doc("Значение задано")
  @example(false)
  set: boolean;
}

@doc("Секрет приложения")
model AppSecretRequest {
  @doc("Значение секрета, до 4 КБ")
  @example("sk_live_51Hx")
  @secret
  value: string;
}

@doc("Роль в пространстве для правила аудитории")
@extension("x-enum-descriptions", #{
  owner: "Владелец пространства",
  admin: "Администратор",
  user: "Сотрудник",
  multi_guest: "Мульти-гость",
  guest: "Гость",
})
enum AppAudienceRole {
  @doc("Владелец пространства")
  owner: "owner",

  @doc("Администратор")
  admin: "admin",

  @doc("Сотрудник")
  user: "user",

  @doc("Мульти-гость")
  multi_guest: "multi_guest",

  @doc("Гость")
  guest: "guest",
}

@doc("Правило аудитории по пользователям")
model AppAudienceUsersRule {
  @doc("Идентификаторы пользователей пространства, от 1 до 500. Бот входит в аудиторию только так, по идентификатору.")
  @example(#[12, 186])
  @minItems(1)
  @maxItems(500)
  users: int32[];
}

@doc("Правило аудитории по тегам")
model AppAudienceTagsRule {
  @doc("Идентификаторы тегов пространства, от 1 до 500: в аудитории все, у кого есть хотя бы один из них")
  @example(#[86])
  @minItems(1)
  @maxItems(500)
  tags: int32[];
}

@doc("Правило аудитории по чатам")
model AppAudienceChatsRule {
  @doc("Идентификаторы чатов пространства, от 1 до 500: в аудитории все участники хотя бы одного из них")
  @example(#[334])
  @minItems(1)
  @maxItems(500)
  chats: int32[];
}

@doc("Правило аудитории по ролям")
model AppAudienceRolesRule {
  @doc("Роли в пространстве, от 1 до 5: в аудитории все, у кого одна из них. Ботов роль не включает.")
  @example(#[AppAudienceRole.admin, AppAudienceRole.user])
  @minItems(1)
  @maxItems(5)
  roles: AppAudienceRole[];
}

@doc("Правило аудитории: объект ровно с одним полем `users`, `tags`, `chats` или `roles` и непустым списком значений. Человек входит в аудиторию, если подходит хотя бы под одно правило.")
@oneOf
union AppAudienceRule {
  AppAudienceUsersRule,
  AppAudienceTagsRule,
  AppAudienceChatsRule,
  AppAudienceRolesRule,
}

@doc("Аудитория по умолчанию: кто открывает приложение")
model AppAccess {
  @doc("Правила аудитории по умолчанию. `null`: все сотрудники, то есть роли `owner`, `admin` и `user`, без гостей, мульти-гостей и ботов. Пустой список: приложение не открывает никто.")
  @example(#[#{ users: #[12, 186] }, #{ roles: #[AppAudienceRole.admin] }])
  rules: AppAudienceRule[] | null;
}

@doc("Запрос на изменение аудитории по умолчанию")
model AppAccessRequest {
  @doc("Правила аудитории по умолчанию, до 100. `null` открывает приложение всем сотрудникам (роли `owner`, `admin` и `user`), пустой список не оставляет никого. Поле обязательно: запрос без него не открывает приложение всем.")
  @example(#[#{ users: #[12, 186] }, #{ tags: #[86] }])
  @maxItems(100)
  rules: AppAudienceRule[] | null;
}

@doc("Аудитория приложения: её объявляет код, состав задаёт тот, кто управляет приложением")
model AppAudience {
  @doc("Имя аудитории в коде: имя экспорта `audience()`. Его указывают функции в `audiences`.")
  @example("managers")
  key: string;

  @doc("Название аудитории")
  @example("Менеджеры заказов")
  name: string;

  @doc("Описание от автора: кто в аудитории и зачем им доступ")
  @example("Менеджеры, которые ведут заказы")
  docs: string;

  @doc("Состав аудитории. Пустой список: в аудитории никого нет, и её функции не вызывает никто.")
  @example(#[#{ tags: #[86] }])
  rules: AppAudienceRule[];
}

@doc("Запрос на изменение состава аудитории")
model AppAudienceRequest {
  @doc("Состав аудитории целиком, до 100 правил. Пустой список закрывает аудиторию.")
  @example(#[#{ tags: #[86] }, #{ users: #[186] }])
  @maxItems(100)
  rules: AppAudienceRule[];
}

@doc("Коннектор приложения и состояние его OAuth-клиента")
model AppConnector {
  @doc("Имя коннектора: `name` из `connector()` в коде приложения")
  @example("sentry")
  name: string;

  @doc("Хосты сервиса, куда функции ходят с токеном сотрудника")
  @example(#["sentry.io"])
  hosts: string[];

  @doc("Права, которые приложение просит у сервиса")
  @example(#["org:read", "project:read"])
  scopes: string[];

  @doc("OAuth-клиент задан. Пока `false`, сотрудники в сервис не входят.")
  @example(false)
  configured: boolean;

  @doc("Платформа приложений принимает возврат со входа в сервис. Одно значение на все коннекторы: `false` значит, что вход не работает ни в одном, пока платформу не настроят.")
  @example(true)
  enabled: boolean;

  @doc("Адрес возврата (redirect URI), один на все коннекторы. Его вписывают в OAuth-клиент при регистрации в сервисе.")
  @example("https://apps.example.com/_oauth/callback")
  redirect_uri: string;
}

@doc("OAuth-клиент коннектора")
model AppConnectorRequest {
  @doc("Адрес страницы входа сервиса (authorize URL), `https`, до 2048 байт")
  @example("https://sentry.io/oauth/authorize/")
  authorize_url: string;

  @doc("Адрес обмена кода на токен (token URL), `https`, до 2048 байт")
  @example("https://sentry.io/oauth/token/")
  token_url: string;

  @doc("Идентификатор клиента в сервисе, до 4096 байт")
  @example("b6f1c2d3e4")
  client_id: string;

  @doc("Секрет клиента в сервисе, до 4096 байт. Его хранит платформа приложений, обратно он не возвращается.")
  @example("9a8b7c6d5e4f")
  @secret
  client_secret: string;
}

@route("/apps")
@tag("Apps")
interface AppOperations {
  @extension("x-requirements", #{
    scope: "apps:read",
  })
  @doc("""
Список приложений

Приложения, которые видны вызывающему, по порядку создания, одним списком без пагинации. Сотруднику приходят приложения с `listed: true`, в аудиторию по умолчанию которых он входит. Приложение с `listed: false` открывается своей аудитории по умолчанию по ссылке, но в списке его нет. Приложения, которыми вызывающий управляет, приходят независимо от `listed` и аудитории по умолчанию: владельцу и администраторам все приложения пространства. Гостю метод отвечает `403`. Поля управления (`bot_id`, `listed`, `version`, `hash` и другие) приходят только у приложений, которые вызывающий может менять.

Функции приложения: [Список функций приложения](GET /app_functions/{app_id}).

Раздел «Приложения» включают пространству по запросу на странице https://pachca.com/custom-apps.
""")
  @get
  listApps(): {
    @statusCode _: 200;
    @body body: DataResponse<PachcaApp[]>;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  };

  @extension("x-requirements", #{
    scope: "apps:read",
  })
  @doc("""
Поиск приложений

Приложения из [Списка приложений](GET /apps), в названии которых есть каждое слово запроса, без учёта регистра. Ищет только по названию: функции приложения ищут методом [Поиск функций приложения](GET /app_functions/{app_id}/search).

Раздел «Приложения» включают пространству по запросу на странице https://pachca.com/custom-apps.
""")
  @route("/search")
  @get
  searchApps(
    @doc("Слова из названия приложения")
    @extension("example", "отпуска")
    @query query: string
  ): {
    @statusCode _: 200;
    @body body: DataResponse<PachcaApp[]>;
  } | {
    @statusCode _: 400;
    @body body: ApiError;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  };

  @extension("x-requirements", #{
    scope: "apps:write",
  })
  @doc("""
Новое приложение

Создаёт приложение без версий и его бота без прав. Новое приложение не показывается в списке (`listed: false`), а в его аудитории по умолчанию только автор: открыть его может только он, пока аудиторию не изменят. Код загружают методом [Загрузка версии](POST /apps/{id}/versions), обычно командой `npx pachca-app ship` из папки приложения.

Свой `id` не из 12 символов `[0-9a-z]` отвечает `400` с кодом `invalid`, занятый `400` с кодом `taken`, название длиннее 255 символов `400` с кодом `too_long`, без названия `422` с кодом `blank`, ничего не создаётся. Если платформа приложений не ответила, метод отвечает `502`, бот и приложение не остаются.

Метод доступен владельцу, администраторам и сотрудникам, которым дали право создавать приложения, подробнее в разделе [Кто управляет](/guides/apps/access#kto-upravlyaet). Раздел «Приложения» включают пространству по запросу на странице https://pachca.com/custom-apps.
""")
  @post
  createApp(@body request: AppCreateRequest): {
    @statusCode _: 201;
    @body body: DataResponse<PachcaApp>;
  } | {
    @statusCode _: 400;
    @body body: ApiError;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 422;
    @body body: ApiError;
  } | {
    @statusCode _: 502;
    @body body: ApiError;
  } | {
    @statusCode _: 503;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "apps:read",
    roles: #["owner", "admin"],
  })
  @doc("""
Информация о приложении

Приложение пространства по его идентификатору. Приложение другого пространства отвечает `404`.

Приложением управляют владелец и администраторы пространства, а ещё его автор и другие сотрудники, которым дали право управлять приложениями, подробнее в разделе [Кто управляет](/guides/apps/access#kto-upravlyaet). Раздел «Приложения» включают пространству по запросу на странице https://pachca.com/custom-apps.
""")
  @route("/{id}")
  @get
  getApp(
    @doc("Идентификатор приложения")
    @extension("example", "k3x9q2m7a1bz")
    @path id: string
  ): {
    @statusCode _: 200;
    @body body: DataResponse<PachcaApp>;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "apps:write",
  })
  @doc("""
Редактирование приложения

Меняет название, иконку и `listed` без новой версии. Название меняется и у бота приложения. Пустое название или длиннее 255 символов, иконка длиннее 16 символов и `listed` не логическим значением отвечают `400`, ничего не меняется.

`listed` только показывает приложение в списке и поиске его аудитории по умолчанию или убирает оттуда. Кто может открыть приложение, оно не меняет, и доступы сотрудников не сбрасывает. Открывает приложение только его аудитория по умолчанию, её меняют методом [Изменение аудитории по умолчанию](PUT /apps/{id}/access).

Приложением управляют владелец и администраторы пространства, а ещё его автор и другие сотрудники, которым дали право управлять приложениями, подробнее в разделе [Кто управляет](/guides/apps/access#kto-upravlyaet). Раздел «Приложения» включают пространству по запросу на странице https://pachca.com/custom-apps.
""")
  @route("/{id}")
  @put
  updateApp(
    @doc("Идентификатор приложения")
    @extension("example", "k3x9q2m7a1bz")
    @path id: string,
    @body request: AppUpdateRequest
  ): {
    @statusCode _: 200;
    @body body: DataResponse<PachcaApp>;
  } | {
    @statusCode _: 400;
    @body body: ApiError;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "apps:write",
  })
  @doc("""
Удаление приложения

Удаляет приложение целиком и необратимо: версии, базу, файлы, секреты и бота приложения. Токены бота и доступы, которые приложению выдали сотрудники, сразу перестают работать.

Если платформа приложений не ответила, метод отвечает `502` и приложение остаётся, а его данные на платформе могли уже удалиться: повторите запрос, повтор безопасен. Ответ `404` на повтор значит, что приложение уже удалено.

Приложением управляют владелец и администраторы пространства, а ещё его автор и другие сотрудники, которым дали право управлять приложениями, подробнее в разделе [Кто управляет](/guides/apps/access#kto-upravlyaet). Раздел «Приложения» включают пространству по запросу на странице https://pachca.com/custom-apps.
""")
  @route("/{id}")
  @delete
  deleteApp(
    @doc("Идентификатор приложения")
    @extension("example", "k3x9q2m7a1bz")
    @path id: string
  ): {
    @statusCode _: 204;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 502;
    @body body: ApiError;
  } | {
    @statusCode _: 503;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "apps:write",
  })
  @doc("""
Загрузка версии

Загружает сборку приложения, и она сразу становится текущей версией. Сборку и запрос собирает команда `npx pachca-app ship` из папки приложения (пакет `@pachca/app-sdk`).

Платформа приложений проверяет сборку, версию SDK, изменения прав и схему базы на существующих данных. Бот приложения получает права и подписку на события из объявлений функций версии.

С `preview: true` метод делает те же проверки и ничего не загружает. В ответе `preview: true`, права с пометками об изменениях в `items`, точки входа в `entries`, их изменения от текущей версии в `diff`, изменения базы, которые версия внесёт, в `migrations`, запуски заданий, к которым она не подходит, в `queue` и функции других приложений, которые она затронет, в `affected`. Отпечаток прав сборки в `hash`, а если на них нужно согласие, он же придёт в `approve`. Отказы у предпросмотра те же, кроме `consent_required`. Запуски из `queue` загрузке не мешают: они закончатся с кодом `platform_incompatible`, если до их начала не вернуть прежние функции и аргументы.

Ответ `409` ничего не загружает. Код `version_conflict`: текущая версия не `base_version`, приложение загрузили из другой папки, номер текущей версии в `payload.version`. Код `consent_required`: это первая версия или изменились права, хосты или события (версии протокола и SDK не в счёт), а `approve` не равен отпечатку прав этой сборки, подробности в `payload` (`AppConsentRequired`): хэш в `hash`, права, хосты и события с пометками об изменениях в `items`, точки входа с правами по всей цепочке вызовов в `entries`, их изменения от текущей версии в `diff`, изменения базы в `migrations`, запуски, к которым версия не подходит, в `queue`, затронутые приложения в `affected`. Код `sdk_outdated`: сборка без версии SDK или на версии ниже минимальной, которую принимает платформа, причина и команда обновления в `message`. Код `protocol_unsupported`: платформа не выполняет версию протокола сборки, принимаемые версии в `payload.accepted`.

Ответ `422` тоже ничего не загружает, проблемы в `payload.problems` по строке на проблему. Код `manifest_invalid`: объявления функций, ключей внешних сервисов и коннекторов, `browser.ts` или `device.ts`. Код `artifact_invalid`: сборка (функции, схема, статика, исходники). Код `migration_blocked`: данные приложения не подходят под схему новой версии, их сначала приводят мутацией. Код `quota_exceeded`: квота пространства на приложения или вебхуки, квота, предел и занятое в `payload.quota`, `payload.limit`, `payload.used`. Ошибка в самом запросе тоже `422`: без `code` с кодом `blank`, `base_version` не целое число от 0 или права, которые приложениям не выдаются, с кодом `invalid`. Тело больше 32 МБ отвечает `413` с кодом `too_long`.

Если ответ не пришёл (таймаут, обрыв) или пришёл `502`, повторите ту же загрузку: та же сборка от того же `base_version` отвечает уже загруженной версией, а не `version_conflict`. С `force` повтор создаёт ещё одну версию.

Код `release_failed`: сбой платформы приложений при загрузке. С ответом `503` текущая версия осталась прежней, повторите ту же загрузку. С ответом `500` повтор обычно не помогает, обратитесь в поддержку.

Приложением управляют владелец и администраторы пространства, а ещё его автор и другие сотрудники, которым дали право управлять приложениями, подробнее в разделе [Кто управляет](/guides/apps/access#kto-upravlyaet). Раздел «Приложения» включают пространству по запросу на странице https://pachca.com/custom-apps.
""")
  @extension("x-mcp-skip", "The body is a built app — its code, schema and static files in base64, up to 32 MB — that only the build of `@pachca/app-sdk` makes; a model writes no build by hand, and `npx pachca-app ship` sends it.")
  @route("/{id}/versions")
  @post
  createAppVersion(
    @doc("Идентификатор приложения")
    @extension("example", "k3x9q2m7a1bz")
    @path id: string,
    @body request: AppVersionRequest
  ): {
    @statusCode _: 200;
    @body body: DataResponse<AppRelease>;
  } | {
    @statusCode _: 400;
    @body body: ApiError;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 409;
    @body body: ApiError;
  } | {
    @statusCode _: 413;
    @body body: ApiError;
  } | {
    @statusCode _: 422;
    @body body: ApiError;
  } | {
    @statusCode _: 500;
    @body body: ApiError;
  } | {
    @statusCode _: 502;
    @body body: ApiError;
  } | {
    @statusCode _: 503;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "apps:read",
    roles: #["owner", "admin"],
  })
  @doc("""
Исходники приложения

Исходники текущей версии, загруженные вместе с ней. По ним команда `npx pachca-app pull` восстанавливает папку приложения. Приложение без версий отвечает `404`.

Приложением управляют владелец и администраторы пространства, а ещё его автор и другие сотрудники, которым дали право управлять приложениями, подробнее в разделе [Кто управляет](/guides/apps/access#kto-upravlyaet). Раздел «Приложения» включают пространству по запросу на странице https://pachca.com/custom-apps.
""")
  @extension("x-mcp-skip", "The answer is every file of the app folder in base64, up to 5 MB, for `npx pachca-app pull` to write to disk; in a context it is only bytes nobody reads.")
  @route("/{id}/source")
  @get
  getAppSource(
    @doc("Идентификатор приложения")
    @extension("example", "k3x9q2m7a1bz")
    @path id: string
  ): {
    @statusCode _: 200;
    @body body: DataResponse<AppSource>;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 502;
    @body body: ApiError;
  } | {
    @statusCode _: 503;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "apps:read",
    roles: #["owner", "admin"],
  })
  @doc("""
Контракты функций приложения

Функции текущей версии, открытые через внешний API: аргументы, результат, аудитории, нужные права сотрудника и входы в коннекторы. SDK запрашивает контракт для приложений из `apps.ts` и по нему проверяет типы вызовов. Приложение без версий отвечает `404`.

Ответ не зависит от того, что может вызвать сам владелец токена. Функции, доступные ему для вызова, отдаёт [Список функций приложения](GET /app_functions/{app_id}).

Метод доступен владельцу, администраторам и сотрудникам, которым дали право создавать приложения или управлять ими, подробнее в разделе [Кто управляет](/guides/apps/access#kto-upravlyaet). Управлять самим приложением для этого не нужно. Раздел «Приложения» включают пространству по запросу на странице https://pachca.com/custom-apps.
""")
  @extension("x-mcp-skip", "The SDK uses these schemas to type-check calls to apps declared in `apps.ts`. An agent gets the functions it can call from `GET /app_functions/{app_id}`.")
  @route("/{id}/contract")
  @get
  listAppFunctionContracts(
    @doc("Идентификатор приложения")
    @extension("example", "k3x9q2m7a1bz")
    @path id: string
  ): {
    @statusCode _: 200;
    @body body: DataResponse<AppFunctionContract[]>;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 502;
    @body body: ApiError;
  } | {
    @statusCode _: 503;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "apps:read",
    roles: #["owner", "admin"],
  })
  @doc("""
Журнал приложения

Что делало приложение на платформе: ошибки заданий и обработчиков, запросы в сеть и к API Пачки, вызовы вебхуков, события Пачки, нарушения ограничений фронта, загрузки версий. Видно, что платформа разрешила и что заблокировала. Новые записи первыми.

В журнале последние 200 записей, после перезапуска платформы он пуст. Ошибки функций, вызванных с экрана, в него не попадают.

Приложением управляют владелец и администраторы пространства, а ещё его автор и другие сотрудники, которым дали право управлять приложениями, подробнее в разделе [Кто управляет](/guides/apps/access#kto-upravlyaet). Раздел «Приложения» включают пространству по запросу на странице https://pachca.com/custom-apps.
""")
  @route("/{id}/logs")
  @get
  listAppLogs(
    @doc("Идентификатор приложения")
    @extension("example", "k3x9q2m7a1bz")
    @path id: string,

    @doc("Сколько записей вернуть. Целое число вне допустимых значений заменяется ближайшей границей.")
    @query
    @extension("example", 50)
    @minValue(1)
    @maxValue(200)
    n?: int32 = 50
  ): {
    @statusCode _: 200;
    @body body: DataResponse<AppLogEntry[]>;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 502;
    @body body: ApiError;
  } | {
    @statusCode _: 503;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "apps:read",
    roles: #["owner", "admin"],
  })
  @doc("""
Список секретов приложения

Возвращает ключи внешних сервисов, адрес прокси и секреты подписи вебхуков приложения. В списке те, что указаны в подключениях и вебхуках текущей версии, и те, что уже заданы. Значения не возвращаются.

Приложением управляют владелец и администраторы пространства, а ещё его автор и другие сотрудники, которым дали право управлять приложениями, подробнее в разделе [Кто управляет](/guides/apps/access#kto-upravlyaet). Раздел «Приложения» включают пространству по запросу на странице https://pachca.com/custom-apps.
""")
  @route("/{id}/secrets")
  @get
  listAppSecrets(
    @doc("Идентификатор приложения")
    @extension("example", "k3x9q2m7a1bz")
    @path id: string
  ): {
    @statusCode _: 200;
    @body body: DataResponse<AppSecret[]>;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 502;
    @body body: ApiError;
  } | {
    @statusCode _: 503;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "apps:write",
  })
  @doc("""
Задание секрета приложения

Создаёт или заменяет секрет. Имя секрета указывают в подключении или вебхуке приложения. Ключ внешнего сервиса платформа сама добавляет в запросы функций к его хосту, а секретом подписи проверяет вызовы вебхука. Код приложения значения не видит.

Имя не из `[A-Z][A-Z0-9_]*`, имя длиннее 64 символов, значение больше 4 КБ и новый секрет сверх предела на приложение отвечают `422` с кодом `invalid`, без значения `422` с кодом `blank`.

Приложением управляют владелец и администраторы пространства, а ещё его автор и другие сотрудники, которым дали право управлять приложениями, подробнее в разделе [Кто управляет](/guides/apps/access#kto-upravlyaet). Раздел «Приложения» включают пространству по запросу на странице https://pachca.com/custom-apps.
""")
  @extension("x-mcp-skip", "The body is the secret value itself. Through a tool it would pass through the model context and its logs; `npx pachca-app secret set` reads it from stdin or a hidden prompt.")
  @route("/{id}/secrets/{name}")
  @put
  setAppSecret(
    @doc("Идентификатор приложения")
    @extension("example", "k3x9q2m7a1bz")
    @path id: string,

    @doc("Имя секрета")
    @extension("example", "API_KEY")
    @path name: string,

    @body request: AppSecretRequest
  ): {
    @statusCode _: 204;
  } | {
    @statusCode _: 400;
    @body body: ApiError;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 422;
    @body body: ApiError;
  } | {
    @statusCode _: 502;
    @body body: ApiError;
  } | {
    @statusCode _: 503;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "apps:write",
  })
  @doc("""
Удаление секрета приложения

Удаляет секрет. Удаление секрета, которого нет, не ошибка. Имя не из `[A-Z][A-Z0-9_]*` или длиннее 64 символов отвечает `422` с кодом `invalid`.

Приложением управляют владелец и администраторы пространства, а ещё его автор и другие сотрудники, которым дали право управлять приложениями, подробнее в разделе [Кто управляет](/guides/apps/access#kto-upravlyaet). Раздел «Приложения» включают пространству по запросу на странице https://pachca.com/custom-apps.
""")
  @extension("x-mcp-skip", "Removes a secret value for good: it cannot be read back, only the person who knows it sets it again. Secrets are set and removed by a person: `npx pachca-app secret rm`.")
  @route("/{id}/secrets/{name}")
  @delete
  deleteAppSecret(
    @doc("Идентификатор приложения")
    @extension("example", "k3x9q2m7a1bz")
    @path id: string,

    @doc("Имя секрета")
    @extension("example", "API_KEY")
    @path name: string
  ): {
    @statusCode _: 204;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 422;
    @body body: ApiError;
  } | {
    @statusCode _: 502;
    @body body: ApiError;
  } | {
    @statusCode _: 503;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "apps:read",
    roles: #["owner", "admin"],
  })
  @doc("""
Аудитория по умолчанию

Кто открывает приложение. Открывает его только тот, кто входит в аудиторию по умолчанию: владелец и администраторы, которых в ней нет, приложение не открывают, но управляют им. `rules: null` значит «все сотрудники»: роли `owner`, `admin` и `user`, без гостей, мульти-гостей и ботов. Пустой список значит, что приложение не открывает никто. У нового приложения в ней только автор.

Меняют аудиторию методом [Изменение аудитории по умолчанию](PUT /apps/{id}/access). Показывать ли приложение ей в списке и поиске приложений, решает `listed` в методе [Редактирование приложения](PUT /apps/{id}).

Приложением управляют владелец и администраторы пространства, а ещё его автор и другие сотрудники, которым дали право управлять приложениями, подробнее в разделе [Кто управляет](/guides/apps/access#kto-upravlyaet). Раздел «Приложения» включают пространству по запросу на странице https://pachca.com/custom-apps.
""")
  @route("/{id}/access")
  @get
  getAppAccess(
    @doc("Идентификатор приложения")
    @extension("example", "k3x9q2m7a1bz")
    @path id: string
  ): {
    @statusCode _: 200;
    @body body: DataResponse<AppAccess>;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "apps:write",
  })
  @doc("""
Изменение аудитории по умолчанию

Заменяет аудиторию по умолчанию целиком, без новой версии. `rules: null` открывает приложение всем сотрудникам (роли `owner`, `admin` и `user`), список правил открывает его тем, кто подходит хотя бы под одно правило, пустой список не оставляет никого, автора тоже. Правило это объект ровно с одним полем `users`, `tags`, `chats` или `roles` и списком от 1 до 500 значений. Пользователи, теги и чаты только из этого пространства.

Кто был в прежней аудитории и не попал в новую, теряет доступ: платформа приложений закрывает его соединения с приложением и не принимает выданные ему раньше токены запуска. Данные приложения, его бот и `listed` не меняются. Ответ: аудитория по умолчанию после изменения.

Запрос без `rules` отвечает `422` с кодом `blank`, приложение он всем не открывает. `rules` не список, больше 100 правил, правило не из одного поля, пустой список значений или больше 500, неизвестная роль, пользователь, тег или чат не из пространства отвечают `422` с кодом `invalid`, ничего не меняется.

Приложением управляют владелец и администраторы пространства, а ещё его автор и другие сотрудники, которым дали право управлять приложениями, подробнее в разделе [Кто управляет](/guides/apps/access#kto-upravlyaet). Раздел «Приложения» включают пространству по запросу на странице https://pachca.com/custom-apps.
""")
  @route("/{id}/access")
  @put
  updateAppAccess(
    @doc("Идентификатор приложения")
    @extension("example", "k3x9q2m7a1bz")
    @path id: string,

    @body request: AppAccessRequest
  ): {
    @statusCode _: 200;
    @body body: DataResponse<AppAccess>;
  } | {
    @statusCode _: 400;
    @body body: ApiError;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 422;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "apps:read",
    roles: #["owner", "admin"],
  })
  @doc("""
Список аудиторий приложения

Аудитории, которые объявляет код текущей версии (экспорты `audience()`), с их составом. Функцию с `audiences` вызывает только тот, кто открывает приложение и входит хотя бы в одну из её аудиторий. Новая аудитория приходит с версией пустой, убранная из кода пропадает вместе с составом, состав остальных при загрузке версии сохраняется. Пустой список, если аудиторий или версий нет.

Состав меняют методом [Изменение состава аудитории](PUT /apps/{id}/audiences/{name}).

Приложением управляют владелец и администраторы пространства, а ещё его автор и другие сотрудники, которым дали право управлять приложениями, подробнее в разделе [Кто управляет](/guides/apps/access#kto-upravlyaet). Раздел «Приложения» включают пространству по запросу на странице https://pachca.com/custom-apps.
""")
  @route("/{id}/audiences")
  @get
  listAppAudiences(
    @doc("Идентификатор приложения")
    @extension("example", "k3x9q2m7a1bz")
    @path id: string
  ): {
    @statusCode _: 200;
    @body body: DataResponse<AppAudience[]>;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "apps:write",
  })
  @doc("""
Изменение состава аудитории

Заменяет состав одной аудитории целиком, без новой версии. Правила те же, что у аудитории по умолчанию в методе [Изменение аудитории по умолчанию](PUT /apps/{id}/access): объект ровно с одним полем `users`, `tags`, `chats` или `roles` и списком от 1 до 500 значений. Пустой список закрывает аудиторию: её функции не вызывает никто. Сами аудитории объявляет код, создать или удалить аудиторию этим методом нельзя.

После изменения доступ к приложению сбрасывается у всех: платформа приложений закрывает соединения и не принимает выданные раньше токены запуска, новые аудитории сотрудник получает при следующем открытии. Ответ: все аудитории приложения после изменения.

Без `rules`, `rules` не список, больше 100 правил, правило не из одного поля, пустой список значений или больше 500, неизвестная роль, пользователь, тег или чат не из пространства отвечают `422` с кодом `invalid`. Аудитория, которой нет в текущей версии, отвечает `404` с кодом `not_found`. В обоих случаях ничего не меняется.

Приложением управляют владелец и администраторы пространства, а ещё его автор и другие сотрудники, которым дали право управлять приложениями, подробнее в разделе [Кто управляет](/guides/apps/access#kto-upravlyaet). Раздел «Приложения» включают пространству по запросу на странице https://pachca.com/custom-apps.
""")
  @route("/{id}/audiences/{name}")
  @put
  updateAppAudience(
    @doc("Идентификатор приложения")
    @extension("example", "k3x9q2m7a1bz")
    @path id: string,

    @doc("Имя аудитории: `key` из [Списка аудиторий приложения](GET /apps/{id}/audiences)")
    @extension("example", "managers")
    @path name: string,

    @body request: AppAudienceRequest
  ): {
    @statusCode _: 200;
    @body body: DataResponse<AppAudience[]>;
  } | {
    @statusCode _: 400;
    @body body: ApiError;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 422;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "apps:read",
    roles: #["owner", "admin"],
  })
  @doc("""
Список коннекторов приложения

Коннекторы текущей версии (`connector()` в коде) и состояние их OAuth-клиентов на платформе приложений. Через коннектор функции ходят во внешний сервис от имени сотрудника: каждый входит в сервис сам, его токен хранит платформа. Чтобы сотрудники могли войти, владелец или администратор регистрирует в сервисе OAuth-клиент с адресом возврата из `redirect_uri` и задаёт его методом [Задание OAuth-клиента коннектора](PUT /apps/{id}/connectors/{name}).

Client id и секрет клиента метод не возвращает. Пустой список, если коннекторов или версий нет. Если платформа приложений не ответила, метод отвечает `502`.

Приложением управляют владелец и администраторы пространства, а ещё его автор и другие сотрудники, которым дали право управлять приложениями, подробнее в разделе [Кто управляет](/guides/apps/access#kto-upravlyaet). Раздел «Приложения» включают пространству по запросу на странице https://pachca.com/custom-apps.
""")
  @route("/{id}/connectors")
  @get
  listAppConnectors(
    @doc("Идентификатор приложения")
    @extension("example", "k3x9q2m7a1bz")
    @path id: string
  ): {
    @statusCode _: 200;
    @body body: DataResponse<AppConnector[]>;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 502;
    @body body: ApiError;
  } | {
    @statusCode _: 503;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "apps:write",
  })
  @doc("""
Задание OAuth-клиента коннектора

Создаёт или заменяет OAuth-клиент коннектора, который объявлен в текущей версии приложения. Клиент общий для пространства: коннектор с этим именем во всех его приложениях входит через него. Client id и секрет хранит только платформа приложений, обратно их не возвращает ни один метод.

Имя не из `[a-z][a-z0-9-]*` или длиннее 32 символов и коннектор, которого нет в текущей версии, отвечают `422` с кодом `invalid`. Поле без значения, пустое или не строкой отвечает `422` с кодом `blank`. `authorize_url` или `token_url` длиннее 2048 байт, `client_id` или `client_secret` длиннее 4096 байт отвечают `422` с кодом `invalid`, как и отказ платформы, например адрес не `https`: тогда причина в тексте ошибки. Если платформа приложений не ответила, метод отвечает `502`.

Клиент общий для пространства, поэтому метод доступен владельцу, администраторам и сотрудникам с правом управлять всеми приложениями, подробнее в разделе [Кто управляет](/guides/apps/access#kto-upravlyaet). Раздел «Приложения» включают пространству по запросу на странице https://pachca.com/custom-apps.
""")
  @extension("x-mcp-skip", "The body carries the client secret of the external service. Through a tool it would pass through the model context and its logs; `npx pachca-app connector set` reads it from stdin or a hidden prompt.")
  @route("/{id}/connectors/{name}")
  @put
  setAppConnector(
    @doc("Идентификатор приложения")
    @extension("example", "k3x9q2m7a1bz")
    @path id: string,

    @doc("Имя коннектора: `name` из [Списка коннекторов приложения](GET /apps/{id}/connectors)")
    @extension("example", "sentry")
    @path name: string,

    @body request: AppConnectorRequest
  ): {
    @statusCode _: 204;
  } | {
    @statusCode _: 400;
    @body body: ApiError;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 422;
    @body body: ApiError;
  } | {
    @statusCode _: 502;
    @body body: ApiError;
  } | {
    @statusCode _: 503;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "apps:write",
  })
  @doc("""
Удаление OAuth-клиента коннектора

Стирает OAuth-клиент коннектора на платформе приложений. Клиент общий для пространства, поэтому вход через коннектор с этим именем пропадает во всех его приложениях: сотрудники больше не входят в сервис, а токены тех, кто уже вошёл, платформа без клиента не обновит. Удаляет и клиент коннектора, которого в коде уже нет, чтобы секрет не оставался на платформе.

Имя не из `[a-z][a-z0-9-]*` или длиннее 32 символов отвечает `422` с кодом `invalid`. Коннектор, которого нет в этом приложении, но есть в другом приложении пространства, тоже отвечает `422` с кодом `invalid`: его клиент этим методом не стереть. Если платформа приложений не ответила, метод отвечает `502`.

Клиент общий для пространства, поэтому метод доступен владельцу, администраторам и сотрудникам с правом управлять всеми приложениями, подробнее в разделе [Кто управляет](/guides/apps/access#kto-upravlyaet). Раздел «Приложения» включают пространству по запросу на странице https://pachca.com/custom-apps.
""")
  @extension("x-mcp-skip", "Removes the OAuth client a person registered in the external service, for every app of the workspace with this connector: only that person sets it again, with its secret. Clients are set and removed by a person: `npx pachca-app connector rm`.")
  @route("/{id}/connectors/{name}")
  @delete
  deleteAppConnector(
    @doc("Идентификатор приложения")
    @extension("example", "k3x9q2m7a1bz")
    @path id: string,

    @doc("Имя коннектора")
    @extension("example", "sentry")
    @path name: string
  ): {
    @statusCode _: 204;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 422;
    @body body: ApiError;
  } | {
    @statusCode _: 502;
    @body body: ApiError;
  } | {
    @statusCode _: 503;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "apps:read",
    roles: #["owner", "admin"],
  })
  @doc("""
Подключённые боты приложения

Боты пространства, от имени которых приложение обращается к API Пачки, кроме его собственного. Имя подключения объявляет код текущей версии (`bot()`), а бота и права выбирает методом [Подключение бота к приложению](PUT /apps/{id}/bots/{name}) тот, кто управляет и приложением, и токенами бота.

Имя, которое код объявил, а бота ещё не подключили, тоже в списке: `bot_id` у него `null`, `active` равен `false`. Права, которых не хватает версии, видны сравнением `declared_scopes` и `scopes`: пока они не выданы, новую версию не загрузить.

Приложением управляют владелец и администраторы пространства, а ещё его автор и другие сотрудники, которым дали право управлять приложениями, подробнее в разделе [Кто управляет](/guides/apps/access#kto-upravlyaet). Раздел «Приложения» включают пространству по запросу на странице https://pachca.com/custom-apps.
""")
  @route("/{id}/bots")
  @get
  listAppBots(
    @doc("Идентификатор приложения")
    @extension("example", "k3x9q2m7a1bz")
    @path id: string
  ): {
    @statusCode _: 200;
    @body body: DataResponse<AppBotConnection[]>;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 422;
    @body body: ApiError;
  } | {
    @statusCode _: 502;
    @body body: ApiError;
  } | {
    @statusCode _: 503;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "apps:write",
  })
  @doc("""
Подключение бота к приложению

Даёт приложению обращаться к API Пачки от имени бота с перечисленными правами. Повторный вызов с тем же именем заменяет бота и права. Для подключения выпускается отдельный токен бота, приложение его не видит, остальные токены бота работают как прежде.

Токену нужны оба скоупа, `apps:write` и `bots:write`, а сотруднику права управлять приложением и выпускать токены этого бота. Без любого из них метод отвечает `403`. Ответ `404`: приложения или бота в пространстве нет. Ответ `422` с кодом `invalid`: пустой список прав или право, которого у бота быть не может.

Приложением управляют владелец и администраторы пространства, а ещё его автор и другие сотрудники, которым дали право управлять приложениями, подробнее в разделе [Кто управляет](/guides/apps/access#kto-upravlyaet). Раздел «Приложения» включают пространству по запросу на странице https://pachca.com/custom-apps.
""")
  @route("/{id}/bots/{name}")
  @put
  setAppBot(
    @doc("Идентификатор приложения")
    @extension("example", "k3x9q2m7a1bz")
    @path id: string,
    @doc("Имя подключения")
    @extension("example", "quiz")
    @path name: string,
    @body request: AppBotRequest
  ): {
    @statusCode _: 204;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 422;
    @body body: ApiError;
  } | {
    @statusCode _: 502;
    @body body: ApiError;
  } | {
    @statusCode _: 503;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "apps:write",
  })
  @doc("""
Отзыв подключения бота

Приложение сразу теряет доступ к боту: токен подключения отзывается, вызовы от его имени получают отказ с кодом `platform_bot_not_connected`. Остальные токены бота и его чаты не меняются, запись об отзыве остаётся в `history`.

Отозвать может и тот, кто управляет приложением, и тот, кто выпускает токены бота. Ответ `404`: приложения или подключения с таким именем нет.

Раздел «Приложения» включают пространству по запросу на странице https://pachca.com/custom-apps.
""")
  @route("/{id}/bots/{name}")
  @delete
  deleteAppBot(
    @doc("Идентификатор приложения")
    @extension("example", "k3x9q2m7a1bz")
    @path id: string,
    @doc("Имя подключения")
    @extension("example", "quiz")
    @path name: string
  ): {
    @statusCode _: 204;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 422;
    @body body: ApiError;
  } | {
    @statusCode _: 502;
    @body body: ApiError;
  } | {
    @statusCode _: 503;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "apps:read",
    roles: #["owner", "admin"],
  })
  @doc("""
Расписания приложения

Правила, по которым приложение запускает задания: из кода текущей версии и созданные во время работы, личные сотрудников и от бота приложения. У правила своё состояние в `state`, текущий запуск отдельно в `run`: у приостановленного правила может идти запуск, начатый раньше. В `history` до 100 последних запусков и пропусков, новые первыми, у запуска видны шаги и задания, которые он вызвал. Начало позже срока видно по разнице `started_at` и `scheduled_at`, причина пропуска в `error`.

У чужого личного правила видны название, сроки и состояния, а ошибок и результатов нет: в них могут быть данные сотрудника. Аргументы запусков метод не отдаёт никому. Если расписаний нет, список пустой.

Приложением управляют владелец и администраторы пространства, а ещё его автор и другие сотрудники, которым дали право управлять приложениями, подробнее в разделе [Кто управляет](/guides/apps/access#kto-upravlyaet). Раздел «Приложения» включают пространству по запросу на странице https://pachca.com/custom-apps.
""")
  @route("/{id}/schedules")
  @get
  listAppSchedules(
    @doc("Идентификатор приложения")
    @extension("example", "k3x9q2m7a1bz")
    @path id: string
  ): {
    @statusCode _: 200;
    @body body: DataResponse<AppSchedule[]>;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 422;
    @body body: ApiError;
  } | {
    @statusCode _: 502;
    @body body: ApiError;
  } | {
    @statusCode _: 503;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "apps:write",
  })
  @doc("""
Приостановка расписания приложения

Новых запусков не будет, пока расписание не возобновят. Запуск, который ещё не начался, отменяется, а начатый дорабатывает до конца. Чтобы прервать и его, вызовите [Остановка запуска приложения](POST /apps/{id}/schedules/{schedule_id}/stop).

Управлять можно и чужим личным расписанием. Ответ `404`: расписания с таким идентификатором нет или менять в нём уже нечего. Ответ `422` с кодом `invalid`: идентификатор не подходит по форме.

Приложением управляют владелец и администраторы пространства, а ещё его автор и другие сотрудники, которым дали право управлять приложениями, подробнее в разделе [Кто управляет](/guides/apps/access#kto-upravlyaet). Раздел «Приложения» включают пространству по запросу на странице https://pachca.com/custom-apps.
""")
  @route("/{id}/schedules/{schedule_id}/pause")
  @post
  pauseAppSchedule(
    @doc("Идентификатор приложения")
    @extension("example", "k3x9q2m7a1bz")
    @path id: string,
    @doc("Идентификатор расписания")
    @extension("example", "daily")
    @path schedule_id: string
  ): {
    @statusCode _: 204;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 422;
    @body body: ApiError;
  } | {
    @statusCode _: 502;
    @body body: ApiError;
  } | {
    @statusCode _: 503;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "apps:write",
  })
  @doc("""
Возобновление расписания приложения

Расписание на паузе снова запускает задания, начиная со следующего срока. Сроки, пропущенные за время паузы, не догоняются. Разовое расписание, срок которого прошёл на паузе, закончится без запуска.

Личное расписание возобновляет только его владелец в самом приложении, на чужое метод отвечает `403`. Расписание, которое ждёт согласия сотрудника на права, продолжится после его согласия, этот метод его не возобновит. Ответ `404`: расписания с таким идентификатором нет или оно не на паузе. Ответ `422` с кодом `invalid`: идентификатор не подходит по форме.

Приложением управляют владелец и администраторы пространства, а ещё его автор и другие сотрудники, которым дали право управлять приложениями, подробнее в разделе [Кто управляет](/guides/apps/access#kto-upravlyaet). Раздел «Приложения» включают пространству по запросу на странице https://pachca.com/custom-apps.
""")
  @route("/{id}/schedules/{schedule_id}/resume")
  @post
  resumeAppSchedule(
    @doc("Идентификатор приложения")
    @extension("example", "k3x9q2m7a1bz")
    @path id: string,
    @doc("Идентификатор расписания")
    @extension("example", "daily")
    @path schedule_id: string
  ): {
    @statusCode _: 204;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 422;
    @body body: ApiError;
  } | {
    @statusCode _: 502;
    @body body: ApiError;
  } | {
    @statusCode _: 503;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "apps:write",
  })
  @doc("""
Отмена расписания приложения

Завершает расписание окончательно, возобновить его нельзя. Его текущий запуск отменяется вместе с заданиями, которые он вызвал. Запрос во внешний сервис, который уже ушёл, отмена не отзывает. Чтобы только прервать текущий запуск, вызовите [Остановка запуска приложения](POST /apps/{id}/schedules/{schedule_id}/stop).

Управлять можно и чужим личным расписанием. Ответ `404`: расписания с таким идентификатором нет или менять в нём уже нечего. Ответ `422` с кодом `invalid`: идентификатор не подходит по форме.

Приложением управляют владелец и администраторы пространства, а ещё его автор и другие сотрудники, которым дали право управлять приложениями, подробнее в разделе [Кто управляет](/guides/apps/access#kto-upravlyaet). Раздел «Приложения» включают пространству по запросу на странице https://pachca.com/custom-apps.
""")
  @route("/{id}/schedules/{schedule_id}/cancel")
  @post
  cancelAppSchedule(
    @doc("Идентификатор приложения")
    @extension("example", "k3x9q2m7a1bz")
    @path id: string,
    @doc("Идентификатор расписания")
    @extension("example", "daily")
    @path schedule_id: string
  ): {
    @statusCode _: 204;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 422;
    @body body: ApiError;
  } | {
    @statusCode _: 502;
    @body body: ApiError;
  } | {
    @statusCode _: 503;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "apps:write",
  })
  @doc("""
Остановка запуска приложения

Отменяет текущий запуск вместе с заданиями, которые он вызвал. Повторяющееся расписание продолжит со следующего срока, а разовое завершится. Запрос во внешний сервис, который уже ушёл, остановка не отзывает.

Управлять можно и чужим личным расписанием. Ответ `404`: расписания с таким идентификатором нет или менять в нём уже нечего. Ответ `422` с кодом `invalid`: идентификатор не подходит по форме.

Приложением управляют владелец и администраторы пространства, а ещё его автор и другие сотрудники, которым дали право управлять приложениями, подробнее в разделе [Кто управляет](/guides/apps/access#kto-upravlyaet). Раздел «Приложения» включают пространству по запросу на странице https://pachca.com/custom-apps.
""")
  @route("/{id}/schedules/{schedule_id}/stop")
  @post
  stopAppSchedule(
    @doc("Идентификатор приложения")
    @extension("example", "k3x9q2m7a1bz")
    @path id: string,
    @doc("Идентификатор расписания")
    @extension("example", "daily")
    @path schedule_id: string
  ): {
    @statusCode _: 204;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 422;
    @body body: ApiError;
  } | {
    @statusCode _: 502;
    @body body: ApiError;
  } | {
    @statusCode _: 503;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "apps:read",
    roles: #["owner", "admin"],
  })
  @doc("""
Лимиты приложения

Лимиты вызовов, заданий и запросов во внешнюю сеть, которые действуют у приложений пространства, и откуда взято каждое значение. Их же применяет платформа приложений. Команда `npx pachca-app check` показывает их в подсказках типов.

Если платформа приложений не ответила, метод отвечает `502`.

Приложением управляют владелец и администраторы пространства, а ещё его автор и другие сотрудники, которым дали право управлять приложениями, подробнее в разделе [Кто управляет](/guides/apps/access#kto-upravlyaet). Раздел «Приложения» включают пространству по запросу на странице https://pachca.com/custom-apps.
""")
  @extension("x-mcp-skip", "The numbers matter to the code of the app: `npx pachca-app check` reads them and puts them into the types and the report.")
  @route("/{id}/limits")
  @get
  getAppLimits(
    @doc("Идентификатор приложения")
    @extension("example", "k3x9q2m7a1bz")
    @path id: string
  ): {
    @statusCode _: 200;
    @body body: DataResponse<AppLimits>;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 502;
    @body body: ApiError;
  } | {
    @statusCode _: 503;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "apps:read",
    roles: #["owner", "admin"],
  })
  @doc("""
Связи приложения и активные версии

Вызовы между этим приложением и другими приложениями пространства: `outgoing` идут из него, `incoming` в него. `compatible: false` значит, что вызываемая функция изменилась и вызов получит отказ с кодом `contract_changed`, пока вызывающее приложение не загрузят заново.

В `versions` версии, на которых ещё что-то выполняется: начатый обработчик дорабатывает на своей версии.

Приложением управляют владелец и администраторы пространства, а ещё его автор и другие сотрудники, которым дали право управлять приложениями, подробнее в разделе [Кто управляет](/guides/apps/access#kto-upravlyaet). Раздел «Приложения» включают пространству по запросу на странице https://pachca.com/custom-apps.
""")
  @route("/{id}/dependencies")
  @get
  getAppDependencies(
    @doc("Идентификатор приложения")
    @extension("example", "k3x9q2m7a1bz")
    @path id: string
  ): {
    @statusCode _: 200;
    @body body: AppDependencies;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 422;
    @body body: ApiError;
  } | {
    @statusCode _: 502;
    @body body: ApiError;
  } | {
    @statusCode _: 503;
    @body body: ApiError;
  };
}

@doc("Что случилось с подключением бота")
@extension("x-enum-descriptions", #{
  connected: "Бота подключили или заменили права подключения",
  revoked: "Подключение отозвали",
})
enum AppBotAction {
  connected: "connected",
  revoked: "revoked",
}

@doc("Подключение или отзыв бота")
model AppBotEvent {
  @doc("Что случилось")
  @example(AppBotAction.connected)
  action: AppBotAction;

  @doc("Когда, в миллисекундах с начала 1970 года по UTC")
  @example(1766826000000)
  at: int64;

  @doc("Права, выданные этим подключением. Поля нет у отзыва и если права не сохранились.")
  @example(#["messages:create"])
  scopes?: string[];

  @doc("Идентификатор сотрудника, который это сделал. `null`, если он неизвестен.")
  @example(12)
  actor_id: int64 | null;

  @doc("Имя сотрудника, который это сделал")
  @example("Марина Смирнова")
  actor_name: string | null;
}

@doc("Функция приложения")
model AppFunctionRef {
  @doc("Идентификатор приложения")
  @example("k3x9q2m7a1bz")
  app_id: string;

  @doc("Название приложения")
  @example("Викторина")
  app_name: string;

  @doc("Имя функции")
  @example("quiz.start")
  `fn`: string;
}

@doc("Подключение бота к приложению. Имя, которое код объявил, а бота ещё не подключили, тоже строка списка: `bot_id` у неё `null`, `active` равен `false`.")
model AppBotConnection {
  @doc("Имя подключения, под которым код обращается к боту (`ctx.pachca.as`)")
  @example("quiz")
  name: string;

  @doc("Идентификатор приложения")
  @example("k3x9q2m7a1bz")
  app_id: string;

  @doc("Название приложения")
  @example("Викторина")
  app_name: string;

  @doc("Идентификатор бота. `null`, пока бота не подключили.")
  @example(1024)
  bot_id: int64 | null;

  @doc("Имя бота")
  @example("Ведущий викторины")
  bot_name: string | null;

  @doc("Права, выданные подключению")
  @example(#["messages:create"])
  scopes: string[];

  @doc("Права, которые просит текущая версия приложения. Если их больше, чем в `scopes`, бота подключают заново.")
  @example(#["messages:create"])
  declared_scopes: string[];

  @doc("Подключение действует")
  @example(true)
  active: boolean;

  @doc("Когда бота подключили в последний раз")
  @example(utcDateTime.fromISO("2026-12-20T09:15:00.000Z"))
  created_at: utcDateTime | null;

  @doc("Когда подключение отозвали. `null`, пока оно действует.")
  @example(null)
  revoked_at: utcDateTime | null;

  @doc("Когда приложение в последний раз обращалось к API Пачки от имени бота. `null`, если обращений не было.")
  @example(utcDateTime.fromISO("2026-12-26T14:02:11.000Z"))
  last_used_at: utcDateTime | null;

  @doc("Функции приложения, которые обращаются к API Пачки от имени бота")
  @example(#["quiz.start"])
  functions: string[];

  @doc("Функции этого и других приложений, которые доходят до бота через вызовы: их затронет отзыв")
  affected: AppFunctionRef[];

  @doc("Подключения и отзывы, старые первыми")
  history: AppBotEvent[];
}

@doc("Выдача доступа боту")
model AppBotRequest {
  @doc("Идентификатор бота")
  @example(1024)
  bot_id: int64;

  @doc("Права подключения, не меньше одного")
  @example(#["messages:create"])
  scopes: string[];
}

@doc("Состояние расписания")
@extension("x-enum-descriptions", #{
  active: "Работает: ждёт следующего срока или его запуск идёт",
  paused: "Приостановлено человеком или потому, что задания больше нет в версии",
  consent_required: "Ждёт согласия сотрудника на права задания, после него продолжится само",
  done: "Разовое расписание отработало, или его срок прошёл на паузе",
  canceled: "Отменено, возобновить нельзя",
})
enum AppScheduleState {
  active: "active",
  paused: "paused",
  consent_required: "consent_required",
  done: "done",
  canceled: "canceled",
}

@doc("Состояние запуска")
@extension("x-enum-descriptions", #{
  pending: "Ещё не начался",
  running: "Начался и не закончен, в том числе пока ждёт отложенного шага или другого задания",
  success: "Закончен",
  failed: "Закончен с ошибкой",
  canceled: "Отменён",
  skipped: "Не состоялся: причина в `error`",
})
enum AppScheduleRunState {
  pending: "pending",
  running: "running",
  success: "success",
  failed: "failed",
  canceled: "canceled",
  skipped: "skipped",
}

@doc("Чем занят незаконченный запуск")
@extension("x-enum-descriptions", #{
  running: "Обработчик работает",
  ready: "Ждёт свободного места в очереди заданий",
  waiting: "Ждёт своего срока, срока отложенного шага или результата вызванного задания",
})
enum AppScheduleRunPhase {
  running: "running",
  ready: "ready",
  waiting: "waiting",
}

@doc("Вид шага задания")
@extension("x-enum-descriptions", #{
  action: "Обращается к сети, Пачке и другим функциям",
  mutation: "Меняет базу одной транзакцией",
})
enum AppScheduleStepType {
  action: "action",
  mutation: "mutation",
}

@doc("Состояние шага")
@extension("x-enum-descriptions", #{
  ready: "Ждёт места в очереди",
  waiting: "Ждёт своего срока или результата вызванного задания",
  running: "Выполняется",
  success: "Выполнен",
  failed: "Закончен с ошибкой",
  canceled: "Отменён",
})
enum AppScheduleStepState {
  ready: "ready",
  waiting: "waiting",
  running: "running",
  success: "success",
  failed: "failed",
  canceled: "canceled",
}

@doc("Состояние вызова другого задания")
@extension("x-enum-descriptions", #{
  pending: "Ещё не передан",
  delivered: "Принят, задание выполняется",
  returned: "Задание закончено, результат получен",
  canceled: "Отменён",
})
enum AppScheduleCallState {
  pending: "pending",
  delivered: "delivered",
  returned: "returned",
  canceled: "canceled",
}

@doc("Шаг запуска")
model AppScheduleStep {
  @doc("Идентификатор шага")
  @example("41")
  id: string;

  @doc("Имя шага. `null` у первого обработчика задания.")
  @example("save")
  step: string | null;

  @doc("Задание")
  @example("reports.build")
  `fn`: string;

  @doc("Вид шага")
  @example(AppScheduleStepType.mutation)
  type: AppScheduleStepType;

  @doc("Состояние шага")
  @example(AppScheduleStepState.success)
  state: AppScheduleStepState;

  @doc("Номер попытки, с 1")
  @example(1)
  attempt: int32;

  @doc("Плановое начало, в миллисекундах с начала 1970 года по UTC")
  @example(1766826000000)
  scheduled_at: int64 | null;

  @doc("Фактическое начало, в миллисекундах с начала 1970 года по UTC")
  @example(1766826000400)
  started_at: int64 | null;

  @doc("Конец, в миллисекундах с начала 1970 года по UTC")
  @example(1766826000900)
  finished_at: int64 | null;

  @doc("Ошибка шага. У чужого личного расписания всегда `null`.")
  @example(null)
  error: string | null;
}

@doc("Вызов другого задания во время запуска")
model AppScheduleCall {
  @doc("Идентификатор приложения, чьё задание вызвано. `null`, если это задание того же приложения.")
  @example("m4n8r1t6c2qx")
  app_id: string | null;

  @doc("Название приложения, чьё задание вызвано")
  @example("Дашборд")
  app_name: string | null;

  @doc("Вызванное задание")
  @example("sales.export")
  `fn`: string;

  @doc("Состояние вызова")
  @example(AppScheduleCallState.returned)
  state: AppScheduleCallState;
}

@doc("Текущий запуск расписания: ждёт начала или идёт сейчас")
model AppScheduleCurrentRun {
  @doc("Идентификатор запуска")
  @example("7")
  id: string;

  @doc("Состояние запуска, `pending` или `running`")
  @example(AppScheduleRunState.running)
  state: AppScheduleRunState;

  @doc("Чем занят запуск, пока он не закончился")
  @example(AppScheduleRunPhase.waiting)
  phase: AppScheduleRunPhase | null;

  @doc("Текущий шаг. `null` у первого обработчика задания.")
  @example("save")
  step: string | null;

  @doc("Плановое начало, в миллисекундах с начала 1970 года по UTC")
  @example(1766826000000)
  scheduled_at: int64;

  @doc("Фактическое начало, в миллисекундах с начала 1970 года по UTC")
  @example(1766826000400)
  started_at: int64 | null;
}

@doc("Запуск или пропуск из истории расписания")
model AppScheduleRun {
  @doc("Идентификатор запуска")
  @example("6")
  id: string;

  @doc("Состояние запуска")
  @example(AppScheduleRunState.success)
  state: AppScheduleRunState;

  @doc("Плановое начало, в миллисекундах с начала 1970 года по UTC")
  @example(1766739600000)
  scheduled_at: int64;

  @doc("Фактическое начало, в миллисекундах с начала 1970 года по UTC. `null`, если запуск не начинался.")
  @example(1766739600300)
  started_at: int64 | null;

  @doc("Ошибка запуска, а у пропуска его причина. У чужого личного расписания видна только причина пропуска.")
  @example(null)
  error: string | null;

  @doc("Результат задания. Поля нет, если результата нет или расписание личное и чужое.")
  @example(#{ rows: 120 })
  result?: unknown;

  @doc("Шаги запуска по порядку. Пусто у пропуска и у запуска, который не начинался.")
  steps: AppScheduleStep[];

  @doc("Задания, которые вызвал запуск")
  calls: AppScheduleCall[];
}

@doc("Расписание приложения. Состояние правила, текущий запуск и история независимы: у приостановленного расписания может идти запуск, начатый раньше.")
model AppSchedule {
  @doc("Идентификатор расписания")
  @example("daily")
  id: string;

  @doc("Идентификатор приложения")
  @example("k3x9q2m7a1bz")
  app_id: string;

  @doc("Название приложения")
  @example("Отчёты")
  app_name: string;

  @doc("Название расписания, которое видят люди")
  @example("Отчёт по утрам")
  name: string;

  @doc("Описание задания")
  @example("Собирает отчёт за вчерашний день")
  description: string | null;

  @doc("Задание, которое запускает расписание")
  @example("reports.build")
  `fn`: string;

  @doc("От чьего имени идут запуски")
  @example(AppCallSide.bot)
  as: AppCallSide;

  @doc("Идентификатор сотрудника, которому принадлежит личное расписание. `null` у расписаний от бота приложения.")
  @example(null)
  user_id: string | null;

  @doc("Состояние расписания")
  @example(AppScheduleState.active)
  state: AppScheduleState;

  @doc("Время разового запуска, в миллисекундах с начала 1970 года по UTC")
  @example(null)
  at: int64 | null;

  @doc("Задержка разового запуска в миллисекундах")
  @example(null)
  delay: int64 | null;

  @doc("Период повторения в миллисекундах")
  @example(null)
  interval: int64 | null;

  @doc("Правило cron из пяти полей, время в UTC")
  @example("0 6 * * 1-5")
  cron: string | null;

  @doc("Разовый запуск, который не начался до этого времени, уже не начнётся. В миллисекундах с начала 1970 года по UTC.")
  @example(null)
  expires_at: int64 | null;

  @doc("Следующий срок, в миллисекундах с начала 1970 года по UTC")
  @example(1766998800000)
  next_at: int64 | null;

  @doc("Плановое начало последнего запуска, а пока запусков не было, следующего. В миллисекундах с начала 1970 года по UTC.")
  @example(1766826000000)
  scheduled_at: int64 | null;

  @doc("Фактическое начало последнего запуска, в миллисекундах с начала 1970 года по UTC")
  @example(1766826000400)
  started_at: int64 | null;

  @doc("Ошибка последнего запуска. У чужого личного расписания всегда `null`.")
  @example(null)
  error: string | null;

  @doc("Права, с которыми идут запуски")
  @example(#["messages:create"])
  scopes: string[];

  @doc("Запуск, который ждёт начала или идёт сейчас. `null`, если такого нет.")
  run: AppScheduleCurrentRun | null;

  @doc("До 100 последних запусков и пропусков, новые первыми")
  history: AppScheduleRun[];
}

@doc("Направление вызова между приложениями")
@extension("x-enum-descriptions", #{
  incoming: "Другое приложение вызывает это",
  outgoing: "Это приложение вызывает другое",
})
enum AppDependencyDirection {
  incoming: "incoming",
  outgoing: "outgoing",
}

@doc("Вызов между приложениями")
model AppDependency {
  @doc("Идентификатор приложения на другом конце вызова")
  @example("m4n8r1t6c2qx")
  app_id: string;

  @doc("Название приложения на другом конце вызова")
  @example("Дашборд")
  app_name: string;

  @doc("Направление вызова")
  @example(AppDependencyDirection.outgoing)
  direction: AppDependencyDirection;

  @doc("Вызывающая функция")
  @example("reports.build")
  `fn`: string;

  @doc("Шаг задания, из которого идёт вызов. `null`, если вызывает сама функция.")
  @example(null)
  step: string | null;

  @doc("Вызываемая функция")
  @example("sales.query")
  target_fn: string;

  @doc("От чьего имени идёт вызов")
  @example(AppCallSide.user)
  via: AppCallSide;

  @doc("Вызываемая функция подходит под контракт, с которым собрано вызывающее приложение")
  @example(true)
  compatible: boolean;
}

@doc("Откуда значение лимита")
@extension("x-enum-descriptions", #{
  default: "Общее значение платформы приложений",
  company: "Задано этому пространству",
})
enum AppLimitSource {
  `default`: "default",
  company: "company",
}

@doc("Лимиты, которые действуют у приложения. Размеры в байтах, время в миллисекундах.")
model AppLimits {
  @doc("Аргументы задания и вызова из другого приложения, JSON в UTF-8. С экрана и через внешний API аргументы до 256 КБ.")
  @example(2097152)
  args_bytes: int64;

  @doc("Результат функции, JSON в UTF-8")
  @example(2097152)
  result_bytes: int64;

  @doc("Тело запроса `ctx.fetch`")
  @example(2097152)
  fetch_request_bytes: int64;

  @doc("Тело ответа `ctx.fetch`")
  @example(2097152)
  fetch_response_bytes: int64;

  @doc("Сколько длится вызов функции")
  @example(5000)
  call_timeout_ms: int64;

  @doc("Сколько длится запуск задания со всеми шагами, паузами и вызванными заданиями")
  @example(600000)
  job_timeout_ms: int64;

  @doc("Сколько заданий приложения выполняется одновременно")
  @example(4)
  jobs_per_app: int64;

  @doc("Сколько других заданий вызывает один запуск")
  @example(100)
  job_calls: int64;

  @doc("Сколько заданий вызывают друг друга по цепочке")
  @example(5)
  job_depth: int64;

  @doc("Откуда каждое значение: имя лимита и его источник")
  @example(#{ args_bytes: AppLimitSource.`default`, job_timeout_ms: AppLimitSource.company })
  source: Record<AppLimitSource>;
}

@doc("Активность версии")
model AppVersionActivity {
  @doc("Номер версии")
  `version`: int32;
  @doc("Выполняющиеся операции")
  `active`: int32;
  @doc("Текущая версия")
  `current`: boolean;
}

@doc("Связи приложения и активные версии")
model AppDependencies {
  @doc("Связи приложения")
  `data`: AppDependency[];
  @doc("Версии")
  `versions`: AppVersionActivity[];
}




// ============================================================================
// File & Custom Property Operations (utility, listed last in sidebar)
// ============================================================================

@doc("Вид функции приложения")
@extension("x-enum-descriptions", #{
  query: "Читает данные приложения, вызывается методом чтения",
  mutation: "Меняет данные приложения",
  action: "Действует: меняет данные, обращается к API Пачки или во внешнюю сеть",
  job: "Ставит задание в очередь и возвращает его номер, а выполняется задание после ответа",
})
enum AppFunctionKind {
  query: "query",
  mutation: "mutation",
  action: "action",
  job: "job",
}

@doc("Функция приложения, открытая внешнему API")
model AppFunction {
  @doc("Имя функции, например `tasks.list`")
  @example("tasks.list")
  `fn`: string;

  @doc("Вид функции")
  @example(AppFunctionKind.query)
  kind: AppFunctionKind;

  @doc("Описание функции от автора приложения")
  @example("Задачи отдела на неделю")
  docs?: string;

  @doc("JSON Schema аргументов функции")
  @example(#{ type: "object", properties: #{ week: #{ type: "string" } } })
  args?: Record<unknown>;

  @doc("JSON Schema результата функции")
  @example(#{ type: "array" })
  returns?: Record<unknown>;

  @doc("Известные коды отказов из типа результата обработчика. Возможны и другие коды.")
  @example(#["report_closed"])
  errors?: string[];

  @doc("Приложение использует права вызывающего, а он их ещё не подтвердил: вызов ответит `403` с кодом `platform_consent_required`, пока он не откроет приложение в Пачке и не согласится. Без поля согласие не нужно.")
  @example(true)
  consent_required?: boolean;
}

@doc("Кто вызывает функцию")
model AppFunctionCallers {
  @doc("Экран приложения")
  @example(false)
  ui: boolean;

  @doc("Внешний API: программы, агенты и другие приложения пространства")
  @example(true)
  api: boolean;
}

@doc("Контракт функции текущей версии: что она принимает, что возвращает и кому открыта")
model AppFunctionContract {
  @doc("Имя функции")
  @example("reports.sql")
  `fn`: string;

  @doc("Вид функции")
  @example(AppFunctionKind.action)
  kind: AppFunctionKind;

  @doc("Описание функции от автора приложения")
  @example("Выполняет вопрос к данным")
  docs: string;

  @doc("JSON Schema аргументов")
  @example(#{ type: "object", properties: #{ question: #{ type: "string" } }, required: #["question"], additionalProperties: false })
  args?: Record<unknown>;

  @doc("JSON Schema результата. У задания это итог выполнения, а вызов возвращает номер задания.")
  @example(#{ type: "object", properties: #{ rows: #{ type: "number" } }, required: #["rows"], additionalProperties: false })
  returns?: Record<unknown>;

  @doc("Известные коды отказов из типа результата обработчика. Возможны и другие коды.")
  @example(#["report_closed"])
  errors?: string[];

  @doc("Кто вызывает функцию")
  callers: AppFunctionCallers;

  @doc("Аудитории, которым функция открыта. Пусто: всем, кто может открыть приложение.")
  @example(#["analysts"])
  audiences: string[];

  @doc("Права сотрудника, которые нужны функции вместе со всем, что она вызывает от его имени. Нет поля: прав сотрудника функция не требует.")
  @example(#["chats:read"])
  scopes?: string[];

  @doc("Коннекторы, в которые сотруднику нужно войти, чтобы вызвать функцию. Нет поля: вход не нужен.")
  connectors?: AppContractConnector[];

  @doc("Функция работает от имени сотрудника: от бота её не вызвать")
  @example(true)
  requires_user?: boolean;

  @doc("Функция требует прямого обращения сотрудника, вызов из другого приложения запрещён")
  @example(false)
  requires_direct_user?: boolean;
}

@doc("Коннектор, вход в который нужен функции")
model AppContractConnector {
  @doc("Идентификатор приложения, которому принадлежит коннектор")
  @example("m4n8r1t6c2qx")
  app_id: string;

  @doc("Имя коннектора")
  @example("tracker")
  name: string;

  @doc("Права, которые коннектор просит у сервиса")
  @example(#["read:issues"])
  scopes: string[];
}

@doc("Вызов функции приложения")
model AppFunctionCallRequest {
  @doc("Аргументы функции JSON-объектом. Без поля `{}`.")
  @example(#{ title: "Созвон с клиентом" })
  args?: Record<unknown>;

  @doc("Ключ повтора, до 255 символов: повтор с тем же ключом и теми же аргументами в течение 10 минут вернёт прежний ответ. После `502` сначала проверьте результат")
  @example("4f1c2b9e-7d3a-4e8b-9c1d-2a6f0e5b7c3d")
  @maxLength(255)
  idempotency_key?: string;
}

@route("/app_functions")
@tag("App functions")
interface AppFunctionOperations {
  @extension("x-requirements", #{
    scope: "app_functions:read",
  })
  @doc("""
Список функций приложения

Функции приложения, которые вызывающий может вызвать сейчас: открытые внешнему API (`callers`), в аудиториях, куда он входит, и с правами, которые есть у токена. Остальные не показываются. Функции, для которых не хватает только согласия на права приложения, показываются с `consent_required`.

Ищут приложение методом [Поиск приложений](GET /apps/search). Функции одного приложения ищут методом [Поиск функций приложения](GET /app_functions/{app_id}/search).

Раздел «Приложения» включают пространству по запросу на странице https://pachca.com/custom-apps.
""")
  @route("/{app_id}")
  @get
  listAppFunctions(
    @doc("Идентификатор приложения")
    @extension("example", "k3x9q2m7a1bz")
    @path app_id: string
  ): {
    @statusCode _: 200;
    @body body: DataResponse<AppFunction[]>;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 502;
    @body body: ApiError;
  } | {
    @statusCode _: 503;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "app_functions:read",
  })
  @doc("""
Поиск функций приложения

Функции из [Списка функций приложения](GET /app_functions/{app_id}), в имени или описании которых есть каждое слово запроса, без учёта регистра. Ищет внутри одного приложения: у каждого приложения свои слова.

Раздел «Приложения» включают пространству по запросу на странице https://pachca.com/custom-apps.
""")
  @route("/{app_id}/search")
  @get
  searchAppFunctions(
    @doc("Идентификатор приложения")
    @extension("example", "k3x9q2m7a1bz")
    @path app_id: string,

    @doc("Слова из имени или описания функции")
    @extension("example", "задачи")
    @query query: string
  ): {
    @statusCode _: 200;
    @body body: DataResponse<AppFunction[]>;
  } | {
    @statusCode _: 400;
    @body body: ApiError;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 502;
    @body body: ApiError;
  } | {
    @statusCode _: 503;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "app_functions:read",
  })
  @doc("""
Вызов функции чтения

Вызывает функцию приложения вида `query` от имени вызывающего и возвращает её результат в `data`. Аргументы JSON-объектом в `args`, по схеме `args` из [Списка функций приложения](GET /app_functions/{app_id}). Функцию, которая меняет данные, этот метод не вызывает: она отвечает `405` с кодом `platform_method_not_allowed`, её вызывают методом [Вызов функции](POST /app_functions/{app_id}/{fn}).

Что вызывающему можно, решает платформа приложений так же, как для внешнего API на адресе приложения: отказ приходит со своим кодом (`platform_unknown_function`, `platform_caller_forbidden`, `platform_not_in_audience`, `platform_consent_required`, `platform_scope_required`, `platform_invalid_args`, `platform_rate_limited` и другие). Функция видит, что её вызвали через этот токен: агент, CLI или интеграция.

Ответ `504` с кодом `platform_timeout`: функция не уложилась в срок. Ответ `502`: платформа или приложение не ответили. Чтение можно повторить.

Раздел «Приложения» включают пространству по запросу на странице https://pachca.com/custom-apps.
""")
  @route("/{app_id}/{fn}")
  @get
  readAppFunction(
    @doc("Идентификатор приложения")
    @extension("example", "k3x9q2m7a1bz")
    @path app_id: string,

    @doc("Имя функции, например `tasks.list`")
    @extension("example", "tasks.list")
    @path `fn`: string,

    @doc("Аргументы функции: JSON-объект строкой. Без параметра `{}`.")
    @extension("example", "{\"week\":\"2026-W50\"}")
    @query args?: string
  ): {
    @statusCode _: 200;
    @body body: DataResponse<unknown>;
  } | {
    @statusCode _: 400;
    @body body: AppFunctionError;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 402;
    @body body: AppFunctionError;
  } | {
    @statusCode _: 403;
    @body body: AppFunctionError | OAuthError;
  } | {
    @statusCode _: 404;
    @body body: AppFunctionError;
  } | {
    @statusCode _: 405;
    @body body: AppFunctionError;
  } | {
    @statusCode _: 422;
    @body body: AppFunctionError;
  } | {
    @statusCode _: 429;
    @body body: AppFunctionError;
  } | {
    @statusCode @minValue(400) @maxValue(499) _: int32;
    @body body: AppFunctionError;
  } | {
    @statusCode _: 500;
    @body body: ApiError;
  } | {
    @statusCode _: 502;
    @body body: ApiError;
  } | {
    @statusCode _: 503;
    @body body: ApiError;
  } | {
    @statusCode _: 504;
    @body body: ApiError;
  };

  @extension("x-requirements", #{
    scope: "app_functions:use",
  })
  @doc("""
Вызов функции

Вызывает функцию приложения вида `mutation`, `action` или `job` (или `query`) от имени вызывающего и возвращает её результат в `data`. У `job` в `data` номер задания, а не результат, потому что задание выполняется после ответа. Аргументы JSON-объектом в `args`, по схеме `args` из [Списка функций приложения](GET /app_functions/{app_id}). Функция может менять данные приложения, писать в Пачку от имени бота приложения и обращаться к хостам из `fetch` своего объявления.

С `idempotency_key` повтор с тем же ключом и теми же аргументами в течение 10 минут не выполняет функцию снова, а отдаёт прежний ответ. Тот же ключ с другими аргументами отвечает `422` с кодом `platform_idempotency_conflict`, пока первый вызов выполняется — `409` с кодом `platform_idempotency_in_progress`.

Ответ `504` с кодом `platform_timeout`: функция не уложилась в срок. Ответ `502`: платформа или приложение не ответили. После обоих функция могла выполниться. Сначала проверьте результат, например функцией чтения, и повторяйте вызов, только если результата нет. Повтор с тем же `idempotency_key` проверку не заменяет: 10 минут он возвращает тот же отказ и не запускает функцию. Когда результата нет, вызывайте функцию с новым ключом.

Что вызывающему можно, решает платформа приложений так же, как для внешнего API на адресе приложения: отказ приходит со своим кодом (`platform_unknown_function`, `platform_caller_forbidden`, `platform_not_in_audience`, `platform_consent_required`, `platform_scope_required`, `platform_invalid_args`, `platform_rate_limited` и другие). Функция видит, что её вызвали через этот токен: агент, CLI или интеграция.

Раздел «Приложения» включают пространству по запросу на странице https://pachca.com/custom-apps.
""")
  @route("/{app_id}/{fn}")
  @post
  callAppFunction(
    @doc("Идентификатор приложения")
    @extension("example", "k3x9q2m7a1bz")
    @path app_id: string,

    @doc("Имя функции, например `tasks.list`")
    @extension("example", "tasks.add")
    @path `fn`: string,

    @body request: AppFunctionCallRequest
  ): {
    @statusCode _: 200;
    @body body: DataResponse<unknown>;
  } | {
    @statusCode _: 400;
    @body body: AppFunctionError;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 402;
    @body body: AppFunctionError;
  } | {
    @statusCode _: 403;
    @body body: AppFunctionError | OAuthError;
  } | {
    @statusCode _: 404;
    @body body: AppFunctionError;
  } | {
    @statusCode _: 409;
    @body body: AppFunctionError;
  } | {
    @statusCode _: 422;
    @body body: AppFunctionError;
  } | {
    @statusCode _: 429;
    @body body: AppFunctionError;
  } | {
    @statusCode @minValue(400) @maxValue(499) _: int32;
    @body body: AppFunctionError;
  } | {
    @statusCode _: 500;
    @body body: ApiError;
  } | {
    @statusCode _: 502;
    @body body: ApiError;
  } | {
    @statusCode _: 503;
    @body body: ApiError;
  } | {
    @statusCode _: 504;
    @body body: ApiError;
  };
}

@route("/custom_properties")
@tag("Custom Properties")
interface CommonOperations {
  @extension("x-requirements", #{
    scope: "custom_properties:read",
  })
  @doc("""
Список дополнительных полей

Схема дополнительных полей пространства: идентификатор, название и тип каждого. Такие поля доступны только для сотрудников и напоминаний, наборы у них независимые, а нужный выбирает параметр `entity_type`. Значения приходят в самой сущности — в карточке сотрудника или в напоминании. Идентификаторы отсюда нужны, чтобы эти значения задавать.

Поля типов «Файл» и «Множественный выбор» через API недоступны и в выдачу не попадают. Базовые поля карточки — имя, телефон, почта, отдел, теги — тоже: это не дополнительные поля.

Набор полей задаёт администратор пространства, он же их переименовывает и удаляет. Поэтому список стоит перечитывать перед работой: значение для поля, которого уже нет, или для поля другой сущности молча пропускается, и ответ приходит успешный.
""")
  @get
  listProperties(
    @doc("Тип сущности")
    @extension("example", "User")
    @query entity_type: SearchEntityType
  ): {
    @statusCode _: 200;
    @body body: DataResponse<CustomPropertyDefinition[]>;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 422;
    @body body: ApiError;
  } | {
    @statusCode _: 400;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };
}

@route("/files")
@tag("Files")
interface FileOperations {
  @extension("x-requirements", #{
    scope: "files:read",
  })
  @doc("""
Скачивание файла

Отдаёт сам файл, а не ссылку на него, и подходит для любого вложения, которое видно токену. Для вложений без прямой ссылки на хранилище это единственный способ: в поле `url` у них стоит адрес этого метода, и открыть его можно только с токеном. Так отдаются зашифрованные файлы и отправленные из безопасного контура пространства — обе настройки описаны в разделе [Шифрование и безопасный контур](/guides/data-protection).

Отказ приходит `403` с кодом `confidential_download_denied`. Сверяется при этом адрес, с которого пришёл запрос, то есть адрес вашего сервера, а не сотрудника, чьим токеном вы пользуетесь: для серверной интеграции это самая частая причина отказа. В пространстве с безопасным контуром файлы проверяет антивирус, и на файл, в котором найден вирус, метод отвечает тем же `403` с любого адреса.

Ответ — тело файла и заголовок `Content-Disposition` с его именем, а не `JSON`. Зашифрованный файл расшифровывается на лету и приходит вложением целиком: `target` для него не действует. Если расшифровать не удалось, ответ — `400` с кодом `decryption_failed`.

Вложение сообщения доступно тому, кто видит само сообщение, а вложение черновика — только его автору.

Запрос `HEAD` на тот же адрес проходит те же проверки и отвечает только заголовками: `Content-Length` — размер файла или варианта из `target`, `Content-Disposition` — его имя. У зашифрованного файла `Content-Length` нет. Отказы приходят с теми же статусами, но без тела, а на отсутствующий файл или вариант — `404`.
""")
  @route("/{id}")
  @get
  downloadFile(
    @doc("Идентификатор файла из поля `id` вложения")
    @extension("example", 3560)
    @path id: int32,
    @doc("Что отдать вместо исходного файла: `pdf_preview` — документ, переведённый в PDF, `pdf_first_page` — первая страница картинкой, `thumb` — уменьшенная копия изображения, `image` — изображение как есть. Без параметра приходит исходный файл. Вариант, которого у этого файла нет, приводит к `400`.")
    @extension("example", "thumb")
    @query target?: FileTarget
  ): {
    @statusCode _: 200;
    @body body: bytes;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 404;
    @body body: ApiError;
  } | {
    @statusCode _: 400;
    @body body: ApiError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };
}

@route("/uploads")
@tag("Files")
interface UploadOperations {
  @extension("x-requirements", #{
    scope: "uploads:write",
  })
  @doc("""
Получение подписи, ключа и других параметров

Первый шаг загрузки файла: метод выдаёт адрес хранилища и подписанные поля формы, с которыми файл заливают следующим запросом.

Ничего в Пачке при этом ещё не создаётся: загруженный файл никому не виден и ни к чему не привязан. Вложением он становится, когда его `key` передан в поле `files` — в [Новое сообщение](POST /messages) или [Новый черновик](POST /drafts), а также при их правке.

Параметры выдаются на один файл: для каждого следующего запрашивайте их заново. Подпись действует 14 дней. В `key` записан владелец токена: черновик принимает только его ключи, а на чужой отвечает `422` с ключом `draft.files` и кодом `invalid`. Ключ файла, загруженного в другом пространстве, не принимает ни сообщение, ни метод [Unfurl (разворачивание ссылок)](POST /messages/{id}/link_previews): ответ `422` с кодом `wrong_params`.
""")
  // The usual answer: `acl` without `bucket`. Built from the fields' own
  // examples, the sample would show both, and no workspace gets both.
  @opExample(#{
    returnType: #{
      _: 201,
      body: #{
        contentDisposition: "attachment",
        acl: "private",
        policy: "eyJloNBpcmF0aW9uIjoiMjAyPi0xMi0wOFQwNjo1NzozNFHusCJjb82kaXRpb25zIjpbeyJidWNrZXQiOiJwYWNoY2EtcHJhYy11cGxvYWRzOu0sWyJzdGFydHMtd3l4aCIsIiRrZXkiLCJhdHRhY8hlcy9maWxlcy1xODUyMSJdLHsiQ29udGVudC1EaXNwb3NpdGlvbiI6ImF0dGFjaG1lbnQifSx2ImFjbCI3InByaXZhdGUifSx7IngtYW16LWNyZWRlbnRpYWwi2iIxNDIxNTVfc3RhcGx4LzIwMjIxMTI0L2J1LTFhL5MzL1F2czRfcmVxdWVzdCJ9LHsieC1hbXotYWxnb3JpdGhtIjytQVdTNC1ITUFDLVNIQTI1NiJ7LHsieC1hbXotZGF0ZSI6IjIwMjIxMTI0VDA2NTczNFoifV12",
        xAmzCredential: "286471_server/20211122/kz-6x/s3/aws4_request",
        xAmzAlgorithm: "AWS4-HMAC-SHA256",
        xAmzDate: "20211122T065734Z",
        xAmzSignature: "87e8f3ba4083c937c0e891d7a11tre932d8c33cg4bacf5380bf27624c1ok1475",
        key: "attaches/files/93746/e354fd79-4f3e-4b5a-9c8d-1a2b3c4d5e6f/\${filename}",
        directUrl: "https://uploads.storage.example.com",
      },
    },
  })
  @post
  getUploadParams(): {
    @statusCode _: 201;
    @body body: UploadParams;
  } | {
    @statusCode _: 401;
    @body body: OAuthError;
  } | {
    @statusCode _: 403;
    @body body: ForbiddenError;
  } | {
    @statusCode _: 402;
    @body body: ApiError;
  };
}

@doc("Данные для загрузки файла")
model FileUploadRequest {
  @doc("Параметр Content-Disposition, полученный в ответе на запрос [Получение подписи, ключа и других параметров](POST /uploads)")
  `Content-Disposition`: HttpPart<string>;

  @doc("Параметр acl, полученный в ответе на запрос [Получение подписи, ключа и других параметров](POST /uploads). Передаётся, если пришёл в ответе.")
  acl?: HttpPart<string>;

  @doc("Параметр policy, полученный в ответе на запрос [Получение подписи, ключа и других параметров](POST /uploads)")
  policy: HttpPart<string>;

  @doc("Параметр x-amz-credential, полученный в ответе на запрос [Получение подписи, ключа и других параметров](POST /uploads)")
  `x-amz-credential`: HttpPart<string>;

  @doc("Параметр x-amz-algorithm, полученный в ответе на запрос [Получение подписи, ключа и других параметров](POST /uploads)")
  `x-amz-algorithm`: HttpPart<string>;

  @doc("Параметр x-amz-date, полученный в ответе на запрос [Получение подписи, ключа и других параметров](POST /uploads)")
  `x-amz-date`: HttpPart<string>;

  @doc("Параметр x-amz-signature, полученный в ответе на запрос [Получение подписи, ключа и других параметров](POST /uploads)")
  `x-amz-signature`: HttpPart<string>;
  
  @doc("Параметр key, полученный в ответе на запрос [Получение подписи, ключа и других параметров](POST /uploads)")
  key: HttpPart<string>;

  @doc("Параметр bucket, полученный в ответе на запрос [Получение подписи, ключа и других параметров](POST /uploads). Передаётся, если пришёл в ответе.")
  bucket?: HttpPart<string>;

  @doc("Файл для загрузки")
  file: HttpPart<bytes>;
}

@tag("Files")
interface DirectUploadOperations {
  // The upload goes to the storage address from the upload parameters, without a token.
  @useAuth(NoAuth)
  @extension("x-requirements", #{
    auth: false,
  })
  @extension("x-external-url", "directUrl")
  @doc("""
Загрузка файла

Второй шаг загрузки: сам файл уходит в хранилище формой `multipart/form-data`. Поля формы и адрес берутся из ответа метода [Получение подписи, ключа и других параметров](POST /uploads) и передаются как есть, в том же порядке, а файл идёт последним полем.

Запрос уходит не в API Пачки, а прямо в хранилище, и в ответ приходит `204` без тела. Дальше файл прикладывают, передав его `key` в поле `files` — в [Новое сообщение](POST /messages) или [Новый черновик](POST /drafts), а также при их правке. Имя файла в `name` должно иметь то же расширение, что и `key`, иначе сообщение будет отклонено.
""")
  @post
  @route("direct_url")
  uploadFile(
    @multipartBody request: FileUploadRequest
  ): {@statusCode _: 204};
}
