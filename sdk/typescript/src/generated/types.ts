/**
 * Роль в пространстве для правила аудитории
 *
 * A response may carry a value this SDK does not list yet: it arrives as the raw string.
 */
export enum AppAudienceRole {
  /** Владелец пространства */
  Owner = "owner",
  /** Администратор */
  Admin = "admin",
  /** Сотрудник */
  User = "user",
  /** Мульти-гость */
  MultiGuest = "multi_guest",
  /** Гость */
  Guest = "guest",
}

/**
 * Что случилось с подключением бота
 *
 * A response may carry a value this SDK does not list yet: it arrives as the raw string.
 */
export enum AppBotAction {
  /** Бота подключили или заменили права подключения */
  Connected = "connected",
  /** Подключение отозвали */
  Revoked = "revoked",
}

/**
 * От чьего имени приложение обращается к функции
 *
 * A response may carry a value this SDK does not list yet: it arrives as the raw string.
 */
export enum AppCallSide {
  /** От имени сотрудника */
  User = "user",
  /** От бота приложения */
  Bot = "bot",
}

/**
 * Направление вызова между приложениями
 *
 * A response may carry a value this SDK does not list yet: it arrives as the raw string.
 */
export enum AppDependencyDirection {
  /** Другое приложение вызывает это */
  Incoming = "incoming",
  /** Это приложение вызывает другое */
  Outgoing = "outgoing",
}

/**
 * Как изменилась точка входа относительно текущей версии
 *
 * A response may carry a value this SDK does not list yet: it arrives as the raw string.
 */
export enum AppEntryChange {
  /** Новая точка входа */
  Added = "added",
  /** Точки входа больше нет */
  Removed = "removed",
  /** Права точки входа изменились */
  Changed = "changed",
}

/**
 * Вид точки входа приложения
 *
 * A response may carry a value this SDK does not list yet: it arrives as the raw string.
 */
export enum AppEntryKind {
  /** Запрос: читает базу */
  Query = "query",
  /** Мутация: меняет базу */
  Mutation = "mutation",
  /** Действие: сеть, Пачка, файлы и вызов других функций */
  Action = "action",
  /** Задание: внешний вызов, который выполняется не больше одного раза */
  Job = "job",
  /** Вебхук: принимает запросы внешнего сервиса */
  Webhook = "webhook",
  /** Обработчик события Пачки */
  PachcaEvent = "pachcaEvent",
  /** Виджет: блоки в сообщении чата для того, кто смотрит */
  Widget = "widget",
}

/**
 * Вид функции приложения
 *
 * A response may carry a value this SDK does not list yet: it arrives as the raw string.
 */
export enum AppFunctionKind {
  /** Читает данные приложения, вызывается методом чтения */
  Query = "query",
  /** Меняет данные приложения */
  Mutation = "mutation",
  /** Действует: меняет данные, обращается к API Пачки или во внешнюю сеть */
  Action = "action",
  /** Ставит задание в очередь и возвращает его номер, а выполняется задание после ответа */
  Job = "job",
}

/**
 * Откуда значение лимита
 *
 * A response may carry a value this SDK does not list yet: it arrives as the raw string.
 */
export enum AppLimitSource {
  /** Общее значение платформы приложений */
  Default = "default",
  /** Задано этому пространству */
  Company = "company",
}

/**
 * Вид записи журнала приложения
 *
 * A response may carry a value this SDK does not list yet: it arrives as the raw string.
 */
export enum AppLogKind {
  /** Ошибка задания, обработчика вебхука или события либо ответ с ошибкой на запрос к адресу приложения. Ошибки функций, вызванных с экрана, не записываются */
  Function = "function",
  /** Запрос функции во внешнюю сеть */
  Fetch = "fetch",
  /** Запрос к API Пачки */
  Pachca = "pachca",
  /** Вызов вебхука приложения */
  Webhook = "webhook",
  /** Фронт приложения нарушил ограничения браузера */
  Csp = "csp",
  /** Событие Пачки для приложения: принято или не принято, причина в `reason` */
  Event = "event",
  /** Загрузка версии или отказ в ней (с кодом отказа в `reason`), предупреждение платформы о версии */
  Platform = "platform",
  /** Вызов функции через внешний API */
  Api = "api",
  /** Сброс доступа после смены аудитории или роли: сколько сотрудников и закрытых соединений */
  Access = "access",
  /** Виджет не собрался или на его кнопку пришёл отказ, причина в `reason` */
  Widget = "widget",
  /** Расписание остановили, возобновили или отменили в настройках приложения или через API */
  Schedule = "schedule",
}

/**
 * Вид записи в списке прав приложения
 *
 * A response may carry a value this SDK does not list yet: it arrives as the raw string.
 */
export enum AppPermissionKind {
  /** Право бота приложения */
  Bot = "bot",
  /** Право от имени пользователя */
  User = "user",
  /** Событие Пачки, на которое подписан бот */
  Event = "event",
  /** Сеть и устройства: хост запросов, хост фронта, вебхук, ключ внешнего сервиса, коннектор, прокси, камера, микрофон или геолокация */
  Net = "net",
  /** Предупреждение, например об опасной комбинации прав */
  Warn = "warn",
}

/**
 * Состояние вызова другого задания
 *
 * A response may carry a value this SDK does not list yet: it arrives as the raw string.
 */
export enum AppScheduleCallState {
  /** Ещё не передан */
  Pending = "pending",
  /** Принят, задание выполняется */
  Delivered = "delivered",
  /** Задание закончено, результат получен */
  Returned = "returned",
  /** Отменён */
  Canceled = "canceled",
}

/**
 * Чем занят незаконченный запуск
 *
 * A response may carry a value this SDK does not list yet: it arrives as the raw string.
 */
export enum AppScheduleRunPhase {
  /** Обработчик работает */
  Running = "running",
  /** Ждёт свободного места в очереди заданий */
  Ready = "ready",
  /** Ждёт своего срока, срока отложенного шага или результата вызванного задания */
  Waiting = "waiting",
}

/**
 * Состояние запуска
 *
 * A response may carry a value this SDK does not list yet: it arrives as the raw string.
 */
export enum AppScheduleRunState {
  /** Ещё не начался */
  Pending = "pending",
  /** Начался и не закончен, в том числе пока ждёт отложенного шага или другого задания */
  Running = "running",
  /** Закончен */
  Success = "success",
  /** Закончен с ошибкой */
  Failed = "failed",
  /** Отменён */
  Canceled = "canceled",
  /** Не состоялся: причина в `error` */
  Skipped = "skipped",
}

/**
 * Состояние расписания
 *
 * A response may carry a value this SDK does not list yet: it arrives as the raw string.
 */
export enum AppScheduleState {
  /** Работает: ждёт следующего срока или его запуск идёт */
  Active = "active",
  /** Приостановлено человеком или потому, что задания больше нет в версии */
  Paused = "paused",
  /** Ждёт согласия сотрудника на права задания, после него продолжится само */
  ConsentRequired = "consent_required",
  /** Разовое расписание отработало, или его срок прошёл на паузе */
  Done = "done",
  /** Отменено, возобновить нельзя */
  Canceled = "canceled",
}

/**
 * Состояние шага
 *
 * A response may carry a value this SDK does not list yet: it arrives as the raw string.
 */
export enum AppScheduleStepState {
  /** Ждёт места в очереди */
  Ready = "ready",
  /** Ждёт своего срока или результата вызванного задания */
  Waiting = "waiting",
  /** Выполняется */
  Running = "running",
  /** Выполнен */
  Success = "success",
  /** Закончен с ошибкой */
  Failed = "failed",
  /** Отменён */
  Canceled = "canceled",
}

/**
 * Вид шага задания
 *
 * A response may carry a value this SDK does not list yet: it arrives as the raw string.
 */
export enum AppScheduleStepType {
  /** Обращается к сети, Пачке и другим функциям */
  Action = "action",
  /** Меняет базу одной транзакцией */
  Mutation = "mutation",
}

/**
 * Чем кончился вызов
 *
 * A response may carry a value this SDK does not list yet: it arrives as the raw string.
 */
export enum AuditAppCallOutcome {
  /** Функция или метод выполнились */
  Ok = "ok",
  /** Вызов не разрешён, функция не запускалась */
  Refused = "refused",
  /** Ответ с ошибкой */
  Failed = "failed",
  /** Ответа нет, действие могло выполниться */
  Unknown = "unknown",
}

/**
 * Тип аудит-события
 *
 * A response may carry a value this SDK does not list yet: it arrives as the raw string.
 */
export enum AuditEventKey {
  /** Пользователь успешно вошел в систему */
  UserLogin = "user_login",
  /** Пользователь вышел из системы */
  UserLogout = "user_logout",
  /** Неудачная попытка двухфакторной аутентификации */
  User2faFail = "user_2fa_fail",
  /** Успешная двухфакторная аутентификация */
  User2faSuccess = "user_2fa_success",
  /** Двухфакторная аутентификация отключена у сотрудника */
  User2faDisabled = "user_2fa_disabled",
  /** Создан QR-код для входа в мобильное приложение */
  LoginGrantCreated = "login_grant_created",
  /** Сотрудник подтвердил вход по QR-коду */
  LoginGrantApproved = "login_grant_approved",
  /** Вход по QR-коду отклонён */
  LoginGrantDenied = "login_grant_denied",
  /** Создана новая учетная запись пользователя */
  UserCreated = "user_created",
  /** Учетная запись пользователя удалена */
  UserDeleted = "user_deleted",
  /** Роль пользователя была изменена */
  UserRoleChanged = "user_role_changed",
  /** Данные пользователя обновлены */
  UserUpdated = "user_updated",
  /** Создан новый тег */
  TagCreated = "tag_created",
  /** Тег удален */
  TagDeleted = "tag_deleted",
  /** Пользователь добавлен в тег */
  UserAddedToTag = "user_added_to_tag",
  /** Пользователь удален из тега */
  UserRemovedFromTag = "user_removed_from_tag",
  /** Создан новый чат */
  ChatCreated = "chat_created",
  /** Чат переименован */
  ChatRenamed = "chat_renamed",
  /** Изменены права доступа к чату */
  ChatPermissionChanged = "chat_permission_changed",
  /** Пользователь присоединился к чату */
  UserChatJoin = "user_chat_join",
  /** Участник вышел из чата сам, его исключили или перевели в гости. Уход вместе с тегом записывает событие `user_removed_from_tag` или `tag_removed_from_chat`. */
  UserChatLeave = "user_chat_leave",
  /** Тег добавлен в чат */
  TagAddedToChat = "tag_added_to_chat",
  /** Тег удален из чата */
  TagRemovedFromChat = "tag_removed_from_chat",
  /** Сообщение отредактировано */
  MessageUpdated = "message_updated",
  /** Сообщение удалено */
  MessageDeleted = "message_deleted",
  /** Сообщение создано */
  MessageCreated = "message_created",
  /** Реакция добавлена */
  ReactionCreated = "reaction_created",
  /** Реакция удалена */
  ReactionDeleted = "reaction_deleted",
  /** Тред создан */
  ThreadCreated = "thread_created",
  /** Создан новый токен доступа */
  AccessTokenCreated = "access_token_created",
  /** Токен доступа обновлен */
  AccessTokenUpdated = "access_token_updated",
  /** Токен доступа удален */
  AccessTokenDestroy = "access_token_destroy",
  /** Данные зашифрованы */
  KmsEncrypt = "kms_encrypt",
  /** Данные расшифрованы */
  KmsDecrypt = "kms_decrypt",
  /** Начат перенос ключей данных под новый ключ шифрования */
  KmsKeyMigrationStarted = "kms_key_migration_started",
  /** Завершён перенос ключей данных под новый ключ шифрования */
  KmsKeyMigrationCompleted = "kms_key_migration_completed",
  /** Доступ к журналам аудита получен */
  AuditEventsAccessed = "audit_events_accessed",
  /** Получен список всех чатов пространства */
  CompanyChatsAccessed = "company_chats_accessed",
  /** Получен список всех ботов пространства */
  CompanyBotsAccessed = "company_bots_accessed",
  /** Получена история сообщения */
  CompanyMessagesAccessed = "company_messages_accessed",
  /** Срабатывание правила DLP-системы */
  DlpViolationDetected = "dlp_violation_detected",
  /** Поиск сотрудников через API */
  SearchUsersApi = "search_users_api",
  /** Поиск чатов через API */
  SearchChatsApi = "search_chats_api",
  /** Поиск сообщений через API */
  SearchMessagesApi = "search_messages_api",
  /** Изменены скоупы токена бота */
  BotScopesUpdated = "bot_scopes_updated",
  /** Изменены настройки исходящего вебхука бота */
  BotWebhookSettingsUpdated = "bot_webhook_settings_updated",
  /** Токен бота перевыпущен (ротация) */
  BotTokenRecreated = "bot_token_recreated",
  /** Бот удалён */
  BotDeleted = "bot_deleted",
  /** Изменены параметры OAuth-клиента бота */
  BotOauthClientUpdated = "bot_oauth_client_updated",
  /** У бота выключена авторизация от имени сотрудника */
  BotOauthClientDisabled = "bot_oauth_client_disabled",
  /** Обновлён секрет OAuth-клиента бота */
  BotOauthClientSecretRotated = "bot_oauth_client_secret_rotated",
  /** Выпущен секрет OAuth-клиента бота */
  BotOauthClientSecretIssued = "bot_oauth_client_secret_issued",
  /** Выпущен токен бота */
  BotTokenCreated = "bot_token_created",
  /** Изменены имя или скоупы токена бота */
  BotTokenUpdated = "bot_token_updated",
  /** Отдельный токен бота перевыпущен */
  BotTokenReissued = "bot_token_reissued",
  /** Токен бота удалён */
  BotTokenDeleted = "bot_token_deleted",
  /** Пользователь выдал OAuth-клиенту доступ к своим данным */
  OauthAuthorizationGranted = "oauth_authorization_granted",
  /** Доступ OAuth-клиента к данным пользователя отозван */
  OauthAuthorizationRevoked = "oauth_authorization_revoked",
  /** OAuth-клиент отозвал выданный ему токен */
  OauthTokenRevoked = "oauth_token_revoked",
  /** Сотрудник подтвердил вход приложения с устройства */
  OauthDeviceAuthorizationApproved = "oauth_device_authorization_approved",
  /** Сотрудник отклонил вход приложения с устройства */
  OauthDeviceAuthorizationDenied = "oauth_device_authorization_denied",
  /** Видеозвонок начат */
  VideoCallStarted = "video_call_started",
  /** Видеозвонок завершён */
  VideoCallFinished = "video_call_finished",
  /** Запись видеозвонка готова */
  VideoCallRecordingReady = "video_call_recording_ready",
  /** Отключена интеграция с Exchange */
  ExchangeDisabled = "exchange_disabled",
  /** Сотрудник разрешил приложению камеру, микрофон или геопозицию и запомнил выбор */
  EmbeddedAppDevicesGranted = "embedded_app_devices_granted",
  /** Сотрудник отключил запомненный доступ приложения к устройству */
  EmbeddedAppDeviceDisabled = "embedded_app_device_disabled",
  /** Приложение вызвало функцию другого приложения или метод API от подключённого бота */
  EmbeddedAppCall = "embedded_app_call",
}

