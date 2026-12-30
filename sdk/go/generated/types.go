package pachca

import (
	"encoding/json"
	"fmt"
	"io"
	"sort"
	"strings"
	"time"
)

// AppAudienceRole may hold a value this SDK does not list yet: a response keeps it as is.
type AppAudienceRole string

const (
	AppAudienceRoleOwner      AppAudienceRole = "owner" // Владелец пространства
	AppAudienceRoleAdmin      AppAudienceRole = "admin" // Администратор
	AppAudienceRoleUser       AppAudienceRole = "user" // Сотрудник
	AppAudienceRoleMultiGuest AppAudienceRole = "multi_guest" // Мульти-гость
	AppAudienceRoleGuest      AppAudienceRole = "guest" // Гость
)

// AppBotAction may hold a value this SDK does not list yet: a response keeps it as is.
type AppBotAction string

const (
	AppBotActionConnected AppBotAction = "connected" // Бота подключили или заменили права подключения
	AppBotActionRevoked   AppBotAction = "revoked" // Подключение отозвали
)

// AppCallSide may hold a value this SDK does not list yet: a response keeps it as is.
type AppCallSide string

const (
	AppCallSideUser AppCallSide = "user" // От имени сотрудника
	AppCallSideBot  AppCallSide = "bot" // От бота приложения
)

// AppDependencyDirection may hold a value this SDK does not list yet: a response keeps it as is.
type AppDependencyDirection string

const (
	AppDependencyDirectionIncoming AppDependencyDirection = "incoming" // Другое приложение вызывает это
	AppDependencyDirectionOutgoing AppDependencyDirection = "outgoing" // Это приложение вызывает другое
)

// AppEntryChange may hold a value this SDK does not list yet: a response keeps it as is.
type AppEntryChange string

const (
	AppEntryChangeAdded   AppEntryChange = "added" // Новая точка входа
	AppEntryChangeRemoved AppEntryChange = "removed" // Точки входа больше нет
	AppEntryChangeChanged AppEntryChange = "changed" // Права точки входа изменились
)

// AppEntryKind may hold a value this SDK does not list yet: a response keeps it as is.
type AppEntryKind string

const (
	AppEntryKindQuery       AppEntryKind = "query" // Запрос: читает базу
	AppEntryKindMutation    AppEntryKind = "mutation" // Мутация: меняет базу
	AppEntryKindAction      AppEntryKind = "action" // Действие: сеть, Пачка, файлы и вызов других функций
	AppEntryKindJob         AppEntryKind = "job" // Задание: внешний вызов, который выполняется не больше одного раза
	AppEntryKindWebhook     AppEntryKind = "webhook" // Вебхук: принимает запросы внешнего сервиса
	AppEntryKindPachcaEvent AppEntryKind = "pachcaEvent" // Обработчик события Пачки
	AppEntryKindWidget      AppEntryKind = "widget" // Виджет: блоки в сообщении чата для того, кто смотрит
)

// AppFunctionKind may hold a value this SDK does not list yet: a response keeps it as is.
type AppFunctionKind string

const (
	AppFunctionKindQuery    AppFunctionKind = "query" // Читает данные приложения, вызывается методом чтения
	AppFunctionKindMutation AppFunctionKind = "mutation" // Меняет данные приложения
	AppFunctionKindAction   AppFunctionKind = "action" // Действует: меняет данные, обращается к API Пачки или во внешнюю сеть
	AppFunctionKindJob      AppFunctionKind = "job" // Ставит задание в очередь и возвращает его номер, а выполняется задание после ответа
)

// AppLimitSource may hold a value this SDK does not list yet: a response keeps it as is.
type AppLimitSource string

const (
	AppLimitSourceDefault AppLimitSource = "default" // Общее значение платформы приложений
	AppLimitSourceCompany AppLimitSource = "company" // Задано этому пространству
)

// AppLogKind may hold a value this SDK does not list yet: a response keeps it as is.
type AppLogKind string

const (
	AppLogKindFunction AppLogKind = "function" // Ошибка задания, обработчика вебхука или события либо ответ с ошибкой на запрос к адресу приложения. Ошибки функций, вызванных с экрана, не записываются
	AppLogKindFetch    AppLogKind = "fetch" // Запрос функции во внешнюю сеть
	AppLogKindPachca   AppLogKind = "pachca" // Запрос к API Пачки
	AppLogKindWebhook  AppLogKind = "webhook" // Вызов вебхука приложения
	AppLogKindCsp      AppLogKind = "csp" // Фронт приложения нарушил ограничения браузера
	AppLogKindEvent    AppLogKind = "event" // Событие Пачки для приложения: принято или не принято, причина в `reason`
	AppLogKindPlatform AppLogKind = "platform" // Загрузка версии или отказ в ней (с кодом отказа в `reason`), предупреждение платформы о версии
	AppLogKindApi      AppLogKind = "api" // Вызов функции через внешний API
	AppLogKindAccess   AppLogKind = "access" // Сброс доступа после смены аудитории или роли: сколько сотрудников и закрытых соединений
	AppLogKindWidget   AppLogKind = "widget" // Виджет не собрался или на его кнопку пришёл отказ, причина в `reason`
	AppLogKindSchedule AppLogKind = "schedule" // Расписание остановили, возобновили или отменили в настройках приложения или через API
)

// AppPermissionKind may hold a value this SDK does not list yet: a response keeps it as is.
type AppPermissionKind string

const (
	AppPermissionKindBot   AppPermissionKind = "bot" // Право бота приложения
	AppPermissionKindUser  AppPermissionKind = "user" // Право от имени пользователя
	AppPermissionKindEvent AppPermissionKind = "event" // Событие Пачки, на которое подписан бот
	AppPermissionKindNet   AppPermissionKind = "net" // Сеть и устройства: хост запросов, хост фронта, вебхук, ключ внешнего сервиса, коннектор, прокси, камера, микрофон или геолокация
	AppPermissionKindWarn  AppPermissionKind = "warn" // Предупреждение, например об опасной комбинации прав
)

// AppScheduleCallState may hold a value this SDK does not list yet: a response keeps it as is.
type AppScheduleCallState string

const (
	AppScheduleCallStatePending   AppScheduleCallState = "pending" // Ещё не передан
	AppScheduleCallStateDelivered AppScheduleCallState = "delivered" // Принят, задание выполняется
	AppScheduleCallStateReturned  AppScheduleCallState = "returned" // Задание закончено, результат получен
	AppScheduleCallStateCanceled  AppScheduleCallState = "canceled" // Отменён
)

// AppScheduleRunPhase may hold a value this SDK does not list yet: a response keeps it as is.
type AppScheduleRunPhase string

const (
	AppScheduleRunPhaseRunning AppScheduleRunPhase = "running" // Обработчик работает
	AppScheduleRunPhaseReady   AppScheduleRunPhase = "ready" // Ждёт свободного места в очереди заданий
	AppScheduleRunPhaseWaiting AppScheduleRunPhase = "waiting" // Ждёт своего срока, срока отложенного шага или результата вызванного задания
)

// AppScheduleRunState may hold a value this SDK does not list yet: a response keeps it as is.
type AppScheduleRunState string

const (
	AppScheduleRunStatePending  AppScheduleRunState = "pending" // Ещё не начался
	AppScheduleRunStateRunning  AppScheduleRunState = "running" // Начался и не закончен, в том числе пока ждёт отложенного шага или другого задания
	AppScheduleRunStateSuccess  AppScheduleRunState = "success" // Закончен
	AppScheduleRunStateFailed   AppScheduleRunState = "failed" // Закончен с ошибкой
	AppScheduleRunStateCanceled AppScheduleRunState = "canceled" // Отменён
	AppScheduleRunStateSkipped  AppScheduleRunState = "skipped" // Не состоялся: причина в `error`
)

// AppScheduleState may hold a value this SDK does not list yet: a response keeps it as is.
type AppScheduleState string

const (
	AppScheduleStateActive          AppScheduleState = "active" // Работает: ждёт следующего срока или его запуск идёт
	AppScheduleStatePaused          AppScheduleState = "paused" // Приостановлено человеком или потому, что задания больше нет в версии
	AppScheduleStateConsentRequired AppScheduleState = "consent_required" // Ждёт согласия сотрудника на права задания, после него продолжится само
	AppScheduleStateDone            AppScheduleState = "done" // Разовое расписание отработало, или его срок прошёл на паузе
	AppScheduleStateCanceled        AppScheduleState = "canceled" // Отменено, возобновить нельзя
)

// AppScheduleStepState may hold a value this SDK does not list yet: a response keeps it as is.
type AppScheduleStepState string

const (
	AppScheduleStepStateReady    AppScheduleStepState = "ready" // Ждёт места в очереди
	AppScheduleStepStateWaiting  AppScheduleStepState = "waiting" // Ждёт своего срока или результата вызванного задания
	AppScheduleStepStateRunning  AppScheduleStepState = "running" // Выполняется
	AppScheduleStepStateSuccess  AppScheduleStepState = "success" // Выполнен
	AppScheduleStepStateFailed   AppScheduleStepState = "failed" // Закончен с ошибкой
	AppScheduleStepStateCanceled AppScheduleStepState = "canceled" // Отменён
)

// AppScheduleStepType may hold a value this SDK does not list yet: a response keeps it as is.
type AppScheduleStepType string

const (
	AppScheduleStepTypeAction   AppScheduleStepType = "action" // Обращается к сети, Пачке и другим функциям
	AppScheduleStepTypeMutation AppScheduleStepType = "mutation" // Меняет базу одной транзакцией
)

// AuditAppCallOutcome may hold a value this SDK does not list yet: a response keeps it as is.
type AuditAppCallOutcome string

const (
	AuditAppCallOutcomeOk      AuditAppCallOutcome = "ok" // Функция или метод выполнились
	AuditAppCallOutcomeRefused AuditAppCallOutcome = "refused" // Вызов не разрешён, функция не запускалась
	AuditAppCallOutcomeFailed  AuditAppCallOutcome = "failed" // Ответ с ошибкой
	AuditAppCallOutcomeUnknown AuditAppCallOutcome = "unknown" // Ответа нет, действие могло выполниться
)

// AuditEventKey may hold a value this SDK does not list yet: a response keeps it as is.
type AuditEventKey string

const (
	AuditEventKeyUserLogin                        AuditEventKey = "user_login" // Пользователь успешно вошел в систему
	AuditEventKeyUserLogout                       AuditEventKey = "user_logout" // Пользователь вышел из системы
	AuditEventKeyUser2faFail                      AuditEventKey = "user_2fa_fail" // Неудачная попытка двухфакторной аутентификации
	AuditEventKeyUser2faSuccess                   AuditEventKey = "user_2fa_success" // Успешная двухфакторная аутентификация
	AuditEventKeyUser2faDisabled                  AuditEventKey = "user_2fa_disabled" // Двухфакторная аутентификация отключена у сотрудника
	AuditEventKeyLoginGrantCreated                AuditEventKey = "login_grant_created" // Создан QR-код для входа в мобильное приложение
	AuditEventKeyLoginGrantApproved               AuditEventKey = "login_grant_approved" // Сотрудник подтвердил вход по QR-коду
	AuditEventKeyLoginGrantDenied                 AuditEventKey = "login_grant_denied" // Вход по QR-коду отклонён
	AuditEventKeyUserCreated                      AuditEventKey = "user_created" // Создана новая учетная запись пользователя
	AuditEventKeyUserDeleted                      AuditEventKey = "user_deleted" // Учетная запись пользователя удалена
	AuditEventKeyUserRoleChanged                  AuditEventKey = "user_role_changed" // Роль пользователя была изменена
	AuditEventKeyUserUpdated                      AuditEventKey = "user_updated" // Данные пользователя обновлены
	AuditEventKeyTagCreated                       AuditEventKey = "tag_created" // Создан новый тег
	AuditEventKeyTagDeleted                       AuditEventKey = "tag_deleted" // Тег удален
	AuditEventKeyUserAddedToTag                   AuditEventKey = "user_added_to_tag" // Пользователь добавлен в тег
	AuditEventKeyUserRemovedFromTag               AuditEventKey = "user_removed_from_tag" // Пользователь удален из тега
	AuditEventKeyChatCreated                      AuditEventKey = "chat_created" // Создан новый чат
	AuditEventKeyChatRenamed                      AuditEventKey = "chat_renamed" // Чат переименован
	AuditEventKeyChatPermissionChanged            AuditEventKey = "chat_permission_changed" // Изменены права доступа к чату
	AuditEventKeyUserChatJoin                     AuditEventKey = "user_chat_join" // Пользователь присоединился к чату
	AuditEventKeyUserChatLeave                    AuditEventKey = "user_chat_leave" // Участник вышел из чата сам, его исключили или перевели в гости. Уход вместе с тегом записывает событие `user_removed_from_tag` или `tag_removed_from_chat`.
	AuditEventKeyTagAddedToChat                   AuditEventKey = "tag_added_to_chat" // Тег добавлен в чат
	AuditEventKeyTagRemovedFromChat               AuditEventKey = "tag_removed_from_chat" // Тег удален из чата
	AuditEventKeyMessageUpdated                   AuditEventKey = "message_updated" // Сообщение отредактировано
	AuditEventKeyMessageDeleted                   AuditEventKey = "message_deleted" // Сообщение удалено
	AuditEventKeyMessageCreated                   AuditEventKey = "message_created" // Сообщение создано
	AuditEventKeyReactionCreated                  AuditEventKey = "reaction_created" // Реакция добавлена
	AuditEventKeyReactionDeleted                  AuditEventKey = "reaction_deleted" // Реакция удалена
	AuditEventKeyThreadCreated                    AuditEventKey = "thread_created" // Тред создан
	AuditEventKeyAccessTokenCreated               AuditEventKey = "access_token_created" // Создан новый токен доступа
	AuditEventKeyAccessTokenUpdated               AuditEventKey = "access_token_updated" // Токен доступа обновлен
	AuditEventKeyAccessTokenDestroy               AuditEventKey = "access_token_destroy" // Токен доступа удален
	AuditEventKeyKmsEncrypt                       AuditEventKey = "kms_encrypt" // Данные зашифрованы
	AuditEventKeyKmsDecrypt                       AuditEventKey = "kms_decrypt" // Данные расшифрованы
	AuditEventKeyKmsKeyMigrationStarted           AuditEventKey = "kms_key_migration_started" // Начат перенос ключей данных под новый ключ шифрования
	AuditEventKeyKmsKeyMigrationCompleted         AuditEventKey = "kms_key_migration_completed" // Завершён перенос ключей данных под новый ключ шифрования
	AuditEventKeyAuditEventsAccessed              AuditEventKey = "audit_events_accessed" // Доступ к журналам аудита получен
	AuditEventKeyCompanyChatsAccessed             AuditEventKey = "company_chats_accessed" // Получен список всех чатов пространства
	AuditEventKeyCompanyBotsAccessed              AuditEventKey = "company_bots_accessed" // Получен список всех ботов пространства
	AuditEventKeyCompanyMessagesAccessed          AuditEventKey = "company_messages_accessed" // Получена история сообщения
	AuditEventKeyDlpViolationDetected             AuditEventKey = "dlp_violation_detected" // Срабатывание правила DLP-системы
	AuditEventKeySearchUsersApi                   AuditEventKey = "search_users_api" // Поиск сотрудников через API
	AuditEventKeySearchChatsApi                   AuditEventKey = "search_chats_api" // Поиск чатов через API
	AuditEventKeySearchMessagesApi                AuditEventKey = "search_messages_api" // Поиск сообщений через API
	AuditEventKeyBotScopesUpdated                 AuditEventKey = "bot_scopes_updated" // Изменены скоупы токена бота
	AuditEventKeyBotWebhookSettingsUpdated        AuditEventKey = "bot_webhook_settings_updated" // Изменены настройки исходящего вебхука бота
	AuditEventKeyBotTokenRecreated                AuditEventKey = "bot_token_recreated" // Токен бота перевыпущен (ротация)
	AuditEventKeyBotDeleted                       AuditEventKey = "bot_deleted" // Бот удалён
	AuditEventKeyBotOAuthClientUpdated            AuditEventKey = "bot_oauth_client_updated" // Изменены параметры OAuth-клиента бота
	AuditEventKeyBotOAuthClientDisabled           AuditEventKey = "bot_oauth_client_disabled" // У бота выключена авторизация от имени сотрудника
	AuditEventKeyBotOAuthClientSecretRotated      AuditEventKey = "bot_oauth_client_secret_rotated" // Обновлён секрет OAuth-клиента бота
	AuditEventKeyBotOAuthClientSecretIssued       AuditEventKey = "bot_oauth_client_secret_issued" // Выпущен секрет OAuth-клиента бота
	AuditEventKeyBotTokenCreated                  AuditEventKey = "bot_token_created" // Выпущен токен бота
	AuditEventKeyBotTokenUpdated                  AuditEventKey = "bot_token_updated" // Изменены имя или скоупы токена бота
	AuditEventKeyBotTokenReissued                 AuditEventKey = "bot_token_reissued" // Отдельный токен бота перевыпущен
	AuditEventKeyBotTokenDeleted                  AuditEventKey = "bot_token_deleted" // Токен бота удалён
	AuditEventKeyOAuthAuthorizationGranted        AuditEventKey = "oauth_authorization_granted" // Пользователь выдал OAuth-клиенту доступ к своим данным
	AuditEventKeyOAuthAuthorizationRevoked        AuditEventKey = "oauth_authorization_revoked" // Доступ OAuth-клиента к данным пользователя отозван
	AuditEventKeyOAuthTokenRevoked                AuditEventKey = "oauth_token_revoked" // OAuth-клиент отозвал выданный ему токен
	AuditEventKeyOAuthDeviceAuthorizationApproved AuditEventKey = "oauth_device_authorization_approved" // Сотрудник подтвердил вход приложения с устройства
	AuditEventKeyOAuthDeviceAuthorizationDenied   AuditEventKey = "oauth_device_authorization_denied" // Сотрудник отклонил вход приложения с устройства
	AuditEventKeyVideoCallStarted                 AuditEventKey = "video_call_started" // Видеозвонок начат
	AuditEventKeyVideoCallFinished                AuditEventKey = "video_call_finished" // Видеозвонок завершён
	AuditEventKeyVideoCallRecordingReady          AuditEventKey = "video_call_recording_ready" // Запись видеозвонка готова
	AuditEventKeyExchangeDisabled                 AuditEventKey = "exchange_disabled" // Отключена интеграция с Exchange
	AuditEventKeyEmbeddedAppDevicesGranted        AuditEventKey = "embedded_app_devices_granted" // Сотрудник разрешил приложению камеру, микрофон или геопозицию и запомнил выбор
	AuditEventKeyEmbeddedAppDeviceDisabled        AuditEventKey = "embedded_app_device_disabled" // Сотрудник отключил запомненный доступ приложения к устройству
	AuditEventKeyEmbeddedAppCall                  AuditEventKey = "embedded_app_call" // Приложение вызвало функцию другого приложения или метод API от подключённого бота
)

// AuditLoginGrantDenyReason may hold a value this SDK does not list yet: a response keeps it as is.
type AuditLoginGrantDenyReason string

const (
	AuditLoginGrantDenyReasonDenied             AuditLoginGrantDenyReason = "denied" // Сотрудник отклонил вход
	AuditLoginGrantDenyReasonVerificationFailed AuditLoginGrantDenyReason = "verification_failed" // Сотрудник ввёл не те цифры, что показало устройство
)

// AuditLoginGrantDevicePlatform may hold a value this SDK does not list yet: a response keeps it as is.
type AuditLoginGrantDevicePlatform string

const (
	AuditLoginGrantDevicePlatformIOS        AuditLoginGrantDevicePlatform = "iOS" // Приложение для iOS
	AuditLoginGrantDevicePlatformAndroid    AuditLoginGrantDevicePlatform = "Android" // Приложение для Android
	AuditLoginGrantDevicePlatformRustore    AuditLoginGrantDevicePlatform = "Rustore" // Приложение для Android из RuStore
	AuditLoginGrantDevicePlatformAppgallery AuditLoginGrantDevicePlatform = "Appgallery" // Приложение для Android из AppGallery
)

// BotCanEdit may hold a value this SDK does not list yet: a response keeps it as is.
type BotCanEdit string

const (
	BotCanEditAdmin      BotCanEdit = "admin" // Администраторы компании
	BotCanEditChatOwners BotCanEdit = "chat_owners" // Владельцы и администраторы неархивных бесед и каналов, в которые добавлен бот
)

// BotEventName may hold a value this SDK does not list yet: a response keeps it as is.
type BotEventName string

const (
	BotEventNameMessageNew              BotEventName = "message_new" // Новое сообщение
	BotEventNameMessageUpdate           BotEventName = "message_update" // Сообщение отредактировано
	BotEventNameMessageDelete           BotEventName = "message_delete" // Сообщение удалено
	BotEventNameReactionNew             BotEventName = "reaction_new" // Добавлена реакция
	BotEventNameReactionDelete          BotEventName = "reaction_delete" // Реакция удалена
	BotEventNameButtonClick             BotEventName = "button_click" // Нажата кнопка
	BotEventNameMessageLinkShared       BotEventName = "message_link_shared" // В сообщении отправлена ссылка (для unfurl)
	BotEventNameChatMemberAdd           BotEventName = "chat_member_add" // Участник добавлен в чат
	BotEventNameChatMemberRemove        BotEventName = "chat_member_remove" // Участник удалён из чата или вышел сам
	BotEventNameCompanyMemberInvite     BotEventName = "company_member_invite" // Сотрудник приглашён в компанию
	BotEventNameCompanyMemberConfirm    BotEventName = "company_member_confirm" // Сотрудник подтвердил приглашение
	BotEventNameCompanyMemberSuspend    BotEventName = "company_member_suspend" // Сотрудник деактивирован
	BotEventNameCompanyMemberActivate   BotEventName = "company_member_activate" // Сотрудник активирован
	BotEventNameCompanyMemberDelete     BotEventName = "company_member_delete" // Сотрудник удалён из компании
	BotEventNameCompanyMemberUpdate     BotEventName = "company_member_update" // Данные сотрудника изменены
	BotEventNameVideoCallStarted        BotEventName = "video_call_started" // Видеозвонок начался
	BotEventNameVideoCallFinished       BotEventName = "video_call_finished" // Видеозвонок завершился
	BotEventNameVideoCallRecordingReady BotEventName = "video_call_recording_ready" // Запись видеозвонка готова
)

// BotTemplateEngine may hold a value this SDK does not list yet: a response keeps it as is.
type BotTemplateEngine string

const (
	BotTemplateEngineLiquid   BotTemplateEngine = "liquid" // Liquid — условия, циклы и фильтры
	BotTemplateEngineMustache BotTemplateEngine = "mustache" // Mustache — простая подстановка без логики
)

// BotTriggerOn may hold a value this SDK does not list yet: a response keeps it as is.
type BotTriggerOn string

const (
	BotTriggerOnCommands    BotTriggerOn = "commands" // Только на команды (триггер-слова) из commands
	BotTriggerOnAllMessages BotTriggerOn = "all_messages" // На все сообщения в чатах, где есть бот
	BotTriggerOnUnfurl      BotTriggerOn = "unfurl" // На развёртывание ссылок (link previews)
)

// BotWebhookKind may hold a value this SDK does not list yet: a response keeps it as is.
type BotWebhookKind string

const (
	BotWebhookKindSimple  BotWebhookKind = "simple" // Свой формат: сообщение собирается из тела запроса по шаблону бота
	BotWebhookKindGitlab  BotWebhookKind = "gitlab" // GitLab: Пачка сама разбирает запрос и собирает сообщение
	BotWebhookKindGrafana BotWebhookKind = "grafana" // Grafana: Пачка сама разбирает запрос и собирает сообщение
)

// BotWhoCanAdd may hold a value this SDK does not list yet: a response keeps it as is.
type BotWhoCanAdd string

const (
	BotWhoCanAddCreator          BotWhoCanAdd = "creator" // Только создатель бота
	BotWhoCanAddCreatorAdmin     BotWhoCanAdd = "creator_admin" // Создатель и администраторы компании
	BotWhoCanAddCreatorAdminUser BotWhoCanAdd = "creator_admin_user" // Создатель, администраторы и участники компании
	BotWhoCanAddAnyone           BotWhoCanAdd = "anyone" // Публичный бот: добавить его может любой сотрудник, кроме гостей и мульти-гостей
)

type ChatActivity string

const (
	ChatActivityActive   ChatActivity = "active" // Только активные чаты
	ChatActivityArchived ChatActivity = "archived" // Только архивные чаты
)

type ChatAvailability string

const (
	ChatAvailabilityIsMember ChatAvailability = "is_member" // Чаты, где пользователь является участником
	ChatAvailabilityPublic   ChatAvailability = "public" // Все открытые чаты компании, вне зависимости от участия в них пользователя
)

type ChatMemberRole string

const (
	ChatMemberRoleAdmin  ChatMemberRole = "admin" // Админ
	ChatMemberRoleEditor ChatMemberRole = "editor" // Редактор (доступно только для каналов)
	ChatMemberRoleMember ChatMemberRole = "member" // Участник или подписчик
)

type ChatMemberRoleFilter string

const (
	ChatMemberRoleFilterAll    ChatMemberRoleFilter = "all" // Любая роль
	ChatMemberRoleFilterOwner  ChatMemberRoleFilter = "owner" // Создатель
	ChatMemberRoleFilterAdmin  ChatMemberRoleFilter = "admin" // Админ
	ChatMemberRoleFilterEditor ChatMemberRoleFilter = "editor" // Редактор
	ChatMemberRoleFilterMember ChatMemberRoleFilter = "member" // Участник/подписчик
)

type ChatSortField string

const (
	ChatSortFieldID            ChatSortField = "id" // По идентификатору чата
	ChatSortFieldLastMessageAt ChatSortField = "last_message_at" // По дате и времени создания последнего сообщения
)

type ChatSubtype string

const (
	ChatSubtypeDiscussion ChatSubtype = "discussion" // Канал или беседа
	ChatSubtypeThread     ChatSubtype = "thread" // Тред
)

// CompanyManagementAccess may hold a value this SDK does not list yet: a response keeps it as is.
type CompanyManagementAccess string

const (
	CompanyManagementAccessAll    CompanyManagementAccess = "all" // Все сотрудники
	CompanyManagementAccessAdmins CompanyManagementAccess = "admins" // Только администраторы
)

// CustomPropertyDataType may hold a value this SDK does not list yet: a response keeps it as is.
type CustomPropertyDataType string

const (
	CustomPropertyDataTypeString CustomPropertyDataType = "string" // Строковое значение
	CustomPropertyDataTypeNumber CustomPropertyDataType = "number" // Числовое значение
	CustomPropertyDataTypeDate   CustomPropertyDataType = "date" // Дата
	CustomPropertyDataTypeLink   CustomPropertyDataType = "link" // Ссылка
)

// DraftRepetitionInterval may hold a value this SDK does not list yet: a response keeps it as is.
type DraftRepetitionInterval string

const (
	DraftRepetitionIntervalOnce         DraftRepetitionInterval = "once" // Один раз
	DraftRepetitionIntervalDaily        DraftRepetitionInterval = "daily" // Каждый день
	DraftRepetitionIntervalWeekly       DraftRepetitionInterval = "weekly" // Каждую неделю
	DraftRepetitionIntervalMonthly      DraftRepetitionInterval = "monthly" // Каждый месяц
	DraftRepetitionIntervalEvery2Months DraftRepetitionInterval = "every_2_months" // Раз в два месяца
	DraftRepetitionIntervalEvery3Months DraftRepetitionInterval = "every_3_months" // Раз в три месяца
	DraftRepetitionIntervalEvery4Months DraftRepetitionInterval = "every_4_months" // Раз в четыре месяца
	DraftRepetitionIntervalEvery6Months DraftRepetitionInterval = "every_6_months" // Раз в полгода
	DraftRepetitionIntervalYearly       DraftRepetitionInterval = "yearly" // Раз в год
)

