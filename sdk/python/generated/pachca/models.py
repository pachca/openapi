from __future__ import annotations

from collections.abc import Sequence
from datetime import datetime
from dataclasses import dataclass
from typing import Any, Union

try:
    from enum import StrEnum
except ImportError:  # Python 3.10
    from enum import Enum

    class StrEnum(str, Enum):  # noqa: UP042
        def __str__(self) -> str:
            return self._value_

        def __format__(self, format_spec: str) -> str:
            return self._value_.__format__(format_spec)


class OpenStrEnum(StrEnum):
    """An enum of responses: a value this SDK does not list yet becomes a member that keeps it, with is_known False."""

    @classmethod
    def _missing_(cls, value: object) -> OpenStrEnum | None:
        if not isinstance(value, str):
            return None
        member = str.__new__(cls, value)
        member._name_ = "UNKNOWN_VALUE" if "UNKNOWN" in cls.__members__ else "UNKNOWN"
        member._value_ = value
        return member

    @property
    def is_known(self) -> bool:
        """Whether this SDK version lists the value."""
        return self._value_ in type(self)._value2member_map_


class AppAudienceRole(OpenStrEnum):
    """Роль в пространстве для правила аудитории"""

    OWNER = "owner"  # Владелец пространства
    ADMIN = "admin"  # Администратор
    USER = "user"  # Сотрудник
    MULTI_GUEST = "multi_guest"  # Мульти-гость
    GUEST = "guest"  # Гость


class AppBotAction(OpenStrEnum):
    """Что случилось с подключением бота"""

    CONNECTED = "connected"  # Бота подключили или заменили права подключения
    REVOKED = "revoked"  # Подключение отозвали


class AppCallSide(OpenStrEnum):
    """От чьего имени приложение обращается к функции"""

    USER = "user"  # От имени сотрудника
    BOT = "bot"  # От бота приложения


class AppDependencyDirection(OpenStrEnum):
    """Направление вызова между приложениями"""

    INCOMING = "incoming"  # Другое приложение вызывает это
    OUTGOING = "outgoing"  # Это приложение вызывает другое


class AppEntryChange(OpenStrEnum):
    """Как изменилась точка входа относительно текущей версии"""

    ADDED = "added"  # Новая точка входа
    REMOVED = "removed"  # Точки входа больше нет
    CHANGED = "changed"  # Права точки входа изменились


class AppEntryKind(OpenStrEnum):
    """Вид точки входа приложения"""

    QUERY = "query"  # Запрос: читает базу
    MUTATION = "mutation"  # Мутация: меняет базу
    ACTION = "action"  # Действие: сеть, Пачка, файлы и вызов других функций
    JOB = "job"  # Задание: внешний вызов, который выполняется не больше одного раза
    WEBHOOK = "webhook"  # Вебхук: принимает запросы внешнего сервиса
    PACHCAEVENT = "pachcaEvent"  # Обработчик события Пачки
    WIDGET = "widget"  # Виджет: блоки в сообщении чата для того, кто смотрит


class AppFunctionKind(OpenStrEnum):
    """Вид функции приложения"""

    QUERY = "query"  # Читает данные приложения, вызывается методом чтения
    MUTATION = "mutation"  # Меняет данные приложения
    ACTION = "action"  # Действует: меняет данные, обращается к API Пачки или во внешнюю сеть
    JOB = "job"  # Ставит задание в очередь и возвращает его номер, а выполняется задание после ответа


class AppLimitSource(OpenStrEnum):
    """Откуда значение лимита"""

    DEFAULT = "default"  # Общее значение платформы приложений
    COMPANY = "company"  # Задано этому пространству


class AppLogKind(OpenStrEnum):
    """Вид записи журнала приложения"""

    FUNCTION = "function"  # Ошибка задания, обработчика вебхука или события либо ответ с ошибкой на запрос к адресу приложения. Ошибки функций, вызванных с экрана, не записываются
    FETCH = "fetch"  # Запрос функции во внешнюю сеть
    PACHCA = "pachca"  # Запрос к API Пачки
    WEBHOOK = "webhook"  # Вызов вебхука приложения
    CSP = "csp"  # Фронт приложения нарушил ограничения браузера
    EVENT = "event"  # Событие Пачки для приложения: принято или не принято, причина в `reason`
    PLATFORM = "platform"  # Загрузка версии или отказ в ней (с кодом отказа в `reason`), предупреждение платформы о версии
    API = "api"  # Вызов функции через внешний API
    ACCESS = "access"  # Сброс доступа после смены аудитории или роли: сколько сотрудников и закрытых соединений
    WIDGET = "widget"  # Виджет не собрался или на его кнопку пришёл отказ, причина в `reason`
    SCHEDULE = "schedule"  # Расписание остановили, возобновили или отменили в настройках приложения или через API


class AppPermissionKind(OpenStrEnum):
    """Вид записи в списке прав приложения"""

    BOT = "bot"  # Право бота приложения
    USER = "user"  # Право от имени пользователя
    EVENT = "event"  # Событие Пачки, на которое подписан бот
    NET = "net"  # Сеть и устройства: хост запросов, хост фронта, вебхук, ключ внешнего сервиса, коннектор, прокси, камера, микрофон или геолокация
    WARN = "warn"  # Предупреждение, например об опасной комбинации прав


class AppScheduleCallState(OpenStrEnum):
    """Состояние вызова другого задания"""

    PENDING = "pending"  # Ещё не передан
    DELIVERED = "delivered"  # Принят, задание выполняется
    RETURNED = "returned"  # Задание закончено, результат получен
    CANCELED = "canceled"  # Отменён


class AppScheduleRunPhase(OpenStrEnum):
    """Чем занят незаконченный запуск"""

    RUNNING = "running"  # Обработчик работает
    READY = "ready"  # Ждёт свободного места в очереди заданий
    WAITING = "waiting"  # Ждёт своего срока, срока отложенного шага или результата вызванного задания


class AppScheduleRunState(OpenStrEnum):
    """Состояние запуска"""

    PENDING = "pending"  # Ещё не начался
    RUNNING = "running"  # Начался и не закончен, в том числе пока ждёт отложенного шага или другого задания
    SUCCESS = "success"  # Закончен
    FAILED = "failed"  # Закончен с ошибкой
    CANCELED = "canceled"  # Отменён
    SKIPPED = "skipped"  # Не состоялся: причина в `error`


class AppScheduleState(OpenStrEnum):
    """Состояние расписания"""

    ACTIVE = "active"  # Работает: ждёт следующего срока или его запуск идёт
    PAUSED = "paused"  # Приостановлено человеком или потому, что задания больше нет в версии
    CONSENT_REQUIRED = "consent_required"  # Ждёт согласия сотрудника на права задания, после него продолжится само
    DONE = "done"  # Разовое расписание отработало, или его срок прошёл на паузе
    CANCELED = "canceled"  # Отменено, возобновить нельзя


class AppScheduleStepState(OpenStrEnum):
    """Состояние шага"""

    READY = "ready"  # Ждёт места в очереди
    WAITING = "waiting"  # Ждёт своего срока или результата вызванного задания
    RUNNING = "running"  # Выполняется
    SUCCESS = "success"  # Выполнен
    FAILED = "failed"  # Закончен с ошибкой
    CANCELED = "canceled"  # Отменён


class AppScheduleStepType(OpenStrEnum):
    """Вид шага задания"""

    ACTION = "action"  # Обращается к сети, Пачке и другим функциям
    MUTATION = "mutation"  # Меняет базу одной транзакцией


class AuditAppCallOutcome(OpenStrEnum):
    """Чем кончился вызов"""

    OK = "ok"  # Функция или метод выполнились
    REFUSED = "refused"  # Вызов не разрешён, функция не запускалась
    FAILED = "failed"  # Ответ с ошибкой
    UNKNOWN = "unknown"  # Ответа нет, действие могло выполниться


class AuditEventKey(OpenStrEnum):
    """Тип аудит-события"""

    USER_LOGIN = "user_login"  # Пользователь успешно вошел в систему
    USER_LOGOUT = "user_logout"  # Пользователь вышел из системы
    USER_2FA_FAIL = "user_2fa_fail"  # Неудачная попытка двухфакторной аутентификации
    USER_2FA_SUCCESS = "user_2fa_success"  # Успешная двухфакторная аутентификация
    USER_2FA_DISABLED = "user_2fa_disabled"  # Двухфакторная аутентификация отключена у сотрудника
    LOGIN_GRANT_CREATED = "login_grant_created"  # Создан QR-код для входа в мобильное приложение
    LOGIN_GRANT_APPROVED = "login_grant_approved"  # Сотрудник подтвердил вход по QR-коду
    LOGIN_GRANT_DENIED = "login_grant_denied"  # Вход по QR-коду отклонён
    USER_CREATED = "user_created"  # Создана новая учетная запись пользователя
    USER_DELETED = "user_deleted"  # Учетная запись пользователя удалена
    USER_ROLE_CHANGED = "user_role_changed"  # Роль пользователя была изменена
    USER_UPDATED = "user_updated"  # Данные пользователя обновлены
    TAG_CREATED = "tag_created"  # Создан новый тег
    TAG_DELETED = "tag_deleted"  # Тег удален
    USER_ADDED_TO_TAG = "user_added_to_tag"  # Пользователь добавлен в тег
    USER_REMOVED_FROM_TAG = "user_removed_from_tag"  # Пользователь удален из тега
    CHAT_CREATED = "chat_created"  # Создан новый чат
    CHAT_RENAMED = "chat_renamed"  # Чат переименован
    CHAT_PERMISSION_CHANGED = "chat_permission_changed"  # Изменены права доступа к чату
    USER_CHAT_JOIN = "user_chat_join"  # Пользователь присоединился к чату
    USER_CHAT_LEAVE = "user_chat_leave"  # Участник вышел из чата сам, его исключили или перевели в гости. Уход вместе с тегом записывает событие `user_removed_from_tag` или `tag_removed_from_chat`.
    TAG_ADDED_TO_CHAT = "tag_added_to_chat"  # Тег добавлен в чат
    TAG_REMOVED_FROM_CHAT = "tag_removed_from_chat"  # Тег удален из чата
    MESSAGE_UPDATED = "message_updated"  # Сообщение отредактировано
    MESSAGE_DELETED = "message_deleted"  # Сообщение удалено
    MESSAGE_CREATED = "message_created"  # Сообщение создано
    REACTION_CREATED = "reaction_created"  # Реакция добавлена
    REACTION_DELETED = "reaction_deleted"  # Реакция удалена
    THREAD_CREATED = "thread_created"  # Тред создан
    ACCESS_TOKEN_CREATED = "access_token_created"  # Создан новый токен доступа
    ACCESS_TOKEN_UPDATED = "access_token_updated"  # Токен доступа обновлен
    ACCESS_TOKEN_DESTROY = "access_token_destroy"  # Токен доступа удален
    KMS_ENCRYPT = "kms_encrypt"  # Данные зашифрованы
    KMS_DECRYPT = "kms_decrypt"  # Данные расшифрованы
    KMS_KEY_MIGRATION_STARTED = "kms_key_migration_started"  # Начат перенос ключей данных под новый ключ шифрования
    KMS_KEY_MIGRATION_COMPLETED = "kms_key_migration_completed"  # Завершён перенос ключей данных под новый ключ шифрования
    AUDIT_EVENTS_ACCESSED = "audit_events_accessed"  # Доступ к журналам аудита получен
    COMPANY_CHATS_ACCESSED = "company_chats_accessed"  # Получен список всех чатов пространства
    COMPANY_BOTS_ACCESSED = "company_bots_accessed"  # Получен список всех ботов пространства
    COMPANY_MESSAGES_ACCESSED = "company_messages_accessed"  # Получена история сообщения
    DLP_VIOLATION_DETECTED = "dlp_violation_detected"  # Срабатывание правила DLP-системы
    SEARCH_USERS_API = "search_users_api"  # Поиск сотрудников через API
    SEARCH_CHATS_API = "search_chats_api"  # Поиск чатов через API
    SEARCH_MESSAGES_API = "search_messages_api"  # Поиск сообщений через API
    BOT_SCOPES_UPDATED = "bot_scopes_updated"  # Изменены скоупы токена бота
    BOT_WEBHOOK_SETTINGS_UPDATED = "bot_webhook_settings_updated"  # Изменены настройки исходящего вебхука бота
    BOT_TOKEN_RECREATED = "bot_token_recreated"  # Токен бота перевыпущен (ротация)
    BOT_DELETED = "bot_deleted"  # Бот удалён
    BOT_OAUTH_CLIENT_UPDATED = "bot_oauth_client_updated"  # Изменены параметры OAuth-клиента бота
    BOT_OAUTH_CLIENT_DISABLED = "bot_oauth_client_disabled"  # У бота выключена авторизация от имени сотрудника
    BOT_OAUTH_CLIENT_SECRET_ROTATED = "bot_oauth_client_secret_rotated"  # Обновлён секрет OAuth-клиента бота
    BOT_OAUTH_CLIENT_SECRET_ISSUED = "bot_oauth_client_secret_issued"  # Выпущен секрет OAuth-клиента бота
    BOT_TOKEN_CREATED = "bot_token_created"  # Выпущен токен бота
    BOT_TOKEN_UPDATED = "bot_token_updated"  # Изменены имя или скоупы токена бота
    BOT_TOKEN_REISSUED = "bot_token_reissued"  # Отдельный токен бота перевыпущен
    BOT_TOKEN_DELETED = "bot_token_deleted"  # Токен бота удалён
    OAUTH_AUTHORIZATION_GRANTED = "oauth_authorization_granted"  # Пользователь выдал OAuth-клиенту доступ к своим данным
    OAUTH_AUTHORIZATION_REVOKED = "oauth_authorization_revoked"  # Доступ OAuth-клиента к данным пользователя отозван
    OAUTH_TOKEN_REVOKED = "oauth_token_revoked"  # OAuth-клиент отозвал выданный ему токен
    OAUTH_DEVICE_AUTHORIZATION_APPROVED = "oauth_device_authorization_approved"  # Сотрудник подтвердил вход приложения с устройства
    OAUTH_DEVICE_AUTHORIZATION_DENIED = "oauth_device_authorization_denied"  # Сотрудник отклонил вход приложения с устройства
    VIDEO_CALL_STARTED = "video_call_started"  # Видеозвонок начат
    VIDEO_CALL_FINISHED = "video_call_finished"  # Видеозвонок завершён
    VIDEO_CALL_RECORDING_READY = "video_call_recording_ready"  # Запись видеозвонка готова
    EXCHANGE_DISABLED = "exchange_disabled"  # Отключена интеграция с Exchange
    EMBEDDED_APP_DEVICES_GRANTED = "embedded_app_devices_granted"  # Сотрудник разрешил приложению камеру, микрофон или геопозицию и запомнил выбор
    EMBEDDED_APP_DEVICE_DISABLED = "embedded_app_device_disabled"  # Сотрудник отключил запомненный доступ приложения к устройству
    EMBEDDED_APP_CALL = "embedded_app_call"  # Приложение вызвало функцию другого приложения или метод API от подключённого бота