/**
 * Причина отказа во входе по QR-коду
 *
 * A response may carry a value this SDK does not list yet: it arrives as the raw string.
 */
export enum AuditLoginGrantDenyReason {
  /** Сотрудник отклонил вход */
  Denied = "denied",
  /** Сотрудник ввёл не те цифры, что показало устройство */
  VerificationFailed = "verification_failed",
}

/**
 * Платформа мобильного приложения, в котором выполняется вход по QR-коду
 *
 * A response may carry a value this SDK does not list yet: it arrives as the raw string.
 */
export enum AuditLoginGrantDevicePlatform {
  /** Приложение для iOS */
  IOS = "iOS",
  /** Приложение для Android */
  Android = "Android",
  /** Приложение для Android из RuStore */
  Rustore = "Rustore",
  /** Приложение для Android из AppGallery */
  Appgallery = "Appgallery",
}

/**
 * Роль, которой разрешено редактировать настройки бота
 *
 * A response may carry a value this SDK does not list yet: it arrives as the raw string.
 */
export enum BotCanEdit {
  /** Администраторы компании */
  Admin = "admin",
  /** Владельцы и администраторы неархивных бесед и каналов, в которые добавлен бот */
  ChatOwners = "chat_owners",
}

/**
 * Событие исходящего вебхука бота
 *
 * A response may carry a value this SDK does not list yet: it arrives as the raw string.
 */
export enum BotEventName {
  /** Новое сообщение */
  MessageNew = "message_new",
  /** Сообщение отредактировано */
  MessageUpdate = "message_update",
  /** Сообщение удалено */
  MessageDelete = "message_delete",
  /** Добавлена реакция */
  ReactionNew = "reaction_new",
  /** Реакция удалена */
  ReactionDelete = "reaction_delete",
  /** Нажата кнопка */
  ButtonClick = "button_click",
  /** В сообщении отправлена ссылка (для unfurl) */
  MessageLinkShared = "message_link_shared",
  /** Участник добавлен в чат */
  ChatMemberAdd = "chat_member_add",
  /** Участник удалён из чата или вышел сам */
  ChatMemberRemove = "chat_member_remove",
  /** Сотрудник приглашён в компанию */
  CompanyMemberInvite = "company_member_invite",
  /** Сотрудник подтвердил приглашение */
  CompanyMemberConfirm = "company_member_confirm",
  /** Сотрудник деактивирован */
  CompanyMemberSuspend = "company_member_suspend",
  /** Сотрудник активирован */
  CompanyMemberActivate = "company_member_activate",
  /** Сотрудник удалён из компании */
  CompanyMemberDelete = "company_member_delete",
  /** Данные сотрудника изменены */
  CompanyMemberUpdate = "company_member_update",
  /** Видеозвонок начался */
  VideoCallStarted = "video_call_started",
  /** Видеозвонок завершился */
  VideoCallFinished = "video_call_finished",
  /** Запись видеозвонка готова */
  VideoCallRecordingReady = "video_call_recording_ready",
}

/**
 * Шаблонизатор для форматирования входящих вебхуков
 *
 * A response may carry a value this SDK does not list yet: it arrives as the raw string.
 */
export enum BotTemplateEngine {
  /** Liquid — условия, циклы и фильтры */
  Liquid = "liquid",
  /** Mustache — простая подстановка без логики */
  Mustache = "mustache",
}

/**
 * Условие срабатывания исходящего вебхука бота
 *
 * A response may carry a value this SDK does not list yet: it arrives as the raw string.
 */
export enum BotTriggerOn {
  /** Только на команды (триггер-слова) из commands */
  Commands = "commands",
  /** На все сообщения в чатах, где есть бот */
  AllMessages = "all_messages",
  /** На развёртывание ссылок (link previews) */
  Unfurl = "unfurl",
}

/**
 * Источник входящего вебхука бота
 *
 * A response may carry a value this SDK does not list yet: it arrives as the raw string.
 */
export enum BotWebhookKind {
  /** Свой формат: сообщение собирается из тела запроса по шаблону бота */
  Simple = "simple",
  /** GitLab: Пачка сама разбирает запрос и собирает сообщение */
  Gitlab = "gitlab",
  /** Grafana: Пачка сама разбирает запрос и собирает сообщение */
  Grafana = "grafana",
}

/**
 * Кто может добавлять бота в чаты
 *
 * A response may carry a value this SDK does not list yet: it arrives as the raw string.
 */
export enum BotWhoCanAdd {
  /** Только создатель бота */
  Creator = "creator",
  /** Создатель и администраторы компании */
  CreatorAdmin = "creator_admin",
  /** Создатель, администраторы и участники компании */
  CreatorAdminUser = "creator_admin_user",
  /** Публичный бот: добавить его может любой сотрудник, кроме гостей и мульти-гостей */
  Anyone = "anyone",
}

/** Состояние чатов в выборке */
export enum ChatActivity {
  /** Только активные чаты */
  Active = "active",
  /** Только архивные чаты */
  Archived = "archived",
}

/** Доступность чатов для пользователя */
export enum ChatAvailability {
  /** Чаты, где пользователь является участником */
  IsMember = "is_member",
  /** Все открытые чаты компании, вне зависимости от участия в них пользователя */
  Public = "public",
}

/** Роль участника чата */
export enum ChatMemberRole {
  /** Админ */
  Admin = "admin",
  /** Редактор (доступно только для каналов) */
  Editor = "editor",
  /** Участник или подписчик */
  Member = "member",
}

/** Роль участника чата (с фильтром все) */
export enum ChatMemberRoleFilter {
  /** Любая роль */
  All = "all",
  /** Создатель */
  Owner = "owner",
  /** Админ */
  Admin = "admin",
  /** Редактор */
  Editor = "editor",
  /** Участник/подписчик */
  Member = "member",
}

/** Поле сортировки чатов */
export enum ChatSortField {
  /** По идентификатору чата */
  Id = "id",
  /** По дате и времени создания последнего сообщения */
  LastMessageAt = "last_message_at",
}

/** Тип чата */
export enum ChatSubtype {
  /** Канал или беседа */
  Discussion = "discussion",
  /** Тред */
  Thread = "thread",
}

/**
 * Кто может пользоваться возможностью в пространстве
 *
 * A response may carry a value this SDK does not list yet: it arrives as the raw string.
 */
export enum CompanyManagementAccess {
  /** Все сотрудники */
  All = "all",
  /** Только администраторы */
  Admins = "admins",
}

/**
 * Тип данных дополнительного поля
 *
 * A response may carry a value this SDK does not list yet: it arrives as the raw string.
 */
export enum CustomPropertyDataType {
  /** Строковое значение */
  String = "string",
  /** Числовое значение */
  Number = "number",
  /** Дата */
  Date = "date",
  /** Ссылка */
  Link = "link",
}

/**
 * Периодичность повтора отложенного сообщения
 *
 * A response may carry a value this SDK does not list yet: it arrives as the raw string.
 */
export enum DraftRepetitionInterval {
  /** Один раз */
  Once = "once",
  /** Каждый день */
  Daily = "daily",
  /** Каждую неделю */
  Weekly = "weekly",
  /** Каждый месяц */
  Monthly = "monthly",
  /** Раз в два месяца */
  Every2Months = "every_2_months",
  /** Раз в три месяца */
  Every3Months = "every_3_months",
  /** Раз в четыре месяца */
  Every4Months = "every_4_months",
  /** Раз в полгода */
  Every6Months = "every_6_months",
  /** Раз в год */
  Yearly = "yearly",
}

/** Что возвращать в списке черновиков */
export enum DraftType {
  /** Обычные черновики */
  Regular = "regular",
  /** Отложенные сообщения */
  Scheduled = "scheduled",
  /** И черновики, и отложенные сообщения */
  All = "all",
}

/** Что отдать вместо исходного файла */
export enum FileTarget {
  /** Документ, переведённый в PDF */
  PdfPreview = "pdf_preview",
  /** Первая страница документа картинкой */
  PdfFirstPage = "pdf_first_page",
  /** Уменьшенная копия изображения */
  Thumb = "thumb",
  /** Изображение как есть */
  Image = "image",
}

/**
 * Тип файла
 *
 * A response may carry a value this SDK does not list yet: it arrives as the raw string.
 */
export enum FileType {
  /** Обычный файл */
  File = "file",
  /** Изображение */
  Image = "image",
  /** Аудиофайл */
  Audio = "audio",
  /** Голосовое сообщение */
  Voice = "voice",
  /** Видеофайл */
  Video = "video",
}

/**
 * Статус приглашения пользователя
 *
 * A response may carry a value this SDK does not list yet: it arrives as the raw string.
 */
export enum InviteStatus {
  /** Принято */
  Confirmed = "confirmed",
  /** Отправлено */
  Sent = "sent",
}

/**
 * Тип события webhook для участников
 *
 * A response may carry a value this SDK does not list yet: it arrives as the raw string.
 */
export enum MemberEventType {
  /** Добавление */
  Add = "add",
  /** Удаление */
  Remove = "remove",
}

/**
 * Тип сущности для сообщений
 *
 * A response may carry a value this SDK does not list yet: it arrives as the raw string.
 */
export enum MessageEntityType {
  /** Беседа или канал */
  Discussion = "discussion",
  /** Тред */
  Thread = "thread",
  /** Пользователь */
  User = "user",
}

/**
 * Что произошло с состоянием сообщения
 *
 * A response may carry a value this SDK does not list yet: it arrives as the raw string.
 */
export enum MessageHistoryAction {
  /** Сообщение отредактировали */
  Edited = "edited",
  /** Сообщение удалили */
  Deleted = "deleted",
  /** Текущее состояние сообщения */
  Current = "current",
  /** Старая запись, по которой не определить, правка это или удаление */
  Unknown = "unknown",
}

/**
 * Кто изменил сообщение
 *
 * A response may carry a value this SDK does not list yet: it arrives as the raw string.
 */
export enum MessageHistorySource {
  /** Сотрудник */
  Employee = "employee",
  /** Бот */
  Bot = "bot",
  /** Правило DLP заменило текст */
  Dlp = "dlp",
  /** Сама Пачка, например когда прикрепляет к сообщению картинку по ссылке */
  System = "system",
}

/** Сортировка результатов поиска сообщений */
export enum MessageSearchSort {
  /** По дате создания (хронология) */
  CreatedAt = "created_at",
  /** По релевантности */
  Relevance = "relevance",
}

export enum MessageSortField {
  /** По идентификатору сообщения */
  Id = "id",
}