type DraftType string

const (
	DraftTypeRegular   DraftType = "regular" // Обычные черновики
	DraftTypeScheduled DraftType = "scheduled" // Отложенные сообщения
	DraftTypeAll       DraftType = "all" // И черновики, и отложенные сообщения
)

type FileTarget string

const (
	FileTargetPdfPreview   FileTarget = "pdf_preview" // Документ, переведённый в PDF
	FileTargetPdfFirstPage FileTarget = "pdf_first_page" // Первая страница документа картинкой
	FileTargetThumb        FileTarget = "thumb" // Уменьшенная копия изображения
	FileTargetImage        FileTarget = "image" // Изображение как есть
)

// FileType may hold a value this SDK does not list yet: a response keeps it as is.
type FileType string

const (
	FileTypeFile  FileType = "file" // Обычный файл
	FileTypeImage FileType = "image" // Изображение
	FileTypeAudio FileType = "audio" // Аудиофайл
	FileTypeVoice FileType = "voice" // Голосовое сообщение
	FileTypeVideo FileType = "video" // Видеофайл
)

// InviteStatus may hold a value this SDK does not list yet: a response keeps it as is.
type InviteStatus string

const (
	InviteStatusConfirmed InviteStatus = "confirmed" // Принято
	InviteStatusSent      InviteStatus = "sent" // Отправлено
)

// MemberEventType may hold a value this SDK does not list yet: a response keeps it as is.
type MemberEventType string

const (
	MemberEventTypeAdd    MemberEventType = "add" // Добавление
	MemberEventTypeRemove MemberEventType = "remove" // Удаление
)

// MessageEntityType may hold a value this SDK does not list yet: a response keeps it as is.
type MessageEntityType string

const (
	MessageEntityTypeDiscussion MessageEntityType = "discussion" // Беседа или канал
	MessageEntityTypeThread     MessageEntityType = "thread" // Тред
	MessageEntityTypeUser       MessageEntityType = "user" // Пользователь
)

// MessageHistoryAction may hold a value this SDK does not list yet: a response keeps it as is.
type MessageHistoryAction string

const (
	MessageHistoryActionEdited  MessageHistoryAction = "edited" // Сообщение отредактировали
	MessageHistoryActionDeleted MessageHistoryAction = "deleted" // Сообщение удалили
	MessageHistoryActionCurrent MessageHistoryAction = "current" // Текущее состояние сообщения
	MessageHistoryActionUnknown MessageHistoryAction = "unknown" // Старая запись, по которой не определить, правка это или удаление
)

// MessageHistorySource may hold a value this SDK does not list yet: a response keeps it as is.
type MessageHistorySource string

const (
	MessageHistorySourceEmployee MessageHistorySource = "employee" // Сотрудник
	MessageHistorySourceBot      MessageHistorySource = "bot" // Бот
	MessageHistorySourceDlp      MessageHistorySource = "dlp" // Правило DLP заменило текст
	MessageHistorySourceSystem   MessageHistorySource = "system" // Сама Пачка, например когда прикрепляет к сообщению картинку по ссылке
)

type MessageSearchSort string

const (
	MessageSearchSortCreatedAt MessageSearchSort = "created_at" // По дате создания (хронология)
	MessageSearchSortRelevance MessageSearchSort = "relevance" // По релевантности
)

type MessageSortField string

const (
	MessageSortFieldID MessageSortField = "id" // По идентификатору сообщения
)

// MessageSource may hold a value this SDK does not list yet: a response keeps it as is.
type MessageSource string

const (
	MessageSourceApplication   MessageSource = "application" // Через программу, которой сотрудник выдал доступ: Pachca CLI, клиент MCP или бота с авторизацией от имени сотрудника
	MessageSourcePersonalToken MessageSource = "personal_token" // Персональным токеном сотрудника
)

// MessageTextUnavailableReason may hold a value this SDK does not list yet: a response keeps it as is.
type MessageTextUnavailableReason string

const (
	MessageTextUnavailableReasonPersonalChatRule MessageTextUnavailableReason = "personal_chat_rule" // Сообщение из личной переписки, а выгрузка личных переписок в пространстве выключена
	MessageTextUnavailableReasonNoKeySnapshot    MessageTextUnavailableReason = "no_key_snapshot" // Старое зашифрованное состояние, для которого не сохранился ключ
	MessageTextUnavailableReasonDecryptFailed    MessageTextUnavailableReason = "decrypt_failed" // Текст не удалось расшифровать
)

// OAuthErrorCode may hold a value this SDK does not list yet: a response keeps it as is.
type OAuthErrorCode string

const (
	OAuthErrorCodeInvalidToken         OAuthErrorCode = "invalid_token" // Токен не передан, не найден, истёк или отозван
	OAuthErrorCodeInsufficientScope    OAuthErrorCode = "insufficient_scope" // У токена нет скоупа, который нужен методу
	OAuthErrorCodeRoleForbidden        OAuthErrorCode = "role_forbidden" // Скоуп у токена есть, но роль его владельца не позволяет действие
	OAuthErrorCodeInvalidRequest       OAuthErrorCode = "invalid_request" // В запросе нет обязательного параметра или он передан неверно
	OAuthErrorCodeInvalidClient        OAuthErrorCode = "invalid_client" // Неверный `client_id` или `client_secret`
	OAuthErrorCodeInvalidGrant         OAuthErrorCode = "invalid_grant" // Код истёк, уже использован, выдан для другого `redirect_uri` или не подходит `code_verifier`
	OAuthErrorCodeUnsupportedGrantType OAuthErrorCode = "unsupported_grant_type" // Значение `grant_type` не поддерживается
	OAuthErrorCodeUnauthorizedClient   OAuthErrorCode = "unauthorized_client" // Токен выдан другому боту или клиент не подтвердил себя
)

// OAuthScope may hold a value this SDK does not list yet: a response keeps it as is.
type OAuthScope string

const (
	OAuthScopeChatsRead              OAuthScope = "chats:read" // Просмотр чатов и списка чатов
	OAuthScopeChatsCreate            OAuthScope = "chats:create" // Создание новых чатов
	OAuthScopeChatsUpdate            OAuthScope = "chats:update" // Изменение настроек чата
	OAuthScopeChatsMarkUnread        OAuthScope = "chats:mark_unread" // Отметка собственных чатов непрочитанными
	OAuthScopeChatsMarkRead          OAuthScope = "chats:mark_read" // Отметка собственных чатов прочитанными
	OAuthScopeChatsArchive           OAuthScope = "chats:archive" // Архивация и разархивация чатов
	OAuthScopeChatsLeave             OAuthScope = "chats:leave" // Выход из чатов
	OAuthScopeVideoRoomLinksCreate   OAuthScope = "video_room_links:create" // Создание ссылок на видеозвонки с возможностью приглашать внешних гостей
	OAuthScopeChatMembersRead        OAuthScope = "chat_members:read" // Просмотр участников чата
	OAuthScopeChatMembersWrite       OAuthScope = "chat_members:write" // Добавление, изменение и удаление участников чата
	OAuthScopeChatExportsRead        OAuthScope = "chat_exports:read" // Скачивание экспортов чата
	OAuthScopeChatExportsWrite       OAuthScope = "chat_exports:write" // Создание экспортов чата
	OAuthScopeMessagesRead           OAuthScope = "messages:read" // Просмотр сообщений в чатах
	OAuthScopeMessagesCreate         OAuthScope = "messages:create" // Отправка сообщений
	OAuthScopeMessagesUpdate         OAuthScope = "messages:update" // Редактирование сообщений
	OAuthScopeMessagesDelete         OAuthScope = "messages:delete" // Удаление сообщений
	OAuthScopeReactionsRead          OAuthScope = "reactions:read" // Просмотр реакций на сообщения
	OAuthScopeReactionsWrite         OAuthScope = "reactions:write" // Добавление и удаление реакций
	OAuthScopePinsWrite              OAuthScope = "pins:write" // Закрепление и открепление сообщений
	OAuthScopeThreadsRead            OAuthScope = "threads:read" // Просмотр тредов (комментариев)
	OAuthScopeThreadsCreate          OAuthScope = "threads:create" // Создание тредов (комментариев)
	OAuthScopeLinkPreviewsWrite      OAuthScope = "link_previews:write" // Unfurl (разворачивание ссылок)
	OAuthScopeUsersRead              OAuthScope = "users:read" // Просмотр информации о сотрудниках и списка сотрудников
	OAuthScopeUsersCreate            OAuthScope = "users:create" // Создание новых сотрудников
	OAuthScopeUsersUpdate            OAuthScope = "users:update" // Редактирование данных сотрудника
	OAuthScopeUsersDelete            OAuthScope = "users:delete" // Удаление сотрудников
	OAuthScopeGroupTagsRead          OAuthScope = "group_tags:read" // Просмотр тегов
	OAuthScopeGroupTagsWrite         OAuthScope = "group_tags:write" // Создание, редактирование и удаление тегов
	OAuthScopeBotsRead               OAuthScope = "bots:read" // Просмотр ботов
	OAuthScopeBotsWrite              OAuthScope = "bots:write" // Управление ботами
	OAuthScopeBotSelfWebhookWrite    OAuthScope = "bot_self:webhook:write" // Самостоятельное управление адресом вебхука бота
	OAuthScopeBotSelfWrite           OAuthScope = "bot_self:write" // Самостоятельное управление настройками бота
	OAuthScopeProfileRead            OAuthScope = "profile:read" // Просмотр информации о своем профиле
	OAuthScopeProfileWrite           OAuthScope = "profile:write" // Изменение информации о своем профиле
	OAuthScopeProfileStatusRead      OAuthScope = "profile_status:read" // Просмотр статуса профиля
	OAuthScopeProfileStatusWrite     OAuthScope = "profile_status:write" // Изменение и удаление статуса профиля
	OAuthScopeProfileAvatarWrite     OAuthScope = "profile_avatar:write" // Изменение и удаление аватара профиля
	OAuthScopeUserStatusRead         OAuthScope = "user_status:read" // Просмотр статуса сотрудника
	OAuthScopeUserStatusWrite        OAuthScope = "user_status:write" // Изменение и удаление статуса сотрудника
	OAuthScopeUserAvatarWrite        OAuthScope = "user_avatar:write" // Изменение и удаление аватара сотрудника
	OAuthScopeCustomPropertiesRead   OAuthScope = "custom_properties:read" // Просмотр дополнительных полей
	OAuthScopeCompanyRead            OAuthScope = "company:read" // Просмотр информации о пространстве и его настроек
	OAuthScopeCompanyWrite           OAuthScope = "company:write" // Изменение названия пространства и основных настроек
	OAuthScopeInviteLinksWrite       OAuthScope = "invite_links:write" // Получение и перевыпуск ссылки-приглашения в пространство
	OAuthScopeAuditEventsRead        OAuthScope = "audit_events:read" // Просмотр журнала аудита
	OAuthScopeCompanyChatsRead       OAuthScope = "company_chats:read" // Просмотр списка всех чатов пространства
	OAuthScopeCompanyBotsRead        OAuthScope = "company_bots:read" // Просмотр списка всех ботов пространства
	OAuthScopeCompanyMessagesRead    OAuthScope = "company_messages:read" // Просмотр истории сообщений пространства
	OAuthScopeTasksRead              OAuthScope = "tasks:read" // Просмотр напоминаний
	OAuthScopeTasksCreate            OAuthScope = "tasks:create" // Создание напоминаний
	OAuthScopeTasksUpdate            OAuthScope = "tasks:update" // Изменение напоминания
	OAuthScopeTasksDelete            OAuthScope = "tasks:delete" // Удаление напоминания
	OAuthScopeFilesRead              OAuthScope = "files:read" // Скачивание файлов
	OAuthScopeUploadsWrite           OAuthScope = "uploads:write" // Получение данных для загрузки файлов
	OAuthScopeViewsWrite             OAuthScope = "views:write" // Открытие форм (представлений)
	OAuthScopeWebhooksEventsRead     OAuthScope = "webhooks:events:read" // Просмотр лога вебхуков
	OAuthScopeWebhooksEventsDelete   OAuthScope = "webhooks:events:delete" // Удаление записи в логе вебхука
	OAuthScopeSearchUsers            OAuthScope = "search:users" // Поиск по сотрудникам
	OAuthScopeSearchChats            OAuthScope = "search:chats" // Поиск по чатам
	OAuthScopeSearchMessages         OAuthScope = "search:messages" // Поиск по сообщениям
	OAuthScopeDraftsRead             OAuthScope = "drafts:read" // Просмотр черновиков и отложенных сообщений
	OAuthScopeDraftsWrite            OAuthScope = "drafts:write" // Создание, изменение и удаление черновиков и отложенных сообщений
	OAuthScopeImportantMessagesRead  OAuthScope = "important_messages:read" // Просмотр важных сообщений
	OAuthScopeImportantMessagesWrite OAuthScope = "important_messages:write" // Добавление сообщений в важные и удаление из важных
	OAuthScopeAppsRead               OAuthScope = "apps:read" // Просмотр доступных приложений, а у тех, что можно менять, их журнала, исходников и имён секретов
	OAuthScopeAppsWrite              OAuthScope = "apps:write" // Создание, загрузка версий, изменение и удаление приложений и их секретов
	OAuthScopeAppFunctionsRead       OAuthScope = "app_functions:read" // Список функций приложений и вызов функций чтения (query)
	OAuthScopeAppFunctionsUse        OAuthScope = "app_functions:use" // Вызов функций приложений, которые меняют данные или действуют (mutation, action и job)
)

type OAuthTokenTypeHint string

const (
	OAuthTokenTypeHintAccessToken  OAuthTokenTypeHint = "access_token" // Токен сотрудника
	OAuthTokenTypeHintRefreshToken OAuthTokenTypeHint = "refresh_token" // Токен обновления
)

// ReactionEventType may hold a value this SDK does not list yet: a response keeps it as is.
type ReactionEventType string

const (
	ReactionEventTypeNew    ReactionEventType = "new" // Создание
	ReactionEventTypeDelete ReactionEventType = "delete" // Удаление
)

// ReadStateStatus may hold a value this SDK does not list yet: a response keeps it as is.
type ReadStateStatus string

const (
	ReadStateStatusAvailable   ReadStateStatus = "available" // Данные есть, приходят и остальные поля
	ReadStateStatusUnavailable ReadStateStatus = "unavailable" // Счётчики временно недоступны, остальных полей нет
)

type SearchEntityType string

const (
	SearchEntityTypeUser SearchEntityType = "User" // Пользователь
	SearchEntityTypeTask SearchEntityType = "Task" // Напоминание
)

type SearchSortOrder string

const (
	SearchSortOrderByScore      SearchSortOrder = "by_score" // По релевантности
	SearchSortOrderAlphabetical SearchSortOrder = "alphabetical" // По алфавиту
	SearchSortOrderCreation     SearchSortOrder = "creation" // По дате создания
)

type SortOrder string

const (
	SortOrderAsc  SortOrder = "asc" // По возрастанию
	SortOrderDesc SortOrder = "desc" // По убыванию
)

// TaskKind may hold a value this SDK does not list yet: a response keeps it as is.
type TaskKind string

const (
	TaskKindCall     TaskKind = "call" // Позвонить контакту
	TaskKindMeeting  TaskKind = "meeting" // Встреча
	TaskKindReminder TaskKind = "reminder" // Простое напоминание
	TaskKindEvent    TaskKind = "event" // Событие
	TaskKindEmail    TaskKind = "email" // Написать письмо
)

// TaskStatus may hold a value this SDK does not list yet: a response keeps it as is.
type TaskStatus string

const (
	TaskStatusDone   TaskStatus = "done" // Выполнено
	TaskStatusUndone TaskStatus = "undone" // Активно
)

type UserCreateRole string

const (
	UserCreateRoleAdmin      UserCreateRole = "admin" // Администратор
	UserCreateRoleUser       UserCreateRole = "user" // Сотрудник
	UserCreateRoleMultiGuest UserCreateRole = "multi_guest" // Мульти-гость
	UserCreateRoleGuest      UserCreateRole = "guest" // Гость
)

// UserEventType may hold a value this SDK does not list yet: a response keeps it as is.
type UserEventType string

const (
	UserEventTypeInvite   UserEventType = "invite" // Приглашение
	UserEventTypeConfirm  UserEventType = "confirm" // Подтверждение
	UserEventTypeUpdate   UserEventType = "update" // Обновление
	UserEventTypeSuspend  UserEventType = "suspend" // Приостановка
	UserEventTypeActivate UserEventType = "activate" // Активация
	UserEventTypeDelete   UserEventType = "delete" // Удаление
)

// UserRole may hold a value this SDK does not list yet: a response keeps it as is.
type UserRole string

const (
	UserRoleAdmin      UserRole = "admin" // Администратор
	UserRoleUser       UserRole = "user" // Сотрудник
	UserRoleMultiGuest UserRole = "multi_guest" // Мульти-гость
	UserRoleGuest      UserRole = "guest" // Гость
)

type UserRoleInput string

const (
	UserRoleInputAdmin      UserRoleInput = "admin" // Администратор
	UserRoleInputUser       UserRoleInput = "user" // Сотрудник
	UserRoleInputMultiGuest UserRoleInput = "multi_guest" // Мульти-гость
	UserRoleInputGuest      UserRoleInput = "guest" // Гость
)

// ValidationErrorCode may hold a value this SDK does not list yet: a response keeps it as is.
type ValidationErrorCode string

const (
	ValidationErrorCodeBlank                            ValidationErrorCode = "blank" // Обязательное поле (не может быть пустым)
	ValidationErrorCodeTooLong                          ValidationErrorCode = "too_long" // Слишком длинное значение (пояснения вы получите в поле message)
	ValidationErrorCodeInvalid                          ValidationErrorCode = "invalid" // Поле не соответствует правилам (пояснения вы получите в поле message)
	ValidationErrorCodeInclusion                        ValidationErrorCode = "inclusion" // Поле имеет непредусмотренное значение
	ValidationErrorCodeExclusion                        ValidationErrorCode = "exclusion" // Поле имеет недопустимое значение
	ValidationErrorCodeTaken                            ValidationErrorCode = "taken" // Название для этого поля уже существует
	ValidationErrorCodeWrongEmoji                       ValidationErrorCode = "wrong_emoji" // Emoji статуса не может содержать значения отличные от Emoji символа
	ValidationErrorCodeNotFound                         ValidationErrorCode = "not_found" // Объект не найден
	ValidationErrorCodeAlreadyExists                    ValidationErrorCode = "already_exists" // Объект с такими данными уже есть. Конфликтующее поле приходит в key, если его удалось определить
	ValidationErrorCodePersonalChat                     ValidationErrorCode = "personal_chat" // Ошибка личного чата (пояснения вы получите в поле message)
	ValidationErrorCodeDisplayedError                   ValidationErrorCode = "displayed_error" // Отображаемая ошибка (пояснения вы получите в поле message)
	ValidationErrorCodeNotAuthorized                    ValidationErrorCode = "not_authorized" // Действие запрещено
	ValidationErrorCodeInvalidDateRange                 ValidationErrorCode = "invalid_date_range" // Выбран слишком большой диапазон дат
	ValidationErrorCodeInvalidWebhookURL                ValidationErrorCode = "invalid_webhook_url" // Некорректный URL вебхука
	ValidationErrorCodeRateLimit                        ValidationErrorCode = "rate_limit" // Достигнут лимит запросов
	ValidationErrorCodeLicensesLimit                    ValidationErrorCode = "licenses_limit" // Превышен лимит активных сотрудников. Больше не возвращается
	ValidationErrorCodeUserLimit                        ValidationErrorCode = "user_limit" // Превышен лимит количества реакций, которые может добавить пользователь (20 уникальных реакций)
	ValidationErrorCodeUniqueLimit                      ValidationErrorCode = "unique_limit" // Превышен лимит количества уникальных реакций, которые можно добавить на сообщение (30 уникальных реакций)
	ValidationErrorCodeGeneralLimit                     ValidationErrorCode = "general_limit" // Превышен лимит количества реакций, которые можно добавить на сообщение (1000 реакций) или лимит непрочитанных чатов и тредов для фильтра `unread` (50 000)
	ValidationErrorCodeUnhandled                        ValidationErrorCode = "unhandled" // Запрос не выполнен: сбой на сервере или значение, которое сервер не смог разобрать, а текст в message всегда общий
	ValidationErrorCodeTriggerNotFound                  ValidationErrorCode = "trigger_not_found" // Не удалось найти идентификатор события
	ValidationErrorCodeTriggerExpired                   ValidationErrorCode = "trigger_expired" // Время жизни идентификатора события истекло
	ValidationErrorCodeRequired                         ValidationErrorCode = "required" // Обязательный параметр не передан
	ValidationErrorCodeIn                               ValidationErrorCode = "in" // Недопустимое значение (не входит в список допустимых)
	ValidationErrorCodeNotApplicable                    ValidationErrorCode = "not_applicable" // Значение неприменимо в данном контексте (пояснения вы получите в поле message)
	ValidationErrorCodeSelfUpdate                       ValidationErrorCode = "self_update" // Нельзя изменить свои собственные данные
	ValidationErrorCodeOwnerProtected                   ValidationErrorCode = "owner_protected" // Нельзя изменить данные владельца
	ValidationErrorCodeAlreadyAssigned                  ValidationErrorCode = "already_assigned" // Значение уже назначено
	ValidationErrorCodeNextSendAtInvalid                ValidationErrorCode = "next_send_at_invalid" // Ближайшая отправка отложенного сообщения приходится на прошлое
	ValidationErrorCodeScheduleInvalid                  ValidationErrorCode = "schedule_invalid" // Расписание отложенного сообщения не складывается в повтор
	ValidationErrorCodeScheduleEndDateInvalid           ValidationErrorCode = "schedule_end_date_invalid" // Расписание заканчивается раньше ближайшей отправки
	ValidationErrorCodeScheduledMessagesLimit           ValidationErrorCode = "scheduled_messages_limit" // Превышен лимит отложенных сообщений на чат (50)
	ValidationErrorCodeDraftTypeChangeForbidden         ValidationErrorCode = "draft_type_change_forbidden" // Отложенное сообщение нельзя превратить обратно в черновик
	ValidationErrorCodeConfidentialDownloadDenied       ValidationErrorCode = "confidential_download_denied" // Скачивание файла запрещено: нужен запрос из безопасного контура или в файле найден вирус
	ValidationErrorCodeDecryptionFailed                 ValidationErrorCode = "decryption_failed" // Не удалось расшифровать файл
	ValidationErrorCodeBotAddDenied                     ValidationErrorCode = "bot_add_denied" // Правило бота «Кто может добавлять бота в чаты» не разрешает вам добавить его: `id` таких ботов приходят в `value`
	ValidationErrorCodeSingleChatBotOccupied            ValidationErrorCode = "single_chat_bot_occupied" // Бот с настройкой «Ограничить одним чатом» уже состоит в другой беседе или канале (архивные не в счёт): `id` таких ботов приходят в `value`
	ValidationErrorCodeSingleChatBotTagDenied           ValidationErrorCode = "single_chat_bot_tag_denied" // Бота с настройкой «Ограничить одним чатом» нельзя добавить в тег
	ValidationErrorCodeRestrictedBotTagDenied           ValidationErrorCode = "restricted_bot_tag_denied" // В тег можно добавить только бота, которого может добавить в чат любой сотрудник
	ValidationErrorCodeBotChangedConcurrently           ValidationErrorCode = "bot_changed_concurrently" // Настройки бота изменились во время запроса: повторите его
	ValidationErrorCodeTimeout                          ValidationErrorCode = "timeout" // Поиск не уложился по времени: сузьте запрос и повторите
	ValidationErrorCodeDailyInvitesLimit                ValidationErrorCode = "daily_invites_limit" // Бесплатное пространство исчерпало суточный лимит писем-приглашений: остаток и время сброса — в `payload`
	ValidationErrorCodeVoiceMessagesDisabled            ValidationErrorCode = "voice_messages_disabled" // В пространстве запрещены голосовые сообщения: файл с `file_type: voice` не отправить
	ValidationErrorCodeWebhookURLInvalid                ValidationErrorCode = "webhook_url_invalid" // Адрес вебхука должен быть URL с протоколом `http` или `https` и именем хоста
	ValidationErrorCodeWebhookURLUnresolved             ValidationErrorCode = "webhook_url_unresolved" // Не удалось определить IP-адрес домена из адреса вебхука
	ValidationErrorCodeWebhookURLForbidden              ValidationErrorCode = "webhook_url_forbidden" // Адрес вебхука ведёт во внутреннюю или зарезервированную сеть
	ValidationErrorCodeBlockedBySso                     ValidationErrorCode = "blocked_by_sso" // Поле заполняется из SSO или нужно для входа через SSO, через API его не изменить (пояснения вы получите в поле message)
	ValidationErrorCodeForbidden                        ValidationErrorCode = "forbidden" // Недостаточно прав для выполнения действия (пояснения вы получите в поле message)
	ValidationErrorCodePermissionDenied                 ValidationErrorCode = "permission_denied" // Доступ запрещён (недостаточно прав)
	ValidationErrorCodeAccessDenied                     ValidationErrorCode = "access_denied" // Доступ запрещён
	ValidationErrorCodeWrongParams                      ValidationErrorCode = "wrong_params" // Некорректные параметры запроса (пояснения вы получите в поле message)
	ValidationErrorCodePaymentRequired                  ValidationErrorCode = "payment_required" // Требуется оплата
	ValidationErrorCodeMinLength                        ValidationErrorCode = "min_length" // Значение слишком короткое (пояснения вы получите в поле message)
	ValidationErrorCodeMaxLength                        ValidationErrorCode = "max_length" // Значение слишком длинное (пояснения вы получите в поле message)
	ValidationErrorCodeUseOfSystemWords                 ValidationErrorCode = "use_of_system_words" // Использовано зарезервированное системное слово (here, all)
	ValidationErrorCodeExportFileNotFound               ValidationErrorCode = "export_file_not_found" // Файл экспорта не найден или ещё не готов
	ValidationErrorCodeCannotKickOwner                  ValidationErrorCode = "cannot_kick_owner" // Нельзя исключить владельца чата
	ValidationErrorCodePinFailed                        ValidationErrorCode = "pin_failed" // Не удалось закрепить сообщение
	ValidationErrorCodeMessageDeleted                   ValidationErrorCode = "message_deleted" // Сообщение удалено
	ValidationErrorCodeThreadMessage                    ValidationErrorCode = "thread_message" // Нельзя создать тред для сообщения, которое уже находится в треде
	ValidationErrorCodeViewNotFound                     ValidationErrorCode = "view_not_found" // Представление не найдено или принадлежит другому боту
	ValidationErrorCodeSubmitExpired                    ValidationErrorCode = "submit_expired" // Время на ответ об отправке формы истекло или ответ уже был принят
	ValidationErrorCodeServiceUnavailable               ValidationErrorCode = "service_unavailable" // Сервис временно недоступен: повторите запрос, после `502` на вызов функции приложения сначала проверьте результат
	ValidationErrorCodeVersionConflict                  ValidationErrorCode = "version_conflict" // Текущая версия приложения не та, от которой сделана загрузка
	ValidationErrorCodeConsentRequired                  ValidationErrorCode = "consent_required" // Права, хосты или события приложения изменились, а загрузка не подтверждает их
	ValidationErrorCodeSdkOutdated                      ValidationErrorCode = "sdk_outdated" // Приложение собрано на версии `@pachca/app-sdk`, которую платформа не принимает: причина и команда обновления — в `message`
	ValidationErrorCodeProtocolUnsupported              ValidationErrorCode = "protocol_unsupported" // Платформа приложений не выполняет версию протокола сборки: принимаемые версии — в `payload.accepted`, проблема — в `payload.problems`
	ValidationErrorCodeManifestInvalid                  ValidationErrorCode = "manifest_invalid" // Объявления функций, подключения, коннекторы, `browser.ts` или `device.ts` не подходят: по проблеме на строку в `payload.problems`
	ValidationErrorCodeArtifactInvalid                  ValidationErrorCode = "artifact_invalid" // Сборка приложения не подходит (функции, схема, статика, исходники): по проблеме на строку в `payload.problems`
	ValidationErrorCodeMigrationBlocked                 ValidationErrorCode = "migration_blocked" // Данные приложения не подходят под схему новой версии: по проблеме на строку в `payload.problems`
	ValidationErrorCodeReleaseFailed                    ValidationErrorCode = "release_failed" // Сбой платформы приложений при загрузке версии: после `503` повторите загрузку, после `500` повтор обычно не помогает
	ValidationErrorCodeQuotaExceeded                    ValidationErrorCode = "quota_exceeded" // Превышена квота пространства на приложения: проблема — в `payload.problems`, квота, предел и занятое — в `payload.quota`, `payload.limit`, `payload.used`
	ValidationErrorCodePlatformInvalidArgs              ValidationErrorCode = "platform_invalid_args" // Аргументы функции приложения не подходят под её схему или не JSON-объект
	ValidationErrorCodePlatformInvalidResult            ValidationErrorCode = "platform_invalid_result" // Функция приложения вернула результат не по своей схеме или больше 2 МиБ
	ValidationErrorCodePlatformUnknownFunction          ValidationErrorCode = "platform_unknown_function" // У приложения нет такой функции, или у него нет загруженной версии
	ValidationErrorCodePlatformCallerForbidden          ValidationErrorCode = "platform_caller_forbidden" // Функция приложения не открыта внешнему API (`callers`)
	ValidationErrorCodePlatformNotInAudience            ValidationErrorCode = "platform_not_in_audience" // Вызывающему не видно приложение, или он не входит ни в одну аудиторию функции
	ValidationErrorCodePlatformMethodNotAllowed         ValidationErrorCode = "platform_method_not_allowed" // Функцию, которая меняет данные (mutation, action или job), вызвали методом чтения
	ValidationErrorCodePlatformReadOnly                 ValidationErrorCode = "platform_read_only" // Функция чтения попыталась изменить данные приложения
	ValidationErrorCodePlatformFunctionError            ValidationErrorCode = "platform_function_error" // Функция приложения упала: подробности в журнале приложения
	ValidationErrorCodePlatformAppError                 ValidationErrorCode = "platform_app_error" // Функция приложения отказала сама: её сообщение в `message`
	ValidationErrorCodePlatformScopeRequired            ValidationErrorCode = "platform_scope_required" // Токену не хватает разрешения на вызов функции или прав Пачки, нужных её цепочке вызовов
	ValidationErrorCodePlatformRateLimited              ValidationErrorCode = "platform_rate_limited" // Слишком много вызовов функций приложения: повторите через `Retry-After` секунд
	ValidationErrorCodePlatformAppUnavailable           ValidationErrorCode = "platform_app_unavailable" // Приложение сейчас не может выполнить функцию: повторите позже, после `502` сначала проверьте результат
	ValidationErrorCodePlatformIdempotencyInProgress    ValidationErrorCode = "platform_idempotency_in_progress" // Вызов функции с этим ключом повтора ещё выполняется
	ValidationErrorCodePlatformIdempotencyConflict      ValidationErrorCode = "platform_idempotency_conflict" // Ключ повтора уже использован с другими аргументами функции
	ValidationErrorCodePlatformConsentRequired          ValidationErrorCode = "platform_consent_required" // Сотруднику нужно открыть приложение и дать согласие
	ValidationErrorCodePlatformUnauthorized             ValidationErrorCode = "platform_unauthorized" // Не удалось подтвердить токен вызова приложения
	ValidationErrorCodePlatformAccessDenied             ValidationErrorCode = "platform_access_denied" // У исполнителя больше нет доступа к приложению
	ValidationErrorCodePlatformBotNotConnected          ValidationErrorCode = "platform_bot_not_connected" // Нужный функции бот не подключён
	ValidationErrorCodePlatformBotScopeMissing          ValidationErrorCode = "platform_bot_scope_missing" // Боту не выданы необходимые права
	ValidationErrorCodePlatformConnectorConsentRequired ValidationErrorCode = "platform_connector_consent_required" // Сотруднику нужно подключить внешний сервис
	ValidationErrorCodePlatformConnectorUserRequired    ValidationErrorCode = "platform_connector_user_required" // Вход во внешний сервис доступен только сотруднику
	ValidationErrorCodePlatformTimeout                  ValidationErrorCode = "platform_timeout" // Время ожидания истекло. Проверьте исход перед повтором
	ValidationErrorCodePlatformUnavailable              ValidationErrorCode = "platform_unavailable" // Платформа не смогла запустить функцию
	ValidationErrorCodePlatformTransactionRolledBack    ValidationErrorCode = "platform_transaction_rolled_back" // Отказ записи или постановки задания отменил всю транзакцию
	ValidationErrorCodePlatformContractChanged          ValidationErrorCode = "platform_contract_changed" // Изменился контракт вызываемой функции. Обновите типы и сборку
	ValidationErrorCodePlatformConflict                 ValidationErrorCode = "platform_conflict" // Другие изменения помешали функции, её изменения отменены: повторите вызов
	ValidationErrorCodePlatformQuotaExceeded            ValidationErrorCode = "platform_quota_exceeded" // Операция приложения превысила квоту пространства
	ValidationErrorCodePlatformRefMissing               ValidationErrorCode = "platform_ref_missing" // Связанная запись не найдена
	ValidationErrorCodePlatformRefInUse                 ValidationErrorCode = "platform_ref_in_use" // На удаляемую запись ещё ссылаются
	ValidationErrorCodePlatformFileTooLarge             ValidationErrorCode = "platform_file_too_large" // Размер файла превышает предел
	ValidationErrorCodePlatformResponseTooLarge         ValidationErrorCode = "platform_response_too_large" // Размер ответа превышает предел
)