class AuditLoginGrantDenyReason(OpenStrEnum):
    """Причина отказа во входе по QR-коду"""

    DENIED = "denied"  # Сотрудник отклонил вход
    VERIFICATION_FAILED = "verification_failed"  # Сотрудник ввёл не те цифры, что показало устройство


class AuditLoginGrantDevicePlatform(OpenStrEnum):
    """Платформа мобильного приложения, в котором выполняется вход по QR-коду"""

    IOS = "iOS"  # Приложение для iOS
    ANDROID = "Android"  # Приложение для Android
    RUSTORE = "Rustore"  # Приложение для Android из RuStore
    APPGALLERY = "Appgallery"  # Приложение для Android из AppGallery


class BotCanEdit(OpenStrEnum):
    """Роль, которой разрешено редактировать настройки бота"""

    ADMIN = "admin"  # Администраторы компании
    CHAT_OWNERS = "chat_owners"  # Владельцы и администраторы неархивных бесед и каналов, в которые добавлен бот


class BotEventName(OpenStrEnum):
    """Событие исходящего вебхука бота"""

    MESSAGE_NEW = "message_new"  # Новое сообщение
    MESSAGE_UPDATE = "message_update"  # Сообщение отредактировано
    MESSAGE_DELETE = "message_delete"  # Сообщение удалено
    REACTION_NEW = "reaction_new"  # Добавлена реакция
    REACTION_DELETE = "reaction_delete"  # Реакция удалена
    BUTTON_CLICK = "button_click"  # Нажата кнопка
    MESSAGE_LINK_SHARED = "message_link_shared"  # В сообщении отправлена ссылка (для unfurl)
    CHAT_MEMBER_ADD = "chat_member_add"  # Участник добавлен в чат
    CHAT_MEMBER_REMOVE = "chat_member_remove"  # Участник удалён из чата или вышел сам
    COMPANY_MEMBER_INVITE = "company_member_invite"  # Сотрудник приглашён в компанию
    COMPANY_MEMBER_CONFIRM = "company_member_confirm"  # Сотрудник подтвердил приглашение
    COMPANY_MEMBER_SUSPEND = "company_member_suspend"  # Сотрудник деактивирован
    COMPANY_MEMBER_ACTIVATE = "company_member_activate"  # Сотрудник активирован
    COMPANY_MEMBER_DELETE = "company_member_delete"  # Сотрудник удалён из компании
    COMPANY_MEMBER_UPDATE = "company_member_update"  # Данные сотрудника изменены
    VIDEO_CALL_STARTED = "video_call_started"  # Видеозвонок начался
    VIDEO_CALL_FINISHED = "video_call_finished"  # Видеозвонок завершился
    VIDEO_CALL_RECORDING_READY = "video_call_recording_ready"  # Запись видеозвонка готова


class BotTemplateEngine(OpenStrEnum):
    """Шаблонизатор для форматирования входящих вебхуков"""

    LIQUID = "liquid"  # Liquid — условия, циклы и фильтры
    MUSTACHE = "mustache"  # Mustache — простая подстановка без логики


class BotTriggerOn(OpenStrEnum):
    """Условие срабатывания исходящего вебхука бота"""

    COMMANDS = "commands"  # Только на команды (триггер-слова) из commands
    ALL_MESSAGES = "all_messages"  # На все сообщения в чатах, где есть бот
    UNFURL = "unfurl"  # На развёртывание ссылок (link previews)


class BotWebhookKind(OpenStrEnum):
    """Источник входящего вебхука бота"""

    SIMPLE = "simple"  # Свой формат: сообщение собирается из тела запроса по шаблону бота
    GITLAB = "gitlab"  # GitLab: Пачка сама разбирает запрос и собирает сообщение
    GRAFANA = "grafana"  # Grafana: Пачка сама разбирает запрос и собирает сообщение


class BotWhoCanAdd(OpenStrEnum):
    """Кто может добавлять бота в чаты"""

    CREATOR = "creator"  # Только создатель бота
    CREATOR_ADMIN = "creator_admin"  # Создатель и администраторы компании
    CREATOR_ADMIN_USER = "creator_admin_user"  # Создатель, администраторы и участники компании
    ANYONE = "anyone"  # Публичный бот: добавить его может любой сотрудник, кроме гостей и мульти-гостей


class ChatActivity(StrEnum):
    """Состояние чатов в выборке"""

    ACTIVE = "active"  # Только активные чаты
    ARCHIVED = "archived"  # Только архивные чаты


class ChatAvailability(StrEnum):
    """Доступность чатов для пользователя"""

    IS_MEMBER = "is_member"  # Чаты, где пользователь является участником
    PUBLIC = "public"  # Все открытые чаты компании, вне зависимости от участия в них пользователя


class ChatMemberRole(StrEnum):
    """Роль участника чата"""

    ADMIN = "admin"  # Админ
    EDITOR = "editor"  # Редактор (доступно только для каналов)
    MEMBER = "member"  # Участник или подписчик


class ChatMemberRoleFilter(StrEnum):
    """Роль участника чата (с фильтром все)"""

    ALL = "all"  # Любая роль
    OWNER = "owner"  # Создатель
    ADMIN = "admin"  # Админ
    EDITOR = "editor"  # Редактор
    MEMBER = "member"  # Участник/подписчик


class ChatSortField(StrEnum):
    """Поле сортировки чатов"""

    ID = "id"  # По идентификатору чата
    LAST_MESSAGE_AT = "last_message_at"  # По дате и времени создания последнего сообщения


class ChatSubtype(StrEnum):
    """Тип чата"""

    DISCUSSION = "discussion"  # Канал или беседа
    THREAD = "thread"  # Тред


class CompanyManagementAccess(OpenStrEnum):
    """Кто может пользоваться возможностью в пространстве"""

    ALL = "all"  # Все сотрудники
    ADMINS = "admins"  # Только администраторы


class CustomPropertyDataType(OpenStrEnum):
    """Тип данных дополнительного поля"""

    STRING = "string"  # Строковое значение
    NUMBER = "number"  # Числовое значение
    DATE = "date"  # Дата
    LINK = "link"  # Ссылка


class DraftRepetitionInterval(OpenStrEnum):
    """Периодичность повтора отложенного сообщения"""

    ONCE = "once"  # Один раз
    DAILY = "daily"  # Каждый день
    WEEKLY = "weekly"  # Каждую неделю
    MONTHLY = "monthly"  # Каждый месяц
    EVERY_2_MONTHS = "every_2_months"  # Раз в два месяца
    EVERY_3_MONTHS = "every_3_months"  # Раз в три месяца
    EVERY_4_MONTHS = "every_4_months"  # Раз в четыре месяца
    EVERY_6_MONTHS = "every_6_months"  # Раз в полгода
    YEARLY = "yearly"  # Раз в год


class DraftType(StrEnum):
    """Что возвращать в списке черновиков"""

    REGULAR = "regular"  # Обычные черновики
    SCHEDULED = "scheduled"  # Отложенные сообщения
    ALL = "all"  # И черновики, и отложенные сообщения


class FileTarget(StrEnum):
    """Что отдать вместо исходного файла"""

    PDF_PREVIEW = "pdf_preview"  # Документ, переведённый в PDF
    PDF_FIRST_PAGE = "pdf_first_page"  # Первая страница документа картинкой
    THUMB = "thumb"  # Уменьшенная копия изображения
    IMAGE = "image"  # Изображение как есть


class FileType(OpenStrEnum):
    """Тип файла"""

    FILE = "file"  # Обычный файл
    IMAGE = "image"  # Изображение
    AUDIO = "audio"  # Аудиофайл
    VOICE = "voice"  # Голосовое сообщение
    VIDEO = "video"  # Видеофайл


class InviteStatus(OpenStrEnum):
    """Статус приглашения пользователя"""

    CONFIRMED = "confirmed"  # Принято
    SENT = "sent"  # Отправлено


class MemberEventType(OpenStrEnum):
    """Тип события webhook для участников"""

    ADD = "add"  # Добавление
    REMOVE = "remove"  # Удаление


class MessageEntityType(OpenStrEnum):
    """Тип сущности для сообщений"""

    DISCUSSION = "discussion"  # Беседа или канал
    THREAD = "thread"  # Тред
    USER = "user"  # Пользователь


class MessageHistoryAction(OpenStrEnum):
    """Что произошло с состоянием сообщения"""

    EDITED = "edited"  # Сообщение отредактировали
    DELETED = "deleted"  # Сообщение удалили
    CURRENT = "current"  # Текущее состояние сообщения
    UNKNOWN = "unknown"  # Старая запись, по которой не определить, правка это или удаление


class MessageHistorySource(OpenStrEnum):
    """Кто изменил сообщение"""

    EMPLOYEE = "employee"  # Сотрудник
    BOT = "bot"  # Бот
    DLP = "dlp"  # Правило DLP заменило текст
    SYSTEM = "system"  # Сама Пачка, например когда прикрепляет к сообщению картинку по ссылке


class MessageSearchSort(StrEnum):
    """Сортировка результатов поиска сообщений"""

    CREATED_AT = "created_at"  # По дате создания (хронология)
    RELEVANCE = "relevance"  # По релевантности


class MessageSortField(StrEnum):
    ID = "id"  # По идентификатору сообщения


class MessageSource(OpenStrEnum):
    """Через что отправлено сообщение токеном сотрудника"""

    APPLICATION = "application"  # Через программу, которой сотрудник выдал доступ: Pachca CLI, клиент MCP или бота с авторизацией от имени сотрудника
    PERSONAL_TOKEN = "personal_token"  # Персональным токеном сотрудника


class MessageTextUnavailableReason(OpenStrEnum):
    """Почему текст состояния не пришёл"""

    PERSONAL_CHAT_RULE = "personal_chat_rule"  # Сообщение из личной переписки, а выгрузка личных переписок в пространстве выключена
    NO_KEY_SNAPSHOT = "no_key_snapshot"  # Старое зашифрованное состояние, для которого не сохранился ключ
    DECRYPT_FAILED = "decrypt_failed"  # Текст не удалось расшифровать


class OAuthErrorCode(OpenStrEnum):
    """Код ошибки OAuth"""

    INVALID_TOKEN = "invalid_token"  # Токен не передан, не найден, истёк или отозван
    INSUFFICIENT_SCOPE = "insufficient_scope"  # У токена нет скоупа, который нужен методу
    ROLE_FORBIDDEN = "role_forbidden"  # Скоуп у токена есть, но роль его владельца не позволяет действие
    INVALID_REQUEST = "invalid_request"  # В запросе нет обязательного параметра или он передан неверно
    INVALID_CLIENT = "invalid_client"  # Неверный `client_id` или `client_secret`
    INVALID_GRANT = "invalid_grant"  # Код истёк, уже использован, выдан для другого `redirect_uri` или не подходит `code_verifier`
    UNSUPPORTED_GRANT_TYPE = "unsupported_grant_type"  # Значение `grant_type` не поддерживается
    UNAUTHORIZED_CLIENT = "unauthorized_client"  # Токен выдан другому боту или клиент не подтвердил себя