/**
 * Через что отправлено сообщение токеном сотрудника
 *
 * A response may carry a value this SDK does not list yet: it arrives as the raw string.
 */
export enum MessageSource {
  /** Через программу, которой сотрудник выдал доступ: Pachca CLI, клиент MCP или бота с авторизацией от имени сотрудника */
  Application = "application",
  /** Персональным токеном сотрудника */
  PersonalToken = "personal_token",
}

/**
 * Почему текст состояния не пришёл
 *
 * A response may carry a value this SDK does not list yet: it arrives as the raw string.
 */
export enum MessageTextUnavailableReason {
  /** Сообщение из личной переписки, а выгрузка личных переписок в пространстве выключена */
  PersonalChatRule = "personal_chat_rule",
  /** Старое зашифрованное состояние, для которого не сохранился ключ */
  NoKeySnapshot = "no_key_snapshot",
  /** Текст не удалось расшифровать */
  DecryptFailed = "decrypt_failed",
}

/**
 * Код ошибки OAuth
 *
 * A response may carry a value this SDK does not list yet: it arrives as the raw string.
 */
export enum OAuthErrorCode {
  /** Токен не передан, не найден, истёк или отозван */
  InvalidToken = "invalid_token",
  /** У токена нет скоупа, который нужен методу */
  InsufficientScope = "insufficient_scope",
  /** Скоуп у токена есть, но роль его владельца не позволяет действие */
  RoleForbidden = "role_forbidden",
  /** В запросе нет обязательного параметра или он передан неверно */
  InvalidRequest = "invalid_request",
  /** Неверный `client_id` или `client_secret` */
  InvalidClient = "invalid_client",
  /** Код истёк, уже использован, выдан для другого `redirect_uri` или не подходит `code_verifier` */
  InvalidGrant = "invalid_grant",
  /** Значение `grant_type` не поддерживается */
  UnsupportedGrantType = "unsupported_grant_type",
  /** Токен выдан другому боту или клиент не подтвердил себя */
  UnauthorizedClient = "unauthorized_client",
}

/**
 * Скоуп доступа OAuth токена
 *
 * A response may carry a value this SDK does not list yet: it arrives as the raw string.
 */
export enum OAuthScope {
  /** Просмотр чатов и списка чатов */
  ChatsRead = "chats:read",
  /** Создание новых чатов */
  ChatsCreate = "chats:create",
  /** Изменение настроек чата */
  ChatsUpdate = "chats:update",
  /** Отметка собственных чатов непрочитанными */
  ChatsMarkUnread = "chats:mark_unread",
  /** Отметка собственных чатов прочитанными */
  ChatsMarkRead = "chats:mark_read",
  /** Архивация и разархивация чатов */
  ChatsArchive = "chats:archive",
  /** Выход из чатов */
  ChatsLeave = "chats:leave",
  /** Создание ссылок на видеозвонки с возможностью приглашать внешних гостей */
  VideoRoomLinksCreate = "video_room_links:create",
  /** Просмотр участников чата */
  ChatMembersRead = "chat_members:read",
  /** Добавление, изменение и удаление участников чата */
  ChatMembersWrite = "chat_members:write",
  /** Скачивание экспортов чата */
  ChatExportsRead = "chat_exports:read",
  /** Создание экспортов чата */
  ChatExportsWrite = "chat_exports:write",
  /** Просмотр сообщений в чатах */
  MessagesRead = "messages:read",
  /** Отправка сообщений */
  MessagesCreate = "messages:create",
  /** Редактирование сообщений */
  MessagesUpdate = "messages:update",
  /** Удаление сообщений */
  MessagesDelete = "messages:delete",
  /** Просмотр реакций на сообщения */
  ReactionsRead = "reactions:read",
  /** Добавление и удаление реакций */
  ReactionsWrite = "reactions:write",
  /** Закрепление и открепление сообщений */
  PinsWrite = "pins:write",
  /** Просмотр тредов (комментариев) */
  ThreadsRead = "threads:read",
  /** Создание тредов (комментариев) */
  ThreadsCreate = "threads:create",
  /** Unfurl (разворачивание ссылок) */
  LinkPreviewsWrite = "link_previews:write",
  /** Просмотр информации о сотрудниках и списка сотрудников */
  UsersRead = "users:read",
  /** Создание новых сотрудников */
  UsersCreate = "users:create",
  /** Редактирование данных сотрудника */
  UsersUpdate = "users:update",
  /** Удаление сотрудников */
  UsersDelete = "users:delete",
  /** Просмотр тегов */
  GroupTagsRead = "group_tags:read",
  /** Создание, редактирование и удаление тегов */
  GroupTagsWrite = "group_tags:write",
  /** Просмотр ботов */
  BotsRead = "bots:read",
  /** Управление ботами */
  BotsWrite = "bots:write",
  /** Самостоятельное управление адресом вебхука бота */
  BotSelfWebhookWrite = "bot_self:webhook:write",
  /** Самостоятельное управление настройками бота */
  BotSelfWrite = "bot_self:write",
  /** Просмотр информации о своем профиле */
  ProfileRead = "profile:read",
  /** Изменение информации о своем профиле */
  ProfileWrite = "profile:write",
  /** Просмотр статуса профиля */
  ProfileStatusRead = "profile_status:read",
  /** Изменение и удаление статуса профиля */
  ProfileStatusWrite = "profile_status:write",
  /** Изменение и удаление аватара профиля */
  ProfileAvatarWrite = "profile_avatar:write",
  /** Просмотр статуса сотрудника */
  UserStatusRead = "user_status:read",
  /** Изменение и удаление статуса сотрудника */
  UserStatusWrite = "user_status:write",
  /** Изменение и удаление аватара сотрудника */
  UserAvatarWrite = "user_avatar:write",
  /** Просмотр дополнительных полей */
  CustomPropertiesRead = "custom_properties:read",
  /** Просмотр информации о пространстве и его настроек */
  CompanyRead = "company:read",
  /** Изменение названия пространства и основных настроек */
  CompanyWrite = "company:write",
  /** Получение и перевыпуск ссылки-приглашения в пространство */
  InviteLinksWrite = "invite_links:write",
  /** Просмотр журнала аудита */
  AuditEventsRead = "audit_events:read",
  /** Просмотр списка всех чатов пространства */
  CompanyChatsRead = "company_chats:read",
  /** Просмотр списка всех ботов пространства */
  CompanyBotsRead = "company_bots:read",
  /** Просмотр истории сообщений пространства */
  CompanyMessagesRead = "company_messages:read",
  /** Просмотр напоминаний */
  TasksRead = "tasks:read",
  /** Создание напоминаний */
  TasksCreate = "tasks:create",
  /** Изменение напоминания */
  TasksUpdate = "tasks:update",
  /** Удаление напоминания */
  TasksDelete = "tasks:delete",
  /** Скачивание файлов */
  FilesRead = "files:read",
  /** Получение данных для загрузки файлов */
  UploadsWrite = "uploads:write",
  /** Открытие форм (представлений) */
  ViewsWrite = "views:write",
  /** Просмотр лога вебхуков */
  WebhooksEventsRead = "webhooks:events:read",
  /** Удаление записи в логе вебхука */
  WebhooksEventsDelete = "webhooks:events:delete",
  /** Поиск по сотрудникам */
  SearchUsers = "search:users",
  /** Поиск по чатам */
  SearchChats = "search:chats",
  /** Поиск по сообщениям */
  SearchMessages = "search:messages",
  /** Просмотр черновиков и отложенных сообщений */
  DraftsRead = "drafts:read",
  /** Создание, изменение и удаление черновиков и отложенных сообщений */
  DraftsWrite = "drafts:write",
  /** Просмотр важных сообщений */
  ImportantMessagesRead = "important_messages:read",
  /** Добавление сообщений в важные и удаление из важных */
  ImportantMessagesWrite = "important_messages:write",
  /** Просмотр доступных приложений, а у тех, что можно менять, их журнала, исходников и имён секретов */
  AppsRead = "apps:read",
  /** Создание, загрузка версий, изменение и удаление приложений и их секретов */
  AppsWrite = "apps:write",
  /** Список функций приложений и вызов функций чтения (query) */
  AppFunctionsRead = "app_functions:read",
  /** Вызов функций приложений, которые меняют данные или действуют (mutation, action и job) */
  AppFunctionsUse = "app_functions:use",
}

/** Что передано в запросе на отзыв токена */
export enum OAuthTokenTypeHint {
  /** Токен сотрудника */
  AccessToken = "access_token",
  /** Токен обновления */
  RefreshToken = "refresh_token",
}

/**
 * Тип события webhook для реакций
 *
 * A response may carry a value this SDK does not list yet: it arrives as the raw string.
 */
export enum ReactionEventType {
  /** Создание */
  New = "new",
  /** Удаление */
  Delete = "delete",
}

/**
 * Доступность данных о непрочитанном
 *
 * A response may carry a value this SDK does not list yet: it arrives as the raw string.
 */
export enum ReadStateStatus {
  /** Данные есть, приходят и остальные поля */
  Available = "available",
  /** Счётчики временно недоступны, остальных полей нет */
  Unavailable = "unavailable",
}

/** Тип сущности для поиска */
export enum SearchEntityType {
  /** Пользователь */
  User = "User",
  /** Напоминание */
  Task = "Task",
}

/** Сортировка результатов поиска */
export enum SearchSortOrder {
  /** По релевантности */
  ByScore = "by_score",
  /** По алфавиту */
  Alphabetical = "alphabetical",
  /** По дате создания */
  Creation = "creation",
}

/** Порядок сортировки */
export enum SortOrder {
  /** По возрастанию */
  Asc = "asc",
  /** По убыванию */
  Desc = "desc",
}

/**
 * Тип напоминания
 *
 * A response may carry a value this SDK does not list yet: it arrives as the raw string.
 */
export enum TaskKind {
  /** Позвонить контакту */
  Call = "call",
  /** Встреча */
  Meeting = "meeting",
  /** Простое напоминание */
  Reminder = "reminder",
  /** Событие */
  Event = "event",
  /** Написать письмо */
  Email = "email",
}

/**
 * Статус напоминания
 *
 * A response may carry a value this SDK does not list yet: it arrives as the raw string.
 */
export enum TaskStatus {
  /** Выполнено */
  Done = "done",
  /** Активно */
  Undone = "undone",
}

/** Роль пользователя, допустимая при создании сотрудника. Для роли `guest` параметр `chat_ids` обязателен и должен содержать ровно один чат. */
export enum UserCreateRole {
  /** Администратор */
  Admin = "admin",
  /** Сотрудник */
  User = "user",
  /** Мульти-гость */
  MultiGuest = "multi_guest",
  /** Гость */
  Guest = "guest",
}

/**
 * Тип события webhook для пользователей
 *
 * A response may carry a value this SDK does not list yet: it arrives as the raw string.
 */
export enum UserEventType {
  /** Приглашение */
  Invite = "invite",
  /** Подтверждение */
  Confirm = "confirm",
  /** Обновление */
  Update = "update",
  /** Приостановка */
  Suspend = "suspend",
  /** Активация */
  Activate = "activate",
  /** Удаление */
  Delete = "delete",
}

/**
 * Роль пользователя в системе
 *
 * A response may carry a value this SDK does not list yet: it arrives as the raw string.
 */
export enum UserRole {
  /** Администратор */
  Admin = "admin",
  /** Сотрудник */
  User = "user",
  /** Мульти-гость */
  MultiGuest = "multi_guest",
  /** Гость */
  Guest = "guest",
}

/** Роль пользователя, допустимая при редактировании сотрудника. Роль `guest` передают вместе с `chat_ids`, в котором ровно один чат. */
export enum UserRoleInput {
  /** Администратор */
  Admin = "admin",
  /** Сотрудник */
  User = "user",
  /** Мульти-гость */
  MultiGuest = "multi_guest",
  /** Гость */
  Guest = "guest",
}

/**
 * Коды ошибок валидации
 *
 * A response may carry a value this SDK does not list yet: it arrives as the raw string.
 */