// VideoCallEventType may hold a value this SDK does not list yet: a response keeps it as is.
type VideoCallEventType string

const (
	VideoCallEventTypeStarted        VideoCallEventType = "started" // Видеозвонок начался
	VideoCallEventTypeFinished       VideoCallEventType = "finished" // Видеозвонок завершился
	VideoCallEventTypeRecordingReady VideoCallEventType = "recording_ready" // Запись видеозвонка готова
)

// VoiceTranscriptStatus may hold a value this SDK does not list yet: a response keeps it as is.
type VoiceTranscriptStatus string

const (
	VoiceTranscriptStatusPending VoiceTranscriptStatus = "pending" // Расшифровка запрошена и ещё не готова
	VoiceTranscriptStatusFailed  VoiceTranscriptStatus = "failed" // Расшифровка не удалась
	VoiceTranscriptStatusSuccess VoiceTranscriptStatus = "success" // Расшифровка готова
)

// WebhookEventType may hold a value this SDK does not list yet: a response keeps it as is.
type WebhookEventType string

const (
	WebhookEventTypeNew    WebhookEventType = "new" // Создание
	WebhookEventTypeUpdate WebhookEventType = "update" // Обновление
	WebhookEventTypeDelete WebhookEventType = "delete" // Удаление
)

type AccessTokenInfo struct {
	ID           int64        `json:"id"`
	Token        string       `json:"token"`
	UserID       int64        `json:"user_id"`
	Scopes       []OAuthScope `json:"scopes"`
	CreatedAt    time.Time    `json:"created_at"`
	Name         *string      `json:"name"`
	RevokedAt    *string      `json:"revoked_at"`
	ExpiresIn    *int32       `json:"expires_in"`
	LastUsedAt   *string      `json:"last_used_at"`
	AuthorizedAt *string      `json:"authorized_at"`
}

type AddMembersRequest struct {
	MemberIDs []int32 `json:"member_ids"`
	Silent    *bool   `json:"silent,omitempty"`
}

type AddTagsRequest struct {
	GroupTagIDs []int32 `json:"group_tag_ids"`
}

type ApiError struct {
	Errors     []ApiErrorItem `json:"errors"`
	StatusCode int            `json:"-"` // HTTP status code of the answer
}

func (e *ApiError) Error() string {
	if len(e.Errors) == 0 {
		if e.StatusCode != 0 {
			return fmt.Sprintf("HTTP %d", e.StatusCode)
		}
		return "api error"
	}
	parts := make([]string, 0, len(e.Errors))
	for _, item := range e.Errors {
		parts = append(parts, item.Message)
	}
	if len(parts) == 0 {
		return "api error"
	}
	return strings.Join(parts, ", ")
}

type ApiErrorItem struct {
	Key     string              `json:"key"`
	Message string              `json:"message"`
	Code    ValidationErrorCode `json:"code"`
	Value   any                 `json:"value"`
	Payload map[string]any      `json:"payload"`
}

type AppAccess struct {
	Rules []AppAudienceRule `json:"rules"`
}

type AppAccessRequest struct {
	Rules []AppAudienceRule `json:"rules"`
}

type AppAudience struct {
	Key   string            `json:"key"`
	Name  string            `json:"name"`
	Docs  string            `json:"docs"`
	Rules []AppAudienceRule `json:"rules"`
}

type AppAudienceChatsRule struct {
	Chats []int32 `json:"chats"`
}

type AppAudienceRequest struct {
	Rules []AppAudienceRule `json:"rules"`
}

type AppAudienceRolesRule struct {
	Roles []AppAudienceRole `json:"roles"`
}

type AppAudienceTagsRule struct {
	Tags []int32 `json:"tags"`
}

type AppAudienceUsersRule struct {
	Users []int32 `json:"users"`
}

type AppBotConnection struct {
	Name           string           `json:"name"`
	AppID          string           `json:"app_id"`
	AppName        string           `json:"app_name"`
	Scopes         []string         `json:"scopes"`
	DeclaredScopes []string         `json:"declared_scopes"`
	Active         bool             `json:"active"`
	Functions      []string         `json:"functions"`
	Affected       []AppFunctionRef `json:"affected"`
	History        []AppBotEvent    `json:"history"`
	BotID          *int64           `json:"bot_id"`
	BotName        *string          `json:"bot_name"`
	CreatedAt      *string          `json:"created_at"`
	RevokedAt      *string          `json:"revoked_at"`
	LastUsedAt     *string          `json:"last_used_at"`
}

type AppBotEvent struct {
	Action    AppBotAction `json:"action"`
	At        int64        `json:"at"`
	Scopes    []string     `json:"scopes,omitempty"`
	ActorID   *int64       `json:"actor_id"`
	ActorName *string      `json:"actor_name"`
}

func (m AppBotEvent) MarshalJSON() ([]byte, error) {
	type Alias AppBotEvent
	data, err := json.Marshal(Alias(m))
	if err != nil {
		return nil, err
	}
	var raw map[string]json.RawMessage
	if err := json.Unmarshal(data, &raw); err != nil {
		return nil, err
	}
	if m.Scopes != nil {
		if raw["scopes"], err = json.Marshal(m.Scopes); err != nil {
			return nil, err
		}
	}
	return json.Marshal(raw)
}

type AppBotRequest struct {
	BotID  int64    `json:"bot_id"`
	Scopes []string `json:"scopes"`
}

type AppConnector struct {
	Name        string   `json:"name"`
	Hosts       []string `json:"hosts"`
	Scopes      []string `json:"scopes"`
	Configured  bool     `json:"configured"`
	Enabled     bool     `json:"enabled"`
	RedirectUri string   `json:"redirect_uri"`
}

type AppConnectorRequest struct {
	AuthorizeURL string `json:"authorize_url"`
	TokenURL     string `json:"token_url"`
	ClientID     string `json:"client_id"`
	ClientSecret string `json:"client_secret"`
}

type AppConsentRequired struct {
	Hash       string              `json:"hash"`
	Items      []AppPermissionItem `json:"items"`
	Entries    []AppEntry          `json:"entries"`
	Diff       []AppEntryDiff      `json:"diff"`
	Migrations []string            `json:"migrations"`
	Queue      []AppQueueImpact    `json:"queue"`
	Affected   []AppConsumerImpact `json:"affected"`
	Warnings   []string            `json:"warnings"`
}

type AppConsumerImpact struct {
	AppID         string      `json:"app_id"`
	AppName       string      `json:"app_name"`
	Fn            string      `json:"fn"`
	TargetFn      string      `json:"target_fn"`
	As            AppCallSide `json:"as"`
	Reason        string      `json:"reason"`
	NewScopes     []string    `json:"new_scopes"`
	NewConnectors []string    `json:"new_connectors"`
}

type AppContractConnector struct {
	AppID  string   `json:"app_id"`
	Name   string   `json:"name"`
	Scopes []string `json:"scopes"`
}

type AppCreateRequest struct {
	Name string  `json:"name"`
	ID   *string `json:"id,omitempty"`
}

type AppDependencies struct {
	Data     []AppDependency      `json:"data"`
	Versions []AppVersionActivity `json:"versions"`
}

type AppDependency struct {
	AppID      string                 `json:"app_id"`
	AppName    string                 `json:"app_name"`
	Direction  AppDependencyDirection `json:"direction"`
	Fn         string                 `json:"fn"`
	TargetFn   string                 `json:"target_fn"`
	Via        AppCallSide            `json:"via"`
	Compatible bool                   `json:"compatible"`
	Step       *string                `json:"step"`
}

type AppEntry struct {
	Fn     string         `json:"fn"`
	Kind   AppEntryKind   `json:"kind"`
	Rights AppEntryRights `json:"rights"`
	Match  *AppEntryMatch `json:"match,omitempty"`
}

type AppEntryDiff struct {
	Fn      string          `json:"fn"`
	Status  AppEntryChange  `json:"status"`
	Match   *AppEntryMatch  `json:"match,omitempty"`
	Added   *AppEntryRights `json:"added,omitempty"`
	Removed *AppEntryRights `json:"removed,omitempty"`
}

type AppEntryMatch struct {
	Event      string   `json:"event"`
	Data       *string  `json:"data,omitempty"`
	CallbackID *string  `json:"callback_id,omitempty"`
	Addressing []string `json:"addressing,omitempty"`
}

func (m AppEntryMatch) MarshalJSON() ([]byte, error) {
	type Alias AppEntryMatch
	data, err := json.Marshal(Alias(m))
	if err != nil {
		return nil, err
	}
	var raw map[string]json.RawMessage
	if err := json.Unmarshal(data, &raw); err != nil {
		return nil, err
	}
	if m.Addressing != nil {
		if raw["addressing"], err = json.Marshal(m.Addressing); err != nil {
			return nil, err
		}
	}
	return json.Marshal(raw)
}

type AppEntryRights struct {
	Callers   []string `json:"callers,omitempty"`
	Audiences []string `json:"audiences,omitempty"`
	Read      []string `json:"read,omitempty"`
	Write     []string `json:"write,omitempty"`
	Files     []string `json:"files,omitempty"`
	Bot       []string `json:"bot,omitempty"`
	User      []string `json:"user,omitempty"`
	Fetch     []string `json:"fetch,omitempty"`
	Apps      []string `json:"apps,omitempty"`
	Bots      []string `json:"bots,omitempty"`
	Schedules []string `json:"schedules,omitempty"`
	Reaches   []string `json:"reaches,omitempty"`
}

func (m AppEntryRights) MarshalJSON() ([]byte, error) {
	type Alias AppEntryRights
	data, err := json.Marshal(Alias(m))
	if err != nil {
		return nil, err
	}
	var raw map[string]json.RawMessage
	if err := json.Unmarshal(data, &raw); err != nil {
		return nil, err
	}
	if m.Callers != nil {
		if raw["callers"], err = json.Marshal(m.Callers); err != nil {
			return nil, err
		}
	}
	if m.Audiences != nil {
		if raw["audiences"], err = json.Marshal(m.Audiences); err != nil {
			return nil, err
		}
	}
	if m.Read != nil {
		if raw["read"], err = json.Marshal(m.Read); err != nil {
			return nil, err
		}
	}
	if m.Write != nil {
		if raw["write"], err = json.Marshal(m.Write); err != nil {
			return nil, err
		}
	}
	if m.Files != nil {
		if raw["files"], err = json.Marshal(m.Files); err != nil {
			return nil, err
		}
	}
	if m.Bot != nil {
		if raw["bot"], err = json.Marshal(m.Bot); err != nil {
			return nil, err
		}
	}
	if m.User != nil {
		if raw["user"], err = json.Marshal(m.User); err != nil {
			return nil, err
		}
	}
	if m.Fetch != nil {
		if raw["fetch"], err = json.Marshal(m.Fetch); err != nil {
			return nil, err
		}
	}
	if m.Apps != nil {
		if raw["apps"], err = json.Marshal(m.Apps); err != nil {
			return nil, err
		}
	}
	if m.Bots != nil {
		if raw["bots"], err = json.Marshal(m.Bots); err != nil {
			return nil, err
		}
	}
	if m.Schedules != nil {
		if raw["schedules"], err = json.Marshal(m.Schedules); err != nil {
			return nil, err
		}
	}
	if m.Reaches != nil {
		if raw["reaches"], err = json.Marshal(m.Reaches); err != nil {
			return nil, err
		}
	}
	return json.Marshal(raw)
}

type AppFunction struct {
	Fn              string          `json:"fn"`
	Kind            AppFunctionKind `json:"kind"`
	Docs            *string         `json:"docs,omitempty"`
	Args            map[string]any  `json:"args,omitempty"`
	Returns         map[string]any  `json:"returns,omitempty"`
	Errors          []string        `json:"errors,omitempty"`
	ConsentRequired *bool           `json:"consent_required,omitempty"`
}

func (m AppFunction) MarshalJSON() ([]byte, error) {
	type Alias AppFunction
	data, err := json.Marshal(Alias(m))
	if err != nil {
		return nil, err
	}
	var raw map[string]json.RawMessage
	if err := json.Unmarshal(data, &raw); err != nil {
		return nil, err
	}
	if m.Args != nil {
		if raw["args"], err = json.Marshal(m.Args); err != nil {
			return nil, err
		}
	}
	if m.Returns != nil {
		if raw["returns"], err = json.Marshal(m.Returns); err != nil {
			return nil, err
		}
	}
	if m.Errors != nil {
		if raw["errors"], err = json.Marshal(m.Errors); err != nil {
			return nil, err
		}
	}
	return json.Marshal(raw)
}

type AppFunctionCallRequest struct {
	Args           map[string]any `json:"args,omitempty"`
	IdempotencyKey *string        `json:"idempotency_key,omitempty"`
}

func (m AppFunctionCallRequest) MarshalJSON() ([]byte, error) {
	type Alias AppFunctionCallRequest
	data, err := json.Marshal(Alias(m))
	if err != nil {
		return nil, err
	}
	var raw map[string]json.RawMessage
	if err := json.Unmarshal(data, &raw); err != nil {
		return nil, err
	}
	if m.Args != nil {
		if raw["args"], err = json.Marshal(m.Args); err != nil {
			return nil, err
		}
	}
	return json.Marshal(raw)
}

type AppFunctionCallers struct {
	Ui  bool `json:"ui"`
	Api bool `json:"api"`
}

type AppFunctionContract struct {
	Fn                 string                 `json:"fn"`
	Kind               AppFunctionKind        `json:"kind"`
	Docs               string                 `json:"docs"`
	Callers            AppFunctionCallers     `json:"callers"`
	Audiences          []string               `json:"audiences"`
	Args               map[string]any         `json:"args,omitempty"`
	Returns            map[string]any         `json:"returns,omitempty"`
	Errors             []string               `json:"errors,omitempty"`
	Scopes             []string               `json:"scopes,omitempty"`
	Connectors         []AppContractConnector `json:"connectors,omitempty"`
	RequiresUser       *bool                  `json:"requires_user,omitempty"`
	RequiresDirectUser *bool                  `json:"requires_direct_user,omitempty"`
}

func (m AppFunctionContract) MarshalJSON() ([]byte, error) {
	type Alias AppFunctionContract
	data, err := json.Marshal(Alias(m))
	if err != nil {
		return nil, err
	}
	var raw map[string]json.RawMessage
	if err := json.Unmarshal(data, &raw); err != nil {
		return nil, err
	}
	if m.Args != nil {
		if raw["args"], err = json.Marshal(m.Args); err != nil {
			return nil, err
		}
	}
	if m.Returns != nil {
		if raw["returns"], err = json.Marshal(m.Returns); err != nil {
			return nil, err
		}
	}
	if m.Errors != nil {
		if raw["errors"], err = json.Marshal(m.Errors); err != nil {
			return nil, err
		}
	}
	if m.Scopes != nil {
		if raw["scopes"], err = json.Marshal(m.Scopes); err != nil {
			return nil, err
		}
	}
	if m.Connectors != nil {
		if raw["connectors"], err = json.Marshal(m.Connectors); err != nil {
			return nil, err
		}
	}
	return json.Marshal(raw)
}

type AppFunctionError struct {
	Errors []AppFunctionErrorItem `json:"errors"`
}

type AppFunctionErrorItem struct {
	Key     string         `json:"key"`
	Message string         `json:"message"`
	Code    string         `json:"code"`
	Value   any            `json:"value"`
	Payload map[string]any `json:"payload"`
}

type AppFunctionRef struct {
	AppID   string `json:"app_id"`
	AppName string `json:"app_name"`
	Fn      string `json:"fn"`
}

type AppLimits struct {
	ArgsBytes          int64                     `json:"args_bytes"`
	ResultBytes        int64                     `json:"result_bytes"`
	FetchRequestBytes  int64                     `json:"fetch_request_bytes"`
	FetchResponseBytes int64                     `json:"fetch_response_bytes"`
	CallTimeoutMs      int64                     `json:"call_timeout_ms"`
	JobTimeoutMs       int64                     `json:"job_timeout_ms"`
	JobsPerApp         int64                     `json:"jobs_per_app"`
	JobCalls           int64                     `json:"job_calls"`
	JobDepth           int64                     `json:"job_depth"`
	Source             map[string]AppLimitSource `json:"source"`
}

type AppLogEntry struct {
	Time          time.Time  `json:"time"`
	Kind          AppLogKind `json:"kind"`
	Text          string     `json:"text"`
	Allowed       bool       `json:"allowed"`
	Reason        *string    `json:"reason,omitempty"`
	Actor         *string    `json:"actor,omitempty"`
	ActorName     *string    `json:"actor_name,omitempty"`
	Via           *string    `json:"via,omitempty"`
	ViaName       *string    `json:"via_name,omitempty"`
	Initiator     *string    `json:"initiator,omitempty"`
	InitiatorName *string    `json:"initiator_name,omitempty"`
}

type AppPermissionItem struct {
	Kind    AppPermissionKind `json:"kind"`
	Text    string            `json:"text"`
	Scope   *string           `json:"scope,omitempty"`
	New     *bool             `json:"new,omitempty"`
	Removed *bool             `json:"removed,omitempty"`
}

type AppQueueImpact struct {
	Fn      string  `json:"fn"`
	Count   int32   `json:"count"`
	Reason  string  `json:"reason"`
	EntryFn *string `json:"entry_fn"`
	Step    *string `json:"step"`
}

type AppRelease struct {
	Version    int32               `json:"version"`
	Hash       string              `json:"hash"`
	Items      []AppPermissionItem `json:"items"`
	Migrations []string            `json:"migrations"`
	Warnings   []string            `json:"warnings"`
	Queue      []AppQueueImpact    `json:"queue"`
	Affected   []AppConsumerImpact `json:"affected"`
	Preview    *bool               `json:"preview,omitempty"`
	Approve    *string             `json:"approve,omitempty"`
	Entries    []AppEntry          `json:"entries,omitempty"`
	Diff       []AppEntryDiff      `json:"diff,omitempty"`
}

func (m AppRelease) MarshalJSON() ([]byte, error) {
	type Alias AppRelease
	data, err := json.Marshal(Alias(m))
	if err != nil {
		return nil, err
	}
	var raw map[string]json.RawMessage
	if err := json.Unmarshal(data, &raw); err != nil {
		return nil, err
	}
	if m.Entries != nil {
		if raw["entries"], err = json.Marshal(m.Entries); err != nil {
			return nil, err
		}
	}
	if m.Diff != nil {
		if raw["diff"], err = json.Marshal(m.Diff); err != nil {
			return nil, err
		}
	}
	return json.Marshal(raw)
}

type AppSchedule struct {
	ID          string                 `json:"id"`
	AppID       string                 `json:"app_id"`
	AppName     string                 `json:"app_name"`
	Name        string                 `json:"name"`
	Fn          string                 `json:"fn"`
	As          AppCallSide            `json:"as"`
	State       AppScheduleState       `json:"state"`
	Scopes      []string               `json:"scopes"`
	History     []AppScheduleRun       `json:"history"`
	Description *string                `json:"description"`
	UserID      *string                `json:"user_id"`
	At          *int64                 `json:"at"`
	Delay       *int64                 `json:"delay"`
	Interval    *int64                 `json:"interval"`
	Cron        *string                `json:"cron"`
	ExpiresAt   *int64                 `json:"expires_at"`
	NextAt      *int64                 `json:"next_at"`
	ScheduledAt *int64                 `json:"scheduled_at"`
	StartedAt   *int64                 `json:"started_at"`
	Error       *string                `json:"error"`
	Run         *AppScheduleCurrentRun `json:"run"`
}

type AppScheduleCall struct {
	Fn      string               `json:"fn"`
	State   AppScheduleCallState `json:"state"`
	AppID   *string              `json:"app_id"`
	AppName *string              `json:"app_name"`
}

type AppScheduleCurrentRun struct {
	ID          string               `json:"id"`
	State       AppScheduleRunState  `json:"state"`
	ScheduledAt int64                `json:"scheduled_at"`
	Phase       *AppScheduleRunPhase `json:"phase"`
	Step        *string              `json:"step"`
	StartedAt   *int64               `json:"started_at"`
}

type AppScheduleRun struct {
	ID          string              `json:"id"`
	State       AppScheduleRunState `json:"state"`
	ScheduledAt int64               `json:"scheduled_at"`
	Steps       []AppScheduleStep   `json:"steps"`
	Calls       []AppScheduleCall   `json:"calls"`
	StartedAt   *int64              `json:"started_at"`
	Error       *string             `json:"error"`
	Result      *string             `json:"result,omitempty"`
}

type AppScheduleStep struct {
	ID          string               `json:"id"`
	Fn          string               `json:"fn"`
	Type        AppScheduleStepType  `json:"type"`
	State       AppScheduleStepState `json:"state"`
	Attempt     int32                `json:"attempt"`
	Step        *string              `json:"step"`
	ScheduledAt *int64               `json:"scheduled_at"`
	StartedAt   *int64               `json:"started_at"`
	FinishedAt  *int64               `json:"finished_at"`
	Error       *string              `json:"error"`
}

type AppSecret struct {
	Name     string `json:"name"`
	Declared bool   `json:"declared"`
	Set      bool   `json:"set"`
}