class OAuthScope(OpenStrEnum):
    """Скоуп доступа OAuth токена"""

    CHATS_READ = "chats:read"  # Просмотр чатов и списка чатов
    CHATS_CREATE = "chats:create"  # Создание новых чатов
    CHATS_UPDATE = "chats:update"  # Изменение настроек чата
    CHATS_MARK_UNREAD = "chats:mark_unread"  # Отметка собственных чатов непрочитанными
    CHATS_MARK_READ = "chats:mark_read"  # Отметка собственных чатов прочитанными
    CHATS_ARCHIVE = "chats:archive"  # Архивация и разархивация чатов
    CHATS_LEAVE = "chats:leave"  # Выход из чатов
    VIDEO_ROOM_LINKS_CREATE = "video_room_links:create"  # Создание ссылок на видеозвонки с возможностью приглашать внешних гостей
    CHAT_MEMBERS_READ = "chat_members:read"  # Просмотр участников чата
    CHAT_MEMBERS_WRITE = "chat_members:write"  # Добавление, изменение и удаление участников чата
    CHAT_EXPORTS_READ = "chat_exports:read"  # Скачивание экспортов чата
    CHAT_EXPORTS_WRITE = "chat_exports:write"  # Создание экспортов чата
    MESSAGES_READ = "messages:read"  # Просмотр сообщений в чатах
    MESSAGES_CREATE = "messages:create"  # Отправка сообщений
    MESSAGES_UPDATE = "messages:update"  # Редактирование сообщений
    MESSAGES_DELETE = "messages:delete"  # Удаление сообщений
    REACTIONS_READ = "reactions:read"  # Просмотр реакций на сообщения
    REACTIONS_WRITE = "reactions:write"  # Добавление и удаление реакций
    PINS_WRITE = "pins:write"  # Закрепление и открепление сообщений
    THREADS_READ = "threads:read"  # Просмотр тредов (комментариев)
    THREADS_CREATE = "threads:create"  # Создание тредов (комментариев)
    LINK_PREVIEWS_WRITE = "link_previews:write"  # Unfurl (разворачивание ссылок)
    USERS_READ = "users:read"  # Просмотр информации о сотрудниках и списка сотрудников
    USERS_CREATE = "users:create"  # Создание новых сотрудников
    USERS_UPDATE = "users:update"  # Редактирование данных сотрудника
    USERS_DELETE = "users:delete"  # Удаление сотрудников
    GROUP_TAGS_READ = "group_tags:read"  # Просмотр тегов
    GROUP_TAGS_WRITE = "group_tags:write"  # Создание, редактирование и удаление тегов
    BOTS_READ = "bots:read"  # Просмотр ботов
    BOTS_WRITE = "bots:write"  # Управление ботами
    BOT_SELF_WEBHOOK_WRITE = "bot_self:webhook:write"  # Самостоятельное управление адресом вебхука бота
    BOT_SELF_WRITE = "bot_self:write"  # Самостоятельное управление настройками бота
    PROFILE_READ = "profile:read"  # Просмотр информации о своем профиле
    PROFILE_WRITE = "profile:write"  # Изменение информации о своем профиле
    PROFILE_STATUS_READ = "profile_status:read"  # Просмотр статуса профиля
    PROFILE_STATUS_WRITE = "profile_status:write"  # Изменение и удаление статуса профиля
    PROFILE_AVATAR_WRITE = "profile_avatar:write"  # Изменение и удаление аватара профиля
    USER_STATUS_READ = "user_status:read"  # Просмотр статуса сотрудника
    USER_STATUS_WRITE = "user_status:write"  # Изменение и удаление статуса сотрудника
    USER_AVATAR_WRITE = "user_avatar:write"  # Изменение и удаление аватара сотрудника
    CUSTOM_PROPERTIES_READ = "custom_properties:read"  # Просмотр дополнительных полей
    COMPANY_READ = "company:read"  # Просмотр информации о пространстве и его настроек
    COMPANY_WRITE = "company:write"  # Изменение названия пространства и основных настроек
    INVITE_LINKS_WRITE = "invite_links:write"  # Получение и перевыпуск ссылки-приглашения в пространство
    AUDIT_EVENTS_READ = "audit_events:read"  # Просмотр журнала аудита
    COMPANY_CHATS_READ = "company_chats:read"  # Просмотр списка всех чатов пространства
    COMPANY_BOTS_READ = "company_bots:read"  # Просмотр списка всех ботов пространства
    COMPANY_MESSAGES_READ = "company_messages:read"  # Просмотр истории сообщений пространства
    TASKS_READ = "tasks:read"  # Просмотр напоминаний
    TASKS_CREATE = "tasks:create"  # Создание напоминаний
    TASKS_UPDATE = "tasks:update"  # Изменение напоминания
    TASKS_DELETE = "tasks:delete"  # Удаление напоминания
    FILES_READ = "files:read"  # Скачивание файлов
    UPLOADS_WRITE = "uploads:write"  # Получение данных для загрузки файлов
    VIEWS_WRITE = "views:write"  # Открытие форм (представлений)
    WEBHOOKS_EVENTS_READ = "webhooks:events:read"  # Просмотр лога вебхуков
    WEBHOOKS_EVENTS_DELETE = "webhooks:events:delete"  # Удаление записи в логе вебхука
    SEARCH_USERS = "search:users"  # Поиск по сотрудникам
    SEARCH_CHATS = "search:chats"  # Поиск по чатам
    SEARCH_MESSAGES = "search:messages"  # Поиск по сообщениям
    DRAFTS_READ = "drafts:read"  # Просмотр черновиков и отложенных сообщений
    DRAFTS_WRITE = "drafts:write"  # Создание, изменение и удаление черновиков и отложенных сообщений
    IMPORTANT_MESSAGES_READ = "important_messages:read"  # Просмотр важных сообщений
    IMPORTANT_MESSAGES_WRITE = "important_messages:write"  # Добавление сообщений в важные и удаление из важных
    APPS_READ = "apps:read"  # Просмотр доступных приложений, а у тех, что можно менять, их журнала, исходников и имён секретов
    APPS_WRITE = "apps:write"  # Создание, загрузка версий, изменение и удаление приложений и их секретов
    APP_FUNCTIONS_READ = "app_functions:read"  # Список функций приложений и вызов функций чтения (query)
    APP_FUNCTIONS_USE = "app_functions:use"  # Вызов функций приложений, которые меняют данные или действуют (mutation, action и job)


class OAuthTokenTypeHint(StrEnum):
    """Что передано в запросе на отзыв токена"""

    ACCESS_TOKEN = "access_token"  # Токен сотрудника
    REFRESH_TOKEN = "refresh_token"  # Токен обновления


class ReactionEventType(OpenStrEnum):
    """Тип события webhook для реакций"""

    NEW = "new"  # Создание
    DELETE = "delete"  # Удаление


class ReadStateStatus(OpenStrEnum):
    """Доступность данных о непрочитанном"""

    AVAILABLE = "available"  # Данные есть, приходят и остальные поля
    UNAVAILABLE = "unavailable"  # Счётчики временно недоступны, остальных полей нет


class SearchEntityType(StrEnum):
    """Тип сущности для поиска"""

    USER = "User"  # Пользователь
    TASK = "Task"  # Напоминание


class SearchSortOrder(StrEnum):
    """Сортировка результатов поиска"""

    BY_SCORE = "by_score"  # По релевантности
    ALPHABETICAL = "alphabetical"  # По алфавиту
    CREATION = "creation"  # По дате создания


class SortOrder(StrEnum):
    """Порядок сортировки"""

    ASC = "asc"  # По возрастанию
    DESC = "desc"  # По убыванию


class TaskKind(OpenStrEnum):
    """Тип напоминания"""

    CALL = "call"  # Позвонить контакту
    MEETING = "meeting"  # Встреча
    REMINDER = "reminder"  # Простое напоминание
    EVENT = "event"  # Событие
    EMAIL = "email"  # Написать письмо


class TaskStatus(OpenStrEnum):
    """Статус напоминания"""

    DONE = "done"  # Выполнено
    UNDONE = "undone"  # Активно


class UserCreateRole(StrEnum):
    """Роль пользователя, допустимая при создании сотрудника. Для роли `guest` параметр `chat_ids` обязателен и должен содержать ровно один чат."""

    ADMIN = "admin"  # Администратор
    USER = "user"  # Сотрудник
    MULTI_GUEST = "multi_guest"  # Мульти-гость
    GUEST = "guest"  # Гость


class UserEventType(OpenStrEnum):
    """Тип события webhook для пользователей"""

    INVITE = "invite"  # Приглашение
    CONFIRM = "confirm"  # Подтверждение
    UPDATE = "update"  # Обновление
    SUSPEND = "suspend"  # Приостановка
    ACTIVATE = "activate"  # Активация
    DELETE = "delete"  # Удаление


class UserRole(OpenStrEnum):
    """Роль пользователя в системе"""

    ADMIN = "admin"  # Администратор
    USER = "user"  # Сотрудник
    MULTI_GUEST = "multi_guest"  # Мульти-гость
    GUEST = "guest"  # Гость


class UserRoleInput(StrEnum):
    """Роль пользователя, допустимая при редактировании сотрудника. Роль `guest` передают вместе с `chat_ids`, в котором ровно один чат."""

    ADMIN = "admin"  # Администратор
    USER = "user"  # Сотрудник
    MULTI_GUEST = "multi_guest"  # Мульти-гость
    GUEST = "guest"  # Гость