export enum ValidationErrorCode {
  /** Обязательное поле (не может быть пустым) */
  Blank = "blank",
  /** Слишком длинное значение (пояснения вы получите в поле message) */
  TooLong = "too_long",
  /** Поле не соответствует правилам (пояснения вы получите в поле message) */
  Invalid = "invalid",
  /** Поле имеет непредусмотренное значение */
  Inclusion = "inclusion",
  /** Поле имеет недопустимое значение */
  Exclusion = "exclusion",
  /** Название для этого поля уже существует */
  Taken = "taken",
  /** Emoji статуса не может содержать значения отличные от Emoji символа */
  WrongEmoji = "wrong_emoji",
  /** Объект не найден */
  NotFound = "not_found",
  /** Объект с такими данными уже есть. Конфликтующее поле приходит в key, если его удалось определить */
  AlreadyExists = "already_exists",
  /** Ошибка личного чата (пояснения вы получите в поле message) */
  PersonalChat = "personal_chat",
  /** Отображаемая ошибка (пояснения вы получите в поле message) */
  DisplayedError = "displayed_error",
  /** Действие запрещено */
  NotAuthorized = "not_authorized",
  /** Выбран слишком большой диапазон дат */
  InvalidDateRange = "invalid_date_range",
  /** Некорректный URL вебхука */
  InvalidWebhookUrl = "invalid_webhook_url",
  /** Достигнут лимит запросов */
  RateLimit = "rate_limit",
  /** Превышен лимит активных сотрудников. Больше не возвращается */
  LicensesLimit = "licenses_limit",
  /** Превышен лимит количества реакций, которые может добавить пользователь (20 уникальных реакций) */
  UserLimit = "user_limit",
  /** Превышен лимит количества уникальных реакций, которые можно добавить на сообщение (30 уникальных реакций) */
  UniqueLimit = "unique_limit",
  /** Превышен лимит количества реакций, которые можно добавить на сообщение (1000 реакций) или лимит непрочитанных чатов и тредов для фильтра `unread` (50 000) */
  GeneralLimit = "general_limit",
  /** Запрос не выполнен: сбой на сервере или значение, которое сервер не смог разобрать, а текст в message всегда общий */
  Unhandled = "unhandled",
  /** Не удалось найти идентификатор события */
  TriggerNotFound = "trigger_not_found",
  /** Время жизни идентификатора события истекло */
  TriggerExpired = "trigger_expired",
  /** Обязательный параметр не передан */
  Required = "required",
  /** Недопустимое значение (не входит в список допустимых) */
  In = "in",
  /** Значение неприменимо в данном контексте (пояснения вы получите в поле message) */
  NotApplicable = "not_applicable",
  /** Нельзя изменить свои собственные данные */
  SelfUpdate = "self_update",
  /** Нельзя изменить данные владельца */
  OwnerProtected = "owner_protected",
  /** Значение уже назначено */
  AlreadyAssigned = "already_assigned",
  /** Ближайшая отправка отложенного сообщения приходится на прошлое */
  NextSendAtInvalid = "next_send_at_invalid",
  /** Расписание отложенного сообщения не складывается в повтор */
  ScheduleInvalid = "schedule_invalid",
  /** Расписание заканчивается раньше ближайшей отправки */
  ScheduleEndDateInvalid = "schedule_end_date_invalid",
  /** Превышен лимит отложенных сообщений на чат (50) */
  ScheduledMessagesLimit = "scheduled_messages_limit",
  /** Отложенное сообщение нельзя превратить обратно в черновик */
  DraftTypeChangeForbidden = "draft_type_change_forbidden",
  /** Скачивание файла запрещено: нужен запрос из безопасного контура или в файле найден вирус */
  ConfidentialDownloadDenied = "confidential_download_denied",
  /** Не удалось расшифровать файл */
  DecryptionFailed = "decryption_failed",
  /** Правило бота «Кто может добавлять бота в чаты» не разрешает вам добавить его: `id` таких ботов приходят в `value` */
  BotAddDenied = "bot_add_denied",
  /** Бот с настройкой «Ограничить одним чатом» уже состоит в другой беседе или канале (архивные не в счёт): `id` таких ботов приходят в `value` */
  SingleChatBotOccupied = "single_chat_bot_occupied",
  /** Бота с настройкой «Ограничить одним чатом» нельзя добавить в тег */
  SingleChatBotTagDenied = "single_chat_bot_tag_denied",
  /** В тег можно добавить только бота, которого может добавить в чат любой сотрудник */
  RestrictedBotTagDenied = "restricted_bot_tag_denied",
  /** Настройки бота изменились во время запроса: повторите его */
  BotChangedConcurrently = "bot_changed_concurrently",
  /** Поиск не уложился по времени: сузьте запрос и повторите */
  Timeout = "timeout",
  /** Бесплатное пространство исчерпало суточный лимит писем-приглашений: остаток и время сброса — в `payload` */
  DailyInvitesLimit = "daily_invites_limit",
  /** В пространстве запрещены голосовые сообщения: файл с `file_type: voice` не отправить */
  VoiceMessagesDisabled = "voice_messages_disabled",
  /** Адрес вебхука должен быть URL с протоколом `http` или `https` и именем хоста */
  WebhookUrlInvalid = "webhook_url_invalid",
  /** Не удалось определить IP-адрес домена из адреса вебхука */
  WebhookUrlUnresolved = "webhook_url_unresolved",
  /** Адрес вебхука ведёт во внутреннюю или зарезервированную сеть */
  WebhookUrlForbidden = "webhook_url_forbidden",
  /** Поле заполняется из SSO или нужно для входа через SSO, через API его не изменить (пояснения вы получите в поле message) */
  BlockedBySso = "blocked_by_sso",
  /** Недостаточно прав для выполнения действия (пояснения вы получите в поле message) */
  Forbidden = "forbidden",
  /** Доступ запрещён (недостаточно прав) */
  PermissionDenied = "permission_denied",
  /** Доступ запрещён */
  AccessDenied = "access_denied",
  /** Некорректные параметры запроса (пояснения вы получите в поле message) */
  WrongParams = "wrong_params",
  /** Требуется оплата */
  PaymentRequired = "payment_required",
  /** Значение слишком короткое (пояснения вы получите в поле message) */
  MinLength = "min_length",
  /** Значение слишком длинное (пояснения вы получите в поле message) */
  MaxLength = "max_length",
  /** Использовано зарезервированное системное слово (here, all) */
  UseOfSystemWords = "use_of_system_words",
  /** Файл экспорта не найден или ещё не готов */
  ExportFileNotFound = "export_file_not_found",
  /** Нельзя исключить владельца чата */
  CannotKickOwner = "cannot_kick_owner",
  /** Не удалось закрепить сообщение */
  PinFailed = "pin_failed",
  /** Сообщение удалено */
  MessageDeleted = "message_deleted",
  /** Нельзя создать тред для сообщения, которое уже находится в треде */
  ThreadMessage = "thread_message",
  /** Представление не найдено или принадлежит другому боту */
  ViewNotFound = "view_not_found",
  /** Время на ответ об отправке формы истекло или ответ уже был принят */
  SubmitExpired = "submit_expired",
  /** Сервис временно недоступен: повторите запрос, после `502` на вызов функции приложения сначала проверьте результат */
  ServiceUnavailable = "service_unavailable",
  /** Текущая версия приложения не та, от которой сделана загрузка */
  VersionConflict = "version_conflict",
  /** Права, хосты или события приложения изменились, а загрузка не подтверждает их */
  ConsentRequired = "consent_required",
  /** Приложение собрано на версии `@pachca/app-sdk`, которую платформа не принимает: причина и команда обновления — в `message` */
  SdkOutdated = "sdk_outdated",
  /** Платформа приложений не выполняет версию протокола сборки: принимаемые версии — в `payload.accepted`, проблема — в `payload.problems` */
  ProtocolUnsupported = "protocol_unsupported",
  /** Объявления функций, подключения, коннекторы, `browser.ts` или `device.ts` не подходят: по проблеме на строку в `payload.problems` */
  ManifestInvalid = "manifest_invalid",
  /** Сборка приложения не подходит (функции, схема, статика, исходники): по проблеме на строку в `payload.problems` */
  ArtifactInvalid = "artifact_invalid",
  /** Данные приложения не подходят под схему новой версии: по проблеме на строку в `payload.problems` */
  MigrationBlocked = "migration_blocked",
  /** Сбой платформы приложений при загрузке версии: после `503` повторите загрузку, после `500` повтор обычно не помогает */
  ReleaseFailed = "release_failed",
  /** Превышена квота пространства на приложения: проблема — в `payload.problems`, квота, предел и занятое — в `payload.quota`, `payload.limit`, `payload.used` */
  QuotaExceeded = "quota_exceeded",
  /** Аргументы функции приложения не подходят под её схему или не JSON-объект */
  PlatformInvalidArgs = "platform_invalid_args",
  /** Функция приложения вернула результат не по своей схеме или больше 2 МиБ */
  PlatformInvalidResult = "platform_invalid_result",
  /** У приложения нет такой функции, или у него нет загруженной версии */
  PlatformUnknownFunction = "platform_unknown_function",
  /** Функция приложения не открыта внешнему API (`callers`) */
  PlatformCallerForbidden = "platform_caller_forbidden",
  /** Вызывающему не видно приложение, или он не входит ни в одну аудиторию функции */
  PlatformNotInAudience = "platform_not_in_audience",
  /** Функцию, которая меняет данные (mutation, action или job), вызвали методом чтения */
  PlatformMethodNotAllowed = "platform_method_not_allowed",
  /** Функция чтения попыталась изменить данные приложения */
  PlatformReadOnly = "platform_read_only",
  /** Функция приложения упала: подробности в журнале приложения */
  PlatformFunctionError = "platform_function_error",
  /** Функция приложения отказала сама: её сообщение в `message` */
  PlatformAppError = "platform_app_error",
  /** Токену не хватает разрешения на вызов функции или прав Пачки, нужных её цепочке вызовов */
  PlatformScopeRequired = "platform_scope_required",
  /** Слишком много вызовов функций приложения: повторите через `Retry-After` секунд */
  PlatformRateLimited = "platform_rate_limited",
  /** Приложение сейчас не может выполнить функцию: повторите позже, после `502` сначала проверьте результат */
  PlatformAppUnavailable = "platform_app_unavailable",
  /** Вызов функции с этим ключом повтора ещё выполняется */
  PlatformIdempotencyInProgress = "platform_idempotency_in_progress",
  /** Ключ повтора уже использован с другими аргументами функции */
  PlatformIdempotencyConflict = "platform_idempotency_conflict",
  /** Сотруднику нужно открыть приложение и дать согласие */
  PlatformConsentRequired = "platform_consent_required",
  /** Не удалось подтвердить токен вызова приложения */
  PlatformUnauthorized = "platform_unauthorized",
  /** У исполнителя больше нет доступа к приложению */
  PlatformAccessDenied = "platform_access_denied",
  /** Нужный функции бот не подключён */
  PlatformBotNotConnected = "platform_bot_not_connected",
  /** Боту не выданы необходимые права */
  PlatformBotScopeMissing = "platform_bot_scope_missing",
  /** Сотруднику нужно подключить внешний сервис */
  PlatformConnectorConsentRequired = "platform_connector_consent_required",
  /** Вход во внешний сервис доступен только сотруднику */
  PlatformConnectorUserRequired = "platform_connector_user_required",
  /** Время ожидания истекло. Проверьте исход перед повтором */
  PlatformTimeout = "platform_timeout",
  /** Платформа не смогла запустить функцию */
  PlatformUnavailable = "platform_unavailable",
  /** Отказ записи или постановки задания отменил всю транзакцию */
  PlatformTransactionRolledBack = "platform_transaction_rolled_back",
  /** Изменился контракт вызываемой функции. Обновите типы и сборку */
  PlatformContractChanged = "platform_contract_changed",
  /** Другие изменения помешали функции, её изменения отменены: повторите вызов */
  PlatformConflict = "platform_conflict",
  /** Операция приложения превысила квоту пространства */
  PlatformQuotaExceeded = "platform_quota_exceeded",
  /** Связанная запись не найдена */
  PlatformRefMissing = "platform_ref_missing",
  /** На удаляемую запись ещё ссылаются */
  PlatformRefInUse = "platform_ref_in_use",
  /** Размер файла превышает предел */
  PlatformFileTooLarge = "platform_file_too_large",
  /** Размер ответа превышает предел */
  PlatformResponseTooLarge = "platform_response_too_large",
}

/**
 * Тип события видеозвонка
 *
 * A response may carry a value this SDK does not list yet: it arrives as the raw string.
 */
export enum VideoCallEventType {
  /** Видеозвонок начался */
  Started = "started",
  /** Видеозвонок завершился */
  Finished = "finished",
  /** Запись видеозвонка готова */
  RecordingReady = "recording_ready",
}

/**
 * Статус расшифровки голосового сообщения
 *
 * A response may carry a value this SDK does not list yet: it arrives as the raw string.
 */
export enum VoiceTranscriptStatus {
  /** Расшифровка запрошена и ещё не готова */
  Pending = "pending",
  /** Расшифровка не удалась */
  Failed = "failed",
  /** Расшифровка готова */
  Success = "success",
}

/**
 * Тип события webhook
 *
 * A response may carry a value this SDK does not list yet: it arrives as the raw string.
 */
export enum WebhookEventType {
  /** Создание */
  New = "new",
  /** Обновление */
  Update = "update",
  /** Удаление */
  Delete = "delete",
}

export interface AccessTokenInfo {
  id: number;
  token: string;
  name: string | null;
  userId: number;
  scopes: OAuthScope[];
  createdAt: string;
  revokedAt: string | null;
  expiresIn: number | null;
  lastUsedAt: string | null;
  authorizedAt: string | null;
}