type AppSecretRequest struct {
	Value string `json:"value"`
}

type AppSource struct {
	Version int32             `json:"version"`
	Files   map[string]string `json:"files"`
}

type AppUpdateRequest struct {
	Name   *string `json:"name,omitempty"`
	Icon   *string `json:"icon,omitempty"`
	Listed *bool   `json:"listed,omitempty"`
}

type AppVersionActivity struct {
	Version int32 `json:"version"`
	Active  int32 `json:"active"`
	Current bool  `json:"current"`
}

type AppVersionRequest struct {
	Code        string            `json:"code"`
	App         map[string]any    `json:"app"`
	Schema      map[string]any    `json:"schema"`
	Static      map[string]string `json:"static"`
	BaseVersion int32             `json:"base_version"`
	Source      map[string]string `json:"source,omitempty"`
	Approve     *string           `json:"approve,omitempty"`
	Force       *bool             `json:"force,omitempty"`
	Preview     *bool             `json:"preview,omitempty"`
}

func (m AppVersionRequest) MarshalJSON() ([]byte, error) {
	type Alias AppVersionRequest
	data, err := json.Marshal(Alias(m))
	if err != nil {
		return nil, err
	}
	var raw map[string]json.RawMessage
	if err := json.Unmarshal(data, &raw); err != nil {
		return nil, err
	}
	if m.Source != nil {
		if raw["source"], err = json.Marshal(m.Source); err != nil {
			return nil, err
		}
	}
	return json.Marshal(raw)
}

type AuditDetailsAppCall struct {
	ActorID     string               `json:"actor_id"`
	InitiatorID string               `json:"initiator_id"`
	Via         string               `json:"via"`
	Function    string               `json:"function"`
	Method      string               `json:"method"`
	Target      string               `json:"target"`
	Allowed     bool                 `json:"allowed"`
	Outcome     *AuditAppCallOutcome `json:"outcome,omitempty"`
	ErrorCode   *string              `json:"error_code,omitempty"`
}

type AuditDetailsAppDevices struct {
	AppID   string   `json:"app_id"`
	Devices []string `json:"devices,omitempty"`
	Device  *string  `json:"device,omitempty"`
}

func (m AuditDetailsAppDevices) MarshalJSON() ([]byte, error) {
	type Alias AuditDetailsAppDevices
	data, err := json.Marshal(Alias(m))
	if err != nil {
		return nil, err
	}
	var raw map[string]json.RawMessage
	if err := json.Unmarshal(data, &raw); err != nil {
		return nil, err
	}
	if m.Devices != nil {
		if raw["devices"], err = json.Marshal(m.Devices); err != nil {
			return nil, err
		}
	}
	return json.Marshal(raw)
}

type AuditDetailsBot struct {
	BotID              int32                        `json:"bot_id"`
	ActorID            *int32                       `json:"actor_id,omitempty"`
	WebhookID          *int32                       `json:"webhook_id,omitempty"`
	ApplicationID      *int32                       `json:"application_id,omitempty"`
	AccessTokenID      *int32                       `json:"access_token_id,omitempty"`
	AccessTokenPreview *string                      `json:"access_token_preview,omitempty"`
	Scopes             *AuditDetailsBotScopesValue  `json:"scopes,omitempty"`
	Name               *AuditDetailsTokenNameChange `json:"name,omitempty"`
}

type AuditDetailsBotOAuthClient struct {
	BotID              int32          `json:"bot_id"`
	ClientID           string         `json:"client_id"`
	ActorID            *int32         `json:"actor_id,omitempty"`
	Changes            map[string]any `json:"changes,omitempty"`
	ApplicationID      *int32         `json:"application_id,omitempty"`
	ApplicationName    *string        `json:"application_name,omitempty"`
	BotName            *string        `json:"bot_name,omitempty"`
	WebhookID          *int32         `json:"webhook_id,omitempty"`
	Scopes             []string       `json:"scopes,omitempty"`
	AccessTokenID      *int32         `json:"access_token_id,omitempty"`
	AccessTokenPreview *string        `json:"access_token_preview,omitempty"`
}

func (m AuditDetailsBotOAuthClient) MarshalJSON() ([]byte, error) {
	type Alias AuditDetailsBotOAuthClient
	data, err := json.Marshal(Alias(m))
	if err != nil {
		return nil, err
	}
	var raw map[string]json.RawMessage
	if err := json.Unmarshal(data, &raw); err != nil {
		return nil, err
	}
	if m.Changes != nil {
		if raw["changes"], err = json.Marshal(m.Changes); err != nil {
			return nil, err
		}
	}
	if m.Scopes != nil {
		if raw["scopes"], err = json.Marshal(m.Scopes); err != nil {
			return nil, err
		}
	}
	return json.Marshal(raw)
}

type AuditDetailsBotOAuthClientDisabled struct {
	BotID                    int32    `json:"bot_id"`
	ClientID                 string   `json:"client_id"`
	DeletedAccessTokensCount int32    `json:"deleted_access_tokens_count"`
	DeletedAccessGrantsCount int32    `json:"deleted_access_grants_count"`
	ActorID                  *int32   `json:"actor_id,omitempty"`
	ApplicationID            *int32   `json:"application_id,omitempty"`
	ApplicationName          *string  `json:"application_name,omitempty"`
	BotName                  *string  `json:"bot_name,omitempty"`
	WebhookID                *int32   `json:"webhook_id,omitempty"`
	Scopes                   []string `json:"scopes,omitempty"`
	AccessTokenID            *int32   `json:"access_token_id,omitempty"`
	AccessTokenPreview       *string  `json:"access_token_preview,omitempty"`
}

func (m AuditDetailsBotOAuthClientDisabled) MarshalJSON() ([]byte, error) {
	type Alias AuditDetailsBotOAuthClientDisabled
	data, err := json.Marshal(Alias(m))
	if err != nil {
		return nil, err
	}
	var raw map[string]json.RawMessage
	if err := json.Unmarshal(data, &raw); err != nil {
		return nil, err
	}
	if m.Scopes != nil {
		if raw["scopes"], err = json.Marshal(m.Scopes); err != nil {
			return nil, err
		}
	}
	return json.Marshal(raw)
}

type AuditDetailsBotOAuthClientSecretRotated struct {
	BotID              int32    `json:"bot_id"`
	ClientID           string   `json:"client_id"`
	ActorID            *int32   `json:"actor_id,omitempty"`
	ApplicationID      *int32   `json:"application_id,omitempty"`
	ApplicationName    *string  `json:"application_name,omitempty"`
	BotName            *string  `json:"bot_name,omitempty"`
	WebhookID          *int32   `json:"webhook_id,omitempty"`
	Scopes             []string `json:"scopes,omitempty"`
	AccessTokenID      *int32   `json:"access_token_id,omitempty"`
	AccessTokenPreview *string  `json:"access_token_preview,omitempty"`
}

func (m AuditDetailsBotOAuthClientSecretRotated) MarshalJSON() ([]byte, error) {
	type Alias AuditDetailsBotOAuthClientSecretRotated
	data, err := json.Marshal(Alias(m))
	if err != nil {
		return nil, err
	}
	var raw map[string]json.RawMessage
	if err := json.Unmarshal(data, &raw); err != nil {
		return nil, err
	}
	if m.Scopes != nil {
		if raw["scopes"], err = json.Marshal(m.Scopes); err != nil {
			return nil, err
		}
	}
	return json.Marshal(raw)
}

type AuditDetailsBotScopes struct {
	BotID          int32    `json:"bot_id"`
	AddedScopes    []string `json:"added_scopes"`
	RemovedScopes  []string `json:"removed_scopes"`
	WebhookID      int32    `json:"webhook_id"`
	PreviousScopes []string `json:"previous_scopes"`
	NewScopes      []string `json:"new_scopes"`
	ActorID        *int32   `json:"actor_id,omitempty"`
	BotName        *string  `json:"bot_name,omitempty"`
}

type AuditDetailsBotTokenUpdated struct {
	TokenKind          string                         `json:"token_kind"`
	ResourceOwnerID    int32                          `json:"resource_owner_id"`
	CurrentScopes      []string                       `json:"current_scopes"`
	AccessTokenID      int32                          `json:"access_token_id"`
	WebhookID          int32                          `json:"webhook_id"`
	TokenName          *string                        `json:"token_name,omitempty"`
	BotID              *int32                         `json:"bot_id,omitempty"`
	ActorID            *int32                         `json:"actor_id,omitempty"`
	AccessTokenPreview *string                        `json:"access_token_preview,omitempty"`
	ApplicationID      *int32                         `json:"application_id,omitempty"`
	ApplicationName    *string                        `json:"application_name,omitempty"`
	ClientID           *string                        `json:"client_id,omitempty"`
	BotName            *string                        `json:"bot_name,omitempty"`
	Name               *AuditDetailsTokenNameChange   `json:"name,omitempty"`
	Scopes             *AuditDetailsTokenScopesChange `json:"scopes,omitempty"`
}

type AuditDetailsBotWebhookSettings struct {
	BotID              int32          `json:"bot_id"`
	Changes            map[string]any `json:"changes"`
	ActorID            *int32         `json:"actor_id,omitempty"`
	BotName            *string        `json:"bot_name,omitempty"`
	WebhookID          *int32         `json:"webhook_id,omitempty"`
	AccessTokenID      *int32         `json:"access_token_id,omitempty"`
	AccessTokenPreview *string        `json:"access_token_preview,omitempty"`
	ApplicationID      *int32         `json:"application_id,omitempty"`
}

type AuditDetailsChatId struct {
	ChatID int32 `json:"chat_id"`
}

type AuditDetailsChatPermission struct {
	PublicAccess bool `json:"public_access"`
}

type AuditDetailsChatRenamed struct {
	OldName string `json:"old_name"`
	NewName string `json:"new_name"`
}

type AuditDetailsDeviceAuthorizationApproved struct {
	ClientID        string   `json:"client_id"`
	Scopes          []string `json:"scopes"`
	DeviceGrantID   int32    `json:"device_grant_id"`
	DeviceName      *string  `json:"device_name,omitempty"`
	ApplicationID   *int32   `json:"application_id,omitempty"`
	ApplicationName *string  `json:"application_name,omitempty"`
	TokenKind       *string  `json:"token_kind,omitempty"`
}

type AuditDetailsDeviceAuthorizationDenied struct {
	ClientID      string   `json:"client_id"`
	Scopes        []string `json:"scopes"`
	DeviceGrantID int32    `json:"device_grant_id"`
	DeviceName    *string  `json:"device_name,omitempty"`
	ApplicationID *int32   `json:"application_id,omitempty"`
	TokenKind     *string  `json:"token_kind,omitempty"`
}

type AuditDetailsDlp struct {
	DlpRuleID         string  `json:"dlp_rule_id"`
	DlpRuleName       string  `json:"dlp_rule_name"`
	MessageID         int32   `json:"message_id"`
	ChatID            int32   `json:"chat_id"`
	UserID            int32   `json:"user_id"`
	ConditionsMatched bool    `json:"conditions_matched"`
	ActionMessage     *string `json:"action_message,omitempty"`
}

type AuditDetailsEmpty struct {
}

type AuditDetailsInitiator struct {
	InitiatorID int32 `json:"initiator_id"`
}

type AuditDetailsInviter struct {
	InviterID int32 `json:"inviter_id"`
}

type AuditDetailsKms struct {
	ChatID    int32  `json:"chat_id"`
	MessageID int32  `json:"message_id"`
	Reason    string `json:"reason"`
	AuthorID  *int32 `json:"author_id,omitempty"`
}

type AuditDetailsLoginGrantApproved struct {
	LoginGrantID string                `json:"login_grant_id"`
	Device       AuditLoginGrantDevice `json:"device"`
}

type AuditDetailsLoginGrantCreated struct {
	LoginGrantID string `json:"login_grant_id"`
}

type AuditDetailsLoginGrantDenied struct {
	LoginGrantID string                    `json:"login_grant_id"`
	Device       AuditLoginGrantDevice     `json:"device"`
	Reason       AuditLoginGrantDenyReason `json:"reason"`
}

type AuditDetailsMessage struct {
	ChatID           int32  `json:"chat_id"`
	Source           string `json:"source"`
	ThreadChatID     *int32 `json:"thread_chat_id,omitempty"`
	MessageVersionID *int64 `json:"message_version_id,omitempty"`
}

type AuditDetailsMessageId struct {
	MessageID int32 `json:"message_id"`
}

type AuditDetailsOAuthAuthorizationGranted struct {
	Scopes               []string `json:"scopes"`
	ApplicationID        int32    `json:"application_id"`
	AuthorizationGrantID int32    `json:"authorization_grant_id"`
	ClientID             *string  `json:"client_id,omitempty"`
	ApplicationName      *string  `json:"application_name,omitempty"`
	BotID                *int32   `json:"bot_id,omitempty"`
	BotName              *string  `json:"bot_name,omitempty"`
}

type AuditDetailsOAuthAuthorizationRevoked struct {
	ClientID           string  `json:"client_id"`
	RevokedTokensCount int32   `json:"revoked_tokens_count"`
	ApplicationID      int32   `json:"application_id"`
	UserID             *int32  `json:"user_id,omitempty"`
	ApplicationName    *string `json:"application_name,omitempty"`
	BotID              *int32  `json:"bot_id,omitempty"`
	BotName            *string `json:"bot_name,omitempty"`
}

type AuditDetailsRoleChanged struct {
	NewCompanyRole      string `json:"new_company_role"`
	PreviousCompanyRole string `json:"previous_company_role"`
	InitiatorID         int32  `json:"initiator_id"`
}

type AuditDetailsSearch struct {
	SearchType    string         `json:"search_type"`
	QueryPresent  bool           `json:"query_present"`
	CursorPresent bool           `json:"cursor_present"`
	Limit         *int32         `json:"limit,omitempty"`
	Filters       map[string]any `json:"filters,omitempty"`
}

func (m AuditDetailsSearch) MarshalJSON() ([]byte, error) {
	type Alias AuditDetailsSearch
	data, err := json.Marshal(Alias(m))
	if err != nil {
		return nil, err
	}
	var raw map[string]json.RawMessage
	if err := json.Unmarshal(data, &raw); err != nil {
		return nil, err
	}
	if m.Filters != nil {
		if raw["filters"], err = json.Marshal(m.Filters); err != nil {
			return nil, err
		}
	}
	return json.Marshal(raw)
}

type AuditDetailsTagChat struct {
	ChatID  int32  `json:"chat_id"`
	TagName string `json:"tag_name"`
}

type AuditDetailsTagName struct {
	Name string `json:"name"`
}

type AuditDetailsToken struct {
	TokenKind          string   `json:"token_kind"`
	ResourceOwnerID    int32    `json:"resource_owner_id"`
	Scopes             []string `json:"scopes"`
	AccessTokenID      int32    `json:"access_token_id"`
	TokenName          *string  `json:"token_name,omitempty"`
	AccessTokenPreview *string  `json:"access_token_preview,omitempty"`
	ApplicationID      *int32   `json:"application_id,omitempty"`
	ApplicationName    *string  `json:"application_name,omitempty"`
	ClientID           *string  `json:"client_id,omitempty"`
	BotID              *int32   `json:"bot_id,omitempty"`
	BotName            *string  `json:"bot_name,omitempty"`
	DeviceName         *string  `json:"device_name,omitempty"`
	ActorID            *int32   `json:"actor_id,omitempty"`
	WebhookID          *int32   `json:"webhook_id,omitempty"`
	UserID             *int32   `json:"user_id,omitempty"`
	Source             *string  `json:"source,omitempty"`
	Reason             *string  `json:"reason,omitempty"`
	Automatic          *bool    `json:"automatic,omitempty"`
}

type AuditDetailsTokenNameChange struct {
	Previous *string `json:"previous,omitempty"`
	New      *string `json:"new,omitempty"`
}

type AuditDetailsTokenScopes struct {
	Scopes []string `json:"scopes"`
}

type AuditDetailsTokenScopesChange struct {
	Previous []string `json:"previous"`
	New      []string `json:"new"`
}

type AuditDetailsUserLoginQr struct {
	Method       string `json:"method"`
	LoginGrantID string `json:"login_grant_id"`
}

type AuditDetailsUserUpdated struct {
	ChangedAttrs []string `json:"changed_attrs"`
	Context      *string  `json:"context,omitempty"`
}

type AuditDetailsVideoCallFinished struct {
	ChatID           int32  `json:"chat_id"`
	MaxMembersCount  int32  `json:"max_members_count"`
	StartedMessageID *int32 `json:"started_message_id,omitempty"`
	Duration         *int32 `json:"duration,omitempty"`
}

type AuditDetailsVideoCallRecording struct {
	ChatID           int32  `json:"chat_id"`
	RecordingID      int32  `json:"recording_id"`
	FileID           int32  `json:"file_id"`
	Duration         int32  `json:"duration"`
	Size             int64  `json:"size"`
	StartedMessageID *int32 `json:"started_message_id,omitempty"`
}

type AuditDetailsVideoCallStarted struct {
	ChatID           int32  `json:"chat_id"`
	StartedMessageID *int32 `json:"started_message_id,omitempty"`
}

type AuditEvent struct {
	ID         string                 `json:"id"`
	CreatedAt  time.Time              `json:"created_at"`
	EventKey   AuditEventKey          `json:"event_key"`
	EntityID   string                 `json:"entity_id"`
	EntityType string                 `json:"entity_type"`
	ActorID    string                 `json:"actor_id"`
	ActorType  string                 `json:"actor_type"`
	Details    AuditEventDetailsUnion `json:"details"`
	IpAddress  *string                `json:"ip_address"`
	UserAgent  *string                `json:"user_agent"`
}

type AuditLoginGrantDevice struct {
	Name       string                        `json:"name"`
	Platform   AuditLoginGrantDevicePlatform `json:"platform"`
	OsVersion  *string                       `json:"os_version,omitempty"`
	AppVersion *string                       `json:"app_version,omitempty"`
}

type AvatarData struct {
	ImageURL string `json:"image_url"`
}

type BotAccessToken struct {
	ID           int64     `json:"id"`
	Token        string    `json:"token"`
	UserID       int64     `json:"user_id"`
	Scopes       []string  `json:"scopes"`
	CreatedAt    time.Time `json:"created_at"`
	Name         *string   `json:"name"`
	RevokedAt    *string   `json:"revoked_at"`
	ExpiresIn    *int32    `json:"expires_in"`
	LastUsedAt   *string   `json:"last_used_at"`
	AuthorizedAt *string   `json:"authorized_at"`
}

type BotCreateRequestWebhook struct {
	Name                 string             `json:"name"`
	Nickname             *string            `json:"nickname,omitempty"`
	OutgoingURL          *string            `json:"outgoing_url,omitempty"`
	Events               []BotEventName     `json:"events,omitempty"`
	TriggerOn            *BotTriggerOn      `json:"trigger_on,omitempty"`
	Commands             []string           `json:"commands,omitempty"`
	Scopes               []string           `json:"scopes,omitempty"`
	Template             *string            `json:"template,omitempty"`
	TemplateEngine       *BotTemplateEngine `json:"template_engine,omitempty"`
	ChallengeKey         *string            `json:"challenge_key,omitempty"`
	LinkPreviewEnabled   *bool              `json:"link_preview_enabled,omitempty"`
	IgnoreSelfMessages   *bool              `json:"ignore_self_messages,omitempty"`
	EventsHistoryEnabled *bool              `json:"events_history_enabled,omitempty"`
	WhoCanAdd            *BotWhoCanAdd      `json:"who_can_add,omitempty"`
	CanEdit              []BotCanEdit       `json:"can_edit,omitempty"`
	SingleChat           *bool              `json:"single_chat,omitempty"`
	Kind                 *BotWebhookKind    `json:"kind,omitempty"`
	UnfurlDomains        []string           `json:"unfurl_domains,omitempty"`
}

func (m BotCreateRequestWebhook) MarshalJSON() ([]byte, error) {
	type Alias BotCreateRequestWebhook
	data, err := json.Marshal(Alias(m))
	if err != nil {
		return nil, err
	}
	var raw map[string]json.RawMessage
	if err := json.Unmarshal(data, &raw); err != nil {
		return nil, err
	}
	if m.Events != nil {
		if raw["events"], err = json.Marshal(m.Events); err != nil {
			return nil, err
		}
	}
	if m.Commands != nil {
		if raw["commands"], err = json.Marshal(m.Commands); err != nil {
			return nil, err
		}
	}
	if m.Scopes != nil {
		if raw["scopes"], err = json.Marshal(m.Scopes); err != nil {
			return nil, err
		}
	}
	if m.CanEdit != nil {
		if raw["can_edit"], err = json.Marshal(m.CanEdit); err != nil {
			return nil, err
		}
	}
	if m.UnfurlDomains != nil {
		if raw["unfurl_domains"], err = json.Marshal(m.UnfurlDomains); err != nil {
			return nil, err
		}
	}
	return json.Marshal(raw)
}

type BotCreateRequest struct {
	Webhook     BotCreateRequestWebhook `json:"webhook"`
	Empty       *bool                   `json:"empty,omitempty"`
	OAuthClient *BotOAuthClientRequest  `json:"oauth_client,omitempty"`
	Promo       *BotPromoRequest        `json:"promo,omitempty"`
}

type BotCreateResponse struct {
	ID                   int32           `json:"id"`
	Name                 string          `json:"name"`
	Nickname             string          `json:"nickname"`
	CreatedAt            time.Time       `json:"created_at"`
	AuthorizedUsersCount int32           `json:"authorized_users_count"`
	Webhook              BotWebhook      `json:"webhook"`
	OAuthClientEnabled   bool            `json:"oauth_client_enabled"`
	Permissions          BotPermissions  `json:"permissions"`
	AvatarURL            *string         `json:"avatar_url"`
	CreatorID            *int32          `json:"creator_id"`
	LastUsedAt           *string         `json:"last_used_at"`
	OAuthClient          *BotOAuthClient `json:"oauth_client"`
	Promo                *BotPromo       `json:"promo"`
	ClientSecret         *string         `json:"client_secret,omitempty"`
	AccessToken          *string         `json:"access_token,omitempty"`
}

type BotOAuthClient struct {
	ClientID            string   `json:"client_id"`
	ClientSecretPreview string   `json:"client_secret_preview"`
	Confidential        bool     `json:"confidential"`
	RedirectUris        []string `json:"redirect_uris"`
	Scopes              []string `json:"scopes"`
}

type BotOAuthClientRequest struct {
	Confidential *bool    `json:"confidential,omitempty"`
	RedirectUris []string `json:"redirect_uris,omitempty"`
	Scopes       []string `json:"scopes,omitempty"`
}

func (m BotOAuthClientRequest) MarshalJSON() ([]byte, error) {
	type Alias BotOAuthClientRequest
	data, err := json.Marshal(Alias(m))
	if err != nil {
		return nil, err
	}
	var raw map[string]json.RawMessage
	if err := json.Unmarshal(data, &raw); err != nil {
		return nil, err
	}
	if m.RedirectUris != nil {
		if raw["redirect_uris"], err = json.Marshal(m.RedirectUris); err != nil {
			return nil, err
		}
	}
	if m.Scopes != nil {
		if raw["scopes"], err = json.Marshal(m.Scopes); err != nil {
			return nil, err
		}
	}
	return json.Marshal(raw)
}

type BotPermissions struct {
	UpdateOAuthClient bool `json:"update_oauth_client"`
	RecreateToken     bool `json:"recreate_token"`
	Destroy           bool `json:"destroy"`
}

type BotPromo struct {
	Published   bool            `json:"published"`
	PromoImages []BotPromoImage `json:"promo_images"`
	Description *string         `json:"description"`
}

type BotPromoImage struct {
	Key string `json:"key"`
	URL string `json:"url"`
}

type BotPromoRequest struct {
	Description *string  `json:"description,omitempty"`
	Published   *bool    `json:"published,omitempty"`
	PromoImages []string `json:"promo_images,omitempty"`
}

func (m BotPromoRequest) MarshalJSON() ([]byte, error) {
	type Alias BotPromoRequest
	data, err := json.Marshal(Alias(m))
	if err != nil {
		return nil, err
	}
	var raw map[string]json.RawMessage
	if err := json.Unmarshal(data, &raw); err != nil {
		return nil, err
	}
	if m.PromoImages != nil {
		if raw["promo_images"], err = json.Marshal(m.PromoImages); err != nil {
			return nil, err
		}
	}
	return json.Marshal(raw)
}

type BotResponse struct {
	ID                   int32           `json:"id"`
	Name                 string          `json:"name"`
	Nickname             string          `json:"nickname"`
	CreatedAt            time.Time       `json:"created_at"`
	AuthorizedUsersCount int32           `json:"authorized_users_count"`
	Webhook              BotWebhook      `json:"webhook"`
	OAuthClientEnabled   bool            `json:"oauth_client_enabled"`
	Permissions          BotPermissions  `json:"permissions"`
	AvatarURL            *string         `json:"avatar_url"`
	CreatorID            *int32          `json:"creator_id"`
	LastUsedAt           *string         `json:"last_used_at"`
	OAuthClient          *BotOAuthClient `json:"oauth_client"`
	Promo                *BotPromo       `json:"promo"`
	ClientSecret         *string         `json:"client_secret,omitempty"`
}

type BotScopeCatalog struct {
	Scopes  []BotScopeCatalogItem   `json:"scopes"`
	Groups  []BotScopeCatalogGroup  `json:"groups"`
	Presets []BotScopeCatalogPreset `json:"presets"`
}

type BotScopeCatalogGroup struct {
	ID          string `json:"id"`
	Title       string `json:"title"`
	Description string `json:"description"`
}

type BotScopeCatalogItem struct {
	ID     string   `json:"id"`
	Title  string   `json:"title"`
	Group  string   `json:"group"`
	Preset []string `json:"preset"`
}

type BotScopeCatalogPreset struct {
	ID    string `json:"id"`
	Title string `json:"title"`
}

type BotSelfResponse struct {
	ID          int32           `json:"id"`
	Webhook     BotSelfWebhook  `json:"webhook"`
	OAuthClient *BotOAuthClient `json:"oauth_client"`
}

type BotSelfTokenResponse struct {
	ID          int32           `json:"id"`
	Webhook     BotSelfWebhook  `json:"webhook"`
	AccessToken string          `json:"access_token"`
	OAuthClient *BotOAuthClient `json:"oauth_client"`
}

type BotSelfWebhook struct {
	Name                 string            `json:"name"`
	Nickname             string            `json:"nickname"`
	Events               []BotEventName    `json:"events"`
	TriggerOn            BotTriggerOn      `json:"trigger_on"`
	Commands             []string          `json:"commands"`
	Scopes               []string          `json:"scopes"`
	TemplateEngine       BotTemplateEngine `json:"template_engine"`
	LinkPreviewEnabled   bool              `json:"link_preview_enabled"`
	IgnoreSelfMessages   bool              `json:"ignore_self_messages"`
	EventsHistoryEnabled bool              `json:"events_history_enabled"`
	SingleChat           bool              `json:"single_chat"`
	CanEdit              []BotCanEdit      `json:"can_edit"`
	WhoCanAdd            BotWhoCanAdd      `json:"who_can_add"`
	OutgoingURL          *string           `json:"outgoing_url"`
	Template             *string           `json:"template"`
	ChallengeKey         *string           `json:"challenge_key"`
}

type BotTokenCreateRequest struct {
	Name   string   `json:"name"`
	Scopes []string `json:"scopes,omitempty"`
}