class ValidationErrorCode(OpenStrEnum):
    """Коды ошибок валидации"""

    BLANK = "blank"  # Обязательное поле (не может быть пустым)
    TOO_LONG = "too_long"  # Слишком длинное значение (пояснения вы получите в поле message)
    INVALID = "invalid"  # Поле не соответствует правилам (пояснения вы получите в поле message)
    INCLUSION = "inclusion"  # Поле имеет непредусмотренное значение
    EXCLUSION = "exclusion"  # Поле имеет недопустимое значение
    TAKEN = "taken"  # Название для этого поля уже существует
    WRONG_EMOJI = "wrong_emoji"  # Emoji статуса не может содержать значения отличные от Emoji символа
    NOT_FOUND = "not_found"  # Объект не найден
    ALREADY_EXISTS = "already_exists"  # Объект с такими данными уже есть. Конфликтующее поле приходит в key, если его удалось определить
    PERSONAL_CHAT = "personal_chat"  # Ошибка личного чата (пояснения вы получите в поле message)
    DISPLAYED_ERROR = "displayed_error"  # Отображаемая ошибка (пояснения вы получите в поле message)
    NOT_AUTHORIZED = "not_authorized"  # Действие запрещено
    INVALID_DATE_RANGE = "invalid_date_range"  # Выбран слишком большой диапазон дат
    INVALID_WEBHOOK_URL = "invalid_webhook_url"  # Некорректный URL вебхука
    RATE_LIMIT = "rate_limit"  # Достигнут лимит запросов
    LICENSES_LIMIT = "licenses_limit"  # Превышен лимит активных сотрудников. Больше не возвращается
    USER_LIMIT = "user_limit"  # Превышен лимит количества реакций, которые может добавить пользователь (20 уникальных реакций)
    UNIQUE_LIMIT = "unique_limit"  # Превышен лимит количества уникальных реакций, которые можно добавить на сообщение (30 уникальных реакций)
    GENERAL_LIMIT = "general_limit"  # Превышен лимит количества реакций, которые можно добавить на сообщение (1000 реакций) или лимит непрочитанных чатов и тредов для фильтра `unread` (50 000)
    UNHANDLED = "unhandled"  # Запрос не выполнен: сбой на сервере или значение, которое сервер не смог разобрать, а текст в message всегда общий
    TRIGGER_NOT_FOUND = "trigger_not_found"  # Не удалось найти идентификатор события
    TRIGGER_EXPIRED = "trigger_expired"  # Время жизни идентификатора события истекло
    REQUIRED = "required"  # Обязательный параметр не передан
    IN = "in"  # Недопустимое значение (не входит в список допустимых)
    NOT_APPLICABLE = "not_applicable"  # Значение неприменимо в данном контексте (пояснения вы получите в поле message)
    SELF_UPDATE = "self_update"  # Нельзя изменить свои собственные данные
    OWNER_PROTECTED = "owner_protected"  # Нельзя изменить данные владельца
    ALREADY_ASSIGNED = "already_assigned"  # Значение уже назначено
    NEXT_SEND_AT_INVALID = "next_send_at_invalid"  # Ближайшая отправка отложенного сообщения приходится на прошлое
    SCHEDULE_INVALID = "schedule_invalid"  # Расписание отложенного сообщения не складывается в повтор
    SCHEDULE_END_DATE_INVALID = "schedule_end_date_invalid"  # Расписание заканчивается раньше ближайшей отправки
    SCHEDULED_MESSAGES_LIMIT = "scheduled_messages_limit"  # Превышен лимит отложенных сообщений на чат (50)
    DRAFT_TYPE_CHANGE_FORBIDDEN = "draft_type_change_forbidden"  # Отложенное сообщение нельзя превратить обратно в черновик
    CONFIDENTIAL_DOWNLOAD_DENIED = "confidential_download_denied"  # Скачивание файла запрещено: нужен запрос из безопасного контура или в файле найден вирус
    DECRYPTION_FAILED = "decryption_failed"  # Не удалось расшифровать файл
    BOT_ADD_DENIED = "bot_add_denied"  # Правило бота «Кто может добавлять бота в чаты» не разрешает вам добавить его: `id` таких ботов приходят в `value`
    SINGLE_CHAT_BOT_OCCUPIED = "single_chat_bot_occupied"  # Бот с настройкой «Ограничить одним чатом» уже состоит в другой беседе или канале (архивные не в счёт): `id` таких ботов приходят в `value`
    SINGLE_CHAT_BOT_TAG_DENIED = "single_chat_bot_tag_denied"  # Бота с настройкой «Ограничить одним чатом» нельзя добавить в тег
    RESTRICTED_BOT_TAG_DENIED = "restricted_bot_tag_denied"  # В тег можно добавить только бота, которого может добавить в чат любой сотрудник
    BOT_CHANGED_CONCURRENTLY = "bot_changed_concurrently"  # Настройки бота изменились во время запроса: повторите его
    TIMEOUT = "timeout"  # Поиск не уложился по времени: сузьте запрос и повторите
    DAILY_INVITES_LIMIT = "daily_invites_limit"  # Бесплатное пространство исчерпало суточный лимит писем-приглашений: остаток и время сброса — в `payload`
    VOICE_MESSAGES_DISABLED = "voice_messages_disabled"  # В пространстве запрещены голосовые сообщения: файл с `file_type: voice` не отправить
    WEBHOOK_URL_INVALID = "webhook_url_invalid"  # Адрес вебхука должен быть URL с протоколом `http` или `https` и именем хоста
    WEBHOOK_URL_UNRESOLVED = "webhook_url_unresolved"  # Не удалось определить IP-адрес домена из адреса вебхука
    WEBHOOK_URL_FORBIDDEN = "webhook_url_forbidden"  # Адрес вебхука ведёт во внутреннюю или зарезервированную сеть
    BLOCKED_BY_SSO = "blocked_by_sso"  # Поле заполняется из SSO или нужно для входа через SSO, через API его не изменить (пояснения вы получите в поле message)
    FORBIDDEN = "forbidden"  # Недостаточно прав для выполнения действия (пояснения вы получите в поле message)
    PERMISSION_DENIED = "permission_denied"  # Доступ запрещён (недостаточно прав)
    ACCESS_DENIED = "access_denied"  # Доступ запрещён
    WRONG_PARAMS = "wrong_params"  # Некорректные параметры запроса (пояснения вы получите в поле message)
    PAYMENT_REQUIRED = "payment_required"  # Требуется оплата
    MIN_LENGTH = "min_length"  # Значение слишком короткое (пояснения вы получите в поле message)
    MAX_LENGTH = "max_length"  # Значение слишком длинное (пояснения вы получите в поле message)
    USE_OF_SYSTEM_WORDS = "use_of_system_words"  # Использовано зарезервированное системное слово (here, all)
    EXPORT_FILE_NOT_FOUND = "export_file_not_found"  # Файл экспорта не найден или ещё не готов
    CANNOT_KICK_OWNER = "cannot_kick_owner"  # Нельзя исключить владельца чата
    PIN_FAILED = "pin_failed"  # Не удалось закрепить сообщение
    MESSAGE_DELETED = "message_deleted"  # Сообщение удалено
    THREAD_MESSAGE = "thread_message"  # Нельзя создать тред для сообщения, которое уже находится в треде
    VIEW_NOT_FOUND = "view_not_found"  # Представление не найдено или принадлежит другому боту
    SUBMIT_EXPIRED = "submit_expired"  # Время на ответ об отправке формы истекло или ответ уже был принят
    SERVICE_UNAVAILABLE = "service_unavailable"  # Сервис временно недоступен: повторите запрос, после `502` на вызов функции приложения сначала проверьте результат
    VERSION_CONFLICT = "version_conflict"  # Текущая версия приложения не та, от которой сделана загрузка
    CONSENT_REQUIRED = "consent_required"  # Права, хосты или события приложения изменились, а загрузка не подтверждает их
    SDK_OUTDATED = "sdk_outdated"  # Приложение собрано на версии `@pachca/app-sdk`, которую платформа не принимает: причина и команда обновления — в `message`
    PROTOCOL_UNSUPPORTED = "protocol_unsupported"  # Платформа приложений не выполняет версию протокола сборки: принимаемые версии — в `payload.accepted`, проблема — в `payload.problems`
    MANIFEST_INVALID = "manifest_invalid"  # Объявления функций, подключения, коннекторы, `browser.ts` или `device.ts` не подходят: по проблеме на строку в `payload.problems`
    ARTIFACT_INVALID = "artifact_invalid"  # Сборка приложения не подходит (функции, схема, статика, исходники): по проблеме на строку в `payload.problems`
    MIGRATION_BLOCKED = "migration_blocked"  # Данные приложения не подходят под схему новой версии: по проблеме на строку в `payload.problems`
    RELEASE_FAILED = "release_failed"  # Сбой платформы приложений при загрузке версии: после `503` повторите загрузку, после `500` повтор обычно не помогает
    QUOTA_EXCEEDED = "quota_exceeded"  # Превышена квота пространства на приложения: проблема — в `payload.problems`, квота, предел и занятое — в `payload.quota`, `payload.limit`, `payload.used`
    PLATFORM_INVALID_ARGS = "platform_invalid_args"  # Аргументы функции приложения не подходят под её схему или не JSON-объект
    PLATFORM_INVALID_RESULT = "platform_invalid_result"  # Функция приложения вернула результат не по своей схеме или больше 2 МиБ
    PLATFORM_UNKNOWN_FUNCTION = "platform_unknown_function"  # У приложения нет такой функции, или у него нет загруженной версии
    PLATFORM_CALLER_FORBIDDEN = "platform_caller_forbidden"  # Функция приложения не открыта внешнему API (`callers`)
    PLATFORM_NOT_IN_AUDIENCE = "platform_not_in_audience"  # Вызывающему не видно приложение, или он не входит ни в одну аудиторию функции
    PLATFORM_METHOD_NOT_ALLOWED = "platform_method_not_allowed"  # Функцию, которая меняет данные (mutation, action или job), вызвали методом чтения
    PLATFORM_READ_ONLY = "platform_read_only"  # Функция чтения попыталась изменить данные приложения
    PLATFORM_FUNCTION_ERROR = "platform_function_error"  # Функция приложения упала: подробности в журнале приложения
    PLATFORM_APP_ERROR = "platform_app_error"  # Функция приложения отказала сама: её сообщение в `message`
    PLATFORM_SCOPE_REQUIRED = "platform_scope_required"  # Токену не хватает разрешения на вызов функции или прав Пачки, нужных её цепочке вызовов
    PLATFORM_RATE_LIMITED = "platform_rate_limited"  # Слишком много вызовов функций приложения: повторите через `Retry-After` секунд
    PLATFORM_APP_UNAVAILABLE = "platform_app_unavailable"  # Приложение сейчас не может выполнить функцию: повторите позже, после `502` сначала проверьте результат
    PLATFORM_IDEMPOTENCY_IN_PROGRESS = "platform_idempotency_in_progress"  # Вызов функции с этим ключом повтора ещё выполняется
    PLATFORM_IDEMPOTENCY_CONFLICT = "platform_idempotency_conflict"  # Ключ повтора уже использован с другими аргументами функции
    PLATFORM_CONSENT_REQUIRED = "platform_consent_required"  # Сотруднику нужно открыть приложение и дать согласие
    PLATFORM_UNAUTHORIZED = "platform_unauthorized"  # Не удалось подтвердить токен вызова приложения
    PLATFORM_ACCESS_DENIED = "platform_access_denied"  # У исполнителя больше нет доступа к приложению
    PLATFORM_BOT_NOT_CONNECTED = "platform_bot_not_connected"  # Нужный функции бот не подключён
    PLATFORM_BOT_SCOPE_MISSING = "platform_bot_scope_missing"  # Боту не выданы необходимые права
    PLATFORM_CONNECTOR_CONSENT_REQUIRED = "platform_connector_consent_required"  # Сотруднику нужно подключить внешний сервис
    PLATFORM_CONNECTOR_USER_REQUIRED = "platform_connector_user_required"  # Вход во внешний сервис доступен только сотруднику
    PLATFORM_TIMEOUT = "platform_timeout"  # Время ожидания истекло. Проверьте исход перед повтором
    PLATFORM_UNAVAILABLE = "platform_unavailable"  # Платформа не смогла запустить функцию
    PLATFORM_TRANSACTION_ROLLED_BACK = "platform_transaction_rolled_back"  # Отказ записи или постановки задания отменил всю транзакцию
    PLATFORM_CONTRACT_CHANGED = "platform_contract_changed"  # Изменился контракт вызываемой функции. Обновите типы и сборку
    PLATFORM_CONFLICT = "platform_conflict"  # Другие изменения помешали функции, её изменения отменены: повторите вызов
    PLATFORM_QUOTA_EXCEEDED = "platform_quota_exceeded"  # Операция приложения превысила квоту пространства
    PLATFORM_REF_MISSING = "platform_ref_missing"  # Связанная запись не найдена
    PLATFORM_REF_IN_USE = "platform_ref_in_use"  # На удаляемую запись ещё ссылаются
    PLATFORM_FILE_TOO_LARGE = "platform_file_too_large"  # Размер файла превышает предел
    PLATFORM_RESPONSE_TOO_LARGE = "platform_response_too_large"  # Размер ответа превышает предел


class VideoCallEventType(OpenStrEnum):
    """Тип события видеозвонка"""

    STARTED = "started"  # Видеозвонок начался
    FINISHED = "finished"  # Видеозвонок завершился
    RECORDING_READY = "recording_ready"  # Запись видеозвонка готова


class VoiceTranscriptStatus(OpenStrEnum):
    """Статус расшифровки голосового сообщения"""

    PENDING = "pending"  # Расшифровка запрошена и ещё не готова
    FAILED = "failed"  # Расшифровка не удалась
    SUCCESS = "success"  # Расшифровка готова


class WebhookEventType(OpenStrEnum):
    """Тип события webhook"""

    NEW = "new"  # Создание
    UPDATE = "update"  # Обновление
    DELETE = "delete"  # Удаление


@dataclass
class AccessTokenInfo:
    id: int
    token: str
    user_id: int
    scopes: list[OAuthScope]
    created_at: datetime
    name: str | None = None
    revoked_at: datetime | None = None
    expires_in: int | None = None
    last_used_at: datetime | None = None
    authorized_at: datetime | None = None


@dataclass
class AddMembersRequest:
    member_ids: list[int]
    silent: bool | None = False


@dataclass
class AddTagsRequest:
    group_tag_ids: list[int]


@dataclass
class ApiError(Exception):
    errors: list[ApiErrorItem]
    # HTTP status code of the answer, set by the client. An empty body or one that is not JSON leaves errors empty.
    status_code: int | None = None

    def __str__(self) -> str:
        if not self.errors:
            return f"HTTP {self.status_code}" if self.status_code is not None else "api error"
        if len(self.errors) == 1:
            return self.errors[0].message
        return "Errors: " + "; ".join(e.message for e in self.errors)


@dataclass
class ApiErrorItem:
    key: str
    message: str
    code: ValidationErrorCode
    value: Any | None = None
    payload: dict[str, Any] | None = None


@dataclass
class AppAccess:
    rules: list[AppAudienceRule] | None = None


@dataclass
class AppAccessRequest:
    rules: list[AppAudienceRule] | None = None


@dataclass
class AppAudience:
    key: str
    name: str
    docs: str
    rules: list[AppAudienceRule]


@dataclass
class AppAudienceChatsRule:
    chats: list[int]


@dataclass
class AppAudienceRequest:
    rules: list[AppAudienceRule]


@dataclass
class AppAudienceRolesRule:
    roles: list[AppAudienceRole]


@dataclass
class AppAudienceTagsRule:
    tags: list[int]


@dataclass
class AppAudienceUsersRule:
    users: list[int]


@dataclass
class AppBotConnection:
    name: str
    app_id: str
    app_name: str
    scopes: list[str]
    declared_scopes: list[str]
    active: bool
    functions: list[str]
    affected: list[AppFunctionRef]
    history: list[AppBotEvent]
    bot_id: int | None = None
    bot_name: str | None = None
    created_at: datetime | None = None
    revoked_at: datetime | None = None
    last_used_at: datetime | None = None


@dataclass
class AppBotEvent:
    action: AppBotAction
    at: int
    scopes: list[str] | None = None
    actor_id: int | None = None
    actor_name: str | None = None


@dataclass
class AppBotRequest:
    bot_id: int
    scopes: list[str]


@dataclass
class AppConnector:
    name: str
    hosts: list[str]
    scopes: list[str]
    configured: bool
    enabled: bool
    redirect_uri: str


@dataclass
class AppConnectorRequest:
    authorize_url: str
    token_url: str
    client_id: str
    client_secret: str


@dataclass
class AppConsentRequired:
    hash: str
    items: list[AppPermissionItem]
    entries: list[AppEntry]
    diff: list[AppEntryDiff]
    migrations: list[str]
    queue: list[AppQueueImpact]
    affected: list[AppConsumerImpact]
    warnings: list[str]


@dataclass
class AppConsumerImpact:
    app_id: str
    app_name: str
    fn: str
    target_fn: str
    as_: AppCallSide
    reason: str
    new_scopes: list[str]
    new_connectors: list[str]


@dataclass
class AppContractConnector:
    app_id: str
    name: str
    scopes: list[str]


@dataclass
class AppCreateRequest:
    name: str
    id: str | None = None


@dataclass
class AppDependencies:
    data: list[AppDependency]
    versions: list[AppVersionActivity]


@dataclass
class AppDependency:
    app_id: str
    app_name: str
    direction: AppDependencyDirection
    fn: str
    target_fn: str
    via: AppCallSide
    compatible: bool
    step: str | None = None