export interface AddMembersRequest {
  memberIds: number[];
  /** @default false */
  silent?: boolean;
}

export interface AddTagsRequest {
  groupTagIds: number[];
}

export class ApiError extends Error {
  errors: ApiErrorItem[];
  /** HTTP status code of the response. An answer with an empty body or one that is not JSON comes with `errors` empty. */
  status?: number;
  constructor(errors: ApiErrorItem[] = [], status?: number) {
    const list = errors ?? [];
    super(list.length ? list.map((e) => `${e.key}: ${e.value}`).join(", ") : status !== undefined ? `HTTP ${status}` : "");
    this.errors = list;
    this.status = status;
  }
}

export interface ApiErrorItem {
  key: string;
  value: unknown | null;
  message: string;
  code: ValidationErrorCode;
  payload: Record<string, unknown> | null;
}

export interface AppAccess {
  rules: AppAudienceRule[] | null;
}

export interface AppAccessRequest {
  rules: AppAudienceRule[] | null;
}

export interface AppAudience {
  key: string;
  name: string;
  docs: string;
  rules: AppAudienceRule[];
}

export interface AppAudienceChatsRule {
  chats: number[];
}

export interface AppAudienceRequest {
  rules: AppAudienceRule[];
}

export interface AppAudienceRolesRule {
  roles: AppAudienceRole[];
}

export interface AppAudienceTagsRule {
  tags: number[];
}

export interface AppAudienceUsersRule {
  users: number[];
}

export interface AppBotConnection {
  name: string;
  appId: string;
  appName: string;
  botId: number | null;
  botName: string | null;
  scopes: string[];
  declaredScopes: string[];
  active: boolean;
  createdAt: string | null;
  revokedAt: string | null;
  lastUsedAt: string | null;
  functions: string[];
  affected: AppFunctionRef[];
  history: AppBotEvent[];
}

export interface AppBotEvent {
  action: AppBotAction;
  at: number;
  scopes?: string[];
  actorId: number | null;
  actorName: string | null;
}

export interface AppBotRequest {
  botId: number;
  scopes: string[];
}

export interface AppConnector {
  name: string;
  hosts: string[];
  scopes: string[];
  configured: boolean;
  enabled: boolean;
  redirectUri: string;
}

export interface AppConnectorRequest {
  authorizeUrl: string;
  tokenUrl: string;
  clientId: string;
  clientSecret: string;
}

export interface AppConsentRequired {
  hash: string;
  items: AppPermissionItem[];
  entries: AppEntry[];
  diff: AppEntryDiff[];
  migrations: string[];
  queue: AppQueueImpact[];
  affected: AppConsumerImpact[];
  warnings: string[];
}

export interface AppConsumerImpact {
  appId: string;
  appName: string;
  fn: string;
  targetFn: string;
  as: AppCallSide;
  reason: string;
  newScopes: string[];
  newConnectors: string[];
}

export interface AppContractConnector {
  appId: string;
  name: string;
  scopes: string[];
}

export interface AppCreateRequest {
  name: string;
  id?: string;
}

export interface AppDependencies {
  data: AppDependency[];
  versions: AppVersionActivity[];
}

export interface AppDependency {
  appId: string;
  appName: string;
  direction: AppDependencyDirection;
  fn: string;
  step: string | null;
  targetFn: string;
  via: AppCallSide;
  compatible: boolean;
}

export interface AppEntry {
  fn: string;
  kind: AppEntryKind;
  match?: AppEntryMatch;
  rights: AppEntryRights;
}

export interface AppEntryDiff {
  fn: string;
  status: AppEntryChange;
  match?: AppEntryMatch;
  added?: AppEntryRights;
  removed?: AppEntryRights;
}

export interface AppEntryMatch {
  event: string;
  data?: string;
  callbackId?: string;
  addressing?: string[];
}

export interface AppEntryRights {
  callers?: string[];
  audiences?: string[];
  read?: string[];
  write?: string[];
  files?: string[];
  bot?: string[];
  user?: string[];
  fetch?: string[];
  apps?: string[];
  bots?: string[];
  schedules?: string[];
  reaches?: string[];
}

export interface AppFunction {
  fn: string;
  kind: AppFunctionKind;
  docs?: string;
  args?: Record<string, unknown>;
  returns?: Record<string, unknown>;
  errors?: string[];
  consentRequired?: boolean;
}

export interface AppFunctionCallRequest {
  args?: Record<string, unknown>;
  idempotencyKey?: string;
}

export interface AppFunctionCallers {
  ui: boolean;
  api: boolean;
}

export interface AppFunctionContract {
  fn: string;
  kind: AppFunctionKind;
  docs: string;
  args?: Record<string, unknown>;
  returns?: Record<string, unknown>;
  errors?: string[];
  callers: AppFunctionCallers;
  audiences: string[];
  scopes?: string[];
  connectors?: AppContractConnector[];
  requiresUser?: boolean;
  requiresDirectUser?: boolean;
}

export interface AppFunctionError {
  errors: AppFunctionErrorItem[];
}

export interface AppFunctionErrorItem {
  key: string;
  value: unknown | null;
  message: string;
  payload: Record<string, unknown> | null;
  code: string;
}

export interface AppFunctionRef {
  appId: string;
  appName: string;
  fn: string;
}

export interface AppLimits {
  argsBytes: number;
  resultBytes: number;
  fetchRequestBytes: number;
  fetchResponseBytes: number;
  callTimeoutMs: number;
  jobTimeoutMs: number;
  jobsPerApp: number;
  jobCalls: number;
  jobDepth: number;
  source: Record<string, AppLimitSource>;
}

export interface AppLogEntry {
  time: string;
  kind: AppLogKind;
  text: string;
  allowed: boolean;
  reason?: string;
  actor?: string;
  actorName?: string;
  via?: string;
  viaName?: string;
  initiator?: string;
  initiatorName?: string;
}

export interface AppPermissionItem {
  kind: AppPermissionKind;
  text: string;
  scope?: string;
  new?: boolean;
  removed?: boolean;
}

export interface AppQueueImpact {
  entryFn: string | null;
  fn: string;
  step: string | null;
  count: number;
  reason: string;
}

export interface AppRelease {
  preview?: boolean;
  version: number;
  hash: string;
  approve?: string;
  items: AppPermissionItem[];
  entries?: AppEntry[];
  diff?: AppEntryDiff[];
  migrations: string[];
  warnings: string[];
  queue: AppQueueImpact[];
  affected: AppConsumerImpact[];
}

export interface AppSchedule {
  id: string;
  appId: string;
  appName: string;
  name: string;
  description: string | null;
  fn: string;
  as: AppCallSide;
  userId: string | null;
  state: AppScheduleState;
  at: number | null;
  delay: number | null;
  interval: number | null;
  cron: string | null;
  expiresAt: number | null;
  nextAt: number | null;
  scheduledAt: number | null;
  startedAt: number | null;
  error: string | null;
  scopes: string[];
  run: AppScheduleCurrentRun | null;
  history: AppScheduleRun[];
}

export interface AppScheduleCall {
  appId: string | null;
  appName: string | null;
  fn: string;
  state: AppScheduleCallState;
}

export interface AppScheduleCurrentRun {
  id: string;
  state: AppScheduleRunState;
  phase: AppScheduleRunPhase | null;
  step: string | null;
  scheduledAt: number;
  startedAt: number | null;
}

export interface AppScheduleRun {
  id: string;
  state: AppScheduleRunState;
  scheduledAt: number;
  startedAt: number | null;
  error: string | null;
  result?: string;
  steps: AppScheduleStep[];
  calls: AppScheduleCall[];
}

export interface AppScheduleStep {
  id: string;
  step: string | null;
  fn: string;
  type: AppScheduleStepType;
  state: AppScheduleStepState;
  attempt: number;
  scheduledAt: number | null;
  startedAt: number | null;
  finishedAt: number | null;
  error: string | null;
}

export interface AppSecret {
  name: string;
  declared: boolean;
  set: boolean;
}

export interface AppSecretRequest {
  value: string;
}

export interface AppSource {
  version: number;
  files: Record<string, string>;
}

export interface AppUpdateRequest {
  name?: string;
  icon?: string;
  listed?: boolean;
}

export interface AppVersionActivity {
  version: number;
  active: number;
  current: boolean;
}

export interface AppVersionRequest {
  code: string;
  app: Record<string, unknown>;
  schema: Record<string, unknown>;
  static: Record<string, string>;
  source?: Record<string, string>;
  baseVersion: number;
  approve?: string;
  force?: boolean;
  preview?: boolean;
}

export interface AuditDetailsAppCall {
  actorId: string;
  initiatorId: string;
  via: string;
  function: string;
  method: string;
  target: string;
  allowed: boolean;
  outcome?: AuditAppCallOutcome;
  errorCode?: string;
}

export interface AuditDetailsAppDevices {
  appId: string;
  devices?: string[];
  device?: string;
}

export interface AuditDetailsBot {
  botId: number;
  actorId?: number;
  webhookId?: number;
  applicationId?: number;
  accessTokenId?: number;
  accessTokenPreview?: string;
  scopes?: string[] | AuditDetailsTokenScopesChange;
  name?: AuditDetailsTokenNameChange;
}

export interface AuditDetailsBotOAuthClient {
  botId: number;
  actorId?: number;
  clientId: string;
  changes?: Record<string, unknown>;
  applicationId?: number;
  applicationName?: string;
  botName?: string;
  webhookId?: number;
  scopes?: string[];
  accessTokenId?: number;
  accessTokenPreview?: string;
}

export interface AuditDetailsBotOAuthClientDisabled {
  botId: number;
  actorId?: number;
  clientId: string;
  deletedAccessTokensCount: number;
  deletedAccessGrantsCount: number;
  applicationId?: number;
  applicationName?: string;
  botName?: string;
  webhookId?: number;
  scopes?: string[];
  accessTokenId?: number;
  accessTokenPreview?: string;
}

export interface AuditDetailsBotOAuthClientSecretRotated {
  botId: number;
  actorId?: number;
  clientId: string;
  applicationId?: number;
  applicationName?: string;
  botName?: string;
  webhookId?: number;
  scopes?: string[];
  accessTokenId?: number;
  accessTokenPreview?: string;
}

export interface AuditDetailsBotScopes {
  botId: number;
  actorId?: number;
  addedScopes: string[];
  removedScopes: string[];
  botName?: string;
  webhookId: number;
  previousScopes: string[];
  newScopes: string[];
}

export interface AuditDetailsBotTokenUpdated {
  tokenKind: string;
  tokenName?: string;
  resourceOwnerId: number;
  currentScopes: string[];
  botId?: number;
  actorId?: number;
  accessTokenId: number;
  accessTokenPreview?: string;
  applicationId?: number;
  applicationName?: string;
  clientId?: string;
  botName?: string;
  webhookId: number;
  name?: AuditDetailsTokenNameChange;
  scopes?: AuditDetailsTokenScopesChange;
}

export interface AuditDetailsBotWebhookSettings {
  botId: number;
  actorId?: number;
  changes: Record<string, unknown>;
  botName?: string;
  webhookId?: number;
  accessTokenId?: number;
  accessTokenPreview?: string;
  applicationId?: number;
}

export interface AuditDetailsChatId {
  chatId: number;
}

export interface AuditDetailsChatPermission {
  publicAccess: boolean;
}

export interface AuditDetailsChatRenamed {
  oldName: string;
  newName: string;
}

export interface AuditDetailsDeviceAuthorizationApproved {
  clientId: string;
  scopes: string[];
  deviceName?: string;
  applicationId?: number;
  applicationName?: string;
  deviceGrantId: number;
  tokenKind?: string;
}

export interface AuditDetailsDeviceAuthorizationDenied {
  clientId: string;
  scopes: string[];
  deviceName?: string;
  applicationId?: number;
  deviceGrantId: number;
  tokenKind?: string;
}

export interface AuditDetailsDlp {
  dlpRuleId: string;
  dlpRuleName: string;
  messageId: number;
  chatId: number;
  userId: number;
  actionMessage?: string;
  conditionsMatched: boolean;
}

export interface AuditDetailsEmpty {
}

export interface AuditDetailsInitiator {
  initiatorId: number;
}

export interface AuditDetailsInviter {
  inviterId: number;
}

export interface AuditDetailsKms {
  chatId: number;
  messageId: number;
  reason: string;
  authorId?: number;
}

export interface AuditDetailsLoginGrantApproved {
  loginGrantId: string;
  device: AuditLoginGrantDevice;
}

export interface AuditDetailsLoginGrantCreated {
  loginGrantId: string;
}

export interface AuditDetailsLoginGrantDenied {
  loginGrantId: string;
  device: AuditLoginGrantDevice;
  reason: AuditLoginGrantDenyReason;
}

export interface AuditDetailsMessage {
  chatId: number;
  threadChatId?: number;
  source: string;
  messageVersionId?: number;
}