func (m BotTokenCreateRequest) MarshalJSON() ([]byte, error) {
	type Alias BotTokenCreateRequest
	data, err := json.Marshal(Alias(m))
	if err != nil {
		return nil, err
	}
	var raw map[string]json.RawMessage
	if err := json.Unmarshal(data, &raw); err != nil {
		return nil, err
	}
	if m.Scopes != nil {
		if raw["scopes"], err = json.Marshal(m.Scopes); err != nil {
			return nil, err
		}
	}
	return json.Marshal(raw)
}

type BotTokenUpdateRequest struct {
	Name   *string  `json:"name,omitempty"`
	Scopes []string `json:"scopes,omitempty"`
}

func (m BotTokenUpdateRequest) MarshalJSON() ([]byte, error) {
	type Alias BotTokenUpdateRequest
	data, err := json.Marshal(Alias(m))
	if err != nil {
		return nil, err
	}
	var raw map[string]json.RawMessage
	if err := json.Unmarshal(data, &raw); err != nil {
		return nil, err
	}
	if m.Scopes != nil {
		if raw["scopes"], err = json.Marshal(m.Scopes); err != nil {
			return nil, err
		}
	}
	return json.Marshal(raw)
}

type BotUpdateRequestWebhook struct {
	Name                 *string            `json:"name,omitempty"`
	Nickname             *string            `json:"nickname,omitempty"`
	OutgoingURL          *string            `json:"outgoing_url,omitempty"`
	Events               []BotEventName     `json:"events,omitempty"`
	TriggerOn            *BotTriggerOn      `json:"trigger_on,omitempty"`
	Commands             []string           `json:"commands,omitempty"`
	Scopes               []string           `json:"scopes,omitempty"`
	Template             *string            `json:"template,omitempty"`
	TemplateEngine       *BotTemplateEngine `json:"template_engine,omitempty"`
	ChallengeKey         *string            `json:"challenge_key,omitempty"`
	LinkPreviewEnabled   *bool              `json:"link_preview_enabled,omitempty"`
	IgnoreSelfMessages   *bool              `json:"ignore_self_messages,omitempty"`
	EventsHistoryEnabled *bool              `json:"events_history_enabled,omitempty"`
	WhoCanAdd            *BotWhoCanAdd      `json:"who_can_add,omitempty"`
	CanEdit              []BotCanEdit       `json:"can_edit,omitempty"`
	SingleChat           *bool              `json:"single_chat,omitempty"`
	Kind                 *BotWebhookKind    `json:"kind,omitempty"`
	UnfurlDomains        []string           `json:"unfurl_domains,omitempty"`
	NullFields           []string           `json:"-"` // fields to send as null: Kind
}

// MarshalJSON leaves out every optional field that is not set. A field named
// in NullFields goes out as null, whatever value it holds.
func (m BotUpdateRequestWebhook) MarshalJSON() ([]byte, error) {
	type Alias BotUpdateRequestWebhook
	data, err := json.Marshal(Alias(m))
	if err != nil {
		return nil, err
	}
	var raw map[string]json.RawMessage
	if err := json.Unmarshal(data, &raw); err != nil {
		return nil, err
	}
	if m.Events != nil {
		if raw["events"], err = json.Marshal(m.Events); err != nil {
			return nil, err
		}
	}
	if m.Commands != nil {
		if raw["commands"], err = json.Marshal(m.Commands); err != nil {
			return nil, err
		}
	}
	if m.Scopes != nil {
		if raw["scopes"], err = json.Marshal(m.Scopes); err != nil {
			return nil, err
		}
	}
	if m.CanEdit != nil {
		if raw["can_edit"], err = json.Marshal(m.CanEdit); err != nil {
			return nil, err
		}
	}
	if m.UnfurlDomains != nil {
		if raw["unfurl_domains"], err = json.Marshal(m.UnfurlDomains); err != nil {
			return nil, err
		}
	}
	for _, name := range m.NullFields {
		switch name {
		case "Kind":
			raw["kind"] = json.RawMessage("null")
		default:
			return nil, fmt.Errorf("BotUpdateRequestWebhook: field %q cannot be sent as null", name)
		}
	}
	return json.Marshal(raw)
}

type BotUpdateRequest struct {
	Webhook     *BotUpdateRequestWebhook `json:"webhook,omitempty"`
	OAuthClient *BotOAuthClientRequest   `json:"oauth_client,omitempty"`
	Promo       *BotPromoRequest         `json:"promo,omitempty"`
	NullFields  []string                 `json:"-"` // fields to send as null: OAuthClient
}

// MarshalJSON leaves out every optional field that is not set. A field named
// in NullFields goes out as null, whatever value it holds.
func (m BotUpdateRequest) MarshalJSON() ([]byte, error) {
	type Alias BotUpdateRequest
	data, err := json.Marshal(Alias(m))
	if err != nil {
		return nil, err
	}
	var raw map[string]json.RawMessage
	if err := json.Unmarshal(data, &raw); err != nil {
		return nil, err
	}
	for _, name := range m.NullFields {
		switch name {
		case "OAuthClient":
			raw["oauth_client"] = json.RawMessage("null")
		default:
			return nil, fmt.Errorf("BotUpdateRequest: field %q cannot be sent as null", name)
		}
	}
	return json.Marshal(raw)
}

type BotWebhook struct {
	Name                 string            `json:"name"`
	Nickname             string            `json:"nickname"`
	Events               []BotEventName    `json:"events"`
	TriggerOn            BotTriggerOn      `json:"trigger_on"`
	Commands             []string          `json:"commands"`
	Scopes               []string          `json:"scopes"`
	TemplateEngine       BotTemplateEngine `json:"template_engine"`
	LinkPreviewEnabled   bool              `json:"link_preview_enabled"`
	IgnoreSelfMessages   bool              `json:"ignore_self_messages"`
	EventsHistoryEnabled bool              `json:"events_history_enabled"`
	SingleChat           bool              `json:"single_chat"`
	CanEdit              []BotCanEdit      `json:"can_edit"`
	WhoCanAdd            BotWhoCanAdd      `json:"who_can_add"`
	UnfurlDomains        []string          `json:"unfurl_domains"`
	OutgoingURL          *string           `json:"outgoing_url"`
	Template             *string           `json:"template"`
	ChallengeKey         *string           `json:"challenge_key"`
	Kind                 *BotWebhookKind   `json:"kind"`
	LastRequestAt        *string           `json:"last_request_at"`
	URL                  *string           `json:"url,omitempty"`
	SecretToken          *string           `json:"secret_token,omitempty"`
	LastRequestBody      *string           `json:"last_request_body,omitempty"`
}

type BotWebhookSelfUpdateRequestWebhook struct {
	OutgoingURL string `json:"outgoing_url"`
}

type BotWebhookSelfUpdateRequest struct {
	Webhook BotWebhookSelfUpdateRequestWebhook `json:"webhook"`
}

type Button struct {
	Text string  `json:"text"`
	URL  *string `json:"url,omitempty"`
	Data *string `json:"data,omitempty"`
}

type ButtonWebhookPayload struct {
	Type             string `json:"type"` // always "button"
	Event            string `json:"event"` // always "click"
	MessageID        int32  `json:"message_id"`
	TriggerID        string `json:"trigger_id"`
	Data             string `json:"data"`
	UserID           int32  `json:"user_id"`
	ChatID           int32  `json:"chat_id"`
	WebhookTimestamp int32  `json:"webhook_timestamp"`
}

type Chat struct {
	ID            int32      `json:"id"`
	Name          string     `json:"name"`
	CreatedAt     time.Time  `json:"created_at"`
	OwnerID       int32      `json:"owner_id"`
	MemberIDs     []int32    `json:"member_ids"`
	GroupTagIDs   []int32    `json:"group_tag_ids"`
	Channel       bool       `json:"channel"`
	Archived      bool       `json:"archived"`
	Personal      bool       `json:"personal"`
	Public        bool       `json:"public"`
	LastMessageAt time.Time  `json:"last_message_at"`
	MeetRoomURL   string     `json:"meet_room_url"`
	AvatarURL     *string    `json:"avatar_url"`
	ReadState     *ReadState `json:"read_state,omitempty"`
}

type ChatCreateRequestChat struct {
	Name        string  `json:"name"`
	MemberIDs   []int32 `json:"member_ids,omitempty"`
	GroupTagIDs []int32 `json:"group_tag_ids,omitempty"`
	Channel     *bool   `json:"channel,omitempty"`
	Public      *bool   `json:"public,omitempty"`
}

func (m ChatCreateRequestChat) MarshalJSON() ([]byte, error) {
	type Alias ChatCreateRequestChat
	data, err := json.Marshal(Alias(m))
	if err != nil {
		return nil, err
	}
	var raw map[string]json.RawMessage
	if err := json.Unmarshal(data, &raw); err != nil {
		return nil, err
	}
	if m.MemberIDs != nil {
		if raw["member_ids"], err = json.Marshal(m.MemberIDs); err != nil {
			return nil, err
		}
	}
	if m.GroupTagIDs != nil {
		if raw["group_tag_ids"], err = json.Marshal(m.GroupTagIDs); err != nil {
			return nil, err
		}
	}
	return json.Marshal(raw)
}

type ChatCreateRequest struct {
	Chat ChatCreateRequestChat `json:"chat"`
}

type ChatExport struct {
	ID int32 `json:"id"`
}

type ChatMemberWebhookPayload struct {
	Type             string          `json:"type"` // always "chat_member"
	Event            MemberEventType `json:"event"`
	ChatID           int32           `json:"chat_id"`
	UserIDs          []int32         `json:"user_ids"`
	CreatedAt        time.Time       `json:"created_at"`
	WebhookTimestamp int32           `json:"webhook_timestamp"`
	ThreadID         *int32          `json:"thread_id,omitempty"`
}

type ChatReadPosition struct {
	LastReadMessageID *int32 `json:"last_read_message_id"`
}

type ChatUpdateRequestChat struct {
	Name   *string `json:"name,omitempty"`
	Public *bool   `json:"public,omitempty"`
}

type ChatUpdateRequest struct {
	Chat ChatUpdateRequestChat `json:"chat"`
}

type Company struct {
	ID                     int32                   `json:"id"`
	Name                   string                  `json:"name"`
	OwnerID                int32                   `json:"owner_id"`
	ShowPersonalData       bool                    `json:"show_personal_data"`
	UseGlobalThreads       bool                    `json:"use_global_threads"`
	IntegrationsManagement CompanyManagementAccess `json:"integrations_management"`
	ApiManagement          CompanyManagementAccess `json:"api_management"`
	Plan                   string                  `json:"plan"`
	ExportPersonalChats    *bool                   `json:"export_personal_chats,omitempty"`
}

type CompanyBotResponse struct {
	ID          int32             `json:"id"`
	Webhook     CompanyBotWebhook `json:"webhook"`
	OAuthClient *BotOAuthClient   `json:"oauth_client"`
}

type CompanyBotWebhook struct {
	Name                 string             `json:"name"`
	Nickname             string             `json:"nickname"`
	OutgoingURL          *string            `json:"outgoing_url"`
	Events               []BotEventName     `json:"events"`
	TriggerOn            *BotTriggerOn      `json:"trigger_on"`
	Commands             []string           `json:"commands"`
	Scopes               []string           `json:"scopes"`
	Template             *string            `json:"template"`
	TemplateEngine       *BotTemplateEngine `json:"template_engine"`
	ChallengeKey         *string            `json:"challenge_key"`
	LinkPreviewEnabled   *bool              `json:"link_preview_enabled"`
	IgnoreSelfMessages   *bool              `json:"ignore_self_messages"`
	EventsHistoryEnabled *bool              `json:"events_history_enabled"`
	SingleChat           *bool              `json:"single_chat"`
	CanEdit              []BotCanEdit       `json:"can_edit"`
	WhoCanAdd            *BotWhoCanAdd      `json:"who_can_add"`
}

type CompanyMemberWebhookPayload struct {
	Type             string        `json:"type"` // always "company_member"
	Event            UserEventType `json:"event"`
	UserIDs          []int32       `json:"user_ids"`
	CreatedAt        time.Time     `json:"created_at"`
	WebhookTimestamp int32         `json:"webhook_timestamp"`
}

type CompanyUpdateRequest struct {
	Name             *string `json:"name,omitempty"`
	ShowPersonalData *bool   `json:"show_personal_data,omitempty"`
	UseGlobalThreads *bool   `json:"use_global_threads,omitempty"`
}

type CustomProperty struct {
	ID       int32                  `json:"id"`
	Name     string                 `json:"name"`
	DataType CustomPropertyDataType `json:"data_type"`
	Value    *string                `json:"value"`
}

type CustomPropertyDefinition struct {
	ID       int32                  `json:"id"`
	Name     string                 `json:"name"`
	DataType CustomPropertyDataType `json:"data_type"`
}

type Draft struct {
	ID              int32              `json:"id"`
	Content         string             `json:"content"`
	Files           []File             `json:"files"`
	CreatedAt       time.Time          `json:"created_at"`
	UpdatedAt       time.Time          `json:"updated_at"`
	EntityType      *MessageEntityType `json:"entity_type"`
	EntityID        *int32             `json:"entity_id"`
	ChatID          *int32             `json:"chat_id"`
	ParentMessageID *int32             `json:"parent_message_id"`
	VoiceContent    *VoiceContent      `json:"voice_content"`
	Schedule        *DraftSchedule     `json:"schedule"`
	NextSendAt      *string            `json:"next_send_at"`
}

type DraftCreateRequestDraft struct {
	EntityType      MessageEntityType     `json:"entity_type"`
	EntityID        int32                 `json:"entity_id"`
	Content         *string               `json:"content,omitempty"`
	ParentMessageID *int32                `json:"parent_message_id,omitempty"`
	Files           []DraftFileRequest    `json:"files,omitempty"`
	Schedule        *DraftScheduleRequest `json:"schedule,omitempty"`
	NullFields      []string              `json:"-"` // fields to send as null: ParentMessageID, Schedule
}

// MarshalJSON leaves out every optional field that is not set. A field named
// in NullFields goes out as null, whatever value it holds.
func (m DraftCreateRequestDraft) MarshalJSON() ([]byte, error) {
	type Alias DraftCreateRequestDraft
	data, err := json.Marshal(Alias(m))
	if err != nil {
		return nil, err
	}
	var raw map[string]json.RawMessage
	if err := json.Unmarshal(data, &raw); err != nil {
		return nil, err
	}
	if m.Files != nil {
		if raw["files"], err = json.Marshal(m.Files); err != nil {
			return nil, err
		}
	}
	for _, name := range m.NullFields {
		switch name {
		case "ParentMessageID":
			raw["parent_message_id"] = json.RawMessage("null")
		case "Schedule":
			raw["schedule"] = json.RawMessage("null")
		default:
			return nil, fmt.Errorf("DraftCreateRequestDraft: field %q cannot be sent as null", name)
		}
	}
	return json.Marshal(raw)
}

type DraftCreateRequest struct {
	Draft DraftCreateRequestDraft `json:"draft"`
}

type DraftFileRequest struct {
	Key        string    `json:"key"`
	Name       string    `json:"name"`
	ID         *int32    `json:"id,omitempty"`
	FileType   *FileType `json:"file_type,omitempty"`
	Size       *int64    `json:"size,omitempty"`
	Width      *int32    `json:"width,omitempty"`
	Height     *int32    `json:"height,omitempty"`
	DurationMs *int32    `json:"duration_ms,omitempty"`
	Waveform   *string   `json:"waveform,omitempty"`
}

type DraftRepetition struct {
	Interval DraftRepetitionInterval `json:"interval"`
	Days     []int32                 `json:"days,omitempty"`
	NthDay   *int32                  `json:"nth_day,omitempty"`
}

func (m DraftRepetition) MarshalJSON() ([]byte, error) {
	type Alias DraftRepetition
	data, err := json.Marshal(Alias(m))
	if err != nil {
		return nil, err
	}
	var raw map[string]json.RawMessage
	if err := json.Unmarshal(data, &raw); err != nil {
		return nil, err
	}
	if m.Days != nil {
		if raw["days"], err = json.Marshal(m.Days); err != nil {
			return nil, err
		}
	}
	return json.Marshal(raw)
}

type DraftRepetitionRequest struct {
	Interval   DraftRepetitionInterval `json:"interval"`
	Days       []int32                 `json:"days,omitempty"`
	NthDay     *int32                  `json:"nth_day,omitempty"`
	NullFields []string                `json:"-"` // fields to send as null: NthDay
}

// MarshalJSON leaves out every optional field that is not set. A field named
// in NullFields goes out as null, whatever value it holds.
func (m DraftRepetitionRequest) MarshalJSON() ([]byte, error) {
	type Alias DraftRepetitionRequest
	data, err := json.Marshal(Alias(m))
	if err != nil {
		return nil, err
	}
	var raw map[string]json.RawMessage
	if err := json.Unmarshal(data, &raw); err != nil {
		return nil, err
	}
	if m.Days != nil {
		if raw["days"], err = json.Marshal(m.Days); err != nil {
			return nil, err
		}
	}
	for _, name := range m.NullFields {
		switch name {
		case "NthDay":
			raw["nth_day"] = json.RawMessage("null")
		default:
			return nil, fmt.Errorf("DraftRepetitionRequest: field %q cannot be sent as null", name)
		}
	}
	return json.Marshal(raw)
}

type DraftSchedule struct {
	StartDate  time.Time       `json:"start_date"`
	Repetition DraftRepetition `json:"repetition"`
	EndDate    *string         `json:"end_date"`
}

type DraftScheduleRequest struct {
	StartDate  time.Time              `json:"start_date"`
	Repetition DraftRepetitionRequest `json:"repetition"`
	EndDate    *string                `json:"end_date,omitempty"`
	NullFields []string               `json:"-"` // fields to send as null: EndDate
}

// MarshalJSON leaves out every optional field that is not set. A field named
// in NullFields goes out as null, whatever value it holds.
func (m DraftScheduleRequest) MarshalJSON() ([]byte, error) {
	type Alias DraftScheduleRequest
	data, err := json.Marshal(Alias(m))
	if err != nil {
		return nil, err
	}
	var raw map[string]json.RawMessage
	if err := json.Unmarshal(data, &raw); err != nil {
		return nil, err
	}
	for _, name := range m.NullFields {
		switch name {
		case "EndDate":
			raw["end_date"] = json.RawMessage("null")
		default:
			return nil, fmt.Errorf("DraftScheduleRequest: field %q cannot be sent as null", name)
		}
	}
	return json.Marshal(raw)
}

type DraftUpdateRequestDraft struct {
	Content         *string               `json:"content,omitempty"`
	ParentMessageID *int32                `json:"parent_message_id,omitempty"`
	Files           []DraftFileRequest    `json:"files,omitempty"`
	Schedule        *DraftScheduleRequest `json:"schedule,omitempty"`
	NullFields      []string              `json:"-"` // fields to send as null: ParentMessageID, Schedule
}

// MarshalJSON leaves out every optional field that is not set. A field named
// in NullFields goes out as null, whatever value it holds.
func (m DraftUpdateRequestDraft) MarshalJSON() ([]byte, error) {
	type Alias DraftUpdateRequestDraft
	data, err := json.Marshal(Alias(m))
	if err != nil {
		return nil, err
	}
	var raw map[string]json.RawMessage
	if err := json.Unmarshal(data, &raw); err != nil {
		return nil, err
	}
	if m.Files != nil {
		if raw["files"], err = json.Marshal(m.Files); err != nil {
			return nil, err
		}
	}
	for _, name := range m.NullFields {
		switch name {
		case "ParentMessageID":
			raw["parent_message_id"] = json.RawMessage("null")
		case "Schedule":
			raw["schedule"] = json.RawMessage("null")
		default:
			return nil, fmt.Errorf("DraftUpdateRequestDraft: field %q cannot be sent as null", name)
		}
	}
	return json.Marshal(raw)
}

type DraftUpdateRequest struct {
	Draft DraftUpdateRequestDraft `json:"draft"`
}

type ExportRequest struct {
	StartAt       string  `json:"start_at"`
	EndAt         string  `json:"end_at"`
	WebhookURL    *string `json:"webhook_url,omitempty"`
	ChatIDs       []int32 `json:"chat_ids,omitempty"`
	SkipChatsFile *bool   `json:"skip_chats_file,omitempty"`
}

func (m ExportRequest) MarshalJSON() ([]byte, error) {
	type Alias ExportRequest
	data, err := json.Marshal(Alias(m))
	if err != nil {
		return nil, err
	}
	var raw map[string]json.RawMessage
	if err := json.Unmarshal(data, &raw); err != nil {
		return nil, err
	}
	if m.ChatIDs != nil {
		if raw["chat_ids"], err = json.Marshal(m.ChatIDs); err != nil {
			return nil, err
		}
	}
	return json.Marshal(raw)
}

type ExportWebhookPayload struct {
	Type      string    `json:"type"` // always "export"
	Event     string    `json:"event"` // always "ready"
	ExportID  int32     `json:"export_id"`
	CreatedAt time.Time `json:"created_at"`
}

type File struct {
	ID         int32    `json:"id"`
	Key        string   `json:"key"`
	Name       string   `json:"name"`
	FileType   FileType `json:"file_type"`
	URL        string   `json:"url"`
	Width      *int32   `json:"width,omitempty"`
	Height     *int32   `json:"height,omitempty"`
	DurationMs *int32   `json:"duration_ms,omitempty"`
}

type FileUploadRequest struct {
	ContentDisposition string    `json:"Content-Disposition"`
	Policy             string    `json:"policy"`
	XAMZCredential     string    `json:"x-amz-credential"`
	XAMZAlgorithm      string    `json:"x-amz-algorithm"`
	XAMZDate           string    `json:"x-amz-date"`
	XAMZSignature      string    `json:"x-amz-signature"`
	Key                string    `json:"key"`
	File               io.Reader `json:"file"`
	ACL                *string   `json:"acl,omitempty"`
	Bucket             *string   `json:"bucket,omitempty"`
}

type Forwarding struct {
	OriginalMessageID          int32     `json:"original_message_id"`
	OriginalChatID             int32     `json:"original_chat_id"`
	AuthorID                   int32     `json:"author_id"`
	OriginalCreatedAt          time.Time `json:"original_created_at"`
	OriginalThreadID           *int32    `json:"original_thread_id"`
	OriginalThreadMessageID    *int32    `json:"original_thread_message_id"`
	OriginalThreadParentChatID *int32    `json:"original_thread_parent_chat_id"`
}

type GroupTag struct {
	ID         int32  `json:"id"`
	Name       string `json:"name"`
	UsersCount int32  `json:"users_count"`
}

type GroupTagRequestGroupTag struct {
	Name string `json:"name"`
}

type GroupTagRequest struct {
	GroupTag GroupTagRequestGroupTag `json:"group_tag"`
}

type ImportantMessageRequest struct {
	MessageID int32 `json:"message_id"`
}

type InviteLink struct {
	URL       string    `json:"url"`
	ExpiresAt time.Time `json:"expires_at"`
}

type LinkPreviewImage struct {
	Key  string `json:"key"`
	Name string `json:"name"`
	Size *int32 `json:"size,omitempty"`
}

type LinkPreview struct {
	Title       string            `json:"title"`
	Description string            `json:"description"`
	ImageURL    *string           `json:"image_url,omitempty"`
	Image       *LinkPreviewImage `json:"image,omitempty"`
}

type LinkPreviewsRequest struct {
	LinkPreviews map[string]LinkPreview `json:"link_previews"`
}

type LinkSharedWebhookPayload struct {
	Type             string                `json:"type"` // always "message"
	Event            string                `json:"event"` // always "link_shared"
	ChatID           int32                 `json:"chat_id"`
	MessageID        int32                 `json:"message_id"`
	Links            []WebhookLink         `json:"links"`
	UserID           int32                 `json:"user_id"`
	EntityType       MessageEntityType     `json:"entity_type"`
	CreatedAt        time.Time             `json:"created_at"`
	WebhookTimestamp int32                 `json:"webhook_timestamp"`
	EntityID         *int32                `json:"entity_id"`
	Thread           *WebhookMessageThread `json:"thread"`
	Source           *MessageSource        `json:"source,omitempty"`
	Application      *MessageApplication   `json:"application,omitempty"`
}

type MarkChatUnreadRequest struct {
	MessageID *int32 `json:"message_id,omitempty"`
}

type MessageThread struct {
	ID     int64 `json:"id"`
	ChatID int64 `json:"chat_id"`
}

type Message struct {
	ID               int32               `json:"id"`
	EntityType       MessageEntityType   `json:"entity_type"`
	EntityID         int32               `json:"entity_id"`
	ChatID           int32               `json:"chat_id"`
	RootChatID       int32               `json:"root_chat_id"`
	Content          string              `json:"content"`
	UserID           int32               `json:"user_id"`
	CreatedAt        time.Time           `json:"created_at"`
	URL              string              `json:"url"`
	Files            []File              `json:"files"`
	Important        bool                `json:"important"`
	VoiceContent     *VoiceContent       `json:"voice_content"`
	Buttons          [][]Button          `json:"buttons"`
	Widget           *MessageWidget      `json:"widget"`
	Thread           *MessageThread      `json:"thread"`
	Forwarding       *Forwarding         `json:"forwarding"`
	ParentMessageID  *int32              `json:"parent_message_id"`
	DisplayAvatarURL *string             `json:"display_avatar_url,omitempty"`
	DisplayName      *string             `json:"display_name,omitempty"`
	ChangedAt        *string             `json:"changed_at"`
	DeletedAt        *string             `json:"deleted_at"`
	Source           *MessageSource      `json:"source"`
	Application      *MessageApplication `json:"application"`
}

type MessageApplication struct {
	ID   int32  `json:"id"`
	Name string `json:"name"`
}

type MessageCreateRequestFile struct {
	Key        string    `json:"key"`
	Name       string    `json:"name"`
	FileType   *FileType `json:"file_type,omitempty"`
	Size       *int64    `json:"size,omitempty"`
	Width      *int32    `json:"width,omitempty"`
	Height     *int32    `json:"height,omitempty"`
	DurationMs *int32    `json:"duration_ms,omitempty"`
	Waveform   *string   `json:"waveform,omitempty"`
}

type MessageCreateRequestMessage struct {
	EntityID           int32                      `json:"entity_id"`
	EntityType         *MessageEntityType         `json:"entity_type,omitempty"`
	Content            *string                    `json:"content,omitempty"`
	Files              []MessageCreateRequestFile `json:"files,omitempty"`
	Buttons            [][]Button                 `json:"buttons,omitempty"`
	Widget             *MessageWidgetRequest      `json:"widget,omitempty"`
	ParentMessageID    *int32                     `json:"parent_message_id,omitempty"`
	DisplayAvatarURL   *string                    `json:"display_avatar_url,omitempty"`
	DisplayName        *string                    `json:"display_name,omitempty"`
	SkipInviteMentions *bool                      `json:"skip_invite_mentions,omitempty"`
}

func (m MessageCreateRequestMessage) MarshalJSON() ([]byte, error) {
	type Alias MessageCreateRequestMessage
	data, err := json.Marshal(Alias(m))
	if err != nil {
		return nil, err
	}
	var raw map[string]json.RawMessage
	if err := json.Unmarshal(data, &raw); err != nil {
		return nil, err
	}
	if m.Files != nil {
		if raw["files"], err = json.Marshal(m.Files); err != nil {
			return nil, err
		}
	}
	if m.Buttons != nil {
		if raw["buttons"], err = json.Marshal(m.Buttons); err != nil {
			return nil, err
		}
	}
	return json.Marshal(raw)
}

type MessageCreateRequest struct {
	Message     MessageCreateRequestMessage `json:"message"`
	LinkPreview *bool                       `json:"link_preview,omitempty"`
}