@dataclass
class AppEntry:
    fn: str
    kind: AppEntryKind
    rights: AppEntryRights
    match: AppEntryMatch | None = None


@dataclass
class AppEntryDiff:
    fn: str
    status: AppEntryChange
    match: AppEntryMatch | None = None
    added: AppEntryRights | None = None
    removed: AppEntryRights | None = None


@dataclass
class AppEntryMatch:
    event: str
    data: str | None = None
    callback_id: str | None = None
    addressing: list[str] | None = None


@dataclass
class AppEntryRights:
    callers: list[str] | None = None
    audiences: list[str] | None = None
    read: list[str] | None = None
    write: list[str] | None = None
    files: list[str] | None = None
    bot: list[str] | None = None
    user: list[str] | None = None
    fetch: list[str] | None = None
    apps: list[str] | None = None
    bots: list[str] | None = None
    schedules: list[str] | None = None
    reaches: list[str] | None = None


@dataclass
class AppFunction:
    fn: str
    kind: AppFunctionKind
    docs: str | None = None
    args: dict[str, Any] | None = None
    returns: dict[str, Any] | None = None
    errors: list[str] | None = None
    consent_required: bool | None = None


@dataclass
class AppFunctionCallRequest:
    args: dict[str, Any] | None = None
    idempotency_key: str | None = None


@dataclass
class AppFunctionCallers:
    ui: bool
    api: bool


@dataclass
class AppFunctionContract:
    fn: str
    kind: AppFunctionKind
    docs: str
    callers: AppFunctionCallers
    audiences: list[str]
    args: dict[str, Any] | None = None
    returns: dict[str, Any] | None = None
    errors: list[str] | None = None
    scopes: list[str] | None = None
    connectors: list[AppContractConnector] | None = None
    requires_user: bool | None = None
    requires_direct_user: bool | None = None


@dataclass
class AppFunctionError:
    errors: list[AppFunctionErrorItem]


@dataclass
class AppFunctionErrorItem:
    key: str
    message: str
    code: str
    value: Any | None = None
    payload: dict[str, Any] | None = None


@dataclass
class AppFunctionRef:
    app_id: str
    app_name: str
    fn: str


@dataclass
class AppLimits:
    args_bytes: int
    result_bytes: int
    fetch_request_bytes: int
    fetch_response_bytes: int
    call_timeout_ms: int
    job_timeout_ms: int
    jobs_per_app: int
    job_calls: int
    job_depth: int
    source: dict[str, AppLimitSource]


@dataclass
class AppLogEntry:
    time: datetime
    kind: AppLogKind
    text: str
    allowed: bool
    reason: str | None = None
    actor: str | None = None
    actor_name: str | None = None
    via: str | None = None
    via_name: str | None = None
    initiator: str | None = None
    initiator_name: str | None = None


@dataclass
class AppPermissionItem:
    kind: AppPermissionKind
    text: str
    scope: str | None = None
    new: bool | None = None
    removed: bool | None = None


@dataclass
class AppQueueImpact:
    fn: str
    count: int
    reason: str
    entry_fn: str | None = None
    step: str | None = None


@dataclass
class AppRelease:
    version: int
    hash: str
    items: list[AppPermissionItem]
    migrations: list[str]
    warnings: list[str]
    queue: list[AppQueueImpact]
    affected: list[AppConsumerImpact]
    preview: bool | None = None
    approve: str | None = None
    entries: list[AppEntry] | None = None
    diff: list[AppEntryDiff] | None = None


@dataclass
class AppSchedule:
    id: str
    app_id: str
    app_name: str
    name: str
    fn: str
    as_: AppCallSide
    state: AppScheduleState
    scopes: list[str]
    history: list[AppScheduleRun]
    description: str | None = None
    user_id: str | None = None
    at: int | None = None
    delay: int | None = None
    interval: int | None = None
    cron: str | None = None
    expires_at: int | None = None
    next_at: int | None = None
    scheduled_at: int | None = None
    started_at: int | None = None
    error: str | None = None
    run: AppScheduleCurrentRun | None = None


@dataclass
class AppScheduleCall:
    fn: str
    state: AppScheduleCallState
    app_id: str | None = None
    app_name: str | None = None


@dataclass
class AppScheduleCurrentRun:
    id: str
    state: AppScheduleRunState
    scheduled_at: int
    phase: AppScheduleRunPhase | None = None
    step: str | None = None
    started_at: int | None = None


@dataclass
class AppScheduleRun:
    id: str
    state: AppScheduleRunState
    scheduled_at: int
    steps: list[AppScheduleStep]
    calls: list[AppScheduleCall]
    started_at: int | None = None
    error: str | None = None
    result: str | None = None


@dataclass
class AppScheduleStep:
    id: str
    fn: str
    type: AppScheduleStepType
    state: AppScheduleStepState
    attempt: int
    step: str | None = None
    scheduled_at: int | None = None
    started_at: int | None = None
    finished_at: int | None = None
    error: str | None = None


@dataclass
class AppSecret:
    name: str
    declared: bool
    set: bool


@dataclass
class AppSecretRequest:
    value: str


@dataclass
class AppSource:
    version: int
    files: dict[str, str]


@dataclass
class AppUpdateRequest:
    name: str | None = None
    icon: str | None = None
    listed: bool | None = None


@dataclass
class AppVersionActivity:
    version: int
    active: int
    current: bool


@dataclass
class AppVersionRequest:
    code: str
    app: dict[str, Any]
    schema: dict[str, Any]
    static: dict[str, str]
    base_version: int
    source: dict[str, str] | None = None
    approve: str | None = None
    force: bool | None = None
    preview: bool | None = None


@dataclass
class AuditDetailsAppCall:
    actor_id: str
    initiator_id: str
    via: str
    function: str
    method: str
    target: str
    allowed: bool
    outcome: AuditAppCallOutcome | None = None
    error_code: str | None = None


@dataclass
class AuditDetailsAppDevices:
    app_id: str
    devices: list[str] | None = None
    device: str | None = None


@dataclass
class AuditDetailsBot:
    bot_id: int
    actor_id: int | None = None
    webhook_id: int | None = None
    application_id: int | None = None
    access_token_id: int | None = None
    access_token_preview: str | None = None
    scopes: list[str] | AuditDetailsTokenScopesChange | None = None
    name: AuditDetailsTokenNameChange | None = None


@dataclass
class AuditDetailsBotOAuthClient:
    bot_id: int
    client_id: str
    actor_id: int | None = None
    changes: dict[str, Any] | None = None
    application_id: int | None = None
    application_name: str | None = None
    bot_name: str | None = None
    webhook_id: int | None = None
    scopes: list[str] | None = None
    access_token_id: int | None = None
    access_token_preview: str | None = None


@dataclass
class AuditDetailsBotOAuthClientDisabled:
    bot_id: int
    client_id: str
    deleted_access_tokens_count: int
    deleted_access_grants_count: int
    actor_id: int | None = None
    application_id: int | None = None
    application_name: str | None = None
    bot_name: str | None = None
    webhook_id: int | None = None
    scopes: list[str] | None = None
    access_token_id: int | None = None
    access_token_preview: str | None = None


@dataclass
class AuditDetailsBotOAuthClientSecretRotated:
    bot_id: int
    client_id: str
    actor_id: int | None = None
    application_id: int | None = None
    application_name: str | None = None
    bot_name: str | None = None
    webhook_id: int | None = None
    scopes: list[str] | None = None
    access_token_id: int | None = None
    access_token_preview: str | None = None


@dataclass
class AuditDetailsBotScopes:
    bot_id: int
    added_scopes: list[str]
    removed_scopes: list[str]
    webhook_id: int
    previous_scopes: list[str]
    new_scopes: list[str]
    actor_id: int | None = None
    bot_name: str | None = None


@dataclass
class AuditDetailsBotTokenUpdated:
    token_kind: str
    resource_owner_id: int
    current_scopes: list[str]
    access_token_id: int
    webhook_id: int
    token_name: str | None = None
    bot_id: int | None = None
    actor_id: int | None = None
    access_token_preview: str | None = None
    application_id: int | None = None
    application_name: str | None = None
    client_id: str | None = None
    bot_name: str | None = None
    name: AuditDetailsTokenNameChange | None = None
    scopes: AuditDetailsTokenScopesChange | None = None


@dataclass
class AuditDetailsBotWebhookSettings:
    bot_id: int
    changes: dict[str, Any]
    actor_id: int | None = None
    bot_name: str | None = None
    webhook_id: int | None = None
    access_token_id: int | None = None
    access_token_preview: str | None = None
    application_id: int | None = None


@dataclass
class AuditDetailsChatId:
    chat_id: int


@dataclass
class AuditDetailsChatPermission:
    public_access: bool


@dataclass
class AuditDetailsChatRenamed:
    old_name: str
    new_name: str


@dataclass
class AuditDetailsDeviceAuthorizationApproved:
    client_id: str
    scopes: list[str]
    device_grant_id: int
    device_name: str | None = None
    application_id: int | None = None
    application_name: str | None = None
    token_kind: str | None = None


@dataclass
class AuditDetailsDeviceAuthorizationDenied:
    client_id: str
    scopes: list[str]
    device_grant_id: int
    device_name: str | None = None
    application_id: int | None = None
    token_kind: str | None = None


@dataclass
class AuditDetailsDlp:
    dlp_rule_id: str
    dlp_rule_name: str
    message_id: int
    chat_id: int
    user_id: int
    conditions_matched: bool
    action_message: str | None = None


@dataclass
class AuditDetailsEmpty:
    pass


@dataclass
class AuditDetailsInitiator:
    initiator_id: int


@dataclass
class AuditDetailsInviter:
    inviter_id: int


@dataclass
class AuditDetailsKms:
    chat_id: int
    message_id: int
    reason: str
    author_id: int | None = None


@dataclass
class AuditDetailsLoginGrantApproved:
    login_grant_id: str
    device: AuditLoginGrantDevice


@dataclass
class AuditDetailsLoginGrantCreated:
    login_grant_id: str


@dataclass
class AuditDetailsLoginGrantDenied:
    login_grant_id: str
    device: AuditLoginGrantDevice
    reason: AuditLoginGrantDenyReason


@dataclass
class AuditDetailsMessage:
    chat_id: int
    source: str
    thread_chat_id: int | None = None
    message_version_id: int | None = None


@dataclass
class AuditDetailsMessageId:
    message_id: int


@dataclass
class AuditDetailsOAuthAuthorizationGranted:
    scopes: list[str]
    application_id: int
    authorization_grant_id: int
    client_id: str | None = None
    application_name: str | None = None
    bot_id: int | None = None
    bot_name: str | None = None


@dataclass
class AuditDetailsOAuthAuthorizationRevoked:
    client_id: str
    revoked_tokens_count: int
    application_id: int
    user_id: int | None = None
    application_name: str | None = None
    bot_id: int | None = None
    bot_name: str | None = None


@dataclass
class AuditDetailsRoleChanged:
    new_company_role: str
    previous_company_role: str
    initiator_id: int


@dataclass
class AuditDetailsSearch:
    search_type: str
    query_present: bool
    cursor_present: bool
    limit: int | None = None
    filters: dict[str, Any] | None = None


@dataclass
class AuditDetailsTagChat:
    chat_id: int
    tag_name: str


@dataclass
class AuditDetailsTagName:
    name: str


@dataclass
class AuditDetailsToken:
    token_kind: str
    resource_owner_id: int
    scopes: list[str]
    access_token_id: int
    token_name: str | None = None
    access_token_preview: str | None = None
    application_id: int | None = None
    application_name: str | None = None
    client_id: str | None = None
    bot_id: int | None = None
    bot_name: str | None = None
    device_name: str | None = None
    actor_id: int | None = None
    webhook_id: int | None = None
    user_id: int | None = None
    source: str | None = None
    reason: str | None = None
    automatic: bool | None = None


@dataclass
class AuditDetailsTokenNameChange:
    previous: str | None = None
    new: str | None = None


@dataclass
class AuditDetailsTokenScopes:
    scopes: list[str]


@dataclass
class AuditDetailsTokenScopesChange:
    previous: list[str]
    new: list[str]


@dataclass
class AuditDetailsUserLoginQr:
    method: str
    login_grant_id: str


@dataclass
class AuditDetailsUserUpdated:
    changed_attrs: list[str]
    context: str | None = None


@dataclass
class AuditDetailsVideoCallFinished:
    chat_id: int
    max_members_count: int
    started_message_id: int | None = None
    duration: int | None = None


@dataclass
class AuditDetailsVideoCallRecording:
    chat_id: int
    recording_id: int
    file_id: int
    duration: int
    size: int
    started_message_id: int | None = None


@dataclass
class AuditDetailsVideoCallStarted:
    chat_id: int
    started_message_id: int | None = None


@dataclass
class AuditEvent:
    id: str
    created_at: datetime
    event_key: AuditEventKey
    entity_id: str
    entity_type: str
    actor_id: str
    actor_type: str
    details: AuditEventDetailsUnion
    ip_address: str | None = None
    user_agent: str | None = None


@dataclass
class AuditLoginGrantDevice:
    name: str
    platform: AuditLoginGrantDevicePlatform
    os_version: str | None = None
    app_version: str | None = None


@dataclass
class AvatarData:
    image_url: str


@dataclass
class BotAccessToken:
    id: int
    token: str
    user_id: int
    scopes: list[str]
    created_at: datetime
    name: str | None = None
    revoked_at: datetime | None = None
    expires_in: int | None = None
    last_used_at: datetime | None = None
    authorized_at: datetime | None = None