export interface AuditDetailsMessageId {
  messageId: number;
}

export interface AuditDetailsOAuthAuthorizationGranted {
  clientId?: string;
  scopes: string[];
  applicationId: number;
  applicationName?: string;
  botId?: number;
  botName?: string;
  authorizationGrantId: number;
}

export interface AuditDetailsOAuthAuthorizationRevoked {
  clientId: string;
  revokedTokensCount: number;
  userId?: number;
  applicationId: number;
  applicationName?: string;
  botId?: number;
  botName?: string;
}

export interface AuditDetailsRoleChanged {
  newCompanyRole: string;
  previousCompanyRole: string;
  initiatorId: number;
}

export interface AuditDetailsSearch {
  searchType: string;
  queryPresent: boolean;
  cursorPresent: boolean;
  limit?: number;
  filters?: Record<string, unknown>;
}

export interface AuditDetailsTagChat {
  chatId: number;
  tagName: string;
}

export interface AuditDetailsTagName {
  name: string;
}

export interface AuditDetailsToken {
  tokenKind: string;
  tokenName?: string;
  resourceOwnerId: number;
  scopes: string[];
  accessTokenId: number;
  accessTokenPreview?: string;
  applicationId?: number;
  applicationName?: string;
  clientId?: string;
  botId?: number;
  botName?: string;
  deviceName?: string;
  actorId?: number;
  webhookId?: number;
  userId?: number;
  source?: string;
  reason?: string;
  automatic?: boolean;
}

export interface AuditDetailsTokenNameChange {
  previous?: string;
  new?: string;
}

export interface AuditDetailsTokenScopes {
  scopes: string[];
}

export interface AuditDetailsTokenScopesChange {
  previous: string[];
  new: string[];
}

export interface AuditDetailsUserLoginQr {
  method: string;
  loginGrantId: string;
}

export interface AuditDetailsUserUpdated {
  changedAttrs: string[];
  context?: string;
}

export interface AuditDetailsVideoCallFinished {
  chatId: number;
  startedMessageId?: number;
  duration?: number;
  maxMembersCount: number;
}

export interface AuditDetailsVideoCallRecording {
  chatId: number;
  startedMessageId?: number;
  recordingId: number;
  fileId: number;
  duration: number;
  size: number;
}

export interface AuditDetailsVideoCallStarted {
  chatId: number;
  startedMessageId?: number;
}

export interface AuditEvent {
  id: string;
  createdAt: string;
  eventKey: AuditEventKey;
  entityId: string;
  entityType: string;
  actorId: string;
  actorType: string;
  details: AuditEventDetailsUnion;
  ipAddress: string | null;
  userAgent: string | null;
}

export interface AuditLoginGrantDevice {
  name: string;
  platform: AuditLoginGrantDevicePlatform;
  osVersion?: string;
  appVersion?: string;
}

export interface AvatarData {
  imageUrl: string;
}

export interface BotAccessToken {
  id: number;
  token: string;
  name: string | null;
  userId: number;
  scopes: string[];
  createdAt: string;
  revokedAt: string | null;
  expiresIn: number | null;
  lastUsedAt: string | null;
  authorizedAt: string | null;
}

export interface BotCreateRequest {
  /** @default false */
  empty?: boolean;
  webhook: {
    name: string;
    nickname?: string;
    outgoingUrl?: string;
    events?: BotEventName[];
    /** @default commands */
    triggerOn?: BotTriggerOn;
    commands?: string[];
    scopes?: string[];
    template?: string;
    templateEngine?: BotTemplateEngine;
    challengeKey?: string;
    /** @default true */
    linkPreviewEnabled?: boolean;
    /** @default false */
    ignoreSelfMessages?: boolean;
    /** @default false */
    eventsHistoryEnabled?: boolean;
    /** @default creator */
    whoCanAdd?: BotWhoCanAdd;
    canEdit?: BotCanEdit[];
    /** @default false */
    singleChat?: boolean;
    kind?: BotWebhookKind;
    unfurlDomains?: string[];
  };
  oauthClient?: BotOAuthClientRequest;
  promo?: BotPromoRequest;
}

export interface BotCreateResponse {
  id: number;
  name: string;
  nickname: string;
  avatarUrl: string | null;
  creatorId: number | null;
  createdAt: string;
  authorizedUsersCount: number;
  lastUsedAt: string | null;
  webhook: BotWebhook;
  oauthClientEnabled: boolean;
  oauthClient: BotOAuthClient | null;
  promo: BotPromo | null;
  permissions: BotPermissions;
  clientSecret?: string;
  accessToken?: string;
}

export interface BotOAuthClient {
  clientId: string;
  clientSecretPreview: string;
  confidential: boolean;
  redirectUris: string[];
  scopes: string[];
}

export interface BotOAuthClientRequest {
  confidential?: boolean;
  redirectUris?: string[];
  scopes?: string[];
}

export interface BotPermissions {
  updateOauthClient: boolean;
  recreateToken: boolean;
  destroy: boolean;
}

export interface BotPromo {
  description: string | null;
  published: boolean;
  promoImages: BotPromoImage[];
}

export interface BotPromoImage {
  key: string;
  url: string;
}

export interface BotPromoRequest {
  description?: string;
  published?: boolean;
  promoImages?: string[];
}

export interface BotResponse {
  id: number;
  name: string;
  nickname: string;
  avatarUrl: string | null;
  creatorId: number | null;
  createdAt: string;
  authorizedUsersCount: number;
  lastUsedAt: string | null;
  webhook: BotWebhook;
  oauthClientEnabled: boolean;
  oauthClient: BotOAuthClient | null;
  promo: BotPromo | null;
  permissions: BotPermissions;
  clientSecret?: string;
}

export interface BotScopeCatalog {
  scopes: BotScopeCatalogItem[];
  groups: BotScopeCatalogGroup[];
  presets: BotScopeCatalogPreset[];
}

export interface BotScopeCatalogGroup {
  id: string;
  title: string;
  description: string;
}

export interface BotScopeCatalogItem {
  id: string;
  title: string;
  group: string;
  preset: string[];
}

export interface BotScopeCatalogPreset {
  id: string;
  title: string;
}

export interface BotSelfResponse {
  id: number;
  oauthClient: BotOAuthClient | null;
  webhook: BotSelfWebhook;
}

export interface BotSelfTokenResponse {
  id: number;
  oauthClient: BotOAuthClient | null;
  webhook: BotSelfWebhook;
  accessToken: string;
}

export interface BotSelfWebhook {
  name: string;
  nickname: string;
  outgoingUrl: string | null;
  events: BotEventName[];
  triggerOn: BotTriggerOn;
  commands: string[];
  scopes: string[];
  template: string | null;
  templateEngine: BotTemplateEngine;
  challengeKey: string | null;
  linkPreviewEnabled: boolean;
  ignoreSelfMessages: boolean;
  eventsHistoryEnabled: boolean;
  singleChat: boolean;
  canEdit: BotCanEdit[];
  whoCanAdd: BotWhoCanAdd;
}

export interface BotTokenCreateRequest {
  name: string;
  scopes?: string[];
}

export interface BotTokenUpdateRequest {
  name?: string;
  scopes?: string[];
}

export interface BotUpdateRequest {
  webhook?: {
    name?: string;
    nickname?: string;
    outgoingUrl?: string;
    events?: BotEventName[];
    triggerOn?: BotTriggerOn;
    commands?: string[];
    scopes?: string[];
    template?: string;
    templateEngine?: BotTemplateEngine;
    challengeKey?: string;
    linkPreviewEnabled?: boolean;
    ignoreSelfMessages?: boolean;
    eventsHistoryEnabled?: boolean;
    whoCanAdd?: BotWhoCanAdd;
    canEdit?: BotCanEdit[];
    singleChat?: boolean;
    kind?: BotWebhookKind | null;
    unfurlDomains?: string[];
  };
  oauthClient?: BotOAuthClientRequest | null;
  promo?: BotPromoRequest;
}

export interface BotWebhook {
  name: string;
  nickname: string;
  outgoingUrl: string | null;
  events: BotEventName[];
  triggerOn: BotTriggerOn;
  commands: string[];
  scopes: string[];
  template: string | null;
  templateEngine: BotTemplateEngine;
  challengeKey: string | null;
  linkPreviewEnabled: boolean;
  ignoreSelfMessages: boolean;
  eventsHistoryEnabled: boolean;
  singleChat: boolean;
  canEdit: BotCanEdit[];
  whoCanAdd: BotWhoCanAdd;
  kind: BotWebhookKind | null;
  unfurlDomains: string[];
  lastRequestAt: string | null;
  url?: string | null;
  secretToken?: string;
  lastRequestBody?: string | null;
}

export interface BotWebhookSelfUpdateRequest {
  webhook: {
    outgoingUrl: string;
  };
}

export interface Button {
  text: string;
  url?: string;
  data?: string;
}

export interface ButtonWebhookPayload {
  type: "button";
  event: "click";
  messageId: number;
  triggerId: string;
  data: string;
  userId: number;
  chatId: number;
  webhookTimestamp: number;
}

export interface Chat {
  id: number;
  name: string;
  createdAt: string;
  ownerId: number;
  memberIds: number[];
  groupTagIds: number[];
  channel: boolean;
  archived: boolean;
  personal: boolean;
  public: boolean;
  lastMessageAt: string;
  meetRoomUrl: string;
  avatarUrl: string | null;
  readState?: ReadState | null;
}

export interface ChatCreateRequest {
  chat: {
    name: string;
    memberIds?: number[];
    groupTagIds?: number[];
    /** @default false */
    channel?: boolean;
    /** @default false */
    public?: boolean;
  };
}

export interface ChatExport {
  id: number;
}

export interface ChatMemberWebhookPayload {
  type: "chat_member";
  event: MemberEventType;
  chatId: number;
  threadId?: number | null;
  userIds: number[];
  createdAt: string;
  webhookTimestamp: number;
}

export interface ChatReadPosition {
  lastReadMessageId: number | null;
}

export interface ChatUpdateRequest {
  chat: {
    name?: string;
    public?: boolean;
  };
}

export interface Company {
  id: number;
  name: string;
  ownerId: number;
  showPersonalData: boolean;
  useGlobalThreads: boolean;
  integrationsManagement: CompanyManagementAccess;
  apiManagement: CompanyManagementAccess;
  plan: string;
  exportPersonalChats?: boolean;
}

export interface CompanyBotResponse {
  id: number;
  oauthClient: BotOAuthClient | null;
  webhook: CompanyBotWebhook;
}

export interface CompanyBotWebhook {
  name: string;
  nickname: string;
  outgoingUrl: string | null;
  events: BotEventName[] | null;
  triggerOn: BotTriggerOn | null;
  commands: string[] | null;
  scopes: string[] | null;
  template: string | null;
  templateEngine: BotTemplateEngine | null;
  challengeKey: string | null;
  linkPreviewEnabled: boolean | null;
  ignoreSelfMessages: boolean | null;
  eventsHistoryEnabled: boolean | null;
  singleChat: boolean | null;
  canEdit: BotCanEdit[] | null;
  whoCanAdd: BotWhoCanAdd | null;
}

export interface CompanyMemberWebhookPayload {
  type: "company_member";
  event: UserEventType;
  userIds: number[];
  createdAt: string;
  webhookTimestamp: number;
}

export interface CompanyUpdateRequest {
  name?: string;
  showPersonalData?: boolean;
  useGlobalThreads?: boolean;
}

export interface CustomProperty {
  id: number;
  name: string;
  dataType: CustomPropertyDataType;
  value: string | null;
}

export interface CustomPropertyDefinition {
  id: number;
  name: string;
  dataType: CustomPropertyDataType;
}