type MessageHistoryFile struct {
	ID       *int32    `json:"id,omitempty"`
	Name     *string   `json:"name,omitempty"`
	FileType *FileType `json:"file_type,omitempty"`
	Size     *int64    `json:"size,omitempty"`
}

type MessageHistoryMessage struct {
	ID           int32     `json:"id"`
	ChatID       int32     `json:"chat_id"`
	UserID       int32     `json:"user_id"`
	CreatedAt    time.Time `json:"created_at"`
	ThreadChatID *int32    `json:"thread_chat_id"`
	AuthorID     *int32    `json:"author_id"`
	DeletedAt    *string   `json:"deleted_at"`
}

type MessageHistoryMeta struct {
	HistoryIsPartial bool `json:"history_is_partial"`
	Truncated        bool `json:"truncated"`
}

type MessageHistoryResponse struct {
	Message MessageHistoryMessage `json:"message"`
	Data    []MessageHistoryState `json:"data"`
	Meta    MessageHistoryMeta    `json:"meta"`
}

type MessageHistoryState struct {
	Action                MessageHistoryAction          `json:"action"`
	DlpMasked             bool                          `json:"dlp_masked"`
	Files                 []MessageHistoryFile          `json:"files"`
	VersionID             *int64                        `json:"version_id"`
	EditorID              *int32                        `json:"editor_id"`
	ChangedAt             *string                       `json:"changed_at"`
	Source                *MessageHistorySource         `json:"source"`
	Text                  *string                       `json:"text"`
	TextUnavailableReason *MessageTextUnavailableReason `json:"text_unavailable_reason"`
	Content               *string                       `json:"content"`
}

type MessageUpdateRequestFile struct {
	Key        string    `json:"key"`
	Name       string    `json:"name"`
	FileType   *FileType `json:"file_type,omitempty"`
	Size       *int64    `json:"size,omitempty"`
	Width      *int32    `json:"width,omitempty"`
	Height     *int32    `json:"height,omitempty"`
	DurationMs *int32    `json:"duration_ms,omitempty"`
	Waveform   *string   `json:"waveform,omitempty"`
}

type MessageUpdateRequestMessage struct {
	Content          *string                    `json:"content,omitempty"`
	Files            []MessageUpdateRequestFile `json:"files,omitempty"`
	Buttons          [][]Button                 `json:"buttons,omitempty"`
	Widget           *MessageWidgetRequest      `json:"widget,omitempty"`
	DisplayAvatarURL *string                    `json:"display_avatar_url,omitempty"`
	DisplayName      *string                    `json:"display_name,omitempty"`
	NullFields       []string                   `json:"-"` // fields to send as null: Widget
}

// MarshalJSON leaves out every optional field that is not set. A field named
// in NullFields goes out as null, whatever value it holds.
func (m MessageUpdateRequestMessage) MarshalJSON() ([]byte, error) {
	type Alias MessageUpdateRequestMessage
	data, err := json.Marshal(Alias(m))
	if err != nil {
		return nil, err
	}
	var raw map[string]json.RawMessage
	if err := json.Unmarshal(data, &raw); err != nil {
		return nil, err
	}
	if m.Files != nil {
		if raw["files"], err = json.Marshal(m.Files); err != nil {
			return nil, err
		}
	}
	if m.Buttons != nil {
		if raw["buttons"], err = json.Marshal(m.Buttons); err != nil {
			return nil, err
		}
	}
	for _, name := range m.NullFields {
		switch name {
		case "Widget":
			raw["widget"] = json.RawMessage("null")
		default:
			return nil, fmt.Errorf("MessageUpdateRequestMessage: field %q cannot be sent as null", name)
		}
	}
	return json.Marshal(raw)
}

type MessageUpdateRequest struct {
	Message MessageUpdateRequestMessage `json:"message"`
}

type MessageWebhookPayload struct {
	Type             string                `json:"type"` // always "message"
	ID               int32                 `json:"id"`
	Event            WebhookEventType      `json:"event"`
	EntityType       MessageEntityType     `json:"entity_type"`
	EntityID         int32                 `json:"entity_id"`
	Content          string                `json:"content"`
	UserID           int32                 `json:"user_id"`
	CreatedAt        time.Time             `json:"created_at"`
	URL              string                `json:"url"`
	ChatID           int32                 `json:"chat_id"`
	WebhookTimestamp int32                 `json:"webhook_timestamp"`
	ChangedAt        *string               `json:"changed_at,omitempty"`
	ParentMessageID  *int32                `json:"parent_message_id,omitempty"`
	Thread           *WebhookMessageThread `json:"thread,omitempty"`
	Source           *MessageSource        `json:"source,omitempty"`
	Application      *MessageApplication   `json:"application,omitempty"`
}

type MessageWidget struct {
	AppID  string         `json:"app_id"`
	Name   string         `json:"name"`
	Args   map[string]any `json:"args"`
	Height int32          `json:"height"`
	Path   *string        `json:"path"`
}

type MessageWidgetRequest struct {
	AppID  string         `json:"app_id"`
	Name   string         `json:"name"`
	Args   map[string]any `json:"args,omitempty"`
	Height *int32         `json:"height,omitempty"`
	Path   *string        `json:"path,omitempty"`
}

func (m MessageWidgetRequest) MarshalJSON() ([]byte, error) {
	type Alias MessageWidgetRequest
	data, err := json.Marshal(Alias(m))
	if err != nil {
		return nil, err
	}
	var raw map[string]json.RawMessage
	if err := json.Unmarshal(data, &raw); err != nil {
		return nil, err
	}
	if m.Args != nil {
		if raw["args"], err = json.Marshal(m.Args); err != nil {
			return nil, err
		}
	}
	return json.Marshal(raw)
}

type OAuthError struct {
	Err              OAuthErrorCode `json:"error"`
	ErrorDescription string         `json:"error_description"`
}

func (e *OAuthError) Error() string {
	if e.Err != "" {
		return string(e.Err)
	}
	return "oauth error"
}

type OAuthRevokeRequest struct {
	Token         string              `json:"token"`
	TokenTypeHint *OAuthTokenTypeHint `json:"token_type_hint,omitempty"`
	ClientID      *string             `json:"client_id,omitempty"`
	ClientSecret  *string             `json:"client_secret,omitempty"`
}

type OAuthToken struct {
	AccessToken  string `json:"access_token"`
	TokenType    string `json:"token_type"` // always "Bearer"
	RefreshToken string `json:"refresh_token"`
	Scope        string `json:"scope"`
	CreatedAt    int64  `json:"created_at"`
}

type OAuthTokenRequest struct {
	GrantType    string  `json:"grant_type"` // always "authorization_code"
	Code         string  `json:"code"`
	RedirectUri  string  `json:"redirect_uri"`
	ClientID     *string `json:"client_id,omitempty"`
	ClientSecret *string `json:"client_secret,omitempty"`
	CodeVerifier *string `json:"code_verifier,omitempty"`
}

type OpenViewRequestView struct {
	Title      string           `json:"title"`
	Blocks     []ViewBlockUnion `json:"blocks"`
	CloseText  *string          `json:"close_text,omitempty"`
	SubmitText *string          `json:"submit_text,omitempty"`
}

type OpenViewRequest struct {
	Type            string              `json:"type"` // always "modal"
	TriggerID       string              `json:"trigger_id"`
	View            OpenViewRequestView `json:"view"`
	PrivateMetadata *string             `json:"private_metadata,omitempty"`
	CallbackID      *string             `json:"callback_id,omitempty"`
}

type OpenViewResult struct {
	Success bool `json:"success"`
}

type PachcaApp struct {
	ID          string     `json:"id"`
	Name        string     `json:"name"`
	Icon        *string    `json:"icon"`
	BotID       *int64     `json:"bot_id,omitempty"`
	AvatarURL   *string    `json:"avatar_url"`
	Listed      *bool      `json:"listed,omitempty"`
	CreatedByID *int64     `json:"created_by_id,omitempty"`
	Version     *int32     `json:"version,omitempty"`
	Hash        *string    `json:"hash,omitempty"`
	CreatedAt   *time.Time `json:"created_at,omitempty"`
}

type PaginationMetaPaginate struct {
	NextPage string  `json:"next_page"`
	PrevPage *string `json:"prev_page,omitempty"`
	HasNext  *bool   `json:"has_next,omitempty"`
	HasPrev  *bool   `json:"has_prev,omitempty"`
}

type PaginationMeta struct {
	Paginate PaginationMetaPaginate `json:"paginate"`
}

type ProfileUpdateRequestCustomProperty struct {
	ID    int32  `json:"id"`
	Value string `json:"value"`
}

type ProfileUpdateRequestUser struct {
	FirstName        *string                              `json:"first_name,omitempty"`
	LastName         *string                              `json:"last_name,omitempty"`
	PhoneNumber      *string                              `json:"phone_number,omitempty"`
	Nickname         *string                              `json:"nickname,omitempty"`
	Department       *string                              `json:"department,omitempty"`
	Title            *string                              `json:"title,omitempty"`
	TimeZone         *string                              `json:"time_zone,omitempty"`
	CustomProperties []ProfileUpdateRequestCustomProperty `json:"custom_properties,omitempty"`
}

func (m ProfileUpdateRequestUser) MarshalJSON() ([]byte, error) {
	type Alias ProfileUpdateRequestUser
	data, err := json.Marshal(Alias(m))
	if err != nil {
		return nil, err
	}
	var raw map[string]json.RawMessage
	if err := json.Unmarshal(data, &raw); err != nil {
		return nil, err
	}
	if m.CustomProperties != nil {
		if raw["custom_properties"], err = json.Marshal(m.CustomProperties); err != nil {
			return nil, err
		}
	}
	return json.Marshal(raw)
}

type ProfileUpdateRequest struct {
	User ProfileUpdateRequestUser `json:"user"`
}

type Reaction struct {
	UserID    int32     `json:"user_id"`
	CreatedAt time.Time `json:"created_at"`
	Code      string    `json:"code"`
	Name      string    `json:"name"`
}

type ReactionRequest struct {
	Code string  `json:"code"`
	Name *string `json:"name,omitempty"`
}

type ReactionWebhookPayload struct {
	Type             string            `json:"type"` // always "reaction"
	Event            ReactionEventType `json:"event"`
	MessageID        int32             `json:"message_id"`
	Code             string            `json:"code"`
	Name             string            `json:"name"`
	UserID           int32             `json:"user_id"`
	CreatedAt        time.Time         `json:"created_at"`
	WebhookTimestamp int32             `json:"webhook_timestamp"`
	ChatID           *int32            `json:"chat_id"`
}

type ReadState struct {
	Status             ReadStateStatus `json:"status"`
	LastReadMessageID  *int64          `json:"last_read_message_id,omitempty"`
	LastMessageID      *int64          `json:"last_message_id,omitempty"`
	UnreadCount        *int32          `json:"unread_count,omitempty"`
	ManuallyUnread     *bool           `json:"manually_unread,omitempty"`
	HasUnreadMention   *bool           `json:"has_unread_mention,omitempty"`
	NotificationsMuted *bool           `json:"notifications_muted,omitempty"`
}

type SearchPaginationMetaPaginate struct {
	NextPage string `json:"next_page"`
	HasNext  bool   `json:"has_next"`
}

type SearchPaginationMeta struct {
	Total    int32                        `json:"total"`
	Paginate SearchPaginationMetaPaginate `json:"paginate"`
}

type StatusUpdateRequestStatus struct {
	Emoji       *string  `json:"emoji,omitempty"`
	Title       *string  `json:"title,omitempty"`
	ExpiresAt   *string  `json:"expires_at,omitempty"`
	IsAway      *bool    `json:"is_away,omitempty"`
	AwayMessage *string  `json:"away_message,omitempty"`
	NullFields  []string `json:"-"` // fields to send as null: ExpiresAt, AwayMessage
}

// MarshalJSON leaves out every optional field that is not set. A field named
// in NullFields goes out as null, whatever value it holds.
func (m StatusUpdateRequestStatus) MarshalJSON() ([]byte, error) {
	type Alias StatusUpdateRequestStatus
	data, err := json.Marshal(Alias(m))
	if err != nil {
		return nil, err
	}
	var raw map[string]json.RawMessage
	if err := json.Unmarshal(data, &raw); err != nil {
		return nil, err
	}
	for _, name := range m.NullFields {
		switch name {
		case "ExpiresAt":
			raw["expires_at"] = json.RawMessage("null")
		case "AwayMessage":
			raw["away_message"] = json.RawMessage("null")
		default:
			return nil, fmt.Errorf("StatusUpdateRequestStatus: field %q cannot be sent as null", name)
		}
	}
	return json.Marshal(raw)
}

type StatusUpdateRequest struct {
	Status StatusUpdateRequestStatus `json:"status"`
}

type SubmitViewResponseRequest struct {
	SubmitID string            `json:"submit_id"`
	Errors   map[string]string `json:"errors,omitempty"`
}

func (m SubmitViewResponseRequest) MarshalJSON() ([]byte, error) {
	type Alias SubmitViewResponseRequest
	data, err := json.Marshal(Alias(m))
	if err != nil {
		return nil, err
	}
	var raw map[string]json.RawMessage
	if err := json.Unmarshal(data, &raw); err != nil {
		return nil, err
	}
	if m.Errors != nil {
		if raw["errors"], err = json.Marshal(m.Errors); err != nil {
			return nil, err
		}
	}
	return json.Marshal(raw)
}

type SubmitViewResponseResult struct {
	Success bool `json:"success"`
}

type Task struct {
	ID               int32            `json:"id"`
	Kind             TaskKind         `json:"kind"`
	Content          string           `json:"content"`
	Priority         int32            `json:"priority"`
	UserID           int32            `json:"user_id"`
	Status           TaskStatus       `json:"status"`
	CreatedAt        time.Time        `json:"created_at"`
	PerformerIDs     []int32          `json:"performer_ids"`
	AllDay           bool             `json:"all_day"`
	CustomProperties []CustomProperty `json:"custom_properties"`
	DueAt            *string          `json:"due_at"`
	ChatID           *int32           `json:"chat_id"`
}

type TaskCreateRequestCustomProperty struct {
	ID    int32  `json:"id"`
	Value string `json:"value"`
}

type TaskCreateRequestTask struct {
	Kind             *TaskKind                         `json:"kind,omitempty"`
	Content          *string                           `json:"content,omitempty"`
	DueAt            *time.Time                        `json:"due_at,omitempty"`
	Priority         *int32                            `json:"priority,omitempty"`
	PerformerIDs     []int32                           `json:"performer_ids,omitempty"`
	ChatID           *int32                            `json:"chat_id,omitempty"`
	AllDay           *bool                             `json:"all_day,omitempty"`
	CustomProperties []TaskCreateRequestCustomProperty `json:"custom_properties,omitempty"`
}

func (m TaskCreateRequestTask) MarshalJSON() ([]byte, error) {
	type Alias TaskCreateRequestTask
	data, err := json.Marshal(Alias(m))
	if err != nil {
		return nil, err
	}
	var raw map[string]json.RawMessage
	if err := json.Unmarshal(data, &raw); err != nil {
		return nil, err
	}
	if m.PerformerIDs != nil {
		if raw["performer_ids"], err = json.Marshal(m.PerformerIDs); err != nil {
			return nil, err
		}
	}
	if m.CustomProperties != nil {
		if raw["custom_properties"], err = json.Marshal(m.CustomProperties); err != nil {
			return nil, err
		}
	}
	return json.Marshal(raw)
}

type TaskCreateRequest struct {
	Task TaskCreateRequestTask `json:"task"`
}

type TaskUpdateRequestCustomProperty struct {
	ID    int32  `json:"id"`
	Value string `json:"value"`
}

type TaskUpdateRequestTask struct {
	Kind             *TaskKind                         `json:"kind,omitempty"`
	Content          *string                           `json:"content,omitempty"`
	DueAt            *time.Time                        `json:"due_at,omitempty"`
	Priority         *int32                            `json:"priority,omitempty"`
	PerformerIDs     []int32                           `json:"performer_ids,omitempty"`
	Status           *TaskStatus                       `json:"status,omitempty"`
	AllDay           *bool                             `json:"all_day,omitempty"`
	DoneAt           *time.Time                        `json:"done_at,omitempty"`
	CustomProperties []TaskUpdateRequestCustomProperty `json:"custom_properties,omitempty"`
}

func (m TaskUpdateRequestTask) MarshalJSON() ([]byte, error) {
	type Alias TaskUpdateRequestTask
	data, err := json.Marshal(Alias(m))
	if err != nil {
		return nil, err
	}
	var raw map[string]json.RawMessage
	if err := json.Unmarshal(data, &raw); err != nil {
		return nil, err
	}
	if m.PerformerIDs != nil {
		if raw["performer_ids"], err = json.Marshal(m.PerformerIDs); err != nil {
			return nil, err
		}
	}
	if m.CustomProperties != nil {
		if raw["custom_properties"], err = json.Marshal(m.CustomProperties); err != nil {
			return nil, err
		}
	}
	return json.Marshal(raw)
}

type TaskUpdateRequest struct {
	Task TaskUpdateRequestTask `json:"task"`
}

type Thread struct {
	ID            int64      `json:"id"`
	ChatID        int64      `json:"chat_id"`
	UpdatedAt     time.Time  `json:"updated_at"`
	MessageID     *int64     `json:"message_id"`
	MessageChatID *int64     `json:"message_chat_id"`
	ReadState     *ReadState `json:"read_state,omitempty"`
}

type UpdateMemberRoleRequest struct {
	Role ChatMemberRole `json:"role"`
}

type UploadParams struct {
	ContentDisposition string  `json:"Content-Disposition"`
	Policy             string  `json:"policy"`
	XAMZCredential     string  `json:"x-amz-credential"`
	XAMZAlgorithm      string  `json:"x-amz-algorithm"`
	XAMZDate           string  `json:"x-amz-date"`
	XAMZSignature      string  `json:"x-amz-signature"`
	Key                string  `json:"key"`
	DirectURL          string  `json:"direct_url"`
	ACL                *string `json:"acl,omitempty"`
	Bucket             *string `json:"bucket,omitempty"`
}

type User struct {
	ID               int32            `json:"id"`
	Nickname         string           `json:"nickname"`
	Role             UserRole         `json:"role"`
	Suspended        bool             `json:"suspended"`
	InviteStatus     InviteStatus     `json:"invite_status"`
	ListTags         []string         `json:"list_tags"`
	CustomProperties []CustomProperty `json:"custom_properties"`
	Bot              bool             `json:"bot"`
	Sso              bool             `json:"sso"`
	CreatedAt        time.Time        `json:"created_at"`
	FirstName        *string          `json:"first_name"`
	LastName         *string          `json:"last_name"`
	Email            *string          `json:"email"`
	PhoneNumber      *string          `json:"phone_number"`
	Department       *string          `json:"department"`
	Title            *string          `json:"title"`
	InviterID        *int32           `json:"inviter_id"`
	UserStatus       *UserStatus      `json:"user_status"`
	LastActivityAt   *string          `json:"last_activity_at"`
	TimeZone         *string          `json:"time_zone"`
	ImageURL         *string          `json:"image_url"`
}

type UserCreateRequestCustomProperty struct {
	ID    int32  `json:"id"`
	Value string `json:"value"`
}

type UserCreateRequestUser struct {
	Email            string                            `json:"email"`
	FirstName        *string                           `json:"first_name,omitempty"`
	LastName         *string                           `json:"last_name,omitempty"`
	PhoneNumber      *string                           `json:"phone_number,omitempty"`
	Nickname         *string                           `json:"nickname,omitempty"`
	Department       *string                           `json:"department,omitempty"`
	Title            *string                           `json:"title,omitempty"`
	Role             *UserCreateRole                   `json:"role,omitempty"`
	Suspended        *bool                             `json:"suspended,omitempty"`
	ListTags         []string                          `json:"list_tags,omitempty"`
	ChatIDs          []int32                           `json:"chat_ids,omitempty"`
	CustomProperties []UserCreateRequestCustomProperty `json:"custom_properties,omitempty"`
}

func (m UserCreateRequestUser) MarshalJSON() ([]byte, error) {
	type Alias UserCreateRequestUser
	data, err := json.Marshal(Alias(m))
	if err != nil {
		return nil, err
	}
	var raw map[string]json.RawMessage
	if err := json.Unmarshal(data, &raw); err != nil {
		return nil, err
	}
	if m.ListTags != nil {
		if raw["list_tags"], err = json.Marshal(m.ListTags); err != nil {
			return nil, err
		}
	}
	if m.ChatIDs != nil {
		if raw["chat_ids"], err = json.Marshal(m.ChatIDs); err != nil {
			return nil, err
		}
	}
	if m.CustomProperties != nil {
		if raw["custom_properties"], err = json.Marshal(m.CustomProperties); err != nil {
			return nil, err
		}
	}
	return json.Marshal(raw)
}

type UserCreateRequest struct {
	User            UserCreateRequestUser `json:"user"`
	SkipEmailNotify *bool                 `json:"skip_email_notify,omitempty"`
}

type UserStatusAwayMessage struct {
	Text string `json:"text"`
}

type UserStatus struct {
	Emoji       string                 `json:"emoji"`
	Title       string                 `json:"title"`
	IsAway      bool                   `json:"is_away"`
	ExpiresAt   *string                `json:"expires_at"`
	AwayMessage *UserStatusAwayMessage `json:"away_message"`
}

type UserUpdateRequestCustomProperty struct {
	ID    int32  `json:"id"`
	Value string `json:"value"`
}

type UserUpdateRequestUser struct {
	FirstName        *string                           `json:"first_name,omitempty"`
	LastName         *string                           `json:"last_name,omitempty"`
	Email            *string                           `json:"email,omitempty"`
	PhoneNumber      *string                           `json:"phone_number,omitempty"`
	Nickname         *string                           `json:"nickname,omitempty"`
	Department       *string                           `json:"department,omitempty"`
	Title            *string                           `json:"title,omitempty"`
	Role             *UserRoleInput                    `json:"role,omitempty"`
	ChatIDs          []int32                           `json:"chat_ids,omitempty"`
	Suspended        *bool                             `json:"suspended,omitempty"`
	ListTags         []string                          `json:"list_tags,omitempty"`
	CustomProperties []UserUpdateRequestCustomProperty `json:"custom_properties,omitempty"`
}

func (m UserUpdateRequestUser) MarshalJSON() ([]byte, error) {
	type Alias UserUpdateRequestUser
	data, err := json.Marshal(Alias(m))
	if err != nil {
		return nil, err
	}
	var raw map[string]json.RawMessage
	if err := json.Unmarshal(data, &raw); err != nil {
		return nil, err
	}
	if m.ChatIDs != nil {
		if raw["chat_ids"], err = json.Marshal(m.ChatIDs); err != nil {
			return nil, err
		}
	}
	if m.ListTags != nil {
		if raw["list_tags"], err = json.Marshal(m.ListTags); err != nil {
			return nil, err
		}
	}
	if m.CustomProperties != nil {
		if raw["custom_properties"], err = json.Marshal(m.CustomProperties); err != nil {
			return nil, err
		}
	}
	return json.Marshal(raw)
}

type UserUpdateRequest struct {
	User UserUpdateRequestUser `json:"user"`
}

type VideoCallWebhookPayload struct {
	Type             string                   `json:"type"` // always "video_call"
	Event            VideoCallEventType       `json:"event"`
	VideoRoomID      int32                    `json:"video_room_id"`
	ChatID           int32                    `json:"chat_id"`
	OwnerID          int32                    `json:"owner_id"`
	WebhookTimestamp int32                    `json:"webhook_timestamp"`
	Thread           *WebhookVideoCallThread  `json:"thread,omitempty"`
	StartedAt        *string                  `json:"started_at,omitempty"`
	FinishedAt       *time.Time               `json:"finished_at,omitempty"`
	Duration         *int32                   `json:"duration,omitempty"`
	Members          []WebhookVideoCallMember `json:"members,omitempty"`
	RecordingID      *int32                   `json:"recording_id,omitempty"`
	FileID           *int32                   `json:"file_id,omitempty"`
	URL              *string                  `json:"url,omitempty"`
	Size             *int64                   `json:"size,omitempty"`
}

func (m VideoCallWebhookPayload) MarshalJSON() ([]byte, error) {
	type Alias VideoCallWebhookPayload
	data, err := json.Marshal(Alias(m))
	if err != nil {
		return nil, err
	}
	var raw map[string]json.RawMessage
	if err := json.Unmarshal(data, &raw); err != nil {
		return nil, err
	}
	if m.Members != nil {
		if raw["members"], err = json.Marshal(m.Members); err != nil {
			return nil, err
		}
	}
	return json.Marshal(raw)
}

type VideoRoomLink struct {
	ID                    int64  `json:"id"`
	URL                   string `json:"url"`
	ExternalGuestsAllowed bool   `json:"external_guests_allowed"`
}

type VideoRoomLinkCreateRequest struct {
	ExternalGuestsAllowed *bool `json:"external_guests_allowed,omitempty"`
}

type ViewBlock struct {
	Type        string     `json:"type"`
	Text        *string    `json:"text,omitempty"`
	Name        *string    `json:"name,omitempty"`
	Label       *string    `json:"label,omitempty"`
	InitialDate *time.Time `json:"initial_date,omitempty"`
}

type ViewBlockCheckbox struct {
	Type     string                    `json:"type"` // always "checkbox"
	Name     string                    `json:"name"`
	Label    string                    `json:"label"`
	Options  []ViewBlockCheckboxOption `json:"options"`
	Required *bool                     `json:"required,omitempty"`
	Hint     *string                   `json:"hint,omitempty"`
}

type ViewBlockCheckboxOption struct {
	Text        string  `json:"text"`
	Value       string  `json:"value"`
	Description *string `json:"description,omitempty"`
	Checked     *bool   `json:"checked,omitempty"`
}

type ViewBlockDate struct {
	Type        string  `json:"type"` // always "date"
	Name        string  `json:"name"`
	Label       string  `json:"label"`
	InitialDate *string `json:"initial_date,omitempty"`
	Required    *bool   `json:"required,omitempty"`
	Hint        *string `json:"hint,omitempty"`
}

type ViewBlockDivider struct {
	Type string `json:"type"` // always "divider"
}

type ViewBlockFileInput struct {
	Type      string   `json:"type"` // always "file_input"
	Name      string   `json:"name"`
	Label     string   `json:"label"`
	Filetypes []string `json:"filetypes,omitempty"`
	MaxFiles  *int32   `json:"max_files,omitempty"`
	Required  *bool    `json:"required,omitempty"`
	Hint      *string  `json:"hint,omitempty"`
}

func (m ViewBlockFileInput) MarshalJSON() ([]byte, error) {
	type Alias ViewBlockFileInput
	data, err := json.Marshal(Alias(m))
	if err != nil {
		return nil, err
	}
	var raw map[string]json.RawMessage
	if err := json.Unmarshal(data, &raw); err != nil {
		return nil, err
	}
	if m.Filetypes != nil {
		if raw["filetypes"], err = json.Marshal(m.Filetypes); err != nil {
			return nil, err
		}
	}
	return json.Marshal(raw)
}

type ViewBlockHeader struct {
	Type string `json:"type"` // always "header"
	Text string `json:"text"`
}

type ViewBlockInput struct {
	Type         string  `json:"type"` // always "input"
	Name         string  `json:"name"`
	Label        string  `json:"label"`
	Placeholder  *string `json:"placeholder,omitempty"`
	Multiline    *bool   `json:"multiline,omitempty"`
	InitialValue *string `json:"initial_value,omitempty"`
	MinLength    *int32  `json:"min_length,omitempty"`
	MaxLength    *int32  `json:"max_length,omitempty"`
	Required     *bool   `json:"required,omitempty"`
	Hint         *string `json:"hint,omitempty"`
}