@dataclass
class BotCreateRequestWebhook:
    name: str
    nickname: str | None = None
    outgoing_url: str | None = None
    events: list[BotEventName] | None = None
    trigger_on: BotTriggerOn | None = BotTriggerOn.COMMANDS
    commands: list[str] | None = None
    scopes: list[str] | None = None
    template: str | None = None
    template_engine: BotTemplateEngine | None = None
    challenge_key: str | None = None
    link_preview_enabled: bool | None = True
    ignore_self_messages: bool | None = False
    events_history_enabled: bool | None = False
    who_can_add: BotWhoCanAdd | None = BotWhoCanAdd.CREATOR
    can_edit: list[BotCanEdit] | None = None
    single_chat: bool | None = False
    kind: BotWebhookKind | None = None
    unfurl_domains: list[str] | None = None


@dataclass
class BotCreateRequest:
    webhook: BotCreateRequestWebhook
    empty: bool | None = False
    oauth_client: BotOAuthClientRequest | None = None
    promo: BotPromoRequest | None = None


@dataclass
class BotCreateResponse:
    id: int
    name: str
    nickname: str
    created_at: datetime
    authorized_users_count: int
    webhook: BotWebhook
    oauth_client_enabled: bool
    permissions: BotPermissions
    avatar_url: str | None = None
    creator_id: int | None = None
    last_used_at: datetime | None = None
    oauth_client: BotOAuthClient | None = None
    promo: BotPromo | None = None
    client_secret: str | None = None
    access_token: str | None = None


@dataclass
class BotOAuthClient:
    client_id: str
    client_secret_preview: str
    confidential: bool
    redirect_uris: list[str]
    scopes: list[str]


@dataclass
class BotOAuthClientRequest:
    confidential: bool | None = None
    redirect_uris: list[str] | None = None
    scopes: list[str] | None = None


@dataclass
class BotPermissions:
    update_oauth_client: bool
    recreate_token: bool
    destroy: bool


@dataclass
class BotPromo:
    published: bool
    promo_images: list[BotPromoImage]
    description: str | None = None


@dataclass
class BotPromoImage:
    key: str
    url: str


@dataclass
class BotPromoRequest:
    description: str | None = None
    published: bool | None = None
    promo_images: list[str] | None = None


@dataclass
class BotResponse:
    id: int
    name: str
    nickname: str
    created_at: datetime
    authorized_users_count: int
    webhook: BotWebhook
    oauth_client_enabled: bool
    permissions: BotPermissions
    avatar_url: str | None = None
    creator_id: int | None = None
    last_used_at: datetime | None = None
    oauth_client: BotOAuthClient | None = None
    promo: BotPromo | None = None
    client_secret: str | None = None


@dataclass
class BotScopeCatalog:
    scopes: list[BotScopeCatalogItem]
    groups: list[BotScopeCatalogGroup]
    presets: list[BotScopeCatalogPreset]


@dataclass
class BotScopeCatalogGroup:
    id: str
    title: str
    description: str


@dataclass
class BotScopeCatalogItem:
    id: str
    title: str
    group: str
    preset: list[str]


@dataclass
class BotScopeCatalogPreset:
    id: str
    title: str


@dataclass
class BotSelfResponse:
    id: int
    webhook: BotSelfWebhook
    oauth_client: BotOAuthClient | None = None


@dataclass
class BotSelfTokenResponse:
    id: int
    webhook: BotSelfWebhook
    access_token: str
    oauth_client: BotOAuthClient | None = None


@dataclass
class BotSelfWebhook:
    name: str
    nickname: str
    events: list[BotEventName]
    trigger_on: BotTriggerOn
    commands: list[str]
    scopes: list[str]
    template_engine: BotTemplateEngine
    link_preview_enabled: bool
    ignore_self_messages: bool
    events_history_enabled: bool
    single_chat: bool
    can_edit: list[BotCanEdit]
    who_can_add: BotWhoCanAdd
    outgoing_url: str | None = None
    template: str | None = None
    challenge_key: str | None = None


@dataclass
class BotTokenCreateRequest:
    name: str
    scopes: list[str] | None = None


@dataclass
class BotTokenUpdateRequest:
    name: str | None = None
    scopes: list[str] | None = None


@dataclass
class BotUpdateRequestWebhook:
    name: str | None = None
    nickname: str | None = None
    outgoing_url: str | None = None
    events: list[BotEventName] | None = None
    trigger_on: BotTriggerOn | None = None
    commands: list[str] | None = None
    scopes: list[str] | None = None
    template: str | None = None
    template_engine: BotTemplateEngine | None = None
    challenge_key: str | None = None
    link_preview_enabled: bool | None = None
    ignore_self_messages: bool | None = None
    events_history_enabled: bool | None = None
    who_can_add: BotWhoCanAdd | None = None
    can_edit: list[BotCanEdit] | None = None
    single_chat: bool | None = None
    kind: BotWebhookKind | None = None
    unfurl_domains: list[str] | None = None
    # Fields to send as null: kind
    null_fields: Sequence[str] = ()


@dataclass
class BotUpdateRequest:
    webhook: BotUpdateRequestWebhook | None = None
    oauth_client: BotOAuthClientRequest | None = None
    promo: BotPromoRequest | None = None
    # Fields to send as null: oauth_client
    null_fields: Sequence[str] = ()


@dataclass
class BotWebhook:
    name: str
    nickname: str
    events: list[BotEventName]
    trigger_on: BotTriggerOn
    commands: list[str]
    scopes: list[str]
    template_engine: BotTemplateEngine
    link_preview_enabled: bool
    ignore_self_messages: bool
    events_history_enabled: bool
    single_chat: bool
    can_edit: list[BotCanEdit]
    who_can_add: BotWhoCanAdd
    unfurl_domains: list[str]
    outgoing_url: str | None = None
    template: str | None = None
    challenge_key: str | None = None
    kind: BotWebhookKind | None = None
    last_request_at: datetime | None = None
    url: str | None = None
    secret_token: str | None = None
    last_request_body: str | None = None


@dataclass
class BotWebhookSelfUpdateRequestWebhook:
    outgoing_url: str


@dataclass
class BotWebhookSelfUpdateRequest:
    webhook: BotWebhookSelfUpdateRequestWebhook


@dataclass
class Button:
    text: str
    url: str | None = None
    data: str | None = None


@dataclass
class ButtonWebhookPayload:
    type: str  # literal "button"
    event: str  # literal "click"
    message_id: int
    trigger_id: str
    data: str
    user_id: int
    chat_id: int
    webhook_timestamp: int


@dataclass
class Chat:
    id: int
    name: str
    created_at: datetime
    owner_id: int
    member_ids: list[int]
    group_tag_ids: list[int]
    channel: bool
    archived: bool
    personal: bool
    public: bool
    last_message_at: datetime
    meet_room_url: str
    avatar_url: str | None = None
    read_state: ReadState | None = None


@dataclass
class ChatCreateRequestChat:
    name: str
    member_ids: list[int] | None = None
    group_tag_ids: list[int] | None = None
    channel: bool | None = False
    public: bool | None = False


@dataclass
class ChatCreateRequest:
    chat: ChatCreateRequestChat


@dataclass
class ChatExport:
    id: int


@dataclass
class ChatMemberWebhookPayload:
    type: str  # literal "chat_member"
    event: MemberEventType
    chat_id: int
    user_ids: list[int]
    created_at: datetime
    webhook_timestamp: int
    thread_id: int | None = None


@dataclass
class ChatReadPosition:
    last_read_message_id: int | None = None


@dataclass
class ChatUpdateRequestChat:
    name: str | None = None
    public: bool | None = None


@dataclass
class ChatUpdateRequest:
    chat: ChatUpdateRequestChat


@dataclass
class Company:
    id: int
    name: str
    owner_id: int
    show_personal_data: bool
    use_global_threads: bool
    integrations_management: CompanyManagementAccess
    api_management: CompanyManagementAccess
    plan: str
    export_personal_chats: bool | None = None


@dataclass
class CompanyBotResponse:
    id: int
    webhook: CompanyBotWebhook
    oauth_client: BotOAuthClient | None = None


@dataclass
class CompanyBotWebhook:
    name: str
    nickname: str
    outgoing_url: str | None = None
    events: list[BotEventName] | None = None
    trigger_on: BotTriggerOn | None = None
    commands: list[str] | None = None
    scopes: list[str] | None = None
    template: str | None = None
    template_engine: BotTemplateEngine | None = None
    challenge_key: str | None = None
    link_preview_enabled: bool | None = None
    ignore_self_messages: bool | None = None
    events_history_enabled: bool | None = None
    single_chat: bool | None = None
    can_edit: list[BotCanEdit] | None = None
    who_can_add: BotWhoCanAdd | None = None


@dataclass
class CompanyMemberWebhookPayload:
    type: str  # literal "company_member"
    event: UserEventType
    user_ids: list[int]
    created_at: datetime
    webhook_timestamp: int


@dataclass
class CompanyUpdateRequest:
    name: str | None = None
    show_personal_data: bool | None = None
    use_global_threads: bool | None = None


@dataclass
class CustomProperty:
    id: int
    name: str
    data_type: CustomPropertyDataType
    value: str | None = None


@dataclass
class CustomPropertyDefinition:
    id: int
    name: str
    data_type: CustomPropertyDataType


@dataclass
class Draft:
    id: int
    content: str
    files: list[File]
    created_at: datetime
    updated_at: datetime
    entity_type: MessageEntityType | None = None
    entity_id: int | None = None
    chat_id: int | None = None
    parent_message_id: int | None = None
    voice_content: VoiceContent | None = None
    schedule: DraftSchedule | None = None
    next_send_at: datetime | None = None


@dataclass
class DraftCreateRequestDraft:
    entity_type: MessageEntityType
    entity_id: int
    content: str | None = None
    parent_message_id: int | None = None
    files: list[DraftFileRequest] | None = None
    schedule: DraftScheduleRequest | None = None
    # Fields to send as null: parent_message_id, schedule
    null_fields: Sequence[str] = ()


@dataclass
class DraftCreateRequest:
    draft: DraftCreateRequestDraft


@dataclass
class DraftFileRequest:
    key: str
    name: str
    id: int | None = None
    file_type: FileType | None = None
    size: int | None = None
    width: int | None = None
    height: int | None = None
    duration_ms: int | None = None
    waveform: str | None = None


@dataclass
class DraftRepetition:
    interval: DraftRepetitionInterval
    days: list[int] | None = None
    nth_day: int | None = None


@dataclass
class DraftRepetitionRequest:
    interval: DraftRepetitionInterval
    days: list[int] | None = None
    nth_day: int | None = None
    # Fields to send as null: nth_day
    null_fields: Sequence[str] = ()


@dataclass
class DraftSchedule:
    start_date: datetime
    repetition: DraftRepetition
    end_date: datetime | None = None


@dataclass
class DraftScheduleRequest:
    start_date: datetime
    repetition: DraftRepetitionRequest
    end_date: datetime | None = None
    # Fields to send as null: end_date
    null_fields: Sequence[str] = ()


@dataclass
class DraftUpdateRequestDraft:
    content: str | None = None
    parent_message_id: int | None = None
    files: list[DraftFileRequest] | None = None
    schedule: DraftScheduleRequest | None = None
    # Fields to send as null: parent_message_id, schedule
    null_fields: Sequence[str] = ()


@dataclass
class DraftUpdateRequest:
    draft: DraftUpdateRequestDraft


@dataclass
class ExportRequest:
    start_at: str
    end_at: str
    webhook_url: str | None = None
    chat_ids: list[int] | None = None
    skip_chats_file: bool | None = False


@dataclass
class ExportWebhookPayload:
    type: str  # literal "export"
    event: str  # literal "ready"
    export_id: int
    created_at: datetime


@dataclass
class File:
    id: int
    key: str
    name: str
    file_type: FileType
    url: str
    width: int | None = None
    height: int | None = None
    duration_ms: int | None = None


@dataclass
class FileUploadRequest:
    content_disposition: str
    policy: str
    x_amz_credential: str
    x_amz_algorithm: str
    x_amz_date: str
    x_amz_signature: str
    key: str
    file: bytes
    acl: str | None = None
    bucket: str | None = None


@dataclass
class Forwarding:
    original_message_id: int
    original_chat_id: int
    author_id: int
    original_created_at: datetime
    original_thread_id: int | None = None
    original_thread_message_id: int | None = None
    original_thread_parent_chat_id: int | None = None


@dataclass
class GroupTag:
    id: int
    name: str
    users_count: int


@dataclass
class GroupTagRequestGroupTag:
    name: str


@dataclass
class GroupTagRequest:
    group_tag: GroupTagRequestGroupTag


@dataclass
class ImportantMessageRequest:
    message_id: int


@dataclass
class InviteLink:
    url: str
    expires_at: datetime


@dataclass
class LinkPreviewImage:
    key: str
    name: str
    size: int | None = None


@dataclass
class LinkPreview:
    title: str
    description: str
    image_url: str | None = None
    image: LinkPreviewImage | None = None


@dataclass
class LinkPreviewsRequest:
    link_previews: dict[str, LinkPreview]