export interface Draft {
  id: number;
  entityType: MessageEntityType | null;
  entityId: number | null;
  chatId: number | null;
  content: string;
  parentMessageId: number | null;
  files: File[];
  voiceContent: VoiceContent | null;
  schedule: DraftSchedule | null;
  nextSendAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DraftCreateRequest {
  draft: {
    entityType: MessageEntityType;
    entityId: number;
    content?: string;
    parentMessageId?: number | null;
    files?: DraftFileRequest[];
    schedule?: DraftScheduleRequest | null;
  };
}

export interface DraftFileRequest {
  id?: number;
  key: string;
  name: string;
  fileType?: FileType;
  size?: number;
  width?: number;
  height?: number;
  durationMs?: number;
  waveform?: string;
}

export interface DraftRepetition {
  interval: DraftRepetitionInterval;
  days?: number[];
  nthDay?: number | null;
}

export interface DraftRepetitionRequest {
  interval: DraftRepetitionInterval;
  days?: number[];
  nthDay?: number | null;
}

export interface DraftSchedule {
  startDate: string;
  endDate: string | null;
  repetition: DraftRepetition;
}

export interface DraftScheduleRequest {
  startDate: string;
  endDate?: string | null;
  repetition: DraftRepetitionRequest;
}

export interface DraftUpdateRequest {
  draft: {
    content?: string;
    parentMessageId?: number | null;
    files?: DraftFileRequest[];
    schedule?: DraftScheduleRequest | null;
  };
}

export interface ExportRequest {
  startAt: string;
  endAt: string;
  webhookUrl?: string;
  chatIds?: number[];
  /** @default false */
  skipChatsFile?: boolean;
}

export interface ExportWebhookPayload {
  type: "export";
  event: "ready";
  exportId: number;
  createdAt: string;
}

export interface File {
  id: number;
  key: string;
  name: string;
  fileType: FileType;
  url: string;
  width?: number | null;
  height?: number | null;
  durationMs?: number | null;
}

export interface FileUploadRequest {
  contentDisposition: string;
  acl?: string;
  policy: string;
  xAmzCredential: string;
  xAmzAlgorithm: string;
  xAmzDate: string;
  xAmzSignature: string;
  key: string;
  bucket?: string;
  file: Blob;
}

export interface Forwarding {
  originalMessageId: number;
  originalChatId: number;
  authorId: number;
  originalCreatedAt: string;
  originalThreadId: number | null;
  originalThreadMessageId: number | null;
  originalThreadParentChatId: number | null;
}

export interface GroupTag {
  id: number;
  name: string;
  usersCount: number;
}

export interface GroupTagRequest {
  groupTag: {
    name: string;
  };
}

export interface ImportantMessageRequest {
  messageId: number;
}

export interface InviteLink {
  url: string;
  expiresAt: string;
}

export interface LinkPreview {
  title: string;
  description: string;
  imageUrl?: string;
  image?: {
    key: string;
    name: string;
    size?: number;
  };
}

export interface LinkPreviewsRequest {
  linkPreviews: Record<string, LinkPreview>;
}

export interface LinkSharedWebhookPayload {
  type: "message";
  event: "link_shared";
  chatId: number;
  messageId: number;
  links: WebhookLink[];
  userId: number;
  entityType: MessageEntityType;
  entityId: number | null;
  thread: WebhookMessageThread | null;
  source?: MessageSource | null;
  application?: MessageApplication | null;
  createdAt: string;
  webhookTimestamp: number;
}

export interface MarkChatUnreadRequest {
  messageId?: number;
}

export interface Message {
  id: number;
  entityType: MessageEntityType;
  entityId: number;
  chatId: number;
  rootChatId: number;
  content: string;
  userId: number;
  createdAt: string;
  url: string;
  files: File[];
  voiceContent: VoiceContent | null;
  buttons: Button[][] | null;
  widget: MessageWidget | null;
  thread: {
    id: number;
    chatId: number;
  } | null;
  forwarding: Forwarding | null;
  parentMessageId: number | null;
  displayAvatarUrl?: string | null;
  displayName?: string | null;
  changedAt: string | null;
  deletedAt: string | null;
  important: boolean;
  source: MessageSource | null;
  application: MessageApplication | null;
}

export interface MessageApplication {
  id: number;
  name: string;
}

export interface MessageCreateRequestFile {
  key: string;
  name: string;
  fileType?: FileType;
  size?: number;
  width?: number;
  height?: number;
  durationMs?: number;
  waveform?: string;
}

export interface MessageCreateRequest {
  message: {
    /** @default discussion */
    entityType?: MessageEntityType;
    entityId: number;
    content?: string;
    files?: MessageCreateRequestFile[];
    buttons?: Button[][];
    widget?: MessageWidgetRequest;
    parentMessageId?: number;
    displayAvatarUrl?: string;
    displayName?: string;
    /** @default false */
    skipInviteMentions?: boolean;
  };
  /** @default false */
  linkPreview?: boolean;
}

export interface MessageHistoryFile {
  id?: number | null;
  name?: string | null;
  fileType?: FileType | null;
  size?: number | null;
}

export interface MessageHistoryMessage {
  id: number;
  chatId: number;
  threadChatId: number | null;
  userId: number;
  authorId: number | null;
  createdAt: string;
  deletedAt: string | null;
}

export interface MessageHistoryMeta {
  historyIsPartial: boolean;
  truncated: boolean;
}

export interface MessageHistoryResponse {
  message: MessageHistoryMessage;
  data: MessageHistoryState[];
  meta: MessageHistoryMeta;
}

export interface MessageHistoryState {
  versionId: number | null;
  editorId: number | null;
  changedAt: string | null;
  action: MessageHistoryAction;
  source: MessageHistorySource | null;
  dlpMasked: boolean;
  text: string | null;
  textUnavailableReason: MessageTextUnavailableReason | null;
  content: string | null;
  files: MessageHistoryFile[];
}

export interface MessageUpdateRequestFile {
  key: string;
  name: string;
  fileType?: FileType;
  size?: number;
  width?: number;
  height?: number;
  durationMs?: number;
  waveform?: string;
}

export interface MessageUpdateRequest {
  message: {
    content?: string;
    files?: MessageUpdateRequestFile[];
    buttons?: Button[][];
    widget?: MessageWidgetRequest | null;
    displayAvatarUrl?: string;
    displayName?: string;
  };
}

export interface MessageWebhookPayload {
  type: "message";
  id: number;
  event: WebhookEventType;
  entityType: MessageEntityType;
  entityId: number;
  content: string;
  userId: number;
  createdAt: string;
  changedAt?: string | null;
  url: string;
  chatId: number;
  parentMessageId?: number | null;
  thread?: WebhookMessageThread | null;
  source?: MessageSource | null;
  application?: MessageApplication | null;
  webhookTimestamp: number;
}

export interface MessageWidget {
  appId: string;
  name: string;
  args: Record<string, unknown>;
  height: number;
  path: string | null;
}

export interface MessageWidgetRequest {
  appId: string;
  name: string;
  args?: Record<string, unknown>;
  height?: number;
  path?: string;
}

export class OAuthError extends Error {
  error?: string;
  constructor(error?: string) {
    super(error);
    this.error = error;
  }
}

export interface OAuthRevokeRequest {
  token: string;
  tokenTypeHint?: OAuthTokenTypeHint;
  clientId?: string;
  clientSecret?: string;
}

export interface OAuthToken {
  accessToken: string;
  tokenType: "Bearer";
  refreshToken: string;
  scope: string;
  createdAt: number;
}

export interface OAuthTokenRequest {
  grantType: "authorization_code";
  code: string;
  redirectUri: string;
  clientId?: string;
  clientSecret?: string;
  codeVerifier?: string;
}

export interface OpenViewRequest {
  type: "modal";
  triggerId: string;
  privateMetadata?: string;
  callbackId?: string;
  view: {
    title: string;
    /** @default Отменить */
    closeText?: string;
    /** @default Отправить */
    submitText?: string;
    blocks: ViewBlockUnion[];
  };
}

export interface OpenViewResult {
  success: boolean;
}

export interface PachcaApp {
  id: string;
  name: string;
  icon: string | null;
  botId?: number | null;
  avatarUrl: string | null;
  listed?: boolean;
  createdById?: number;
  version?: number;
  hash?: string | null;
  createdAt?: string;
}

export interface PaginationMeta {
  paginate: {
    nextPage: string;
    prevPage?: string;
    hasNext?: boolean;
    hasPrev?: boolean;
  };
}

export interface ProfileUpdateRequestCustomProperty {
  id: number;
  value: string;
}

export interface ProfileUpdateRequest {
  user: {
    firstName?: string;
    lastName?: string;
    phoneNumber?: string;
    nickname?: string;
    department?: string;
    title?: string;
    timeZone?: string;
    customProperties?: ProfileUpdateRequestCustomProperty[];
  };
}

export interface Reaction {
  userId: number;
  createdAt: string;
  code: string;
  name: string;
}

export interface ReactionRequest {
  code: string;
  name?: string;
}

export interface ReactionWebhookPayload {
  type: "reaction";
  event: ReactionEventType;
  chatId: number | null;
  messageId: number;
  code: string;
  name: string;
  userId: number;
  createdAt: string;
  webhookTimestamp: number;
}

export interface ReadState {
  status: ReadStateStatus;
  lastReadMessageId?: number | null;
  lastMessageId?: number | null;
  unreadCount?: number;
  manuallyUnread?: boolean;
  hasUnreadMention?: boolean;
  notificationsMuted?: boolean;
}

export interface SearchPaginationMeta {
  total: number;
  paginate: {
    nextPage: string;
    hasNext: boolean;
  };
}

export interface StatusUpdateRequest {
  status: {
    emoji?: string;
    title?: string;
    expiresAt?: string | null;
    isAway?: boolean;
    awayMessage?: string | null;
  };
}

export interface SubmitViewResponseRequest {
  submitId: string;
  errors?: Record<string, string>;
}

export interface SubmitViewResponseResult {
  success: boolean;
}

export interface Task {
  id: number;
  kind: TaskKind;
  content: string;
  dueAt: string | null;
  priority: number;
  userId: number;
  chatId: number | null;
  status: TaskStatus;
  createdAt: string;
  performerIds: number[];
  allDay: boolean;
  customProperties: CustomProperty[];
}

export interface TaskCreateRequestCustomProperty {
  id: number;
  value: string;
}

export interface TaskCreateRequest {
  task: {
    /** @default reminder */
    kind?: TaskKind;
    content?: string;
    dueAt?: string;
    /** @default 1 */
    priority?: number;
    performerIds?: number[];
    chatId?: number;
    allDay?: boolean;
    customProperties?: TaskCreateRequestCustomProperty[];
  };
}

export interface TaskUpdateRequestCustomProperty {
  id: number;
  value: string;
}

export interface TaskUpdateRequest {
  task: {
    kind?: TaskKind;
    content?: string;
    dueAt?: string;
    priority?: number;
    performerIds?: number[];
    status?: TaskStatus;
    allDay?: boolean;
    doneAt?: string;
    customProperties?: TaskUpdateRequestCustomProperty[];
  };
}

export interface Thread {
  id: number;
  chatId: number;
  messageId: number | null;
  messageChatId: number | null;
  updatedAt: string;
  readState?: ReadState | null;
}

export interface UpdateMemberRoleRequest {
  role: ChatMemberRole;
}

export interface UploadParams {
  contentDisposition: string;
  acl?: string;
  policy: string;
  xAmzCredential: string;
  xAmzAlgorithm: string;
  xAmzDate: string;
  xAmzSignature: string;
  key: string;
  bucket?: string;
  directUrl: string;
}

export interface User {
  id: number;
  firstName: string | null;
  lastName: string | null;
  nickname: string;
  email: string | null;
  phoneNumber: string | null;
  department: string | null;
  title: string | null;
  role: UserRole;
  suspended: boolean;
  inviteStatus: InviteStatus;
  inviterId: number | null;
  listTags: string[];
  customProperties: CustomProperty[];
  userStatus: UserStatus | null;
  bot: boolean;
  sso: boolean;
  createdAt: string;
  lastActivityAt: string | null;
  timeZone: string | null;
  imageUrl: string | null;
}

export interface UserCreateRequestCustomProperty {
  id: number;
  value: string;
}

export interface UserCreateRequest {
  user: {
    firstName?: string;
    lastName?: string;
    email: string;
    phoneNumber?: string;
    nickname?: string;
    department?: string;
    title?: string;
    role?: UserCreateRole;
    /** @default false */
    suspended?: boolean;
    listTags?: string[];
    chatIds?: number[];
    customProperties?: UserCreateRequestCustomProperty[];
  };
  /** @default false */
  skipEmailNotify?: boolean;
}

export interface UserStatus {
  emoji: string;
  title: string;
  expiresAt: string | null;
  isAway: boolean;
  awayMessage: {
    text: string;
  } | null;
}

export interface UserUpdateRequestCustomProperty {
  id: number;
  value: string;
}

export interface UserUpdateRequest {
  user: {
    firstName?: string;
    lastName?: string;
    email?: string;
    phoneNumber?: string;
    nickname?: string;
    department?: string;
    title?: string;
    role?: UserRoleInput;
    chatIds?: number[];
    suspended?: boolean;
    listTags?: string[];
    customProperties?: UserUpdateRequestCustomProperty[];
  };
}

export interface VideoCallWebhookPayload {
  type: "video_call";
  event: VideoCallEventType;
  videoRoomId: number;
  chatId: number;
  ownerId: number;
  thread?: WebhookVideoCallThread | null;
  startedAt?: string | null;
  finishedAt?: string;
  duration?: number | null;
  members?: WebhookVideoCallMember[];
  recordingId?: number;
  fileId?: number | null;
  url?: string;
  size?: number;
  webhookTimestamp: number;
}

export interface VideoRoomLink {
  id: number;
  url: string;
  externalGuestsAllowed: boolean;
}

export interface VideoRoomLinkCreateRequest {
  /** @default false */
  externalGuestsAllowed?: boolean;
}

export interface ViewBlock {
  type: string;
  text?: string;
  name?: string;
  label?: string;
  initialDate?: string;
}

export interface ViewBlockCheckbox {
  type: "checkbox";
  name: string;
  label: string;
  options: ViewBlockCheckboxOption[];
  /** @default false */
  required?: boolean;
  hint?: string;
}

export interface ViewBlockCheckboxOption {
  text: string;
  value: string;
  description?: string;
  checked?: boolean;
}

export interface ViewBlockDate {
  type: "date";
  name: string;
  label: string;
  initialDate?: string;
  /** @default false */
  required?: boolean;
  hint?: string;
}

export interface ViewBlockDivider {
  type: "divider";
}

export interface ViewBlockFileInput {
  type: "file_input";
  name: string;
  label: string;
  filetypes?: string[];
  /** @default 10 */
  maxFiles?: number;
  /** @default false */
  required?: boolean;
  hint?: string;
}

export interface ViewBlockHeader {
  type: "header";
  text: string;
}

export interface ViewBlockInput {
  type: "input";
  name: string;
  label: string;
  placeholder?: string;
  /** @default false */
  multiline?: boolean;
  initialValue?: string;
  minLength?: number;
  maxLength?: number;
  /** @default false */
  required?: boolean;
  hint?: string;
}

export interface ViewBlockMarkdown {
  type: "markdown";
  text: string;
}

export interface ViewBlockPlainText {
  type: "plain_text";
  text: string;
}

export interface ViewBlockRadio {
  type: "radio";
  name: string;
  label: string;
  options: ViewBlockSelectableOption[];
  /** @default false */
  required?: boolean;
  hint?: string;
}

export interface ViewBlockSelect {
  type: "select";
  name: string;
  label: string;
  options: ViewBlockSelectOption[];
  /** @default false */
  required?: boolean;
  hint?: string;
}

export interface ViewBlockSelectOption {
  text: string;
  value: string;
  description?: string;
  selected?: boolean;
}

export interface ViewBlockSelectableOption {
  text: string;
  value: string;
  description?: string;
  checked?: boolean;
}

export interface ViewBlockTime {
  type: "time";
  name: string;
  label: string;
  initialTime?: string;
  /** @default false */
  required?: boolean;
  hint?: string;
}

export interface ViewSubmitWebhookPayload {
  type: "view";
  event: "submit";
  callbackId: string | null;
  privateMetadata: string | null;
  chatId: number | null;
  userId: number;
  viewId: string;
  submitId: string;
  data: Record<string, unknown>;
  webhookTimestamp: number;
}

export interface VoiceContent {
  durationMs: number;
  waveform: string;
  transcript: string | null;
  transcriptStatus: VoiceTranscriptStatus | null;
}

export interface WebhookEvent {
  id: string;
  eventType: string;
  payload: WebhookPayloadUnion;
  createdAt: string;
}

export interface WebhookEventsStream {
  url: string;
  expiresAt: string;
}

export interface WebhookLink {
  url: string;
  domain: string;
  skip: boolean;
}

export interface WebhookMessageThread {
  messageId: number | null;
  messageChatId: number | null;
}

export interface WebhookVideoCallMember {
  userId: number;
  joinedAt: string;
  leftAt: string;
}

export interface WebhookVideoCallThread {
  id: number;
  chatId: number;
  messageId: number | null;
  messageChatId: number | null;
}

export interface UpdateBotAvatarRequest {
  image: Blob;
}

export interface CreateChatResponseMeta {
  notFoundMemberIds: number[];
  notFoundGroupTagIds: number[];
}

export interface UpdateChatAvatarRequest {
  image: Blob;
}

export interface UpdateProfileAvatarRequest {
  image: Blob;
}

export interface UpdateUserAvatarRequest {
  image: Blob;
}

export type AppAudienceRule = AppAudienceUsersRule | AppAudienceTagsRule | AppAudienceChatsRule | AppAudienceRolesRule;

export type AuditEventDetailsUnion = AuditDetailsEmpty | AuditDetailsUserUpdated | AuditDetailsRoleChanged | AuditDetailsTagName | AuditDetailsInitiator | AuditDetailsInviter | AuditDetailsChatRenamed | AuditDetailsChatPermission | AuditDetailsTagChat | AuditDetailsChatId | AuditDetailsMessageId | AuditDetailsMessage | AuditDetailsTokenScopes | AuditDetailsKms | AuditDetailsDlp | AuditDetailsSearch | AuditDetailsBot | AuditDetailsBotScopes | AuditDetailsBotWebhookSettings | AuditDetailsBotOAuthClient | AuditDetailsOAuthAuthorizationGranted | AuditDetailsOAuthAuthorizationRevoked | AuditDetailsDeviceAuthorizationApproved | AuditDetailsDeviceAuthorizationDenied | AuditDetailsVideoCallStarted | AuditDetailsVideoCallFinished | AuditDetailsVideoCallRecording | AuditDetailsBotOAuthClientSecretRotated | AuditDetailsBotOAuthClientDisabled | AuditDetailsToken | AuditDetailsBotTokenUpdated | AuditDetailsUserLoginQr | AuditDetailsLoginGrantCreated | AuditDetailsLoginGrantApproved | AuditDetailsLoginGrantDenied | AuditDetailsAppDevices | AuditDetailsAppCall;

export type ViewBlockUnion = ViewBlockHeader | ViewBlockPlainText | ViewBlockMarkdown | ViewBlockDivider | ViewBlockInput | ViewBlockSelect | ViewBlockRadio | ViewBlockCheckbox | ViewBlockDate | ViewBlockTime | ViewBlockFileInput;

export type WebhookPayloadUnion = MessageWebhookPayload | ReactionWebhookPayload | ButtonWebhookPayload | ViewSubmitWebhookPayload | ChatMemberWebhookPayload | CompanyMemberWebhookPayload | LinkSharedWebhookPayload | VideoCallWebhookPayload;

export interface SearchAppFunctionsParams {
  query: string;
}

export interface ReadAppFunctionParams {
  args?: string;
}

export interface SearchAppsParams {
  query: string;
}

export interface ListAppLogsParams {
  n?: number;
}

export interface GetAuditEventsParams {
  startTime?: string;
  endTime?: string;
  eventKey?: AuditEventKey;
  actorId?: string;
  actorType?: string;
  entityId?: string;
  entityType?: string;
  limit?: number;
  cursor?: string;
}

export interface ListBotsParams {
  query?: string;
  limit?: number;
  cursor?: string;
}

export interface ListBotTokensParams {
  limit?: number;
  cursor?: string;
}

export interface ListChatsParams {
  sort?: ChatSortField;
  order?: SortOrder;
  availability?: ChatAvailability;
  archived?: boolean;
  lastMessageAtAfter?: string;
  lastMessageAtBefore?: string;
  personal?: boolean;
  unread?: boolean;
  limit?: number;
  cursor?: string;
}

export interface ListMembersParams {
  role?: ChatMemberRoleFilter;
  limit?: number;
  cursor?: string;
}

export interface ListPinnedMessagesParams {
  limit?: number;
  cursor?: string;
}

export interface ListCompanyBotsParams {
  query?: string;
  limit?: number;
  cursor?: string;
}

export interface ListCompanyChatsParams {
  activity?: ChatActivity;
  limit?: number;
  cursor?: string;
}

export interface ListPropertiesParams {
  entityType: SearchEntityType;
}

export interface ListDraftsParams {
  type?: DraftType;
  entityType?: MessageEntityType;
  entityId?: number;
  limit?: number;
  cursor?: string;
}

export interface DownloadFileParams {
  target?: FileTarget;
}

export interface ListTagsParams {
  names?: string[];
  limit?: number;
  cursor?: string;
}

export interface GetTagUsersParams {
  limit?: number;
  cursor?: string;
}

export interface ListImportantMessagesParams {
  limit?: number;
  cursor?: string;
}

export interface ListChatMessagesParams {
  chatId: number;
  sort?: MessageSortField;
  order?: SortOrder;
  limit?: number;
  cursor?: string;
  afterMessageId?: number;
}

export interface RemoveReactionParams {
  code?: string;
  name?: string;
}

export interface ListReactionsParams {
  limit?: number;
  cursor?: string;
}

export interface ListReadMembersParams {
  limit?: number;
  cursor?: string;
}

export interface SearchChatsParams {
  query?: string;
  limit?: number;
  cursor?: string;
  order?: SortOrder;
  createdFrom?: string;
  createdTo?: string;
  active?: boolean;
  chatSubtype?: ChatSubtype;
  personal?: boolean;
}

export interface SearchMessagesParams {
  query?: string;
  limit?: number;
  cursor?: string;
  order?: SortOrder;
  sort?: MessageSearchSort;
  createdFrom?: string;
  createdTo?: string;
  chatIds?: number[];
  userIds?: number[];
  active?: boolean;
}

export interface SearchUsersParams {
  query?: string;
  limit?: number;
  cursor?: string;
  sort?: SearchSortOrder;
  order?: SortOrder;
  createdFrom?: string;
  createdTo?: string;
  companyRoles?: UserRole[];
}

export interface ListTasksParams {
  status?: TaskStatus;
  chatIds?: number[];
  performerIds?: number[];
  authorId?: number;
  limit?: number;
  cursor?: string;
}

export interface ListThreadsParams {
  lastMessageAtAfter?: string;
  lastMessageAtBefore?: string;
  unread?: boolean;
  limit?: number;
  cursor?: string;
}

export interface ListUsersParams {
  query?: string;
  limit?: number;
  cursor?: string;
}

export interface GetWebhookEventsParams {
  limit?: number;
  cursor?: string;
}

export interface ListAppFunctionsResponse {
  data: AppFunction[];
}

export interface SearchAppFunctionsResponse {
  data: AppFunction[];
}

export interface ListAppsResponse {
  data: PachcaApp[];
}

export interface SearchAppsResponse {
  data: PachcaApp[];
}

export interface ListAppAudiencesResponse {
  data: AppAudience[];
}

export interface UpdateAppAudienceResponse {
  data: AppAudience[];
}

export interface ListAppBotsResponse {
  data: AppBotConnection[];
}

export interface ListAppConnectorsResponse {
  data: AppConnector[];
}

export interface ListAppFunctionContractsResponse {
  data: AppFunctionContract[];
}

export interface GetAppDependenciesResponse {
  data: AppDependency[];
}

export interface ListAppLogsResponse {
  data: AppLogEntry[];
}

export interface ListAppSchedulesResponse {
  data: AppSchedule[];
}

export interface ListAppSecretsResponse {
  data: AppSecret[];
}

export interface GetAuditEventsResponse {
  data: AuditEvent[];
  meta: PaginationMeta;
}

export interface ListBotsResponse {
  data: BotResponse[];
  meta: PaginationMeta;
}

export interface ListBotTokensResponse {
  data: BotAccessToken[];
  meta: PaginationMeta;
}

export interface CreateChatResponse {
  data: Chat;
  meta: CreateChatResponseMeta;
}

export interface ListChatsResponse {
  data: Chat[];
  meta: PaginationMeta;
}

export interface ListMembersResponse {
  data: User[];
  meta: PaginationMeta;
}

export interface ListPinnedMessagesResponse {
  data: Message[];
  meta: PaginationMeta;
}

export interface ListCompanyBotsResponse {
  data: CompanyBotResponse[];
  meta: PaginationMeta;
}

export interface ListCompanyChatsResponse {
  data: Chat[];
  meta: PaginationMeta;
}

export interface GetMessageHistoryResponse {
  data: MessageHistoryState[];
}

export interface ListPropertiesResponse {
  data: CustomPropertyDefinition[];
}

export interface ListDraftsResponse {
  data: Draft[];
  meta: PaginationMeta;
}

export interface ListTagsResponse {
  data: GroupTag[];
  meta: PaginationMeta;
}

export interface GetTagUsersResponse {
  data: User[];
  meta: PaginationMeta;
}

export interface ListImportantMessagesResponse {
  data: Message[];
  meta: PaginationMeta;
}

export interface ListChatMessagesResponse {
  data: Message[];
  meta: PaginationMeta;
}

export interface ListReactionsResponse {
  data: Reaction[];
  meta: PaginationMeta;
}

export interface ListReadMembersResponse {
  data: number[];
  meta: PaginationMeta;
}

export interface SearchChatsResponse {
  data: Chat[];
  meta: SearchPaginationMeta;
}

export interface SearchMessagesResponse {
  data: Message[];
  meta: SearchPaginationMeta;
}

export interface SearchUsersResponse {
  data: User[];
  meta: SearchPaginationMeta;
}

export interface ListTasksResponse {
  data: Task[];
  meta: PaginationMeta;
}

export interface ListThreadsResponse {
  data: Thread[];
  meta: PaginationMeta;
}

export interface ListUsersResponse {
  data: User[];
  meta: PaginationMeta;
}

export interface GetWebhookEventsResponse {
  data: WebhookEvent[];
  meta: PaginationMeta;
}