type ViewBlockMarkdown struct {
	Type string `json:"type"` // always "markdown"
	Text string `json:"text"`
}

type ViewBlockPlainText struct {
	Type string `json:"type"` // always "plain_text"
	Text string `json:"text"`
}

type ViewBlockRadio struct {
	Type     string                      `json:"type"` // always "radio"
	Name     string                      `json:"name"`
	Label    string                      `json:"label"`
	Options  []ViewBlockSelectableOption `json:"options"`
	Required *bool                       `json:"required,omitempty"`
	Hint     *string                     `json:"hint,omitempty"`
}

type ViewBlockSelect struct {
	Type     string                  `json:"type"` // always "select"
	Name     string                  `json:"name"`
	Label    string                  `json:"label"`
	Options  []ViewBlockSelectOption `json:"options"`
	Required *bool                   `json:"required,omitempty"`
	Hint     *string                 `json:"hint,omitempty"`
}

type ViewBlockSelectOption struct {
	Text        string  `json:"text"`
	Value       string  `json:"value"`
	Description *string `json:"description,omitempty"`
	Selected    *bool   `json:"selected,omitempty"`
}

type ViewBlockSelectableOption struct {
	Text        string  `json:"text"`
	Value       string  `json:"value"`
	Description *string `json:"description,omitempty"`
	Checked     *bool   `json:"checked,omitempty"`
}

type ViewBlockTime struct {
	Type        string  `json:"type"` // always "time"
	Name        string  `json:"name"`
	Label       string  `json:"label"`
	InitialTime *string `json:"initial_time,omitempty"`
	Required    *bool   `json:"required,omitempty"`
	Hint        *string `json:"hint,omitempty"`
}

type ViewSubmitWebhookPayload struct {
	Type             string         `json:"type"` // always "view"
	Event            string         `json:"event"` // always "submit"
	UserID           int32          `json:"user_id"`
	ViewID           string         `json:"view_id"`
	SubmitID         string         `json:"submit_id"`
	Data             map[string]any `json:"data"`
	WebhookTimestamp int32          `json:"webhook_timestamp"`
	CallbackID       *string        `json:"callback_id"`
	PrivateMetadata  *string        `json:"private_metadata"`
	ChatID           *int32         `json:"chat_id"`
}

type VoiceContent struct {
	DurationMs       int32                  `json:"duration_ms"`
	Waveform         string                 `json:"waveform"`
	Transcript       *string                `json:"transcript"`
	TranscriptStatus *VoiceTranscriptStatus `json:"transcript_status"`
}

type WebhookEvent struct {
	ID        string              `json:"id"`
	EventType string              `json:"event_type"`
	Payload   WebhookPayloadUnion `json:"payload"`
	CreatedAt time.Time           `json:"created_at"`
}

type WebhookEventsStream struct {
	URL       string    `json:"url"`
	ExpiresAt time.Time `json:"expires_at"`
}

type WebhookLink struct {
	URL    string `json:"url"`
	Domain string `json:"domain"`
	Skip   bool   `json:"skip"`
}

type WebhookMessageThread struct {
	MessageID     *int32 `json:"message_id"`
	MessageChatID *int32 `json:"message_chat_id"`
}

type WebhookVideoCallMember struct {
	UserID   int32     `json:"user_id"`
	JoinedAt time.Time `json:"joined_at"`
	LeftAt   time.Time `json:"left_at"`
}

type WebhookVideoCallThread struct {
	ID            int32  `json:"id"`
	ChatID        int32  `json:"chat_id"`
	MessageID     *int32 `json:"message_id"`
	MessageChatID *int32 `json:"message_chat_id"`
}

type UpdateBotAvatarRequest struct {
	Image io.Reader `json:"image"`
}

type CreateChatResponseMeta struct {
	NotFoundMemberIDs   []int32 `json:"not_found_member_ids"`
	NotFoundGroupTagIDs []int32 `json:"not_found_group_tag_ids"`
}

type UpdateChatAvatarRequest struct {
	Image io.Reader `json:"image"`
}

type UpdateProfileAvatarRequest struct {
	Image io.Reader `json:"image"`
}

type UpdateUserAvatarRequest struct {
	Image io.Reader `json:"image"`
}

// unionMemberShape lists the JSON keys one member of an undiscriminated union
// declares.
type unionMemberShape struct {
	name string
	keys map[string]struct{}
}

// requiredShape lists the keys a model cannot do without, and the fields that
// hold a model (or a list of them) with required keys of its own. A required
// field that may hold null is not listed: its key may be missing.
type requiredShape struct {
	keys   []string
	nested []nestedRequiredShape
}

type nestedRequiredShape struct {
	key   string
	model string
}

// requiredShapes holds the members of undiscriminated unions and the models
// nested in them that have a required key, here or deeper.
var requiredShapes = map[string]requiredShape{
	"AppAudienceUsersRule":                    {keys: []string{"users"}},
	"AppAudienceTagsRule":                     {keys: []string{"tags"}},
	"AppAudienceChatsRule":                    {keys: []string{"chats"}},
	"AppAudienceRolesRule":                    {keys: []string{"roles"}},
	"AuditDetailsUserUpdated":                 {keys: []string{"changed_attrs"}},
	"AuditDetailsRoleChanged":                 {keys: []string{"new_company_role", "previous_company_role", "initiator_id"}},
	"AuditDetailsTagName":                     {keys: []string{"name"}},
	"AuditDetailsInitiator":                   {keys: []string{"initiator_id"}},
	"AuditDetailsInviter":                     {keys: []string{"inviter_id"}},
	"AuditDetailsChatRenamed":                 {keys: []string{"old_name", "new_name"}},
	"AuditDetailsChatPermission":              {keys: []string{"public_access"}},
	"AuditDetailsTagChat":                     {keys: []string{"chat_id", "tag_name"}},
	"AuditDetailsChatId":                      {keys: []string{"chat_id"}},
	"AuditDetailsMessageId":                   {keys: []string{"message_id"}},
	"AuditDetailsMessage":                     {keys: []string{"chat_id", "source"}},
	"AuditDetailsTokenScopes":                 {keys: []string{"scopes"}},
	"AuditDetailsKms":                         {keys: []string{"chat_id", "message_id", "reason"}},
	"AuditDetailsDlp":                         {keys: []string{"dlp_rule_id", "dlp_rule_name", "message_id", "chat_id", "user_id", "conditions_matched"}},
	"AuditDetailsSearch":                      {keys: []string{"search_type", "query_present", "cursor_present"}},
	"AuditDetailsBot":                         {keys: []string{"bot_id"}, nested: []nestedRequiredShape{{key: "scopes", model: "AuditDetailsTokenScopesChange"}}},
	"AuditDetailsBotScopes":                   {keys: []string{"bot_id", "added_scopes", "removed_scopes", "webhook_id", "previous_scopes", "new_scopes"}},
	"AuditDetailsBotWebhookSettings":          {keys: []string{"bot_id", "changes"}},
	"AuditDetailsBotOAuthClient":              {keys: []string{"bot_id", "client_id"}},
	"AuditDetailsOAuthAuthorizationGranted":   {keys: []string{"scopes", "application_id", "authorization_grant_id"}},
	"AuditDetailsOAuthAuthorizationRevoked":   {keys: []string{"client_id", "revoked_tokens_count", "application_id"}},
	"AuditDetailsDeviceAuthorizationApproved": {keys: []string{"client_id", "scopes", "device_grant_id"}},
	"AuditDetailsDeviceAuthorizationDenied":   {keys: []string{"client_id", "scopes", "device_grant_id"}},
	"AuditDetailsVideoCallStarted":            {keys: []string{"chat_id"}},
	"AuditDetailsVideoCallFinished":           {keys: []string{"chat_id", "max_members_count"}},
	"AuditDetailsVideoCallRecording":          {keys: []string{"chat_id", "recording_id", "file_id", "duration", "size"}},
	"AuditDetailsBotOAuthClientSecretRotated": {keys: []string{"bot_id", "client_id"}},
	"AuditDetailsBotOAuthClientDisabled":      {keys: []string{"bot_id", "client_id", "deleted_access_tokens_count", "deleted_access_grants_count"}},
	"AuditDetailsToken":                       {keys: []string{"token_kind", "resource_owner_id", "scopes", "access_token_id"}},
	"AuditDetailsBotTokenUpdated":             {keys: []string{"token_kind", "resource_owner_id", "current_scopes", "access_token_id", "webhook_id"}, nested: []nestedRequiredShape{{key: "scopes", model: "AuditDetailsTokenScopesChange"}}},
	"AuditDetailsUserLoginQr":                 {keys: []string{"method", "login_grant_id"}},
	"AuditDetailsLoginGrantCreated":           {keys: []string{"login_grant_id"}},
	"AuditDetailsLoginGrantApproved":          {keys: []string{"login_grant_id", "device"}, nested: []nestedRequiredShape{{key: "device", model: "AuditLoginGrantDevice"}}},
	"AuditDetailsLoginGrantDenied":            {keys: []string{"login_grant_id", "device", "reason"}, nested: []nestedRequiredShape{{key: "device", model: "AuditLoginGrantDevice"}}},
	"AuditDetailsAppDevices":                  {keys: []string{"app_id"}},
	"AuditDetailsAppCall":                     {keys: []string{"actor_id", "initiator_id", "via", "function", "method", "target", "allowed"}},
	"AuditDetailsTokenScopesChange":           {keys: []string{"previous", "new"}},
	"AuditLoginGrantDevice":                   {keys: []string{"name", "platform"}},
}

// missingRequired reports the first required key the payload of a model lacks,
// in the model or in a model nested in it: encoding/json leaves a missing field
// at its zero value, so a union member that misses one gives way to the next.
// It runs only when a union picks a member: decoding a model on its own stays as
// lenient as encoding/json.
func missingRequired(model string, raw map[string]json.RawMessage) error {
	shape := requiredShapes[model]
	for _, k := range shape.keys {
		if _, ok := raw[k]; !ok {
			return fmt.Errorf("%s requires %q", model, k)
		}
	}
	for _, n := range shape.nested {
		if v, ok := raw[n.key]; ok {
			if err := missingRequiredIn(n.model, v); err != nil {
				return err
			}
		}
	}
	return nil
}

// missingRequiredIn checks a field value: an object of the model, a list of them,
// or a value of another kind, which the decoder itself takes or refuses.
func missingRequiredIn(model string, data json.RawMessage) error {
	switch jsonValueKind(data) {
	case '{':
		var raw map[string]json.RawMessage
		if json.Unmarshal(data, &raw) == nil {
			return missingRequired(model, raw)
		}
	case '[':
		var items []json.RawMessage
		if json.Unmarshal(data, &items) == nil {
			for _, item := range items {
				if err := missingRequiredIn(model, item); err != nil {
					return err
				}
			}
		}
	}
	return nil
}

// rankUnionMembers orders the members by how well they fit the payload: most
// keys recognised, then fewest unrecognised, then fewest declared, a tie keeping
// the declared order. Returns the payload keys too, and nothing when the payload
// is not a JSON object.
func rankUnionMembers(data []byte, shapes []unionMemberShape) ([]int, map[string]json.RawMessage) {
	var raw map[string]json.RawMessage
	if err := json.Unmarshal(data, &raw); err != nil {
		return nil, nil
	}
	matched := make([]int, len(shapes))
	order := make([]int, len(shapes))
	for i, shape := range shapes {
		order[i] = i
		for k := range raw {
			if _, ok := shape.keys[k]; ok {
				matched[i]++
			}
		}
	}
	sort.SliceStable(order, func(a, b int) bool {
		x, y := order[a], order[b]
		if matched[x] != matched[y] {
			return matched[x] > matched[y]
		}
		// Same keys recognised means the same number unrecognised.
		return len(shapes[x].keys) < len(shapes[y].keys)
	})
	return order, raw
}

type AppAudienceRule struct {
	AppAudienceUsersRule *AppAudienceUsersRule
	AppAudienceTagsRule  *AppAudienceTagsRule
	AppAudienceChatsRule *AppAudienceChatsRule
	AppAudienceRolesRule *AppAudienceRolesRule
	Raw                  json.RawMessage
}

var appAudienceRuleShapes = []unionMemberShape{
	{name: "AppAudienceUsersRule", keys: map[string]struct{}{"users": {}}},
	{name: "AppAudienceTagsRule", keys: map[string]struct{}{"tags": {}}},
	{name: "AppAudienceChatsRule", keys: map[string]struct{}{"chats": {}}},
	{name: "AppAudienceRolesRule", keys: map[string]struct{}{"roles": {}}},
}

// UnmarshalJSON decodes AppAudienceRule, which carries no discriminator field:
// members are tried in the order they match the payload keys, and the first one
// that decodes wins. The raw payload is always kept in Raw, so a payload that is
// not an object is not a decode error. A member that misses a required key, in
// itself or in a model nested in it, gives way to the next. When no member
// decodes, the error is the one of the member that fits the keys best.
func (u *AppAudienceRule) UnmarshalJSON(data []byte) error {
	u.Raw = append(json.RawMessage(nil), data...)
	var firstErr error
	order, raw := rankUnionMembers(data, appAudienceRuleShapes)
	for _, i := range order {
		err := missingRequired(appAudienceRuleShapes[i].name, raw)
		switch {
		case err != nil:
		case i == 0:
			v := &AppAudienceUsersRule{}
			if err = json.Unmarshal(data, v); err == nil {
				u.AppAudienceUsersRule = v
				return nil
			}
		case i == 1:
			v := &AppAudienceTagsRule{}
			if err = json.Unmarshal(data, v); err == nil {
				u.AppAudienceTagsRule = v
				return nil
			}
		case i == 2:
			v := &AppAudienceChatsRule{}
			if err = json.Unmarshal(data, v); err == nil {
				u.AppAudienceChatsRule = v
				return nil
			}
		case i == 3:
			v := &AppAudienceRolesRule{}
			if err = json.Unmarshal(data, v); err == nil {
				u.AppAudienceRolesRule = v
				return nil
			}
		}
		if firstErr == nil {
			firstErr = err
		}
	}
	return firstErr
}

func (u AppAudienceRule) MarshalJSON() ([]byte, error) {
	if u.AppAudienceUsersRule != nil {
		return json.Marshal(u.AppAudienceUsersRule)
	}
	if u.AppAudienceTagsRule != nil {
		return json.Marshal(u.AppAudienceTagsRule)
	}
	if u.AppAudienceChatsRule != nil {
		return json.Marshal(u.AppAudienceChatsRule)
	}
	if u.AppAudienceRolesRule != nil {
		return json.Marshal(u.AppAudienceRolesRule)
	}
	if len(u.Raw) > 0 {
		return u.Raw, nil
	}
	return nil, fmt.Errorf("empty AppAudienceRule")
}

type AuditEventDetailsUnion struct {
	AuditDetailsEmpty                       *AuditDetailsEmpty
	AuditDetailsUserUpdated                 *AuditDetailsUserUpdated
	AuditDetailsRoleChanged                 *AuditDetailsRoleChanged
	AuditDetailsTagName                     *AuditDetailsTagName
	AuditDetailsInitiator                   *AuditDetailsInitiator
	AuditDetailsInviter                     *AuditDetailsInviter
	AuditDetailsChatRenamed                 *AuditDetailsChatRenamed
	AuditDetailsChatPermission              *AuditDetailsChatPermission
	AuditDetailsTagChat                     *AuditDetailsTagChat
	AuditDetailsChatId                      *AuditDetailsChatId
	AuditDetailsMessageId                   *AuditDetailsMessageId
	AuditDetailsMessage                     *AuditDetailsMessage
	AuditDetailsTokenScopes                 *AuditDetailsTokenScopes
	AuditDetailsKms                         *AuditDetailsKms
	AuditDetailsDlp                         *AuditDetailsDlp
	AuditDetailsSearch                      *AuditDetailsSearch
	AuditDetailsBot                         *AuditDetailsBot
	AuditDetailsBotScopes                   *AuditDetailsBotScopes
	AuditDetailsBotWebhookSettings          *AuditDetailsBotWebhookSettings
	AuditDetailsBotOAuthClient              *AuditDetailsBotOAuthClient
	AuditDetailsOAuthAuthorizationGranted   *AuditDetailsOAuthAuthorizationGranted
	AuditDetailsOAuthAuthorizationRevoked   *AuditDetailsOAuthAuthorizationRevoked
	AuditDetailsDeviceAuthorizationApproved *AuditDetailsDeviceAuthorizationApproved
	AuditDetailsDeviceAuthorizationDenied   *AuditDetailsDeviceAuthorizationDenied
	AuditDetailsVideoCallStarted            *AuditDetailsVideoCallStarted
	AuditDetailsVideoCallFinished           *AuditDetailsVideoCallFinished
	AuditDetailsVideoCallRecording          *AuditDetailsVideoCallRecording
	AuditDetailsBotOAuthClientSecretRotated *AuditDetailsBotOAuthClientSecretRotated
	AuditDetailsBotOAuthClientDisabled      *AuditDetailsBotOAuthClientDisabled
	AuditDetailsToken                       *AuditDetailsToken
	AuditDetailsBotTokenUpdated             *AuditDetailsBotTokenUpdated
	AuditDetailsUserLoginQr                 *AuditDetailsUserLoginQr
	AuditDetailsLoginGrantCreated           *AuditDetailsLoginGrantCreated
	AuditDetailsLoginGrantApproved          *AuditDetailsLoginGrantApproved
	AuditDetailsLoginGrantDenied            *AuditDetailsLoginGrantDenied
	AuditDetailsAppDevices                  *AuditDetailsAppDevices
	AuditDetailsAppCall                     *AuditDetailsAppCall
	Raw                                     json.RawMessage
}

var auditEventDetailsUnionShapes = []unionMemberShape{
	{name: "AuditDetailsEmpty", keys: map[string]struct{}{}},
	{name: "AuditDetailsUserUpdated", keys: map[string]struct{}{"changed_attrs": {}, "context": {}}},
	{name: "AuditDetailsRoleChanged", keys: map[string]struct{}{"new_company_role": {}, "previous_company_role": {}, "initiator_id": {}}},
	{name: "AuditDetailsTagName", keys: map[string]struct{}{"name": {}}},
	{name: "AuditDetailsInitiator", keys: map[string]struct{}{"initiator_id": {}}},
	{name: "AuditDetailsInviter", keys: map[string]struct{}{"inviter_id": {}}},
	{name: "AuditDetailsChatRenamed", keys: map[string]struct{}{"old_name": {}, "new_name": {}}},
	{name: "AuditDetailsChatPermission", keys: map[string]struct{}{"public_access": {}}},
	{name: "AuditDetailsTagChat", keys: map[string]struct{}{"chat_id": {}, "tag_name": {}}},
	{name: "AuditDetailsChatId", keys: map[string]struct{}{"chat_id": {}}},
	{name: "AuditDetailsMessageId", keys: map[string]struct{}{"message_id": {}}},
	{name: "AuditDetailsMessage", keys: map[string]struct{}{"chat_id": {}, "thread_chat_id": {}, "source": {}, "message_version_id": {}}},
	{name: "AuditDetailsTokenScopes", keys: map[string]struct{}{"scopes": {}}},
	{name: "AuditDetailsKms", keys: map[string]struct{}{"chat_id": {}, "message_id": {}, "reason": {}, "author_id": {}}},
	{name: "AuditDetailsDlp", keys: map[string]struct{}{"dlp_rule_id": {}, "dlp_rule_name": {}, "message_id": {}, "chat_id": {}, "user_id": {}, "action_message": {}, "conditions_matched": {}}},
	{name: "AuditDetailsSearch", keys: map[string]struct{}{"search_type": {}, "query_present": {}, "cursor_present": {}, "limit": {}, "filters": {}}},
	{name: "AuditDetailsBot", keys: map[string]struct{}{"bot_id": {}, "actor_id": {}, "webhook_id": {}, "application_id": {}, "access_token_id": {}, "access_token_preview": {}, "scopes": {}, "name": {}}},
	{name: "AuditDetailsBotScopes", keys: map[string]struct{}{"bot_id": {}, "actor_id": {}, "added_scopes": {}, "removed_scopes": {}, "bot_name": {}, "webhook_id": {}, "previous_scopes": {}, "new_scopes": {}}},
	{name: "AuditDetailsBotWebhookSettings", keys: map[string]struct{}{"bot_id": {}, "actor_id": {}, "changes": {}, "bot_name": {}, "webhook_id": {}, "access_token_id": {}, "access_token_preview": {}, "application_id": {}}},
	{name: "AuditDetailsBotOAuthClient", keys: map[string]struct{}{"bot_id": {}, "actor_id": {}, "client_id": {}, "changes": {}, "application_id": {}, "application_name": {}, "bot_name": {}, "webhook_id": {}, "scopes": {}, "access_token_id": {}, "access_token_preview": {}}},
	{name: "AuditDetailsOAuthAuthorizationGranted", keys: map[string]struct{}{"client_id": {}, "scopes": {}, "application_id": {}, "application_name": {}, "bot_id": {}, "bot_name": {}, "authorization_grant_id": {}}},
	{name: "AuditDetailsOAuthAuthorizationRevoked", keys: map[string]struct{}{"client_id": {}, "revoked_tokens_count": {}, "user_id": {}, "application_id": {}, "application_name": {}, "bot_id": {}, "bot_name": {}}},
	{name: "AuditDetailsDeviceAuthorizationApproved", keys: map[string]struct{}{"client_id": {}, "scopes": {}, "device_name": {}, "application_id": {}, "application_name": {}, "device_grant_id": {}, "token_kind": {}}},
	{name: "AuditDetailsDeviceAuthorizationDenied", keys: map[string]struct{}{"client_id": {}, "scopes": {}, "device_name": {}, "application_id": {}, "device_grant_id": {}, "token_kind": {}}},
	{name: "AuditDetailsVideoCallStarted", keys: map[string]struct{}{"chat_id": {}, "started_message_id": {}}},
	{name: "AuditDetailsVideoCallFinished", keys: map[string]struct{}{"chat_id": {}, "started_message_id": {}, "duration": {}, "max_members_count": {}}},
	{name: "AuditDetailsVideoCallRecording", keys: map[string]struct{}{"chat_id": {}, "started_message_id": {}, "recording_id": {}, "file_id": {}, "duration": {}, "size": {}}},
	{name: "AuditDetailsBotOAuthClientSecretRotated", keys: map[string]struct{}{"bot_id": {}, "actor_id": {}, "client_id": {}, "application_id": {}, "application_name": {}, "bot_name": {}, "webhook_id": {}, "scopes": {}, "access_token_id": {}, "access_token_preview": {}}},
	{name: "AuditDetailsBotOAuthClientDisabled", keys: map[string]struct{}{"bot_id": {}, "actor_id": {}, "client_id": {}, "deleted_access_tokens_count": {}, "deleted_access_grants_count": {}, "application_id": {}, "application_name": {}, "bot_name": {}, "webhook_id": {}, "scopes": {}, "access_token_id": {}, "access_token_preview": {}}},
	{name: "AuditDetailsToken", keys: map[string]struct{}{"token_kind": {}, "token_name": {}, "resource_owner_id": {}, "scopes": {}, "access_token_id": {}, "access_token_preview": {}, "application_id": {}, "application_name": {}, "client_id": {}, "bot_id": {}, "bot_name": {}, "device_name": {}, "actor_id": {}, "webhook_id": {}, "user_id": {}, "source": {}, "reason": {}, "automatic": {}}},
	{name: "AuditDetailsBotTokenUpdated", keys: map[string]struct{}{"token_kind": {}, "token_name": {}, "resource_owner_id": {}, "current_scopes": {}, "bot_id": {}, "actor_id": {}, "access_token_id": {}, "access_token_preview": {}, "application_id": {}, "application_name": {}, "client_id": {}, "bot_name": {}, "webhook_id": {}, "name": {}, "scopes": {}}},
	{name: "AuditDetailsUserLoginQr", keys: map[string]struct{}{"method": {}, "login_grant_id": {}}},
	{name: "AuditDetailsLoginGrantCreated", keys: map[string]struct{}{"login_grant_id": {}}},
	{name: "AuditDetailsLoginGrantApproved", keys: map[string]struct{}{"login_grant_id": {}, "device": {}}},
	{name: "AuditDetailsLoginGrantDenied", keys: map[string]struct{}{"login_grant_id": {}, "device": {}, "reason": {}}},
	{name: "AuditDetailsAppDevices", keys: map[string]struct{}{"app_id": {}, "devices": {}, "device": {}}},
	{name: "AuditDetailsAppCall", keys: map[string]struct{}{"actor_id": {}, "initiator_id": {}, "via": {}, "function": {}, "method": {}, "target": {}, "allowed": {}, "outcome": {}, "error_code": {}}},
}