@dataclass
class LinkSharedWebhookPayload:
    type: str  # literal "message"
    event: str  # literal "link_shared"
    chat_id: int
    message_id: int
    links: list[WebhookLink]
    user_id: int
    entity_type: MessageEntityType
    created_at: datetime
    webhook_timestamp: int
    entity_id: int | None = None
    thread: WebhookMessageThread | None = None
    source: MessageSource | None = None
    application: MessageApplication | None = None


@dataclass
class MarkChatUnreadRequest:
    message_id: int | None = None


@dataclass
class MessageThread:
    id: int
    chat_id: int


@dataclass
class Message:
    id: int
    entity_type: MessageEntityType
    entity_id: int
    chat_id: int
    root_chat_id: int
    content: str
    user_id: int
    created_at: datetime
    url: str
    files: list[File]
    important: bool
    voice_content: VoiceContent | None = None
    buttons: list[list[Button]] | None = None
    widget: MessageWidget | None = None
    thread: MessageThread | None = None
    forwarding: Forwarding | None = None
    parent_message_id: int | None = None
    display_avatar_url: str | None = None
    display_name: str | None = None
    changed_at: datetime | None = None
    deleted_at: datetime | None = None
    source: MessageSource | None = None
    application: MessageApplication | None = None


@dataclass
class MessageApplication:
    id: int
    name: str


@dataclass
class MessageCreateRequestFile:
    key: str
    name: str
    file_type: FileType | None = None
    size: int | None = None
    width: int | None = None
    height: int | None = None
    duration_ms: int | None = None
    waveform: str | None = None


@dataclass
class MessageCreateRequestMessage:
    entity_id: int
    entity_type: MessageEntityType | None = MessageEntityType.DISCUSSION
    content: str | None = None
    files: list[MessageCreateRequestFile] | None = None
    buttons: list[list[Button]] | None = None
    widget: MessageWidgetRequest | None = None
    parent_message_id: int | None = None
    display_avatar_url: str | None = None
    display_name: str | None = None
    skip_invite_mentions: bool | None = False


@dataclass
class MessageCreateRequest:
    message: MessageCreateRequestMessage
    link_preview: bool | None = False


@dataclass
class MessageHistoryFile:
    id: int | None = None
    name: str | None = None
    file_type: FileType | None = None
    size: int | None = None


@dataclass
class MessageHistoryMessage:
    id: int
    chat_id: int
    user_id: int
    created_at: datetime
    thread_chat_id: int | None = None
    author_id: int | None = None
    deleted_at: datetime | None = None


@dataclass
class MessageHistoryMeta:
    history_is_partial: bool
    truncated: bool


@dataclass
class MessageHistoryResponse:
    message: MessageHistoryMessage
    data: list[MessageHistoryState]
    meta: MessageHistoryMeta


@dataclass
class MessageHistoryState:
    action: MessageHistoryAction
    dlp_masked: bool
    files: list[MessageHistoryFile]
    version_id: int | None = None
    editor_id: int | None = None
    changed_at: datetime | None = None
    source: MessageHistorySource | None = None
    text: str | None = None
    text_unavailable_reason: MessageTextUnavailableReason | None = None
    content: str | None = None


@dataclass
class MessageUpdateRequestFile:
    key: str
    name: str
    file_type: FileType | None = None
    size: int | None = None
    width: int | None = None
    height: int | None = None
    duration_ms: int | None = None
    waveform: str | None = None


@dataclass
class MessageUpdateRequestMessage:
    content: str | None = None
    files: list[MessageUpdateRequestFile] | None = None
    buttons: list[list[Button]] | None = None
    widget: MessageWidgetRequest | None = None
    display_avatar_url: str | None = None
    display_name: str | None = None
    # Fields to send as null: widget
    null_fields: Sequence[str] = ()


@dataclass
class MessageUpdateRequest:
    message: MessageUpdateRequestMessage


@dataclass
class MessageWebhookPayload:
    type: str  # literal "message"
    id: int
    event: WebhookEventType
    entity_type: MessageEntityType
    entity_id: int
    content: str
    user_id: int
    created_at: datetime
    url: str
    chat_id: int
    webhook_timestamp: int
    changed_at: datetime | None = None
    parent_message_id: int | None = None
    thread: WebhookMessageThread | None = None
    source: MessageSource | None = None
    application: MessageApplication | None = None


@dataclass
class MessageWidget:
    app_id: str
    name: str
    args: dict[str, Any]
    height: int
    path: str | None = None


@dataclass
class MessageWidgetRequest:
    app_id: str
    name: str
    args: dict[str, Any] | None = None
    height: int | None = None
    path: str | None = None


@dataclass
class OAuthError(Exception):
    error: OAuthErrorCode
    error_description: str

    def __str__(self) -> str:
        return str(self.error)


@dataclass
class OAuthRevokeRequest:
    token: str
    token_type_hint: OAuthTokenTypeHint | None = None
    client_id: str | None = None
    client_secret: str | None = None


@dataclass
class OAuthToken:
    access_token: str
    token_type: str  # literal "Bearer"
    refresh_token: str
    scope: str
    created_at: int


@dataclass
class OAuthTokenRequest:
    grant_type: str  # literal "authorization_code"
    code: str
    redirect_uri: str
    client_id: str | None = None
    client_secret: str | None = None
    code_verifier: str | None = None


@dataclass
class OpenViewRequestView:
    title: str
    blocks: list[ViewBlockUnion]
    close_text: str | None = "Отменить"
    submit_text: str | None = "Отправить"


@dataclass
class OpenViewRequest:
    type: str  # literal "modal"
    trigger_id: str
    view: OpenViewRequestView
    private_metadata: str | None = None
    callback_id: str | None = None


@dataclass
class OpenViewResult:
    success: bool


@dataclass
class PachcaApp:
    id: str
    name: str
    icon: str | None = None
    bot_id: int | None = None
    avatar_url: str | None = None
    listed: bool | None = None
    created_by_id: int | None = None
    version: int | None = None
    hash: str | None = None
    created_at: datetime | None = None


@dataclass
class PaginationMetaPaginate:
    next_page: str
    prev_page: str | None = None
    has_next: bool | None = None
    has_prev: bool | None = None


@dataclass
class PaginationMeta:
    paginate: PaginationMetaPaginate


@dataclass
class ProfileUpdateRequestCustomProperty:
    id: int
    value: str


@dataclass
class ProfileUpdateRequestUser:
    first_name: str | None = None
    last_name: str | None = None
    phone_number: str | None = None
    nickname: str | None = None
    department: str | None = None
    title: str | None = None
    time_zone: str | None = None
    custom_properties: list[ProfileUpdateRequestCustomProperty] | None = None


@dataclass
class ProfileUpdateRequest:
    user: ProfileUpdateRequestUser


@dataclass
class Reaction:
    user_id: int
    created_at: datetime
    code: str
    name: str


@dataclass
class ReactionRequest:
    code: str
    name: str | None = None


@dataclass
class ReactionWebhookPayload:
    type: str  # literal "reaction"
    event: ReactionEventType
    message_id: int
    code: str
    name: str
    user_id: int
    created_at: datetime
    webhook_timestamp: int
    chat_id: int | None = None


@dataclass
class ReadState:
    status: ReadStateStatus
    last_read_message_id: int | None = None
    last_message_id: int | None = None
    unread_count: int | None = None
    manually_unread: bool | None = None
    has_unread_mention: bool | None = None
    notifications_muted: bool | None = None


@dataclass
class SearchPaginationMetaPaginate:
    next_page: str
    has_next: bool


@dataclass
class SearchPaginationMeta:
    total: int
    paginate: SearchPaginationMetaPaginate


@dataclass
class StatusUpdateRequestStatus:
    emoji: str | None = None
    title: str | None = None
    expires_at: datetime | None = None
    is_away: bool | None = None
    away_message: str | None = None
    # Fields to send as null: expires_at, away_message
    null_fields: Sequence[str] = ()


@dataclass
class StatusUpdateRequest:
    status: StatusUpdateRequestStatus


@dataclass
class SubmitViewResponseRequest:
    submit_id: str
    errors: dict[str, str] | None = None


@dataclass
class SubmitViewResponseResult:
    success: bool


@dataclass
class Task:
    id: int
    kind: TaskKind
    content: str
    priority: int
    user_id: int
    status: TaskStatus
    created_at: datetime
    performer_ids: list[int]
    all_day: bool
    custom_properties: list[CustomProperty]
    due_at: datetime | None = None
    chat_id: int | None = None


@dataclass
class TaskCreateRequestCustomProperty:
    id: int
    value: str


@dataclass
class TaskCreateRequestTask:
    kind: TaskKind | None = TaskKind.REMINDER
    content: str | None = None
    due_at: datetime | None = None
    priority: int | None = 1
    performer_ids: list[int] | None = None
    chat_id: int | None = None
    all_day: bool | None = None
    custom_properties: list[TaskCreateRequestCustomProperty] | None = None


@dataclass
class TaskCreateRequest:
    task: TaskCreateRequestTask


@dataclass
class TaskUpdateRequestCustomProperty:
    id: int
    value: str


@dataclass
class TaskUpdateRequestTask:
    kind: TaskKind | None = None
    content: str | None = None
    due_at: datetime | None = None
    priority: int | None = None
    performer_ids: list[int] | None = None
    status: TaskStatus | None = None
    all_day: bool | None = None
    done_at: datetime | None = None
    custom_properties: list[TaskUpdateRequestCustomProperty] | None = None


@dataclass
class TaskUpdateRequest:
    task: TaskUpdateRequestTask


@dataclass
class Thread:
    id: int
    chat_id: int
    updated_at: datetime
    message_id: int | None = None
    message_chat_id: int | None = None
    read_state: ReadState | None = None


@dataclass
class UpdateMemberRoleRequest:
    role: ChatMemberRole


@dataclass
class UploadParams:
    content_disposition: str
    policy: str
    x_amz_credential: str
    x_amz_algorithm: str
    x_amz_date: str
    x_amz_signature: str
    key: str
    direct_url: str
    acl: str | None = None
    bucket: str | None = None


@dataclass
class User:
    id: int
    nickname: str
    role: UserRole
    suspended: bool
    invite_status: InviteStatus
    list_tags: list[str]
    custom_properties: list[CustomProperty]
    bot: bool
    sso: bool
    created_at: datetime
    first_name: str | None = None
    last_name: str | None = None
    email: str | None = None
    phone_number: str | None = None
    department: str | None = None
    title: str | None = None
    inviter_id: int | None = None
    user_status: UserStatus | None = None
    last_activity_at: datetime | None = None
    time_zone: str | None = None
    image_url: str | None = None


@dataclass
class UserCreateRequestCustomProperty:
    id: int
    value: str


@dataclass
class UserCreateRequestUser:
    email: str
    first_name: str | None = None
    last_name: str | None = None
    phone_number: str | None = None
    nickname: str | None = None
    department: str | None = None
    title: str | None = None
    role: UserCreateRole | None = None
    suspended: bool | None = False
    list_tags: list[str] | None = None
    chat_ids: list[int] | None = None
    custom_properties: list[UserCreateRequestCustomProperty] | None = None


@dataclass
class UserCreateRequest:
    user: UserCreateRequestUser
    skip_email_notify: bool | None = False


@dataclass
class UserStatusAwayMessage:
    text: str


@dataclass
class UserStatus:
    emoji: str
    title: str
    is_away: bool
    expires_at: datetime | None = None
    away_message: UserStatusAwayMessage | None = None


@dataclass
class UserUpdateRequestCustomProperty:
    id: int
    value: str


@dataclass
class UserUpdateRequestUser:
    first_name: str | None = None
    last_name: str | None = None
    email: str | None = None
    phone_number: str | None = None
    nickname: str | None = None
    department: str | None = None
    title: str | None = None
    role: UserRoleInput | None = None
    chat_ids: list[int] | None = None
    suspended: bool | None = None
    list_tags: list[str] | None = None
    custom_properties: list[UserUpdateRequestCustomProperty] | None = None


@dataclass
class UserUpdateRequest:
    user: UserUpdateRequestUser


@dataclass
class VideoCallWebhookPayload:
    type: str  # literal "video_call"
    event: VideoCallEventType
    video_room_id: int
    chat_id: int
    owner_id: int
    webhook_timestamp: int
    thread: WebhookVideoCallThread | None = None
    started_at: datetime | None = None
    finished_at: datetime | None = None
    duration: int | None = None
    members: list[WebhookVideoCallMember] | None = None
    recording_id: int | None = None
    file_id: int | None = None
    url: str | None = None
    size: int | None = None


@dataclass
class VideoRoomLink:
    id: int
    url: str
    external_guests_allowed: bool


@dataclass
class VideoRoomLinkCreateRequest:
    external_guests_allowed: bool | None = False


@dataclass
class ViewBlock:
    type: str
    text: str | None = None
    name: str | None = None
    label: str | None = None
    initial_date: datetime | None = None


@dataclass
class ViewBlockCheckbox:
    type: str  # literal "checkbox"
    name: str
    label: str
    options: list[ViewBlockCheckboxOption]
    required: bool | None = False
    hint: str | None = None


@dataclass
class ViewBlockCheckboxOption:
    text: str
    value: str
    description: str | None = None
    checked: bool | None = None


@dataclass
class ViewBlockDate:
    type: str  # literal "date"
    name: str
    label: str
    initial_date: str | None = None
    required: bool | None = False
    hint: str | None = None