// UnmarshalJSON decodes AuditEventDetailsUnion, which carries no discriminator field:
// members are tried in the order they match the payload keys, and the first one
// that decodes wins. The raw payload is always kept in Raw, so a payload that is
// not an object is not a decode error. A member that misses a required key, in
// itself or in a model nested in it, gives way to the next. When no member
// decodes, the error is the one of the member that fits the keys best.
func (u *AuditEventDetailsUnion) UnmarshalJSON(data []byte) error {
	u.Raw = append(json.RawMessage(nil), data...)
	var firstErr error
	order, raw := rankUnionMembers(data, auditEventDetailsUnionShapes)
	for _, i := range order {
		err := missingRequired(auditEventDetailsUnionShapes[i].name, raw)
		switch {
		case err != nil:
		case i == 0:
			v := &AuditDetailsEmpty{}
			if err = json.Unmarshal(data, v); err == nil {
				u.AuditDetailsEmpty = v
				return nil
			}
		case i == 1:
			v := &AuditDetailsUserUpdated{}
			if err = json.Unmarshal(data, v); err == nil {
				u.AuditDetailsUserUpdated = v
				return nil
			}
		case i == 2:
			v := &AuditDetailsRoleChanged{}
			if err = json.Unmarshal(data, v); err == nil {
				u.AuditDetailsRoleChanged = v
				return nil
			}
		case i == 3:
			v := &AuditDetailsTagName{}
			if err = json.Unmarshal(data, v); err == nil {
				u.AuditDetailsTagName = v
				return nil
			}
		case i == 4:
			v := &AuditDetailsInitiator{}
			if err = json.Unmarshal(data, v); err == nil {
				u.AuditDetailsInitiator = v
				return nil
			}
		case i == 5:
			v := &AuditDetailsInviter{}
			if err = json.Unmarshal(data, v); err == nil {
				u.AuditDetailsInviter = v
				return nil
			}
		case i == 6:
			v := &AuditDetailsChatRenamed{}
			if err = json.Unmarshal(data, v); err == nil {
				u.AuditDetailsChatRenamed = v
				return nil
			}
		case i == 7:
			v := &AuditDetailsChatPermission{}
			if err = json.Unmarshal(data, v); err == nil {
				u.AuditDetailsChatPermission = v
				return nil
			}
		case i == 8:
			v := &AuditDetailsTagChat{}
			if err = json.Unmarshal(data, v); err == nil {
				u.AuditDetailsTagChat = v
				return nil
			}
		case i == 9:
			v := &AuditDetailsChatId{}
			if err = json.Unmarshal(data, v); err == nil {
				u.AuditDetailsChatId = v
				return nil
			}
		case i == 10:
			v := &AuditDetailsMessageId{}
			if err = json.Unmarshal(data, v); err == nil {
				u.AuditDetailsMessageId = v
				return nil
			}
		case i == 11:
			v := &AuditDetailsMessage{}
			if err = json.Unmarshal(data, v); err == nil {
				u.AuditDetailsMessage = v
				return nil
			}
		case i == 12:
			v := &AuditDetailsTokenScopes{}
			if err = json.Unmarshal(data, v); err == nil {
				u.AuditDetailsTokenScopes = v
				return nil
			}
		case i == 13:
			v := &AuditDetailsKms{}
			if err = json.Unmarshal(data, v); err == nil {
				u.AuditDetailsKms = v
				return nil
			}
		case i == 14:
			v := &AuditDetailsDlp{}
			if err = json.Unmarshal(data, v); err == nil {
				u.AuditDetailsDlp = v
				return nil
			}
		case i == 15:
			v := &AuditDetailsSearch{}
			if err = json.Unmarshal(data, v); err == nil {
				u.AuditDetailsSearch = v
				return nil
			}
		case i == 16:
			v := &AuditDetailsBot{}
			if err = json.Unmarshal(data, v); err == nil {
				u.AuditDetailsBot = v
				return nil
			}
		case i == 17:
			v := &AuditDetailsBotScopes{}
			if err = json.Unmarshal(data, v); err == nil {
				u.AuditDetailsBotScopes = v
				return nil
			}
		case i == 18:
			v := &AuditDetailsBotWebhookSettings{}
			if err = json.Unmarshal(data, v); err == nil {
				u.AuditDetailsBotWebhookSettings = v
				return nil
			}
		case i == 19:
			v := &AuditDetailsBotOAuthClient{}
			if err = json.Unmarshal(data, v); err == nil {
				u.AuditDetailsBotOAuthClient = v
				return nil
			}
		case i == 20:
			v := &AuditDetailsOAuthAuthorizationGranted{}
			if err = json.Unmarshal(data, v); err == nil {
				u.AuditDetailsOAuthAuthorizationGranted = v
				return nil
			}
		case i == 21:
			v := &AuditDetailsOAuthAuthorizationRevoked{}
			if err = json.Unmarshal(data, v); err == nil {
				u.AuditDetailsOAuthAuthorizationRevoked = v
				return nil
			}
		case i == 22:
			v := &AuditDetailsDeviceAuthorizationApproved{}
			if err = json.Unmarshal(data, v); err == nil {
				u.AuditDetailsDeviceAuthorizationApproved = v
				return nil
			}
		case i == 23:
			v := &AuditDetailsDeviceAuthorizationDenied{}
			if err = json.Unmarshal(data, v); err == nil {
				u.AuditDetailsDeviceAuthorizationDenied = v
				return nil
			}
		case i == 24:
			v := &AuditDetailsVideoCallStarted{}
			if err = json.Unmarshal(data, v); err == nil {
				u.AuditDetailsVideoCallStarted = v
				return nil
			}
		case i == 25:
			v := &AuditDetailsVideoCallFinished{}
			if err = json.Unmarshal(data, v); err == nil {
				u.AuditDetailsVideoCallFinished = v
				return nil
			}
		case i == 26:
			v := &AuditDetailsVideoCallRecording{}
			if err = json.Unmarshal(data, v); err == nil {
				u.AuditDetailsVideoCallRecording = v
				return nil
			}
		case i == 27:
			v := &AuditDetailsBotOAuthClientSecretRotated{}
			if err = json.Unmarshal(data, v); err == nil {
				u.AuditDetailsBotOAuthClientSecretRotated = v
				return nil
			}
		case i == 28:
			v := &AuditDetailsBotOAuthClientDisabled{}
			if err = json.Unmarshal(data, v); err == nil {
				u.AuditDetailsBotOAuthClientDisabled = v
				return nil
			}
		case i == 29:
			v := &AuditDetailsToken{}
			if err = json.Unmarshal(data, v); err == nil {
				u.AuditDetailsToken = v
				return nil
			}
		case i == 30:
			v := &AuditDetailsBotTokenUpdated{}
			if err = json.Unmarshal(data, v); err == nil {
				u.AuditDetailsBotTokenUpdated = v
				return nil
			}
		case i == 31:
			v := &AuditDetailsUserLoginQr{}
			if err = json.Unmarshal(data, v); err == nil {
				u.AuditDetailsUserLoginQr = v
				return nil
			}
		case i == 32:
			v := &AuditDetailsLoginGrantCreated{}
			if err = json.Unmarshal(data, v); err == nil {
				u.AuditDetailsLoginGrantCreated = v
				return nil
			}
		case i == 33:
			v := &AuditDetailsLoginGrantApproved{}
			if err = json.Unmarshal(data, v); err == nil {
				u.AuditDetailsLoginGrantApproved = v
				return nil
			}
		case i == 34:
			v := &AuditDetailsLoginGrantDenied{}
			if err = json.Unmarshal(data, v); err == nil {
				u.AuditDetailsLoginGrantDenied = v
				return nil
			}
		case i == 35:
			v := &AuditDetailsAppDevices{}
			if err = json.Unmarshal(data, v); err == nil {
				u.AuditDetailsAppDevices = v
				return nil
			}
		case i == 36:
			v := &AuditDetailsAppCall{}
			if err = json.Unmarshal(data, v); err == nil {
				u.AuditDetailsAppCall = v
				return nil
			}
		}
		if firstErr == nil {
			firstErr = err
		}
	}
	return firstErr
}

func (u AuditEventDetailsUnion) MarshalJSON() ([]byte, error) {
	if u.AuditDetailsEmpty != nil {
		return json.Marshal(u.AuditDetailsEmpty)
	}
	if u.AuditDetailsUserUpdated != nil {
		return json.Marshal(u.AuditDetailsUserUpdated)
	}
	if u.AuditDetailsRoleChanged != nil {
		return json.Marshal(u.AuditDetailsRoleChanged)
	}
	if u.AuditDetailsTagName != nil {
		return json.Marshal(u.AuditDetailsTagName)
	}
	if u.AuditDetailsInitiator != nil {
		return json.Marshal(u.AuditDetailsInitiator)
	}
	if u.AuditDetailsInviter != nil {
		return json.Marshal(u.AuditDetailsInviter)
	}
	if u.AuditDetailsChatRenamed != nil {
		return json.Marshal(u.AuditDetailsChatRenamed)
	}
	if u.AuditDetailsChatPermission != nil {
		return json.Marshal(u.AuditDetailsChatPermission)
	}
	if u.AuditDetailsTagChat != nil {
		return json.Marshal(u.AuditDetailsTagChat)
	}
	if u.AuditDetailsChatId != nil {
		return json.Marshal(u.AuditDetailsChatId)
	}
	if u.AuditDetailsMessageId != nil {
		return json.Marshal(u.AuditDetailsMessageId)
	}
	if u.AuditDetailsMessage != nil {
		return json.Marshal(u.AuditDetailsMessage)
	}
	if u.AuditDetailsTokenScopes != nil {
		return json.Marshal(u.AuditDetailsTokenScopes)
	}
	if u.AuditDetailsKms != nil {
		return json.Marshal(u.AuditDetailsKms)
	}
	if u.AuditDetailsDlp != nil {
		return json.Marshal(u.AuditDetailsDlp)
	}
	if u.AuditDetailsSearch != nil {
		return json.Marshal(u.AuditDetailsSearch)
	}
	if u.AuditDetailsBot != nil {
		return json.Marshal(u.AuditDetailsBot)
	}
	if u.AuditDetailsBotScopes != nil {
		return json.Marshal(u.AuditDetailsBotScopes)
	}
	if u.AuditDetailsBotWebhookSettings != nil {
		return json.Marshal(u.AuditDetailsBotWebhookSettings)
	}
	if u.AuditDetailsBotOAuthClient != nil {
		return json.Marshal(u.AuditDetailsBotOAuthClient)
	}
	if u.AuditDetailsOAuthAuthorizationGranted != nil {
		return json.Marshal(u.AuditDetailsOAuthAuthorizationGranted)
	}
	if u.AuditDetailsOAuthAuthorizationRevoked != nil {
		return json.Marshal(u.AuditDetailsOAuthAuthorizationRevoked)
	}
	if u.AuditDetailsDeviceAuthorizationApproved != nil {
		return json.Marshal(u.AuditDetailsDeviceAuthorizationApproved)
	}
	if u.AuditDetailsDeviceAuthorizationDenied != nil {
		return json.Marshal(u.AuditDetailsDeviceAuthorizationDenied)
	}
	if u.AuditDetailsVideoCallStarted != nil {
		return json.Marshal(u.AuditDetailsVideoCallStarted)
	}
	if u.AuditDetailsVideoCallFinished != nil {
		return json.Marshal(u.AuditDetailsVideoCallFinished)
	}
	if u.AuditDetailsVideoCallRecording != nil {
		return json.Marshal(u.AuditDetailsVideoCallRecording)
	}
	if u.AuditDetailsBotOAuthClientSecretRotated != nil {
		return json.Marshal(u.AuditDetailsBotOAuthClientSecretRotated)
	}
	if u.AuditDetailsBotOAuthClientDisabled != nil {
		return json.Marshal(u.AuditDetailsBotOAuthClientDisabled)
	}
	if u.AuditDetailsToken != nil {
		return json.Marshal(u.AuditDetailsToken)
	}
	if u.AuditDetailsBotTokenUpdated != nil {
		return json.Marshal(u.AuditDetailsBotTokenUpdated)
	}
	if u.AuditDetailsUserLoginQr != nil {
		return json.Marshal(u.AuditDetailsUserLoginQr)
	}
	if u.AuditDetailsLoginGrantCreated != nil {
		return json.Marshal(u.AuditDetailsLoginGrantCreated)
	}
	if u.AuditDetailsLoginGrantApproved != nil {
		return json.Marshal(u.AuditDetailsLoginGrantApproved)
	}
	if u.AuditDetailsLoginGrantDenied != nil {
		return json.Marshal(u.AuditDetailsLoginGrantDenied)
	}
	if u.AuditDetailsAppDevices != nil {
		return json.Marshal(u.AuditDetailsAppDevices)
	}
	if u.AuditDetailsAppCall != nil {
		return json.Marshal(u.AuditDetailsAppCall)
	}
	if len(u.Raw) > 0 {
		return u.Raw, nil
	}
	return nil, fmt.Errorf("empty AuditEventDetailsUnion")
}

type ViewBlockUnion struct {
	ViewBlockHeader    *ViewBlockHeader
	ViewBlockPlainText *ViewBlockPlainText
	ViewBlockMarkdown  *ViewBlockMarkdown
	ViewBlockDivider   *ViewBlockDivider
	ViewBlockInput     *ViewBlockInput
	ViewBlockSelect    *ViewBlockSelect
	ViewBlockRadio     *ViewBlockRadio
	ViewBlockCheckbox  *ViewBlockCheckbox
	ViewBlockDate      *ViewBlockDate
	ViewBlockTime      *ViewBlockTime
	ViewBlockFileInput *ViewBlockFileInput
}

func (u *ViewBlockUnion) UnmarshalJSON(data []byte) error {
	var disc struct {
		Type string `json:"type"`
	}
	if err := json.Unmarshal(data, &disc); err != nil {
		return err
	}
	switch disc.Type {
	case "header":
		u.ViewBlockHeader = &ViewBlockHeader{}
		return json.Unmarshal(data, u.ViewBlockHeader)
	case "plain_text":
		u.ViewBlockPlainText = &ViewBlockPlainText{}
		return json.Unmarshal(data, u.ViewBlockPlainText)
	case "markdown":
		u.ViewBlockMarkdown = &ViewBlockMarkdown{}
		return json.Unmarshal(data, u.ViewBlockMarkdown)
	case "divider":
		u.ViewBlockDivider = &ViewBlockDivider{}
		return json.Unmarshal(data, u.ViewBlockDivider)
	case "input":
		u.ViewBlockInput = &ViewBlockInput{}
		return json.Unmarshal(data, u.ViewBlockInput)
	case "select":
		u.ViewBlockSelect = &ViewBlockSelect{}
		return json.Unmarshal(data, u.ViewBlockSelect)
	case "radio":
		u.ViewBlockRadio = &ViewBlockRadio{}
		return json.Unmarshal(data, u.ViewBlockRadio)
	case "checkbox":
		u.ViewBlockCheckbox = &ViewBlockCheckbox{}
		return json.Unmarshal(data, u.ViewBlockCheckbox)
	case "date":
		u.ViewBlockDate = &ViewBlockDate{}
		return json.Unmarshal(data, u.ViewBlockDate)
	case "time":
		u.ViewBlockTime = &ViewBlockTime{}
		return json.Unmarshal(data, u.ViewBlockTime)
	case "file_input":
		u.ViewBlockFileInput = &ViewBlockFileInput{}
		return json.Unmarshal(data, u.ViewBlockFileInput)
	default:
		return fmt.Errorf("unknown ViewBlockUnion type: %s", disc.Type)
	}
}

func (u ViewBlockUnion) MarshalJSON() ([]byte, error) {
	if u.ViewBlockHeader != nil {
		return json.Marshal(u.ViewBlockHeader)
	}
	if u.ViewBlockPlainText != nil {
		return json.Marshal(u.ViewBlockPlainText)
	}
	if u.ViewBlockMarkdown != nil {
		return json.Marshal(u.ViewBlockMarkdown)
	}
	if u.ViewBlockDivider != nil {
		return json.Marshal(u.ViewBlockDivider)
	}
	if u.ViewBlockInput != nil {
		return json.Marshal(u.ViewBlockInput)
	}
	if u.ViewBlockSelect != nil {
		return json.Marshal(u.ViewBlockSelect)
	}
	if u.ViewBlockRadio != nil {
		return json.Marshal(u.ViewBlockRadio)
	}
	if u.ViewBlockCheckbox != nil {
		return json.Marshal(u.ViewBlockCheckbox)
	}
	if u.ViewBlockDate != nil {
		return json.Marshal(u.ViewBlockDate)
	}
	if u.ViewBlockTime != nil {
		return json.Marshal(u.ViewBlockTime)
	}
	if u.ViewBlockFileInput != nil {
		return json.Marshal(u.ViewBlockFileInput)
	}
	return nil, fmt.Errorf("empty ViewBlockUnion")
}

type WebhookPayloadUnion struct {
	MessageWebhookPayload       *MessageWebhookPayload
	ReactionWebhookPayload      *ReactionWebhookPayload
	ButtonWebhookPayload        *ButtonWebhookPayload
	ViewSubmitWebhookPayload    *ViewSubmitWebhookPayload
	ChatMemberWebhookPayload    *ChatMemberWebhookPayload
	CompanyMemberWebhookPayload *CompanyMemberWebhookPayload
	LinkSharedWebhookPayload    *LinkSharedWebhookPayload
	VideoCallWebhookPayload     *VideoCallWebhookPayload
}

func (u *WebhookPayloadUnion) UnmarshalJSON(data []byte) error {
	var disc struct {
		Type string `json:"type"`
		Event string `json:"event"`
	}
	if err := json.Unmarshal(data, &disc); err != nil {
		return err
	}
	switch {
	case disc.Type == "message" && disc.Event == "link_shared":
		u.LinkSharedWebhookPayload = &LinkSharedWebhookPayload{}
		return json.Unmarshal(data, u.LinkSharedWebhookPayload)
	case disc.Type == "message":
		u.MessageWebhookPayload = &MessageWebhookPayload{}
		return json.Unmarshal(data, u.MessageWebhookPayload)
	case disc.Type == "reaction":
		u.ReactionWebhookPayload = &ReactionWebhookPayload{}
		return json.Unmarshal(data, u.ReactionWebhookPayload)
	case disc.Type == "button":
		u.ButtonWebhookPayload = &ButtonWebhookPayload{}
		return json.Unmarshal(data, u.ButtonWebhookPayload)
	case disc.Type == "view":
		u.ViewSubmitWebhookPayload = &ViewSubmitWebhookPayload{}
		return json.Unmarshal(data, u.ViewSubmitWebhookPayload)
	case disc.Type == "chat_member":
		u.ChatMemberWebhookPayload = &ChatMemberWebhookPayload{}
		return json.Unmarshal(data, u.ChatMemberWebhookPayload)
	case disc.Type == "company_member":
		u.CompanyMemberWebhookPayload = &CompanyMemberWebhookPayload{}
		return json.Unmarshal(data, u.CompanyMemberWebhookPayload)
	case disc.Type == "video_call":
		u.VideoCallWebhookPayload = &VideoCallWebhookPayload{}
		return json.Unmarshal(data, u.VideoCallWebhookPayload)
	default:
		return fmt.Errorf("unknown WebhookPayloadUnion type: %s", disc.Type)
	}
}

func (u WebhookPayloadUnion) MarshalJSON() ([]byte, error) {
	if u.MessageWebhookPayload != nil {
		return json.Marshal(u.MessageWebhookPayload)
	}
	if u.ReactionWebhookPayload != nil {
		return json.Marshal(u.ReactionWebhookPayload)
	}
	if u.ButtonWebhookPayload != nil {
		return json.Marshal(u.ButtonWebhookPayload)
	}
	if u.ViewSubmitWebhookPayload != nil {
		return json.Marshal(u.ViewSubmitWebhookPayload)
	}
	if u.ChatMemberWebhookPayload != nil {
		return json.Marshal(u.ChatMemberWebhookPayload)
	}
	if u.CompanyMemberWebhookPayload != nil {
		return json.Marshal(u.CompanyMemberWebhookPayload)
	}
	if u.LinkSharedWebhookPayload != nil {
		return json.Marshal(u.LinkSharedWebhookPayload)
	}
	if u.VideoCallWebhookPayload != nil {
		return json.Marshal(u.VideoCallWebhookPayload)
	}
	return nil, fmt.Errorf("empty WebhookPayloadUnion")
}

// jsonValueKind is the first byte of a JSON value: '[', '{', '"', 't' or 'f',
// or '-' or a digit for a number.
func jsonValueKind(data []byte) byte {
	for _, b := range data {
		if b != ' ' && b != '\t' && b != '\n' && b != '\r' {
			return b
		}
	}
	return 0
}

// AuditDetailsBotScopesValue: Скоупы токена в записях до 7 октября 2026 года: массив у bot_token_created, объект с полями `previous` и `new` у bot_token_updated, если скоупы передали в запросе.
// One field is set: the member of the JSON kind the value has.
type AuditDetailsBotScopesValue struct {
	StringList                    []string
	AuditDetailsTokenScopesChange *AuditDetailsTokenScopesChange
}

func (u *AuditDetailsBotScopesValue) UnmarshalJSON(data []byte) error {
	if jsonValueKind(data) == 'n' {
		return nil
	}
	*u = AuditDetailsBotScopesValue{}
	switch jsonValueKind(data) {
	case '[':
		return json.Unmarshal(data, &u.StringList)
	case '{':
		u.AuditDetailsTokenScopesChange = new(AuditDetailsTokenScopesChange)
		return json.Unmarshal(data, u.AuditDetailsTokenScopesChange)
	}
	return fmt.Errorf("AuditDetailsBotScopesValue takes StringList or AuditDetailsTokenScopesChange, got %s", data)
}

func (u AuditDetailsBotScopesValue) MarshalJSON() ([]byte, error) {
	if u.StringList != nil {
		return json.Marshal(u.StringList)
	}
	if u.AuditDetailsTokenScopesChange != nil {
		return json.Marshal(u.AuditDetailsTokenScopesChange)
	}
	return []byte("null"), nil
}

type SearchAppFunctionsParams struct {
	Query string
}

type ReadAppFunctionParams struct {
	Args *string
}

type SearchAppsParams struct {
	Query string
}

type ListAppLogsParams struct {
	N *int32
}

type GetAuditEventsParams struct {
	StartTime  *time.Time
	EndTime    *time.Time
	EventKey   *AuditEventKey
	ActorID    *string
	ActorType  *string
	EntityID   *string
	EntityType *string
	Limit      *int32
	Cursor     *string
}

type ListBotsParams struct {
	Query  *string
	Limit  *int32
	Cursor *string
}

type ListBotTokensParams struct {
	Limit  *int32
	Cursor *string
}

type ListChatsParams struct {
	Sort                *ChatSortField
	Order               *SortOrder
	Availability        *ChatAvailability
	Archived            *bool
	LastMessageAtAfter  *time.Time
	LastMessageAtBefore *time.Time
	Personal            *bool
	Unread              *bool
	Limit               *int32
	Cursor              *string
}

type ListMembersParams struct {
	Role   *ChatMemberRoleFilter
	Limit  *int32
	Cursor *string
}

type ListPinnedMessagesParams struct {
	Limit  *int32
	Cursor *string
}

type ListCompanyBotsParams struct {
	Query  *string
	Limit  *int32
	Cursor *string
}

type ListCompanyChatsParams struct {
	Activity *ChatActivity
	Limit    *int32
	Cursor   *string
}

type ListPropertiesParams struct {
	EntityType SearchEntityType
}

type ListDraftsParams struct {
	Type       *DraftType
	EntityType *MessageEntityType
	EntityID   *int32
	Limit      *int32
	Cursor     *string
}

type DownloadFileParams struct {
	Target *FileTarget
}

type ListTagsParams struct {
	Names  []string
	Limit  *int32
	Cursor *string
}

type GetTagUsersParams struct {
	Limit  *int32
	Cursor *string
}

type ListImportantMessagesParams struct {
	Limit  *int32
	Cursor *string
}

type ListChatMessagesParams struct {
	ChatID         int32
	Sort           *MessageSortField
	Order          *SortOrder
	Limit          *int32
	Cursor         *string
	AfterMessageID *int32
}

type RemoveReactionParams struct {
	Code *string
	Name *string
}

type ListReactionsParams struct {
	Limit  *int32
	Cursor *string
}

type ListReadMembersParams struct {
	Limit  *int32
	Cursor *string
}

type SearchChatsParams struct {
	Query       *string
	Limit       *int32
	Cursor      *string
	Order       *SortOrder
	CreatedFrom *time.Time
	CreatedTo   *time.Time
	Active      *bool
	ChatSubtype *ChatSubtype
	Personal    *bool
}

type SearchMessagesParams struct {
	Query       *string
	Limit       *int32
	Cursor      *string
	Order       *SortOrder
	Sort        *MessageSearchSort
	CreatedFrom *time.Time
	CreatedTo   *time.Time
	ChatIDs     []int32
	UserIDs     []int32
	Active      *bool
}

type SearchUsersParams struct {
	Query        *string
	Limit        *int32
	Cursor       *string
	Sort         *SearchSortOrder
	Order        *SortOrder
	CreatedFrom  *time.Time
	CreatedTo    *time.Time
	CompanyRoles []UserRole
}

type ListTasksParams struct {
	Status       *TaskStatus
	ChatIDs      []int32
	PerformerIDs []int32
	AuthorID     *int32
	Limit        *int32
	Cursor       *string
}

type ListThreadsParams struct {
	LastMessageAtAfter  *time.Time
	LastMessageAtBefore *time.Time
	Unread              *bool
	Limit               *int32
	Cursor              *string
}

type ListUsersParams struct {
	Query  *string
	Limit  *int32
	Cursor *string
}

type GetWebhookEventsParams struct {
	Limit  *int32
	Cursor *string
}

type ListAppFunctionsResponse struct {
	Data []AppFunction `json:"data"`
}

type SearchAppFunctionsResponse struct {
	Data []AppFunction `json:"data"`
}

type ListAppsResponse struct {
	Data []PachcaApp `json:"data"`
}

type SearchAppsResponse struct {
	Data []PachcaApp `json:"data"`
}

type ListAppAudiencesResponse struct {
	Data []AppAudience `json:"data"`
}

type UpdateAppAudienceResponse struct {
	Data []AppAudience `json:"data"`
}

type ListAppBotsResponse struct {
	Data []AppBotConnection `json:"data"`
}

type ListAppConnectorsResponse struct {
	Data []AppConnector `json:"data"`
}

type ListAppFunctionContractsResponse struct {
	Data []AppFunctionContract `json:"data"`
}

type GetAppDependenciesResponse struct {
	Data []AppDependency `json:"data"`
}

type ListAppLogsResponse struct {
	Data []AppLogEntry `json:"data"`
}

type ListAppSchedulesResponse struct {
	Data []AppSchedule `json:"data"`
}

type ListAppSecretsResponse struct {
	Data []AppSecret `json:"data"`
}

type GetAuditEventsResponse struct {
	Data []AuditEvent   `json:"data"`
	Meta PaginationMeta `json:"meta"`
}

type ListBotsResponse struct {
	Data []BotResponse  `json:"data"`
	Meta PaginationMeta `json:"meta"`
}

type ListBotTokensResponse struct {
	Data []BotAccessToken `json:"data"`
	Meta PaginationMeta   `json:"meta"`
}

type CreateChatResponse struct {
	Data Chat                   `json:"data"`
	Meta CreateChatResponseMeta `json:"meta"`
}

type ListChatsResponse struct {
	Data []Chat         `json:"data"`
	Meta PaginationMeta `json:"meta"`
}

type ListMembersResponse struct {
	Data []User         `json:"data"`
	Meta PaginationMeta `json:"meta"`
}

type ListPinnedMessagesResponse struct {
	Data []Message      `json:"data"`
	Meta PaginationMeta `json:"meta"`
}

type ListCompanyBotsResponse struct {
	Data []CompanyBotResponse `json:"data"`
	Meta PaginationMeta       `json:"meta"`
}

type ListCompanyChatsResponse struct {
	Data []Chat         `json:"data"`
	Meta PaginationMeta `json:"meta"`
}

type GetMessageHistoryResponse struct {
	Data []MessageHistoryState `json:"data"`
}

type ListPropertiesResponse struct {
	Data []CustomPropertyDefinition `json:"data"`
}

type ListDraftsResponse struct {
	Data []Draft        `json:"data"`
	Meta PaginationMeta `json:"meta"`
}

type ListTagsResponse struct {
	Data []GroupTag     `json:"data"`
	Meta PaginationMeta `json:"meta"`
}

type GetTagUsersResponse struct {
	Data []User         `json:"data"`
	Meta PaginationMeta `json:"meta"`
}

type ListImportantMessagesResponse struct {
	Data []Message      `json:"data"`
	Meta PaginationMeta `json:"meta"`
}

type ListChatMessagesResponse struct {
	Data []Message      `json:"data"`
	Meta PaginationMeta `json:"meta"`
}

type ListReactionsResponse struct {
	Data []Reaction     `json:"data"`
	Meta PaginationMeta `json:"meta"`
}

type ListReadMembersResponse struct {
	Data []int32        `json:"data"`
	Meta PaginationMeta `json:"meta"`
}

type SearchChatsResponse struct {
	Data []Chat               `json:"data"`
	Meta SearchPaginationMeta `json:"meta"`
}

type SearchMessagesResponse struct {
	Data []Message            `json:"data"`
	Meta SearchPaginationMeta `json:"meta"`
}

type SearchUsersResponse struct {
	Data []User               `json:"data"`
	Meta SearchPaginationMeta `json:"meta"`
}

type ListTasksResponse struct {
	Data []Task         `json:"data"`
	Meta PaginationMeta `json:"meta"`
}

type ListThreadsResponse struct {
	Data []Thread       `json:"data"`
	Meta PaginationMeta `json:"meta"`
}

type ListUsersResponse struct {
	Data []User         `json:"data"`
	Meta PaginationMeta `json:"meta"`
}

type GetWebhookEventsResponse struct {
	Data []WebhookEvent `json:"data"`
	Meta PaginationMeta `json:"meta"`
}