@dataclass
class ViewBlockDivider:
    type: str  # literal "divider"


@dataclass
class ViewBlockFileInput:
    type: str  # literal "file_input"
    name: str
    label: str
    filetypes: list[str] | None = None
    max_files: int | None = 10
    required: bool | None = False
    hint: str | None = None


@dataclass
class ViewBlockHeader:
    type: str  # literal "header"
    text: str


@dataclass
class ViewBlockInput:
    type: str  # literal "input"
    name: str
    label: str
    placeholder: str | None = None
    multiline: bool | None = False
    initial_value: str | None = None
    min_length: int | None = None
    max_length: int | None = None
    required: bool | None = False
    hint: str | None = None


@dataclass
class ViewBlockMarkdown:
    type: str  # literal "markdown"
    text: str


@dataclass
class ViewBlockPlainText:
    type: str  # literal "plain_text"
    text: str


@dataclass
class ViewBlockRadio:
    type: str  # literal "radio"
    name: str
    label: str
    options: list[ViewBlockSelectableOption]
    required: bool | None = False
    hint: str | None = None


@dataclass
class ViewBlockSelect:
    type: str  # literal "select"
    name: str
    label: str
    options: list[ViewBlockSelectOption]
    required: bool | None = False
    hint: str | None = None


@dataclass
class ViewBlockSelectOption:
    text: str
    value: str
    description: str | None = None
    selected: bool | None = None


@dataclass
class ViewBlockSelectableOption:
    text: str
    value: str
    description: str | None = None
    checked: bool | None = None


@dataclass
class ViewBlockTime:
    type: str  # literal "time"
    name: str
    label: str
    initial_time: str | None = None
    required: bool | None = False
    hint: str | None = None


@dataclass
class ViewSubmitWebhookPayload:
    type: str  # literal "view"
    event: str  # literal "submit"
    user_id: int
    view_id: str
    submit_id: str
    data: dict[str, Any]
    webhook_timestamp: int
    callback_id: str | None = None
    private_metadata: str | None = None
    chat_id: int | None = None


@dataclass
class VoiceContent:
    duration_ms: int
    waveform: str
    transcript: str | None = None
    transcript_status: VoiceTranscriptStatus | None = None


@dataclass
class WebhookEvent:
    id: str
    event_type: str
    payload: WebhookPayloadUnion
    created_at: datetime


@dataclass
class WebhookEventsStream:
    url: str
    expires_at: datetime


@dataclass
class WebhookLink:
    url: str
    domain: str
    skip: bool


@dataclass
class WebhookMessageThread:
    message_id: int | None = None
    message_chat_id: int | None = None


@dataclass
class WebhookVideoCallMember:
    user_id: int
    joined_at: datetime
    left_at: datetime


@dataclass
class WebhookVideoCallThread:
    id: int
    chat_id: int
    message_id: int | None = None
    message_chat_id: int | None = None


@dataclass
class UpdateBotAvatarRequest:
    image: bytes


@dataclass
class CreateChatResponseMeta:
    not_found_member_ids: list[int]
    not_found_group_tag_ids: list[int]


@dataclass
class UpdateChatAvatarRequest:
    image: bytes


@dataclass
class UpdateProfileAvatarRequest:
    image: bytes


@dataclass
class UpdateUserAvatarRequest:
    image: bytes


AppAudienceRule = Union[AppAudienceUsersRule, AppAudienceTagsRule, AppAudienceChatsRule, AppAudienceRolesRule]


AuditEventDetailsUnion = Union[AuditDetailsEmpty, AuditDetailsUserUpdated, AuditDetailsRoleChanged, AuditDetailsTagName, AuditDetailsInitiator, AuditDetailsInviter, AuditDetailsChatRenamed, AuditDetailsChatPermission, AuditDetailsTagChat, AuditDetailsChatId, AuditDetailsMessageId, AuditDetailsMessage, AuditDetailsTokenScopes, AuditDetailsKms, AuditDetailsDlp, AuditDetailsSearch, AuditDetailsBot, AuditDetailsBotScopes, AuditDetailsBotWebhookSettings, AuditDetailsBotOAuthClient, AuditDetailsOAuthAuthorizationGranted, AuditDetailsOAuthAuthorizationRevoked, AuditDetailsDeviceAuthorizationApproved, AuditDetailsDeviceAuthorizationDenied, AuditDetailsVideoCallStarted, AuditDetailsVideoCallFinished, AuditDetailsVideoCallRecording, AuditDetailsBotOAuthClientSecretRotated, AuditDetailsBotOAuthClientDisabled, AuditDetailsToken, AuditDetailsBotTokenUpdated, AuditDetailsUserLoginQr, AuditDetailsLoginGrantCreated, AuditDetailsLoginGrantApproved, AuditDetailsLoginGrantDenied, AuditDetailsAppDevices, AuditDetailsAppCall]


ViewBlockUnion = Union[ViewBlockHeader, ViewBlockPlainText, ViewBlockMarkdown, ViewBlockDivider, ViewBlockInput, ViewBlockSelect, ViewBlockRadio, ViewBlockCheckbox, ViewBlockDate, ViewBlockTime, ViewBlockFileInput]


WebhookPayloadUnion = Union[MessageWebhookPayload, ReactionWebhookPayload, ButtonWebhookPayload, ViewSubmitWebhookPayload, ChatMemberWebhookPayload, CompanyMemberWebhookPayload, LinkSharedWebhookPayload, VideoCallWebhookPayload]


@dataclass
class SearchAppFunctionsParams:
    query: str


@dataclass
class ReadAppFunctionParams:
    args: str | None = None


@dataclass
class SearchAppsParams:
    query: str


@dataclass
class ListAppLogsParams:
    n: int | None = None


@dataclass
class GetAuditEventsParams:
    start_time: datetime | None = None
    end_time: datetime | None = None
    event_key: AuditEventKey | None = None
    actor_id: str | None = None
    actor_type: str | None = None
    entity_id: str | None = None
    entity_type: str | None = None
    limit: int | None = None
    cursor: str | None = None


@dataclass
class ListBotsParams:
    query: str | None = None
    limit: int | None = None
    cursor: str | None = None


@dataclass
class ListBotTokensParams:
    limit: int | None = None
    cursor: str | None = None


@dataclass
class ListChatsParams:
    sort: ChatSortField | None = None
    order: SortOrder | None = None
    availability: ChatAvailability | None = None
    archived: bool | None = None
    last_message_at_after: datetime | None = None
    last_message_at_before: datetime | None = None
    personal: bool | None = None
    unread: bool | None = None
    limit: int | None = None
    cursor: str | None = None


@dataclass
class ListMembersParams:
    role: ChatMemberRoleFilter | None = None
    limit: int | None = None
    cursor: str | None = None


@dataclass
class ListPinnedMessagesParams:
    limit: int | None = None
    cursor: str | None = None


@dataclass
class ListCompanyBotsParams:
    query: str | None = None
    limit: int | None = None
    cursor: str | None = None


@dataclass
class ListCompanyChatsParams:
    activity: ChatActivity | None = None
    limit: int | None = None
    cursor: str | None = None


@dataclass
class ListPropertiesParams:
    entity_type: SearchEntityType


@dataclass
class ListDraftsParams:
    type: DraftType | None = None
    entity_type: MessageEntityType | None = None
    entity_id: int | None = None
    limit: int | None = None
    cursor: str | None = None


@dataclass
class DownloadFileParams:
    target: FileTarget | None = None


@dataclass
class ListTagsParams:
    names: list[str] | None = None
    limit: int | None = None
    cursor: str | None = None


@dataclass
class GetTagUsersParams:
    limit: int | None = None
    cursor: str | None = None


@dataclass
class ListImportantMessagesParams:
    limit: int | None = None
    cursor: str | None = None


@dataclass
class ListChatMessagesParams:
    chat_id: int
    sort: MessageSortField | None = None
    order: SortOrder | None = None
    limit: int | None = None
    cursor: str | None = None
    after_message_id: int | None = None


@dataclass
class RemoveReactionParams:
    code: str | None = None
    name: str | None = None


@dataclass
class ListReactionsParams:
    limit: int | None = None
    cursor: str | None = None


@dataclass
class ListReadMembersParams:
    limit: int | None = None
    cursor: str | None = None


@dataclass
class SearchChatsParams:
    query: str | None = None
    limit: int | None = None
    cursor: str | None = None
    order: SortOrder | None = None
    created_from: datetime | None = None
    created_to: datetime | None = None
    active: bool | None = None
    chat_subtype: ChatSubtype | None = None
    personal: bool | None = None


@dataclass
class SearchMessagesParams:
    query: str | None = None
    limit: int | None = None
    cursor: str | None = None
    order: SortOrder | None = None
    sort: MessageSearchSort | None = None
    created_from: datetime | None = None
    created_to: datetime | None = None
    chat_ids: list[int] | None = None
    user_ids: list[int] | None = None
    active: bool | None = None


@dataclass
class SearchUsersParams:
    query: str | None = None
    limit: int | None = None
    cursor: str | None = None
    sort: SearchSortOrder | None = None
    order: SortOrder | None = None
    created_from: datetime | None = None
    created_to: datetime | None = None
    company_roles: list[UserRole] | None = None


@dataclass
class ListTasksParams:
    status: TaskStatus | None = None
    chat_ids: list[int] | None = None
    performer_ids: list[int] | None = None
    author_id: int | None = None
    limit: int | None = None
    cursor: str | None = None


@dataclass
class ListThreadsParams:
    last_message_at_after: datetime | None = None
    last_message_at_before: datetime | None = None
    unread: bool | None = None
    limit: int | None = None
    cursor: str | None = None


@dataclass
class ListUsersParams:
    query: str | None = None
    limit: int | None = None
    cursor: str | None = None


@dataclass
class GetWebhookEventsParams:
    limit: int | None = None
    cursor: str | None = None


@dataclass
class ListAppFunctionsResponse:
    data: list[AppFunction]


@dataclass
class SearchAppFunctionsResponse:
    data: list[AppFunction]


@dataclass
class ListAppsResponse:
    data: list[PachcaApp]


@dataclass
class SearchAppsResponse:
    data: list[PachcaApp]


@dataclass
class ListAppAudiencesResponse:
    data: list[AppAudience]


@dataclass
class UpdateAppAudienceResponse:
    data: list[AppAudience]


@dataclass
class ListAppBotsResponse:
    data: list[AppBotConnection]


@dataclass
class ListAppConnectorsResponse:
    data: list[AppConnector]


@dataclass
class ListAppFunctionContractsResponse:
    data: list[AppFunctionContract]


@dataclass
class GetAppDependenciesResponse:
    data: list[AppDependency]


@dataclass
class ListAppLogsResponse:
    data: list[AppLogEntry]


@dataclass
class ListAppSchedulesResponse:
    data: list[AppSchedule]


@dataclass
class ListAppSecretsResponse:
    data: list[AppSecret]


@dataclass
class GetAuditEventsResponse:
    data: list[AuditEvent]
    meta: PaginationMeta


@dataclass
class ListBotsResponse:
    data: list[BotResponse]
    meta: PaginationMeta


@dataclass
class ListBotTokensResponse:
    data: list[BotAccessToken]
    meta: PaginationMeta


@dataclass
class CreateChatResponse:
    data: Chat
    meta: CreateChatResponseMeta


@dataclass
class ListChatsResponse:
    data: list[Chat]
    meta: PaginationMeta


@dataclass
class ListMembersResponse:
    data: list[User]
    meta: PaginationMeta


@dataclass
class ListPinnedMessagesResponse:
    data: list[Message]
    meta: PaginationMeta


@dataclass
class ListCompanyBotsResponse:
    data: list[CompanyBotResponse]
    meta: PaginationMeta


@dataclass
class ListCompanyChatsResponse:
    data: list[Chat]
    meta: PaginationMeta


@dataclass
class GetMessageHistoryResponse:
    data: list[MessageHistoryState]


@dataclass
class ListPropertiesResponse:
    data: list[CustomPropertyDefinition]


@dataclass
class ListDraftsResponse:
    data: list[Draft]
    meta: PaginationMeta


@dataclass
class ListTagsResponse:
    data: list[GroupTag]
    meta: PaginationMeta


@dataclass
class GetTagUsersResponse:
    data: list[User]
    meta: PaginationMeta


@dataclass
class ListImportantMessagesResponse:
    data: list[Message]
    meta: PaginationMeta


@dataclass
class ListChatMessagesResponse:
    data: list[Message]
    meta: PaginationMeta


@dataclass
class ListReactionsResponse:
    data: list[Reaction]
    meta: PaginationMeta


@dataclass
class ListReadMembersResponse:
    data: list[int]
    meta: PaginationMeta


@dataclass
class SearchChatsResponse:
    data: list[Chat]
    meta: SearchPaginationMeta


@dataclass
class SearchMessagesResponse:
    data: list[Message]
    meta: SearchPaginationMeta


@dataclass
class SearchUsersResponse:
    data: list[User]
    meta: SearchPaginationMeta


@dataclass
class ListTasksResponse:
    data: list[Task]
    meta: PaginationMeta


@dataclass
class ListThreadsResponse:
    data: list[Thread]
    meta: PaginationMeta


@dataclass
class ListUsersResponse:
    data: list[User]
    meta: PaginationMeta


@dataclass
class GetWebhookEventsResponse:
    data: list[WebhookEvent]
    meta: PaginationMeta
