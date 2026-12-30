package com.pachca.sdk

import java.time.OffsetDateTime
import java.time.format.DateTimeFormatter
import kotlinx.serialization.KeepGeneratedSerializer
import kotlinx.serialization.KSerializer
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.SerializationException
import kotlinx.serialization.Transient
import kotlinx.serialization.descriptors.PrimitiveKind
import kotlinx.serialization.descriptors.PrimitiveSerialDescriptor
import kotlinx.serialization.descriptors.SerialDescriptor
import kotlinx.serialization.descriptors.buildClassSerialDescriptor
import kotlinx.serialization.encoding.Decoder
import kotlinx.serialization.encoding.Encoder
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonDecoder
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonEncoder
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.encodeToJsonElement
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

object OffsetDateTimeSerializer : KSerializer<OffsetDateTime> {
    override val descriptor = PrimitiveSerialDescriptor("OffsetDateTime", PrimitiveKind.STRING)
    override fun serialize(encoder: Encoder, value: OffsetDateTime) = encoder.encodeString(value.format(DateTimeFormatter.ISO_OFFSET_DATE_TIME))
    override fun deserialize(decoder: Decoder): OffsetDateTime = OffsetDateTime.parse(decoder.decodeString(), DateTimeFormatter.ISO_OFFSET_DATE_TIME)
}

/**
 * Writes a request model as its generated serializer does: an unset field stays
 * out of the body. A field named in nullFields goes out as null, whatever value
 * it holds, and a name the model does not take as null fails before the request
 * is sent.
 */
internal open class NullFieldsSerializer<T>(
    private val generated: KSerializer<T>,
    private val model: String,
    private val keys: Map<String, String>,
    private val nullFields: (T) -> Set<String>,
) : KSerializer<T> {
    override val descriptor: SerialDescriptor get() = generated.descriptor

    override fun deserialize(decoder: Decoder): T = generated.deserialize(decoder)

    override fun serialize(encoder: Encoder, value: T) {
        val names = nullFields(value)
        val unknown = names.firstOrNull { it !in keys }
        if (unknown != null) throw SerializationException("$model: field \"$unknown\" cannot be sent as null")
        if (names.isEmpty() || encoder !is JsonEncoder) {
            generated.serialize(encoder, value)
            return
        }
        val body = encoder.json.encodeToJsonElement(generated, value).jsonObject.toMutableMap()
        for (name in names) body[keys.getValue(name)] = JsonNull
        encoder.encodeJsonElement(JsonObject(body))
    }
}

/** Роль в пространстве для правила аудитории */
@Serializable
@JvmInline
value class AppAudienceRole(val value: String) {
    /** Whether this SDK version lists the value */
    val isKnown: Boolean get() = value in knownNames
    /** Constant name of a listed value, the raw value otherwise */
    val name: String get() = knownNames[value] ?: value
    override fun toString(): String = value

    companion object {
        /** Владелец пространства */
        val OWNER = AppAudienceRole("owner")
        /** Администратор */
        val ADMIN = AppAudienceRole("admin")
        /** Сотрудник */
        val USER = AppAudienceRole("user")
        /** Мульти-гость */
        val MULTI_GUEST = AppAudienceRole("multi_guest")
        /** Гость */
        val GUEST = AppAudienceRole("guest")

        /** Every value this SDK version lists */
        val entries: List<AppAudienceRole> = listOf(OWNER, ADMIN, USER, MULTI_GUEST, GUEST)

        /** The same values as an array, like `values()` of an enum class */
        fun values(): Array<AppAudienceRole> = entries.toTypedArray()

        private val knownNames: Map<String, String> = mapOf("owner" to "OWNER", "admin" to "ADMIN", "user" to "USER", "multi_guest" to "MULTI_GUEST", "guest" to "GUEST")

        fun valueOf(name: String): AppAudienceRole =
            entries.firstOrNull { it.name == name } ?: throw IllegalArgumentException("No AppAudienceRole constant $name")
    }
}

/** Что случилось с подключением бота */
@Serializable
@JvmInline
value class AppBotAction(val value: String) {
    /** Whether this SDK version lists the value */
    val isKnown: Boolean get() = value in knownNames
    /** Constant name of a listed value, the raw value otherwise */
    val name: String get() = knownNames[value] ?: value
    override fun toString(): String = value

    companion object {
        /** Бота подключили или заменили права подключения */
        val CONNECTED = AppBotAction("connected")
        /** Подключение отозвали */
        val REVOKED = AppBotAction("revoked")

        /** Every value this SDK version lists */
        val entries: List<AppBotAction> = listOf(CONNECTED, REVOKED)

        /** The same values as an array, like `values()` of an enum class */
        fun values(): Array<AppBotAction> = entries.toTypedArray()

        private val knownNames: Map<String, String> = mapOf("connected" to "CONNECTED", "revoked" to "REVOKED")

        fun valueOf(name: String): AppBotAction =
            entries.firstOrNull { it.name == name } ?: throw IllegalArgumentException("No AppBotAction constant $name")
    }
}

/** От чьего имени приложение обращается к функции */
@Serializable
@JvmInline
value class AppCallSide(val value: String) {
    /** Whether this SDK version lists the value */
    val isKnown: Boolean get() = value in knownNames
    /** Constant name of a listed value, the raw value otherwise */
    val name: String get() = knownNames[value] ?: value
    override fun toString(): String = value

    companion object {
        /** От имени сотрудника */
        val USER = AppCallSide("user")
        /** От бота приложения */
        val BOT = AppCallSide("bot")

        /** Every value this SDK version lists */
        val entries: List<AppCallSide> = listOf(USER, BOT)

        /** The same values as an array, like `values()` of an enum class */
        fun values(): Array<AppCallSide> = entries.toTypedArray()

        private val knownNames: Map<String, String> = mapOf("user" to "USER", "bot" to "BOT")

        fun valueOf(name: String): AppCallSide =
            entries.firstOrNull { it.name == name } ?: throw IllegalArgumentException("No AppCallSide constant $name")
    }
}

/** Направление вызова между приложениями */
@Serializable
@JvmInline
value class AppDependencyDirection(val value: String) {
    /** Whether this SDK version lists the value */
    val isKnown: Boolean get() = value in knownNames
    /** Constant name of a listed value, the raw value otherwise */
    val name: String get() = knownNames[value] ?: value
    override fun toString(): String = value

    companion object {
        /** Другое приложение вызывает это */
        val INCOMING = AppDependencyDirection("incoming")
        /** Это приложение вызывает другое */
        val OUTGOING = AppDependencyDirection("outgoing")

        /** Every value this SDK version lists */
        val entries: List<AppDependencyDirection> = listOf(INCOMING, OUTGOING)

        /** The same values as an array, like `values()` of an enum class */
        fun values(): Array<AppDependencyDirection> = entries.toTypedArray()

        private val knownNames: Map<String, String> = mapOf("incoming" to "INCOMING", "outgoing" to "OUTGOING")

        fun valueOf(name: String): AppDependencyDirection =
            entries.firstOrNull { it.name == name } ?: throw IllegalArgumentException("No AppDependencyDirection constant $name")
    }
}

/** Как изменилась точка входа относительно текущей версии */
@Serializable
@JvmInline
value class AppEntryChange(val value: String) {
    /** Whether this SDK version lists the value */
    val isKnown: Boolean get() = value in knownNames
    /** Constant name of a listed value, the raw value otherwise */
    val name: String get() = knownNames[value] ?: value
    override fun toString(): String = value

    companion object {
        /** Новая точка входа */
        val ADDED = AppEntryChange("added")
        /** Точки входа больше нет */
        val REMOVED = AppEntryChange("removed")
        /** Права точки входа изменились */
        val CHANGED = AppEntryChange("changed")

        /** Every value this SDK version lists */
        val entries: List<AppEntryChange> = listOf(ADDED, REMOVED, CHANGED)

        /** The same values as an array, like `values()` of an enum class */
        fun values(): Array<AppEntryChange> = entries.toTypedArray()

        private val knownNames: Map<String, String> = mapOf("added" to "ADDED", "removed" to "REMOVED", "changed" to "CHANGED")

        fun valueOf(name: String): AppEntryChange =
            entries.firstOrNull { it.name == name } ?: throw IllegalArgumentException("No AppEntryChange constant $name")
    }
}

/** Вид точки входа приложения */
@Serializable
@JvmInline
value class AppEntryKind(val value: String) {
    /** Whether this SDK version lists the value */
    val isKnown: Boolean get() = value in knownNames
    /** Constant name of a listed value, the raw value otherwise */
    val name: String get() = knownNames[value] ?: value
    override fun toString(): String = value

    companion object {
        /** Запрос: читает базу */
        val QUERY = AppEntryKind("query")
        /** Мутация: меняет базу */
        val MUTATION = AppEntryKind("mutation")
        /** Действие: сеть, Пачка, файлы и вызов других функций */
        val ACTION = AppEntryKind("action")
        /** Задание: внешний вызов, который выполняется не больше одного раза */
        val JOB = AppEntryKind("job")
        /** Вебхук: принимает запросы внешнего сервиса */
        val WEBHOOK = AppEntryKind("webhook")
        /** Обработчик события Пачки */
        val PACHCAEVENT = AppEntryKind("pachcaEvent")
        /** Виджет: блоки в сообщении чата для того, кто смотрит */
        val WIDGET = AppEntryKind("widget")

        /** Every value this SDK version lists */
        val entries: List<AppEntryKind> = listOf(QUERY, MUTATION, ACTION, JOB, WEBHOOK, PACHCAEVENT, WIDGET)

        /** The same values as an array, like `values()` of an enum class */
        fun values(): Array<AppEntryKind> = entries.toTypedArray()

        private val knownNames: Map<String, String> = mapOf("query" to "QUERY", "mutation" to "MUTATION", "action" to "ACTION", "job" to "JOB", "webhook" to "WEBHOOK", "pachcaEvent" to "PACHCAEVENT", "widget" to "WIDGET")

        fun valueOf(name: String): AppEntryKind =
            entries.firstOrNull { it.name == name } ?: throw IllegalArgumentException("No AppEntryKind constant $name")
    }
}

/** Вид функции приложения */
@Serializable
@JvmInline
value class AppFunctionKind(val value: String) {
    /** Whether this SDK version lists the value */
    val isKnown: Boolean get() = value in knownNames
    /** Constant name of a listed value, the raw value otherwise */
    val name: String get() = knownNames[value] ?: value
    override fun toString(): String = value

    companion object {
        /** Читает данные приложения, вызывается методом чтения */
        val QUERY = AppFunctionKind("query")
        /** Меняет данные приложения */
        val MUTATION = AppFunctionKind("mutation")
        /** Действует: меняет данные, обращается к API Пачки или во внешнюю сеть */
        val ACTION = AppFunctionKind("action")
        /** Ставит задание в очередь и возвращает его номер, а выполняется задание после ответа */
        val JOB = AppFunctionKind("job")

        /** Every value this SDK version lists */
        val entries: List<AppFunctionKind> = listOf(QUERY, MUTATION, ACTION, JOB)

        /** The same values as an array, like `values()` of an enum class */
        fun values(): Array<AppFunctionKind> = entries.toTypedArray()

        private val knownNames: Map<String, String> = mapOf("query" to "QUERY", "mutation" to "MUTATION", "action" to "ACTION", "job" to "JOB")

        fun valueOf(name: String): AppFunctionKind =
            entries.firstOrNull { it.name == name } ?: throw IllegalArgumentException("No AppFunctionKind constant $name")
    }
}

/** Откуда значение лимита */
@Serializable
@JvmInline
value class AppLimitSource(val value: String) {
    /** Whether this SDK version lists the value */
    val isKnown: Boolean get() = value in knownNames
    /** Constant name of a listed value, the raw value otherwise */
    val name: String get() = knownNames[value] ?: value
    override fun toString(): String = value

    companion object {
        /** Общее значение платформы приложений */
        val DEFAULT = AppLimitSource("default")
        /** Задано этому пространству */
        val COMPANY = AppLimitSource("company")

        /** Every value this SDK version lists */
        val entries: List<AppLimitSource> = listOf(DEFAULT, COMPANY)

        /** The same values as an array, like `values()` of an enum class */
        fun values(): Array<AppLimitSource> = entries.toTypedArray()

        private val knownNames: Map<String, String> = mapOf("default" to "DEFAULT", "company" to "COMPANY")

        fun valueOf(name: String): AppLimitSource =
            entries.firstOrNull { it.name == name } ?: throw IllegalArgumentException("No AppLimitSource constant $name")
    }
}

/** Вид записи журнала приложения */
@Serializable
@JvmInline
value class AppLogKind(val value: String) {
    /** Whether this SDK version lists the value */
    val isKnown: Boolean get() = value in knownNames
    /** Constant name of a listed value, the raw value otherwise */
    val name: String get() = knownNames[value] ?: value
    override fun toString(): String = value

    companion object {
        /** Ошибка задания, обработчика вебхука или события либо ответ с ошибкой на запрос к адресу приложения. Ошибки функций, вызванных с экрана, не записываются */
        val FUNCTION = AppLogKind("function")
        /** Запрос функции во внешнюю сеть */
        val FETCH = AppLogKind("fetch")
        /** Запрос к API Пачки */
        val PACHCA = AppLogKind("pachca")
        /** Вызов вебхука приложения */
        val WEBHOOK = AppLogKind("webhook")
        /** Фронт приложения нарушил ограничения браузера */
        val CSP = AppLogKind("csp")
        /** Событие Пачки для приложения: принято или не принято, причина в `reason` */
        val EVENT = AppLogKind("event")
        /** Загрузка версии или отказ в ней (с кодом отказа в `reason`), предупреждение платформы о версии */
        val PLATFORM = AppLogKind("platform")
        /** Вызов функции через внешний API */
        val API = AppLogKind("api")
        /** Сброс доступа после смены аудитории или роли: сколько сотрудников и закрытых соединений */
        val ACCESS = AppLogKind("access")
        /** Виджет не собрался или на его кнопку пришёл отказ, причина в `reason` */
        val WIDGET = AppLogKind("widget")
        /** Расписание остановили, возобновили или отменили в настройках приложения или через API */
        val SCHEDULE = AppLogKind("schedule")

        /** Every value this SDK version lists */
        val entries: List<AppLogKind> = listOf(FUNCTION, FETCH, PACHCA, WEBHOOK, CSP, EVENT, PLATFORM, API, ACCESS, WIDGET, SCHEDULE)

        /** The same values as an array, like `values()` of an enum class */
        fun values(): Array<AppLogKind> = entries.toTypedArray()

        private val knownNames: Map<String, String> = mapOf("function" to "FUNCTION", "fetch" to "FETCH", "pachca" to "PACHCA", "webhook" to "WEBHOOK", "csp" to "CSP", "event" to "EVENT", "platform" to "PLATFORM", "api" to "API", "access" to "ACCESS", "widget" to "WIDGET", "schedule" to "SCHEDULE")

        fun valueOf(name: String): AppLogKind =
            entries.firstOrNull { it.name == name } ?: throw IllegalArgumentException("No AppLogKind constant $name")
    }
}

/** Вид записи в списке прав приложения */
@Serializable
@JvmInline
value class AppPermissionKind(val value: String) {
    /** Whether this SDK version lists the value */
    val isKnown: Boolean get() = value in knownNames
    /** Constant name of a listed value, the raw value otherwise */
    val name: String get() = knownNames[value] ?: value
    override fun toString(): String = value

    companion object {
        /** Право бота приложения */
        val BOT = AppPermissionKind("bot")
        /** Право от имени пользователя */
        val USER = AppPermissionKind("user")
        /** Событие Пачки, на которое подписан бот */
        val EVENT = AppPermissionKind("event")
        /** Сеть и устройства: хост запросов, хост фронта, вебхук, ключ внешнего сервиса, коннектор, прокси, камера, микрофон или геолокация */
        val NET = AppPermissionKind("net")
        /** Предупреждение, например об опасной комбинации прав */
        val WARN = AppPermissionKind("warn")

        /** Every value this SDK version lists */
        val entries: List<AppPermissionKind> = listOf(BOT, USER, EVENT, NET, WARN)

        /** The same values as an array, like `values()` of an enum class */
        fun values(): Array<AppPermissionKind> = entries.toTypedArray()

        private val knownNames: Map<String, String> = mapOf("bot" to "BOT", "user" to "USER", "event" to "EVENT", "net" to "NET", "warn" to "WARN")

        fun valueOf(name: String): AppPermissionKind =
            entries.firstOrNull { it.name == name } ?: throw IllegalArgumentException("No AppPermissionKind constant $name")
    }
}

/** Состояние вызова другого задания */
@Serializable
@JvmInline
value class AppScheduleCallState(val value: String) {
    /** Whether this SDK version lists the value */
    val isKnown: Boolean get() = value in knownNames
    /** Constant name of a listed value, the raw value otherwise */
    val name: String get() = knownNames[value] ?: value
    override fun toString(): String = value

    companion object {
        /** Ещё не передан */
        val PENDING = AppScheduleCallState("pending")
        /** Принят, задание выполняется */
        val DELIVERED = AppScheduleCallState("delivered")
        /** Задание закончено, результат получен */
        val RETURNED = AppScheduleCallState("returned")
        /** Отменён */
        val CANCELED = AppScheduleCallState("canceled")

        /** Every value this SDK version lists */
        val entries: List<AppScheduleCallState> = listOf(PENDING, DELIVERED, RETURNED, CANCELED)

        /** The same values as an array, like `values()` of an enum class */
        fun values(): Array<AppScheduleCallState> = entries.toTypedArray()

        private val knownNames: Map<String, String> = mapOf("pending" to "PENDING", "delivered" to "DELIVERED", "returned" to "RETURNED", "canceled" to "CANCELED")

        fun valueOf(name: String): AppScheduleCallState =
            entries.firstOrNull { it.name == name } ?: throw IllegalArgumentException("No AppScheduleCallState constant $name")
    }
}

/** Чем занят незаконченный запуск */
@Serializable
@JvmInline
value class AppScheduleRunPhase(val value: String) {
    /** Whether this SDK version lists the value */
    val isKnown: Boolean get() = value in knownNames
    /** Constant name of a listed value, the raw value otherwise */
    val name: String get() = knownNames[value] ?: value
    override fun toString(): String = value

    companion object {
        /** Обработчик работает */
        val RUNNING = AppScheduleRunPhase("running")
        /** Ждёт свободного места в очереди заданий */
        val READY = AppScheduleRunPhase("ready")
        /** Ждёт своего срока, срока отложенного шага или результата вызванного задания */
        val WAITING = AppScheduleRunPhase("waiting")

        /** Every value this SDK version lists */
        val entries: List<AppScheduleRunPhase> = listOf(RUNNING, READY, WAITING)

        /** The same values as an array, like `values()` of an enum class */
        fun values(): Array<AppScheduleRunPhase> = entries.toTypedArray()

        private val knownNames: Map<String, String> = mapOf("running" to "RUNNING", "ready" to "READY", "waiting" to "WAITING")

        fun valueOf(name: String): AppScheduleRunPhase =
            entries.firstOrNull { it.name == name } ?: throw IllegalArgumentException("No AppScheduleRunPhase constant $name")
    }
}

/** Состояние запуска */
@Serializable
@JvmInline
value class AppScheduleRunState(val value: String) {
    /** Whether this SDK version lists the value */
    val isKnown: Boolean get() = value in knownNames
    /** Constant name of a listed value, the raw value otherwise */
    val name: String get() = knownNames[value] ?: value
    override fun toString(): String = value

    companion object {
        /** Ещё не начался */
        val PENDING = AppScheduleRunState("pending")
        /** Начался и не закончен, в том числе пока ждёт отложенного шага или другого задания */
        val RUNNING = AppScheduleRunState("running")
        /** Закончен */
        val SUCCESS = AppScheduleRunState("success")
        /** Закончен с ошибкой */
        val FAILED = AppScheduleRunState("failed")
        /** Отменён */
        val CANCELED = AppScheduleRunState("canceled")
        /** Не состоялся: причина в `error` */
        val SKIPPED = AppScheduleRunState("skipped")

        /** Every value this SDK version lists */
        val entries: List<AppScheduleRunState> = listOf(PENDING, RUNNING, SUCCESS, FAILED, CANCELED, SKIPPED)

        /** The same values as an array, like `values()` of an enum class */
        fun values(): Array<AppScheduleRunState> = entries.toTypedArray()

        private val knownNames: Map<String, String> = mapOf("pending" to "PENDING", "running" to "RUNNING", "success" to "SUCCESS", "failed" to "FAILED", "canceled" to "CANCELED", "skipped" to "SKIPPED")

        fun valueOf(name: String): AppScheduleRunState =
            entries.firstOrNull { it.name == name } ?: throw IllegalArgumentException("No AppScheduleRunState constant $name")
    }
}

/** Состояние расписания */
@Serializable
@JvmInline
value class AppScheduleState(val value: String) {
    /** Whether this SDK version lists the value */
    val isKnown: Boolean get() = value in knownNames
    /** Constant name of a listed value, the raw value otherwise */
    val name: String get() = knownNames[value] ?: value
    override fun toString(): String = value

    companion object {
        /** Работает: ждёт следующего срока или его запуск идёт */
        val ACTIVE = AppScheduleState("active")
        /** Приостановлено человеком или потому, что задания больше нет в версии */
        val PAUSED = AppScheduleState("paused")
        /** Ждёт согласия сотрудника на права задания, после него продолжится само */
        val CONSENT_REQUIRED = AppScheduleState("consent_required")
        /** Разовое расписание отработало, или его срок прошёл на паузе */
        val DONE = AppScheduleState("done")
        /** Отменено, возобновить нельзя */
        val CANCELED = AppScheduleState("canceled")

        /** Every value this SDK version lists */
        val entries: List<AppScheduleState> = listOf(ACTIVE, PAUSED, CONSENT_REQUIRED, DONE, CANCELED)

        /** The same values as an array, like `values()` of an enum class */
        fun values(): Array<AppScheduleState> = entries.toTypedArray()

        private val knownNames: Map<String, String> = mapOf("active" to "ACTIVE", "paused" to "PAUSED", "consent_required" to "CONSENT_REQUIRED", "done" to "DONE", "canceled" to "CANCELED")

        fun valueOf(name: String): AppScheduleState =
            entries.firstOrNull { it.name == name } ?: throw IllegalArgumentException("No AppScheduleState constant $name")
    }
}

/** Состояние шага */
@Serializable
@JvmInline
value class AppScheduleStepState(val value: String) {
    /** Whether this SDK version lists the value */
    val isKnown: Boolean get() = value in knownNames
    /** Constant name of a listed value, the raw value otherwise */
    val name: String get() = knownNames[value] ?: value
    override fun toString(): String = value

    companion object {
        /** Ждёт места в очереди */
        val READY = AppScheduleStepState("ready")
        /** Ждёт своего срока или результата вызванного задания */
        val WAITING = AppScheduleStepState("waiting")
        /** Выполняется */
        val RUNNING = AppScheduleStepState("running")
        /** Выполнен */
        val SUCCESS = AppScheduleStepState("success")
        /** Закончен с ошибкой */
        val FAILED = AppScheduleStepState("failed")
        /** Отменён */
        val CANCELED = AppScheduleStepState("canceled")

        /** Every value this SDK version lists */
        val entries: List<AppScheduleStepState> = listOf(READY, WAITING, RUNNING, SUCCESS, FAILED, CANCELED)

        /** The same values as an array, like `values()` of an enum class */
        fun values(): Array<AppScheduleStepState> = entries.toTypedArray()

        private val knownNames: Map<String, String> = mapOf("ready" to "READY", "waiting" to "WAITING", "running" to "RUNNING", "success" to "SUCCESS", "failed" to "FAILED", "canceled" to "CANCELED")

        fun valueOf(name: String): AppScheduleStepState =
            entries.firstOrNull { it.name == name } ?: throw IllegalArgumentException("No AppScheduleStepState constant $name")
    }
}

/** Вид шага задания */
@Serializable
@JvmInline
value class AppScheduleStepType(val value: String) {
    /** Whether this SDK version lists the value */
    val isKnown: Boolean get() = value in knownNames
    /** Constant name of a listed value, the raw value otherwise */
    val name: String get() = knownNames[value] ?: value
    override fun toString(): String = value

    companion object {
        /** Обращается к сети, Пачке и другим функциям */
        val ACTION = AppScheduleStepType("action")
        /** Меняет базу одной транзакцией */
        val MUTATION = AppScheduleStepType("mutation")

        /** Every value this SDK version lists */
        val entries: List<AppScheduleStepType> = listOf(ACTION, MUTATION)

        /** The same values as an array, like `values()` of an enum class */
        fun values(): Array<AppScheduleStepType> = entries.toTypedArray()

        private val knownNames: Map<String, String> = mapOf("action" to "ACTION", "mutation" to "MUTATION")

        fun valueOf(name: String): AppScheduleStepType =
            entries.firstOrNull { it.name == name } ?: throw IllegalArgumentException("No AppScheduleStepType constant $name")
    }
}

/** Чем кончился вызов */
@Serializable
@JvmInline
value class AuditAppCallOutcome(val value: String) {
    /** Whether this SDK version lists the value */
    val isKnown: Boolean get() = value in knownNames
    /** Constant name of a listed value, the raw value otherwise */
    val name: String get() = knownNames[value] ?: value
    override fun toString(): String = value

    companion object {
        /** Функция или метод выполнились */
        val OK = AuditAppCallOutcome("ok")
        /** Вызов не разрешён, функция не запускалась */
        val REFUSED = AuditAppCallOutcome("refused")
        /** Ответ с ошибкой */
        val FAILED = AuditAppCallOutcome("failed")
        /** Ответа нет, действие могло выполниться */
        val UNKNOWN = AuditAppCallOutcome("unknown")

        /** Every value this SDK version lists */
        val entries: List<AuditAppCallOutcome> = listOf(OK, REFUSED, FAILED, UNKNOWN)

        /** The same values as an array, like `values()` of an enum class */
        fun values(): Array<AuditAppCallOutcome> = entries.toTypedArray()

        private val knownNames: Map<String, String> = mapOf("ok" to "OK", "refused" to "REFUSED", "failed" to "FAILED", "unknown" to "UNKNOWN")

        fun valueOf(name: String): AuditAppCallOutcome =
            entries.firstOrNull { it.name == name } ?: throw IllegalArgumentException("No AuditAppCallOutcome constant $name")
    }
}

/** Тип аудит-события */
@Serializable
@JvmInline
value class AuditEventKey(val value: String) {
    /** Whether this SDK version lists the value */
    val isKnown: Boolean get() = value in knownNames
    /** Constant name of a listed value, the raw value otherwise */
    val name: String get() = knownNames[value] ?: value
    override fun toString(): String = value

    companion object {
        /** Пользователь успешно вошел в систему */
        val USER_LOGIN = AuditEventKey("user_login")
        /** Пользователь вышел из системы */
        val USER_LOGOUT = AuditEventKey("user_logout")
        /** Неудачная попытка двухфакторной аутентификации */
        val USER_2FA_FAIL = AuditEventKey("user_2fa_fail")
        /** Успешная двухфакторная аутентификация */
        val USER_2FA_SUCCESS = AuditEventKey("user_2fa_success")
        /** Двухфакторная аутентификация отключена у сотрудника */
        val USER_2FA_DISABLED = AuditEventKey("user_2fa_disabled")
        /** Создан QR-код для входа в мобильное приложение */
        val LOGIN_GRANT_CREATED = AuditEventKey("login_grant_created")
        /** Сотрудник подтвердил вход по QR-коду */
        val LOGIN_GRANT_APPROVED = AuditEventKey("login_grant_approved")
        /** Вход по QR-коду отклонён */
        val LOGIN_GRANT_DENIED = AuditEventKey("login_grant_denied")
        /** Создана новая учетная запись пользователя */
        val USER_CREATED = AuditEventKey("user_created")
        /** Учетная запись пользователя удалена */
        val USER_DELETED = AuditEventKey("user_deleted")
        /** Роль пользователя была изменена */
        val USER_ROLE_CHANGED = AuditEventKey("user_role_changed")
        /** Данные пользователя обновлены */
        val USER_UPDATED = AuditEventKey("user_updated")
        /** Создан новый тег */
        val TAG_CREATED = AuditEventKey("tag_created")
        /** Тег удален */
        val TAG_DELETED = AuditEventKey("tag_deleted")
        /** Пользователь добавлен в тег */
        val USER_ADDED_TO_TAG = AuditEventKey("user_added_to_tag")
        /** Пользователь удален из тега */
        val USER_REMOVED_FROM_TAG = AuditEventKey("user_removed_from_tag")
        /** Создан новый чат */
        val CHAT_CREATED = AuditEventKey("chat_created")
        /** Чат переименован */
        val CHAT_RENAMED = AuditEventKey("chat_renamed")
        /** Изменены права доступа к чату */
        val CHAT_PERMISSION_CHANGED = AuditEventKey("chat_permission_changed")
        /** Пользователь присоединился к чату */
        val USER_CHAT_JOIN = AuditEventKey("user_chat_join")
        /** Участник вышел из чата сам, его исключили или перевели в гости. Уход вместе с тегом записывает событие `user_removed_from_tag` или `tag_removed_from_chat`. */
        val USER_CHAT_LEAVE = AuditEventKey("user_chat_leave")
        /** Тег добавлен в чат */
        val TAG_ADDED_TO_CHAT = AuditEventKey("tag_added_to_chat")
        /** Тег удален из чата */
        val TAG_REMOVED_FROM_CHAT = AuditEventKey("tag_removed_from_chat")
        /** Сообщение отредактировано */
        val MESSAGE_UPDATED = AuditEventKey("message_updated")
        /** Сообщение удалено */
        val MESSAGE_DELETED = AuditEventKey("message_deleted")
        /** Сообщение создано */
        val MESSAGE_CREATED = AuditEventKey("message_created")
        /** Реакция добавлена */
        val REACTION_CREATED = AuditEventKey("reaction_created")
        /** Реакция удалена */
        val REACTION_DELETED = AuditEventKey("reaction_deleted")
        /** Тред создан */
        val THREAD_CREATED = AuditEventKey("thread_created")
        /** Создан новый токен доступа */
        val ACCESS_TOKEN_CREATED = AuditEventKey("access_token_created")
        /** Токен доступа обновлен */
        val ACCESS_TOKEN_UPDATED = AuditEventKey("access_token_updated")
        /** Токен доступа удален */
        val ACCESS_TOKEN_DESTROY = AuditEventKey("access_token_destroy")
        /** Данные зашифрованы */
        val KMS_ENCRYPT = AuditEventKey("kms_encrypt")
        /** Данные расшифрованы */
        val KMS_DECRYPT = AuditEventKey("kms_decrypt")
        /** Начат перенос ключей данных под новый ключ шифрования */
        val KMS_KEY_MIGRATION_STARTED = AuditEventKey("kms_key_migration_started")
        /** Завершён перенос ключей данных под новый ключ шифрования */
        val KMS_KEY_MIGRATION_COMPLETED = AuditEventKey("kms_key_migration_completed")
        /** Доступ к журналам аудита получен */
        val AUDIT_EVENTS_ACCESSED = AuditEventKey("audit_events_accessed")
        /** Получен список всех чатов пространства */
        val COMPANY_CHATS_ACCESSED = AuditEventKey("company_chats_accessed")
        /** Получен список всех ботов пространства */
        val COMPANY_BOTS_ACCESSED = AuditEventKey("company_bots_accessed")
        /** Получена история сообщения */
        val COMPANY_MESSAGES_ACCESSED = AuditEventKey("company_messages_accessed")
        /** Срабатывание правила DLP-системы */
        val DLP_VIOLATION_DETECTED = AuditEventKey("dlp_violation_detected")
        /** Поиск сотрудников через API */
        val SEARCH_USERS_API = AuditEventKey("search_users_api")
        /** Поиск чатов через API */
        val SEARCH_CHATS_API = AuditEventKey("search_chats_api")
        /** Поиск сообщений через API */
        val SEARCH_MESSAGES_API = AuditEventKey("search_messages_api")
        /** Изменены скоупы токена бота */
        val BOT_SCOPES_UPDATED = AuditEventKey("bot_scopes_updated")
        /** Изменены настройки исходящего вебхука бота */
        val BOT_WEBHOOK_SETTINGS_UPDATED = AuditEventKey("bot_webhook_settings_updated")
        /** Токен бота перевыпущен (ротация) */
        val BOT_TOKEN_RECREATED = AuditEventKey("bot_token_recreated")
        /** Бот удалён */
        val BOT_DELETED = AuditEventKey("bot_deleted")
        /** Изменены параметры OAuth-клиента бота */
        val BOT_OAUTH_CLIENT_UPDATED = AuditEventKey("bot_oauth_client_updated")
        /** У бота выключена авторизация от имени сотрудника */
        val BOT_OAUTH_CLIENT_DISABLED = AuditEventKey("bot_oauth_client_disabled")
        /** Обновлён секрет OAuth-клиента бота */
        val BOT_OAUTH_CLIENT_SECRET_ROTATED = AuditEventKey("bot_oauth_client_secret_rotated")
        /** Выпущен секрет OAuth-клиента бота */
        val BOT_OAUTH_CLIENT_SECRET_ISSUED = AuditEventKey("bot_oauth_client_secret_issued")
        /** Выпущен токен бота */
        val BOT_TOKEN_CREATED = AuditEventKey("bot_token_created")
        /** Изменены имя или скоупы токена бота */
        val BOT_TOKEN_UPDATED = AuditEventKey("bot_token_updated")
        /** Отдельный токен бота перевыпущен */
        val BOT_TOKEN_REISSUED = AuditEventKey("bot_token_reissued")
        /** Токен бота удалён */
        val BOT_TOKEN_DELETED = AuditEventKey("bot_token_deleted")
        /** Пользователь выдал OAuth-клиенту доступ к своим данным */
        val OAUTH_AUTHORIZATION_GRANTED = AuditEventKey("oauth_authorization_granted")
        /** Доступ OAuth-клиента к данным пользователя отозван */
        val OAUTH_AUTHORIZATION_REVOKED = AuditEventKey("oauth_authorization_revoked")
        /** OAuth-клиент отозвал выданный ему токен */
        val OAUTH_TOKEN_REVOKED = AuditEventKey("oauth_token_revoked")
        /** Сотрудник подтвердил вход приложения с устройства */
        val OAUTH_DEVICE_AUTHORIZATION_APPROVED = AuditEventKey("oauth_device_authorization_approved")
        /** Сотрудник отклонил вход приложения с устройства */
        val OAUTH_DEVICE_AUTHORIZATION_DENIED = AuditEventKey("oauth_device_authorization_denied")
        /** Видеозвонок начат */
        val VIDEO_CALL_STARTED = AuditEventKey("video_call_started")
        /** Видеозвонок завершён */
        val VIDEO_CALL_FINISHED = AuditEventKey("video_call_finished")
        /** Запись видеозвонка готова */
        val VIDEO_CALL_RECORDING_READY = AuditEventKey("video_call_recording_ready")
        /** Отключена интеграция с Exchange */
        val EXCHANGE_DISABLED = AuditEventKey("exchange_disabled")
        /** Сотрудник разрешил приложению камеру, микрофон или геопозицию и запомнил выбор */
        val EMBEDDED_APP_DEVICES_GRANTED = AuditEventKey("embedded_app_devices_granted")
        /** Сотрудник отключил запомненный доступ приложения к устройству */
        val EMBEDDED_APP_DEVICE_DISABLED = AuditEventKey("embedded_app_device_disabled")
        /** Приложение вызвало функцию другого приложения или метод API от подключённого бота */
        val EMBEDDED_APP_CALL = AuditEventKey("embedded_app_call")

        /** Every value this SDK version lists */
        val entries: List<AuditEventKey> = listOf(USER_LOGIN, USER_LOGOUT, USER_2FA_FAIL, USER_2FA_SUCCESS, USER_2FA_DISABLED, LOGIN_GRANT_CREATED, LOGIN_GRANT_APPROVED, LOGIN_GRANT_DENIED, USER_CREATED, USER_DELETED, USER_ROLE_CHANGED, USER_UPDATED, TAG_CREATED, TAG_DELETED, USER_ADDED_TO_TAG, USER_REMOVED_FROM_TAG, CHAT_CREATED, CHAT_RENAMED, CHAT_PERMISSION_CHANGED, USER_CHAT_JOIN, USER_CHAT_LEAVE, TAG_ADDED_TO_CHAT, TAG_REMOVED_FROM_CHAT, MESSAGE_UPDATED, MESSAGE_DELETED, MESSAGE_CREATED, REACTION_CREATED, REACTION_DELETED, THREAD_CREATED, ACCESS_TOKEN_CREATED, ACCESS_TOKEN_UPDATED, ACCESS_TOKEN_DESTROY, KMS_ENCRYPT, KMS_DECRYPT, KMS_KEY_MIGRATION_STARTED, KMS_KEY_MIGRATION_COMPLETED, AUDIT_EVENTS_ACCESSED, COMPANY_CHATS_ACCESSED, COMPANY_BOTS_ACCESSED, COMPANY_MESSAGES_ACCESSED, DLP_VIOLATION_DETECTED, SEARCH_USERS_API, SEARCH_CHATS_API, SEARCH_MESSAGES_API, BOT_SCOPES_UPDATED, BOT_WEBHOOK_SETTINGS_UPDATED, BOT_TOKEN_RECREATED, BOT_DELETED, BOT_OAUTH_CLIENT_UPDATED, BOT_OAUTH_CLIENT_DISABLED, BOT_OAUTH_CLIENT_SECRET_ROTATED, BOT_OAUTH_CLIENT_SECRET_ISSUED, BOT_TOKEN_CREATED, BOT_TOKEN_UPDATED, BOT_TOKEN_REISSUED, BOT_TOKEN_DELETED, OAUTH_AUTHORIZATION_GRANTED, OAUTH_AUTHORIZATION_REVOKED, OAUTH_TOKEN_REVOKED, OAUTH_DEVICE_AUTHORIZATION_APPROVED, OAUTH_DEVICE_AUTHORIZATION_DENIED, VIDEO_CALL_STARTED, VIDEO_CALL_FINISHED, VIDEO_CALL_RECORDING_READY, EXCHANGE_DISABLED, EMBEDDED_APP_DEVICES_GRANTED, EMBEDDED_APP_DEVICE_DISABLED, EMBEDDED_APP_CALL)

        /** The same values as an array, like `values()` of an enum class */
        fun values(): Array<AuditEventKey> = entries.toTypedArray()

        private val knownNames: Map<String, String> = mapOf("user_login" to "USER_LOGIN", "user_logout" to "USER_LOGOUT", "user_2fa_fail" to "USER_2FA_FAIL", "user_2fa_success" to "USER_2FA_SUCCESS", "user_2fa_disabled" to "USER_2FA_DISABLED", "login_grant_created" to "LOGIN_GRANT_CREATED", "login_grant_approved" to "LOGIN_GRANT_APPROVED", "login_grant_denied" to "LOGIN_GRANT_DENIED", "user_created" to "USER_CREATED", "user_deleted" to "USER_DELETED", "user_role_changed" to "USER_ROLE_CHANGED", "user_updated" to "USER_UPDATED", "tag_created" to "TAG_CREATED", "tag_deleted" to "TAG_DELETED", "user_added_to_tag" to "USER_ADDED_TO_TAG", "user_removed_from_tag" to "USER_REMOVED_FROM_TAG", "chat_created" to "CHAT_CREATED", "chat_renamed" to "CHAT_RENAMED", "chat_permission_changed" to "CHAT_PERMISSION_CHANGED", "user_chat_join" to "USER_CHAT_JOIN", "user_chat_leave" to "USER_CHAT_LEAVE", "tag_added_to_chat" to "TAG_ADDED_TO_CHAT", "tag_removed_from_chat" to "TAG_REMOVED_FROM_CHAT", "message_updated" to "MESSAGE_UPDATED", "message_deleted" to "MESSAGE_DELETED", "message_created" to "MESSAGE_CREATED", "reaction_created" to "REACTION_CREATED", "reaction_deleted" to "REACTION_DELETED", "thread_created" to "THREAD_CREATED", "access_token_created" to "ACCESS_TOKEN_CREATED", "access_token_updated" to "ACCESS_TOKEN_UPDATED", "access_token_destroy" to "ACCESS_TOKEN_DESTROY", "kms_encrypt" to "KMS_ENCRYPT", "kms_decrypt" to "KMS_DECRYPT", "kms_key_migration_started" to "KMS_KEY_MIGRATION_STARTED", "kms_key_migration_completed" to "KMS_KEY_MIGRATION_COMPLETED", "audit_events_accessed" to "AUDIT_EVENTS_ACCESSED", "company_chats_accessed" to "COMPANY_CHATS_ACCESSED", "company_bots_accessed" to "COMPANY_BOTS_ACCESSED", "company_messages_accessed" to "COMPANY_MESSAGES_ACCESSED", "dlp_violation_detected" to "DLP_VIOLATION_DETECTED", "search_users_api" to "SEARCH_USERS_API", "search_chats_api" to "SEARCH_CHATS_API", "search_messages_api" to "SEARCH_MESSAGES_API", "bot_scopes_updated" to "BOT_SCOPES_UPDATED", "bot_webhook_settings_updated" to "BOT_WEBHOOK_SETTINGS_UPDATED", "bot_token_recreated" to "BOT_TOKEN_RECREATED", "bot_deleted" to "BOT_DELETED", "bot_oauth_client_updated" to "BOT_OAUTH_CLIENT_UPDATED", "bot_oauth_client_disabled" to "BOT_OAUTH_CLIENT_DISABLED", "bot_oauth_client_secret_rotated" to "BOT_OAUTH_CLIENT_SECRET_ROTATED", "bot_oauth_client_secret_issued" to "BOT_OAUTH_CLIENT_SECRET_ISSUED", "bot_token_created" to "BOT_TOKEN_CREATED", "bot_token_updated" to "BOT_TOKEN_UPDATED", "bot_token_reissued" to "BOT_TOKEN_REISSUED", "bot_token_deleted" to "BOT_TOKEN_DELETED", "oauth_authorization_granted" to "OAUTH_AUTHORIZATION_GRANTED", "oauth_authorization_revoked" to "OAUTH_AUTHORIZATION_REVOKED", "oauth_token_revoked" to "OAUTH_TOKEN_REVOKED", "oauth_device_authorization_approved" to "OAUTH_DEVICE_AUTHORIZATION_APPROVED", "oauth_device_authorization_denied" to "OAUTH_DEVICE_AUTHORIZATION_DENIED", "video_call_started" to "VIDEO_CALL_STARTED", "video_call_finished" to "VIDEO_CALL_FINISHED", "video_call_recording_ready" to "VIDEO_CALL_RECORDING_READY", "exchange_disabled" to "EXCHANGE_DISABLED", "embedded_app_devices_granted" to "EMBEDDED_APP_DEVICES_GRANTED", "embedded_app_device_disabled" to "EMBEDDED_APP_DEVICE_DISABLED", "embedded_app_call" to "EMBEDDED_APP_CALL")

        fun valueOf(name: String): AuditEventKey =
            entries.firstOrNull { it.name == name } ?: throw IllegalArgumentException("No AuditEventKey constant $name")
    }
}

/** Причина отказа во входе по QR-коду */
@Serializable
@JvmInline
value class AuditLoginGrantDenyReason(val value: String) {
    /** Whether this SDK version lists the value */
    val isKnown: Boolean get() = value in knownNames
    /** Constant name of a listed value, the raw value otherwise */
    val name: String get() = knownNames[value] ?: value
    override fun toString(): String = value

    companion object {
        /** Сотрудник отклонил вход */
        val DENIED = AuditLoginGrantDenyReason("denied")
        /** Сотрудник ввёл не те цифры, что показало устройство */
        val VERIFICATION_FAILED = AuditLoginGrantDenyReason("verification_failed")

        /** Every value this SDK version lists */
        val entries: List<AuditLoginGrantDenyReason> = listOf(DENIED, VERIFICATION_FAILED)

        /** The same values as an array, like `values()` of an enum class */
        fun values(): Array<AuditLoginGrantDenyReason> = entries.toTypedArray()

        private val knownNames: Map<String, String> = mapOf("denied" to "DENIED", "verification_failed" to "VERIFICATION_FAILED")

        fun valueOf(name: String): AuditLoginGrantDenyReason =
            entries.firstOrNull { it.name == name } ?: throw IllegalArgumentException("No AuditLoginGrantDenyReason constant $name")
    }
}

/** Платформа мобильного приложения, в котором выполняется вход по QR-коду */
@Serializable
@JvmInline
value class AuditLoginGrantDevicePlatform(val value: String) {
    /** Whether this SDK version lists the value */
    val isKnown: Boolean get() = value in knownNames
    /** Constant name of a listed value, the raw value otherwise */
    val name: String get() = knownNames[value] ?: value
    override fun toString(): String = value

    companion object {
        /** Приложение для iOS */
        val IOS = AuditLoginGrantDevicePlatform("iOS")
        /** Приложение для Android */
        val ANDROID = AuditLoginGrantDevicePlatform("Android")
        /** Приложение для Android из RuStore */
        val RUSTORE = AuditLoginGrantDevicePlatform("Rustore")
        /** Приложение для Android из AppGallery */
        val APPGALLERY = AuditLoginGrantDevicePlatform("Appgallery")

        /** Every value this SDK version lists */
        val entries: List<AuditLoginGrantDevicePlatform> = listOf(IOS, ANDROID, RUSTORE, APPGALLERY)

        /** The same values as an array, like `values()` of an enum class */
        fun values(): Array<AuditLoginGrantDevicePlatform> = entries.toTypedArray()

        private val knownNames: Map<String, String> = mapOf("iOS" to "IOS", "Android" to "ANDROID", "Rustore" to "RUSTORE", "Appgallery" to "APPGALLERY")

        fun valueOf(name: String): AuditLoginGrantDevicePlatform =
            entries.firstOrNull { it.name == name } ?: throw IllegalArgumentException("No AuditLoginGrantDevicePlatform constant $name")
    }
}

/** Роль, которой разрешено редактировать настройки бота */
@Serializable
@JvmInline
value class BotCanEdit(val value: String) {
    /** Whether this SDK version lists the value */
    val isKnown: Boolean get() = value in knownNames
    /** Constant name of a listed value, the raw value otherwise */
    val name: String get() = knownNames[value] ?: value
    override fun toString(): String = value

    companion object {
        /** Администраторы компании */
        val ADMIN = BotCanEdit("admin")
        /** Владельцы и администраторы неархивных бесед и каналов, в которые добавлен бот */
        val CHAT_OWNERS = BotCanEdit("chat_owners")

        /** Every value this SDK version lists */
        val entries: List<BotCanEdit> = listOf(ADMIN, CHAT_OWNERS)

        /** The same values as an array, like `values()` of an enum class */
        fun values(): Array<BotCanEdit> = entries.toTypedArray()

        private val knownNames: Map<String, String> = mapOf("admin" to "ADMIN", "chat_owners" to "CHAT_OWNERS")

        fun valueOf(name: String): BotCanEdit =
            entries.firstOrNull { it.name == name } ?: throw IllegalArgumentException("No BotCanEdit constant $name")
    }
}

/** Событие исходящего вебхука бота */
@Serializable
@JvmInline
value class BotEventName(val value: String) {
    /** Whether this SDK version lists the value */
    val isKnown: Boolean get() = value in knownNames
    /** Constant name of a listed value, the raw value otherwise */
    val name: String get() = knownNames[value] ?: value
    override fun toString(): String = value

    companion object {
        /** Новое сообщение */
        val MESSAGE_NEW = BotEventName("message_new")
        /** Сообщение отредактировано */
        val MESSAGE_UPDATE = BotEventName("message_update")
        /** Сообщение удалено */
        val MESSAGE_DELETE = BotEventName("message_delete")
        /** Добавлена реакция */
        val REACTION_NEW = BotEventName("reaction_new")
        /** Реакция удалена */
        val REACTION_DELETE = BotEventName("reaction_delete")
        /** Нажата кнопка */
        val BUTTON_CLICK = BotEventName("button_click")
        /** В сообщении отправлена ссылка (для unfurl) */
        val MESSAGE_LINK_SHARED = BotEventName("message_link_shared")
        /** Участник добавлен в чат */
        val CHAT_MEMBER_ADD = BotEventName("chat_member_add")
        /** Участник удалён из чата или вышел сам */
        val CHAT_MEMBER_REMOVE = BotEventName("chat_member_remove")
        /** Сотрудник приглашён в компанию */
        val COMPANY_MEMBER_INVITE = BotEventName("company_member_invite")
        /** Сотрудник подтвердил приглашение */
        val COMPANY_MEMBER_CONFIRM = BotEventName("company_member_confirm")
        /** Сотрудник деактивирован */
        val COMPANY_MEMBER_SUSPEND = BotEventName("company_member_suspend")
        /** Сотрудник активирован */
        val COMPANY_MEMBER_ACTIVATE = BotEventName("company_member_activate")
        /** Сотрудник удалён из компании */
        val COMPANY_MEMBER_DELETE = BotEventName("company_member_delete")
        /** Данные сотрудника изменены */
        val COMPANY_MEMBER_UPDATE = BotEventName("company_member_update")
        /** Видеозвонок начался */
        val VIDEO_CALL_STARTED = BotEventName("video_call_started")
        /** Видеозвонок завершился */
        val VIDEO_CALL_FINISHED = BotEventName("video_call_finished")
        /** Запись видеозвонка готова */
        val VIDEO_CALL_RECORDING_READY = BotEventName("video_call_recording_ready")

        /** Every value this SDK version lists */
        val entries: List<BotEventName> = listOf(MESSAGE_NEW, MESSAGE_UPDATE, MESSAGE_DELETE, REACTION_NEW, REACTION_DELETE, BUTTON_CLICK, MESSAGE_LINK_SHARED, CHAT_MEMBER_ADD, CHAT_MEMBER_REMOVE, COMPANY_MEMBER_INVITE, COMPANY_MEMBER_CONFIRM, COMPANY_MEMBER_SUSPEND, COMPANY_MEMBER_ACTIVATE, COMPANY_MEMBER_DELETE, COMPANY_MEMBER_UPDATE, VIDEO_CALL_STARTED, VIDEO_CALL_FINISHED, VIDEO_CALL_RECORDING_READY)

        /** The same values as an array, like `values()` of an enum class */
        fun values(): Array<BotEventName> = entries.toTypedArray()

        private val knownNames: Map<String, String> = mapOf("message_new" to "MESSAGE_NEW", "message_update" to "MESSAGE_UPDATE", "message_delete" to "MESSAGE_DELETE", "reaction_new" to "REACTION_NEW", "reaction_delete" to "REACTION_DELETE", "button_click" to "BUTTON_CLICK", "message_link_shared" to "MESSAGE_LINK_SHARED", "chat_member_add" to "CHAT_MEMBER_ADD", "chat_member_remove" to "CHAT_MEMBER_REMOVE", "company_member_invite" to "COMPANY_MEMBER_INVITE", "company_member_confirm" to "COMPANY_MEMBER_CONFIRM", "company_member_suspend" to "COMPANY_MEMBER_SUSPEND", "company_member_activate" to "COMPANY_MEMBER_ACTIVATE", "company_member_delete" to "COMPANY_MEMBER_DELETE", "company_member_update" to "COMPANY_MEMBER_UPDATE", "video_call_started" to "VIDEO_CALL_STARTED", "video_call_finished" to "VIDEO_CALL_FINISHED", "video_call_recording_ready" to "VIDEO_CALL_RECORDING_READY")

        fun valueOf(name: String): BotEventName =
            entries.firstOrNull { it.name == name } ?: throw IllegalArgumentException("No BotEventName constant $name")
    }
}

/** Шаблонизатор для форматирования входящих вебхуков */
@Serializable
@JvmInline
value class BotTemplateEngine(val value: String) {
    /** Whether this SDK version lists the value */
    val isKnown: Boolean get() = value in knownNames
    /** Constant name of a listed value, the raw value otherwise */
    val name: String get() = knownNames[value] ?: value
    override fun toString(): String = value

    companion object {
        /** Liquid — условия, циклы и фильтры */
        val LIQUID = BotTemplateEngine("liquid")
        /** Mustache — простая подстановка без логики */
        val MUSTACHE = BotTemplateEngine("mustache")

        /** Every value this SDK version lists */
        val entries: List<BotTemplateEngine> = listOf(LIQUID, MUSTACHE)

        /** The same values as an array, like `values()` of an enum class */
        fun values(): Array<BotTemplateEngine> = entries.toTypedArray()

        private val knownNames: Map<String, String> = mapOf("liquid" to "LIQUID", "mustache" to "MUSTACHE")

        fun valueOf(name: String): BotTemplateEngine =
            entries.firstOrNull { it.name == name } ?: throw IllegalArgumentException("No BotTemplateEngine constant $name")
    }
}

/** Условие срабатывания исходящего вебхука бота */
@Serializable
@JvmInline
value class BotTriggerOn(val value: String) {
    /** Whether this SDK version lists the value */
    val isKnown: Boolean get() = value in knownNames
    /** Constant name of a listed value, the raw value otherwise */
    val name: String get() = knownNames[value] ?: value
    override fun toString(): String = value

    companion object {
        /** Только на команды (триггер-слова) из commands */
        val COMMANDS = BotTriggerOn("commands")
        /** На все сообщения в чатах, где есть бот */
        val ALL_MESSAGES = BotTriggerOn("all_messages")
        /** На развёртывание ссылок (link previews) */
        val UNFURL = BotTriggerOn("unfurl")

        /** Every value this SDK version lists */
        val entries: List<BotTriggerOn> = listOf(COMMANDS, ALL_MESSAGES, UNFURL)

        /** The same values as an array, like `values()` of an enum class */
        fun values(): Array<BotTriggerOn> = entries.toTypedArray()

        private val knownNames: Map<String, String> = mapOf("commands" to "COMMANDS", "all_messages" to "ALL_MESSAGES", "unfurl" to "UNFURL")

        fun valueOf(name: String): BotTriggerOn =
            entries.firstOrNull { it.name == name } ?: throw IllegalArgumentException("No BotTriggerOn constant $name")
    }
}

/** Источник входящего вебхука бота */
@Serializable
@JvmInline
value class BotWebhookKind(val value: String) {
    /** Whether this SDK version lists the value */
    val isKnown: Boolean get() = value in knownNames
    /** Constant name of a listed value, the raw value otherwise */
    val name: String get() = knownNames[value] ?: value
    override fun toString(): String = value

    companion object {
        /** Свой формат: сообщение собирается из тела запроса по шаблону бота */
        val SIMPLE = BotWebhookKind("simple")
        /** GitLab: Пачка сама разбирает запрос и собирает сообщение */
        val GITLAB = BotWebhookKind("gitlab")
        /** Grafana: Пачка сама разбирает запрос и собирает сообщение */
        val GRAFANA = BotWebhookKind("grafana")

        /** Every value this SDK version lists */
        val entries: List<BotWebhookKind> = listOf(SIMPLE, GITLAB, GRAFANA)

        /** The same values as an array, like `values()` of an enum class */
        fun values(): Array<BotWebhookKind> = entries.toTypedArray()

        private val knownNames: Map<String, String> = mapOf("simple" to "SIMPLE", "gitlab" to "GITLAB", "grafana" to "GRAFANA")

        fun valueOf(name: String): BotWebhookKind =
            entries.firstOrNull { it.name == name } ?: throw IllegalArgumentException("No BotWebhookKind constant $name")
    }
}

/** Кто может добавлять бота в чаты */
@Serializable
@JvmInline
value class BotWhoCanAdd(val value: String) {
    /** Whether this SDK version lists the value */
    val isKnown: Boolean get() = value in knownNames
    /** Constant name of a listed value, the raw value otherwise */
    val name: String get() = knownNames[value] ?: value
    override fun toString(): String = value

    companion object {
        /** Только создатель бота */
        val CREATOR = BotWhoCanAdd("creator")
        /** Создатель и администраторы компании */
        val CREATOR_ADMIN = BotWhoCanAdd("creator_admin")
        /** Создатель, администраторы и участники компании */
        val CREATOR_ADMIN_USER = BotWhoCanAdd("creator_admin_user")
        /** Публичный бот: добавить его может любой сотрудник, кроме гостей и мульти-гостей */
        val ANYONE = BotWhoCanAdd("anyone")

        /** Every value this SDK version lists */
        val entries: List<BotWhoCanAdd> = listOf(CREATOR, CREATOR_ADMIN, CREATOR_ADMIN_USER, ANYONE)

        /** The same values as an array, like `values()` of an enum class */
        fun values(): Array<BotWhoCanAdd> = entries.toTypedArray()

        private val knownNames: Map<String, String> = mapOf("creator" to "CREATOR", "creator_admin" to "CREATOR_ADMIN", "creator_admin_user" to "CREATOR_ADMIN_USER", "anyone" to "ANYONE")

        fun valueOf(name: String): BotWhoCanAdd =
            entries.firstOrNull { it.name == name } ?: throw IllegalArgumentException("No BotWhoCanAdd constant $name")
    }
}

/** Состояние чатов в выборке */
@Serializable
enum class ChatActivity(val value: String) {
    /** Только активные чаты */
    @SerialName("active") ACTIVE("active"),
    /** Только архивные чаты */
    @SerialName("archived") ARCHIVED("archived"),
}

/** Доступность чатов для пользователя */
@Serializable
enum class ChatAvailability(val value: String) {
    /** Чаты, где пользователь является участником */
    @SerialName("is_member") IS_MEMBER("is_member"),
    /** Все открытые чаты компании, вне зависимости от участия в них пользователя */
    @SerialName("public") PUBLIC("public"),
}

/** Роль участника чата */
@Serializable
enum class ChatMemberRole(val value: String) {
    /** Админ */
    @SerialName("admin") ADMIN("admin"),
    /** Редактор (доступно только для каналов) */
    @SerialName("editor") EDITOR("editor"),
    /** Участник или подписчик */
    @SerialName("member") MEMBER("member"),
}

/** Роль участника чата (с фильтром все) */
@Serializable
enum class ChatMemberRoleFilter(val value: String) {
    /** Любая роль */
    @SerialName("all") ALL("all"),
    /** Создатель */
    @SerialName("owner") OWNER("owner"),
    /** Админ */
    @SerialName("admin") ADMIN("admin"),
    /** Редактор */
    @SerialName("editor") EDITOR("editor"),
    /** Участник/подписчик */
    @SerialName("member") MEMBER("member"),
}

/** Поле сортировки чатов */
@Serializable
enum class ChatSortField(val value: String) {
    /** По идентификатору чата */
    @SerialName("id") ID("id"),
    /** По дате и времени создания последнего сообщения */
    @SerialName("last_message_at") LAST_MESSAGE_AT("last_message_at"),
}

/** Тип чата */
@Serializable
enum class ChatSubtype(val value: String) {
    /** Канал или беседа */
    @SerialName("discussion") DISCUSSION("discussion"),
    /** Тред */
    @SerialName("thread") THREAD("thread"),
}

/** Кто может пользоваться возможностью в пространстве */
@Serializable
@JvmInline
value class CompanyManagementAccess(val value: String) {
    /** Whether this SDK version lists the value */
    val isKnown: Boolean get() = value in knownNames
    /** Constant name of a listed value, the raw value otherwise */
    val name: String get() = knownNames[value] ?: value
    override fun toString(): String = value

    companion object {
        /** Все сотрудники */
        val ALL = CompanyManagementAccess("all")
        /** Только администраторы */
        val ADMINS = CompanyManagementAccess("admins")

        /** Every value this SDK version lists */
        val entries: List<CompanyManagementAccess> = listOf(ALL, ADMINS)

        /** The same values as an array, like `values()` of an enum class */
        fun values(): Array<CompanyManagementAccess> = entries.toTypedArray()

        private val knownNames: Map<String, String> = mapOf("all" to "ALL", "admins" to "ADMINS")

        fun valueOf(name: String): CompanyManagementAccess =
            entries.firstOrNull { it.name == name } ?: throw IllegalArgumentException("No CompanyManagementAccess constant $name")
    }
}

/** Тип данных дополнительного поля */
@Serializable
@JvmInline
value class CustomPropertyDataType(val value: String) {
    /** Whether this SDK version lists the value */
    val isKnown: Boolean get() = value in knownNames
    /** Constant name of a listed value, the raw value otherwise */
    val name: String get() = knownNames[value] ?: value
    override fun toString(): String = value

    companion object {
        /** Строковое значение */
        val STRING = CustomPropertyDataType("string")
        /** Числовое значение */
        val NUMBER = CustomPropertyDataType("number")
        /** Дата */
        val DATE = CustomPropertyDataType("date")
        /** Ссылка */
        val LINK = CustomPropertyDataType("link")

        /** Every value this SDK version lists */
        val entries: List<CustomPropertyDataType> = listOf(STRING, NUMBER, DATE, LINK)

        /** The same values as an array, like `values()` of an enum class */
        fun values(): Array<CustomPropertyDataType> = entries.toTypedArray()

        private val knownNames: Map<String, String> = mapOf("string" to "STRING", "number" to "NUMBER", "date" to "DATE", "link" to "LINK")

        fun valueOf(name: String): CustomPropertyDataType =
            entries.firstOrNull { it.name == name } ?: throw IllegalArgumentException("No CustomPropertyDataType constant $name")
    }
}

/** Периодичность повтора отложенного сообщения */
@Serializable
@JvmInline
value class DraftRepetitionInterval(val value: String) {
    /** Whether this SDK version lists the value */
    val isKnown: Boolean get() = value in knownNames
    /** Constant name of a listed value, the raw value otherwise */
    val name: String get() = knownNames[value] ?: value
    override fun toString(): String = value

    companion object {
        /** Один раз */
        val ONCE = DraftRepetitionInterval("once")
        /** Каждый день */
        val DAILY = DraftRepetitionInterval("daily")
        /** Каждую неделю */
        val WEEKLY = DraftRepetitionInterval("weekly")
        /** Каждый месяц */
        val MONTHLY = DraftRepetitionInterval("monthly")
        /** Раз в два месяца */
        val EVERY_2_MONTHS = DraftRepetitionInterval("every_2_months")
        /** Раз в три месяца */
        val EVERY_3_MONTHS = DraftRepetitionInterval("every_3_months")
        /** Раз в четыре месяца */
        val EVERY_4_MONTHS = DraftRepetitionInterval("every_4_months")
        /** Раз в полгода */
        val EVERY_6_MONTHS = DraftRepetitionInterval("every_6_months")
        /** Раз в год */
        val YEARLY = DraftRepetitionInterval("yearly")

        /** Every value this SDK version lists */
        val entries: List<DraftRepetitionInterval> = listOf(ONCE, DAILY, WEEKLY, MONTHLY, EVERY_2_MONTHS, EVERY_3_MONTHS, EVERY_4_MONTHS, EVERY_6_MONTHS, YEARLY)

        /** The same values as an array, like `values()` of an enum class */
        fun values(): Array<DraftRepetitionInterval> = entries.toTypedArray()

        private val knownNames: Map<String, String> = mapOf("once" to "ONCE", "daily" to "DAILY", "weekly" to "WEEKLY", "monthly" to "MONTHLY", "every_2_months" to "EVERY_2_MONTHS", "every_3_months" to "EVERY_3_MONTHS", "every_4_months" to "EVERY_4_MONTHS", "every_6_months" to "EVERY_6_MONTHS", "yearly" to "YEARLY")

        fun valueOf(name: String): DraftRepetitionInterval =
            entries.firstOrNull { it.name == name } ?: throw IllegalArgumentException("No DraftRepetitionInterval constant $name")
    }
}

/** Что возвращать в списке черновиков */
@Serializable
enum class DraftType(val value: String) {
    /** Обычные черновики */
    @SerialName("regular") REGULAR("regular"),
    /** Отложенные сообщения */
    @SerialName("scheduled") SCHEDULED("scheduled"),
    /** И черновики, и отложенные сообщения */
    @SerialName("all") ALL("all"),
}

/** Что отдать вместо исходного файла */
@Serializable
enum class FileTarget(val value: String) {
    /** Документ, переведённый в PDF */
    @SerialName("pdf_preview") PDF_PREVIEW("pdf_preview"),
    /** Первая страница документа картинкой */
    @SerialName("pdf_first_page") PDF_FIRST_PAGE("pdf_first_page"),
    /** Уменьшенная копия изображения */
    @SerialName("thumb") THUMB("thumb"),
    /** Изображение как есть */
    @SerialName("image") IMAGE("image"),
}

/** Тип файла */
@Serializable
@JvmInline
value class FileType(val value: String) {
    /** Whether this SDK version lists the value */
    val isKnown: Boolean get() = value in knownNames
    /** Constant name of a listed value, the raw value otherwise */
    val name: String get() = knownNames[value] ?: value
    override fun toString(): String = value

    companion object {
        /** Обычный файл */
        val FILE = FileType("file")
        /** Изображение */
        val IMAGE = FileType("image")
        /** Аудиофайл */
        val AUDIO = FileType("audio")
        /** Голосовое сообщение */
        val VOICE = FileType("voice")
        /** Видеофайл */
        val VIDEO = FileType("video")

        /** Every value this SDK version lists */
        val entries: List<FileType> = listOf(FILE, IMAGE, AUDIO, VOICE, VIDEO)

        /** The same values as an array, like `values()` of an enum class */
        fun values(): Array<FileType> = entries.toTypedArray()

        private val knownNames: Map<String, String> = mapOf("file" to "FILE", "image" to "IMAGE", "audio" to "AUDIO", "voice" to "VOICE", "video" to "VIDEO")

        fun valueOf(name: String): FileType =
            entries.firstOrNull { it.name == name } ?: throw IllegalArgumentException("No FileType constant $name")
    }
}

/** Статус приглашения пользователя */
@Serializable
@JvmInline
value class InviteStatus(val value: String) {
    /** Whether this SDK version lists the value */
    val isKnown: Boolean get() = value in knownNames
    /** Constant name of a listed value, the raw value otherwise */
    val name: String get() = knownNames[value] ?: value
    override fun toString(): String = value

    companion object {
        /** Принято */
        val CONFIRMED = InviteStatus("confirmed")
        /** Отправлено */
        val SENT = InviteStatus("sent")

        /** Every value this SDK version lists */
        val entries: List<InviteStatus> = listOf(CONFIRMED, SENT)

        /** The same values as an array, like `values()` of an enum class */
        fun values(): Array<InviteStatus> = entries.toTypedArray()

        private val knownNames: Map<String, String> = mapOf("confirmed" to "CONFIRMED", "sent" to "SENT")

        fun valueOf(name: String): InviteStatus =
            entries.firstOrNull { it.name == name } ?: throw IllegalArgumentException("No InviteStatus constant $name")
    }
}

/** Тип события webhook для участников */
@Serializable
@JvmInline
value class MemberEventType(val value: String) {
    /** Whether this SDK version lists the value */
    val isKnown: Boolean get() = value in knownNames
    /** Constant name of a listed value, the raw value otherwise */
    val name: String get() = knownNames[value] ?: value
    override fun toString(): String = value

    companion object {
        /** Добавление */
        val ADD = MemberEventType("add")
        /** Удаление */
        val REMOVE = MemberEventType("remove")

        /** Every value this SDK version lists */
        val entries: List<MemberEventType> = listOf(ADD, REMOVE)

        /** The same values as an array, like `values()` of an enum class */
        fun values(): Array<MemberEventType> = entries.toTypedArray()

        private val knownNames: Map<String, String> = mapOf("add" to "ADD", "remove" to "REMOVE")

        fun valueOf(name: String): MemberEventType =
            entries.firstOrNull { it.name == name } ?: throw IllegalArgumentException("No MemberEventType constant $name")
    }
}

/** Тип сущности для сообщений */
@Serializable
@JvmInline
value class MessageEntityType(val value: String) {
    /** Whether this SDK version lists the value */
    val isKnown: Boolean get() = value in knownNames
    /** Constant name of a listed value, the raw value otherwise */
    val name: String get() = knownNames[value] ?: value
    override fun toString(): String = value

    companion object {
        /** Беседа или канал */
        val DISCUSSION = MessageEntityType("discussion")
        /** Тред */
        val THREAD = MessageEntityType("thread")
        /** Пользователь */
        val USER = MessageEntityType("user")

        /** Every value this SDK version lists */
        val entries: List<MessageEntityType> = listOf(DISCUSSION, THREAD, USER)

        /** The same values as an array, like `values()` of an enum class */
        fun values(): Array<MessageEntityType> = entries.toTypedArray()

        private val knownNames: Map<String, String> = mapOf("discussion" to "DISCUSSION", "thread" to "THREAD", "user" to "USER")

        fun valueOf(name: String): MessageEntityType =
            entries.firstOrNull { it.name == name } ?: throw IllegalArgumentException("No MessageEntityType constant $name")
    }
}

/** Что произошло с состоянием сообщения */
@Serializable
@JvmInline
value class MessageHistoryAction(val value: String) {
    /** Whether this SDK version lists the value */
    val isKnown: Boolean get() = value in knownNames
    /** Constant name of a listed value, the raw value otherwise */
    val name: String get() = knownNames[value] ?: value
    override fun toString(): String = value

    companion object {
        /** Сообщение отредактировали */
        val EDITED = MessageHistoryAction("edited")
        /** Сообщение удалили */
        val DELETED = MessageHistoryAction("deleted")
        /** Текущее состояние сообщения */
        val CURRENT = MessageHistoryAction("current")
        /** Старая запись, по которой не определить, правка это или удаление */
        val UNKNOWN = MessageHistoryAction("unknown")

        /** Every value this SDK version lists */
        val entries: List<MessageHistoryAction> = listOf(EDITED, DELETED, CURRENT, UNKNOWN)

        /** The same values as an array, like `values()` of an enum class */
        fun values(): Array<MessageHistoryAction> = entries.toTypedArray()

        private val knownNames: Map<String, String> = mapOf("edited" to "EDITED", "deleted" to "DELETED", "current" to "CURRENT", "unknown" to "UNKNOWN")

        fun valueOf(name: String): MessageHistoryAction =
            entries.firstOrNull { it.name == name } ?: throw IllegalArgumentException("No MessageHistoryAction constant $name")
    }
}

/** Кто изменил сообщение */
@Serializable
@JvmInline
value class MessageHistorySource(val value: String) {
    /** Whether this SDK version lists the value */
    val isKnown: Boolean get() = value in knownNames
    /** Constant name of a listed value, the raw value otherwise */
    val name: String get() = knownNames[value] ?: value
    override fun toString(): String = value

    companion object {
        /** Сотрудник */
        val EMPLOYEE = MessageHistorySource("employee")
        /** Бот */
        val BOT = MessageHistorySource("bot")
        /** Правило DLP заменило текст */
        val DLP = MessageHistorySource("dlp")
        /** Сама Пачка, например когда прикрепляет к сообщению картинку по ссылке */
        val SYSTEM = MessageHistorySource("system")

        /** Every value this SDK version lists */
        val entries: List<MessageHistorySource> = listOf(EMPLOYEE, BOT, DLP, SYSTEM)

        /** The same values as an array, like `values()` of an enum class */
        fun values(): Array<MessageHistorySource> = entries.toTypedArray()

        private val knownNames: Map<String, String> = mapOf("employee" to "EMPLOYEE", "bot" to "BOT", "dlp" to "DLP", "system" to "SYSTEM")

        fun valueOf(name: String): MessageHistorySource =
            entries.firstOrNull { it.name == name } ?: throw IllegalArgumentException("No MessageHistorySource constant $name")
    }
}

/** Сортировка результатов поиска сообщений */
@Serializable
enum class MessageSearchSort(val value: String) {
    /** По дате создания (хронология) */
    @SerialName("created_at") CREATED_AT("created_at"),
    /** По релевантности */
    @SerialName("relevance") RELEVANCE("relevance"),
}

@Serializable
enum class MessageSortField(val value: String) {
    /** По идентификатору сообщения */
    @SerialName("id") ID("id"),
}

/** Через что отправлено сообщение токеном сотрудника */
@Serializable
@JvmInline
value class MessageSource(val value: String) {
    /** Whether this SDK version lists the value */
    val isKnown: Boolean get() = value in knownNames
    /** Constant name of a listed value, the raw value otherwise */
    val name: String get() = knownNames[value] ?: value
    override fun toString(): String = value

    companion object {
        /** Через программу, которой сотрудник выдал доступ: Pachca CLI, клиент MCP или бота с авторизацией от имени сотрудника */
        val APPLICATION = MessageSource("application")
        /** Персональным токеном сотрудника */
        val PERSONAL_TOKEN = MessageSource("personal_token")

        /** Every value this SDK version lists */
        val entries: List<MessageSource> = listOf(APPLICATION, PERSONAL_TOKEN)

        /** The same values as an array, like `values()` of an enum class */
        fun values(): Array<MessageSource> = entries.toTypedArray()

        private val knownNames: Map<String, String> = mapOf("application" to "APPLICATION", "personal_token" to "PERSONAL_TOKEN")

        fun valueOf(name: String): MessageSource =
            entries.firstOrNull { it.name == name } ?: throw IllegalArgumentException("No MessageSource constant $name")
    }
}

/** Почему текст состояния не пришёл */
@Serializable
@JvmInline
value class MessageTextUnavailableReason(val value: String) {
    /** Whether this SDK version lists the value */
    val isKnown: Boolean get() = value in knownNames
    /** Constant name of a listed value, the raw value otherwise */
    val name: String get() = knownNames[value] ?: value
    override fun toString(): String = value

    companion object {
        /** Сообщение из личной переписки, а выгрузка личных переписок в пространстве выключена */
        val PERSONAL_CHAT_RULE = MessageTextUnavailableReason("personal_chat_rule")
        /** Старое зашифрованное состояние, для которого не сохранился ключ */
        val NO_KEY_SNAPSHOT = MessageTextUnavailableReason("no_key_snapshot")
        /** Текст не удалось расшифровать */
        val DECRYPT_FAILED = MessageTextUnavailableReason("decrypt_failed")

        /** Every value this SDK version lists */
        val entries: List<MessageTextUnavailableReason> = listOf(PERSONAL_CHAT_RULE, NO_KEY_SNAPSHOT, DECRYPT_FAILED)

        /** The same values as an array, like `values()` of an enum class */
        fun values(): Array<MessageTextUnavailableReason> = entries.toTypedArray()

        private val knownNames: Map<String, String> = mapOf("personal_chat_rule" to "PERSONAL_CHAT_RULE", "no_key_snapshot" to "NO_KEY_SNAPSHOT", "decrypt_failed" to "DECRYPT_FAILED")

        fun valueOf(name: String): MessageTextUnavailableReason =
            entries.firstOrNull { it.name == name } ?: throw IllegalArgumentException("No MessageTextUnavailableReason constant $name")
    }
}

/** Код ошибки OAuth */
@Serializable
@JvmInline
value class OAuthErrorCode(val value: String) {
    /** Whether this SDK version lists the value */
    val isKnown: Boolean get() = value in knownNames
    /** Constant name of a listed value, the raw value otherwise */
    val name: String get() = knownNames[value] ?: value
    override fun toString(): String = value

    companion object {
        /** Токен не передан, не найден, истёк или отозван */
        val INVALID_TOKEN = OAuthErrorCode("invalid_token")
        /** У токена нет скоупа, который нужен методу */
        val INSUFFICIENT_SCOPE = OAuthErrorCode("insufficient_scope")
        /** Скоуп у токена есть, но роль его владельца не позволяет действие */
        val ROLE_FORBIDDEN = OAuthErrorCode("role_forbidden")
        /** В запросе нет обязательного параметра или он передан неверно */
        val INVALID_REQUEST = OAuthErrorCode("invalid_request")
        /** Неверный `client_id` или `client_secret` */
        val INVALID_CLIENT = OAuthErrorCode("invalid_client")
        /** Код истёк, уже использован, выдан для другого `redirect_uri` или не подходит `code_verifier` */
        val INVALID_GRANT = OAuthErrorCode("invalid_grant")
        /** Значение `grant_type` не поддерживается */
        val UNSUPPORTED_GRANT_TYPE = OAuthErrorCode("unsupported_grant_type")
        /** Токен выдан другому боту или клиент не подтвердил себя */
        val UNAUTHORIZED_CLIENT = OAuthErrorCode("unauthorized_client")

        /** Every value this SDK version lists */
        val entries: List<OAuthErrorCode> = listOf(INVALID_TOKEN, INSUFFICIENT_SCOPE, ROLE_FORBIDDEN, INVALID_REQUEST, INVALID_CLIENT, INVALID_GRANT, UNSUPPORTED_GRANT_TYPE, UNAUTHORIZED_CLIENT)

        /** The same values as an array, like `values()` of an enum class */
        fun values(): Array<OAuthErrorCode> = entries.toTypedArray()

        private val knownNames: Map<String, String> = mapOf("invalid_token" to "INVALID_TOKEN", "insufficient_scope" to "INSUFFICIENT_SCOPE", "role_forbidden" to "ROLE_FORBIDDEN", "invalid_request" to "INVALID_REQUEST", "invalid_client" to "INVALID_CLIENT", "invalid_grant" to "INVALID_GRANT", "unsupported_grant_type" to "UNSUPPORTED_GRANT_TYPE", "unauthorized_client" to "UNAUTHORIZED_CLIENT")

        fun valueOf(name: String): OAuthErrorCode =
            entries.firstOrNull { it.name == name } ?: throw IllegalArgumentException("No OAuthErrorCode constant $name")
    }
}

/** Скоуп доступа OAuth токена */
@Serializable
@JvmInline
value class OAuthScope(val value: String) {
    /** Whether this SDK version lists the value */
    val isKnown: Boolean get() = value in knownNames
    /** Constant name of a listed value, the raw value otherwise */
    val name: String get() = knownNames[value] ?: value
    override fun toString(): String = value

    companion object {
        /** Просмотр чатов и списка чатов */
        val CHATS_READ = OAuthScope("chats:read")
        /** Создание новых чатов */
        val CHATS_CREATE = OAuthScope("chats:create")
        /** Изменение настроек чата */
        val CHATS_UPDATE = OAuthScope("chats:update")
        /** Отметка собственных чатов непрочитанными */
        val CHATS_MARK_UNREAD = OAuthScope("chats:mark_unread")
        /** Отметка собственных чатов прочитанными */
        val CHATS_MARK_READ = OAuthScope("chats:mark_read")
        /** Архивация и разархивация чатов */
        val CHATS_ARCHIVE = OAuthScope("chats:archive")
        /** Выход из чатов */
        val CHATS_LEAVE = OAuthScope("chats:leave")
        /** Создание ссылок на видеозвонки с возможностью приглашать внешних гостей */
        val VIDEO_ROOM_LINKS_CREATE = OAuthScope("video_room_links:create")
        /** Просмотр участников чата */
        val CHAT_MEMBERS_READ = OAuthScope("chat_members:read")
        /** Добавление, изменение и удаление участников чата */
        val CHAT_MEMBERS_WRITE = OAuthScope("chat_members:write")
        /** Скачивание экспортов чата */
        val CHAT_EXPORTS_READ = OAuthScope("chat_exports:read")
        /** Создание экспортов чата */
        val CHAT_EXPORTS_WRITE = OAuthScope("chat_exports:write")
        /** Просмотр сообщений в чатах */
        val MESSAGES_READ = OAuthScope("messages:read")
        /** Отправка сообщений */
        val MESSAGES_CREATE = OAuthScope("messages:create")
        /** Редактирование сообщений */
        val MESSAGES_UPDATE = OAuthScope("messages:update")
        /** Удаление сообщений */
        val MESSAGES_DELETE = OAuthScope("messages:delete")
        /** Просмотр реакций на сообщения */
        val REACTIONS_READ = OAuthScope("reactions:read")
        /** Добавление и удаление реакций */
        val REACTIONS_WRITE = OAuthScope("reactions:write")
        /** Закрепление и открепление сообщений */
        val PINS_WRITE = OAuthScope("pins:write")
        /** Просмотр тредов (комментариев) */
        val THREADS_READ = OAuthScope("threads:read")
        /** Создание тредов (комментариев) */
        val THREADS_CREATE = OAuthScope("threads:create")
        /** Unfurl (разворачивание ссылок) */
        val LINK_PREVIEWS_WRITE = OAuthScope("link_previews:write")
        /** Просмотр информации о сотрудниках и списка сотрудников */
        val USERS_READ = OAuthScope("users:read")
        /** Создание новых сотрудников */
        val USERS_CREATE = OAuthScope("users:create")
        /** Редактирование данных сотрудника */
        val USERS_UPDATE = OAuthScope("users:update")
        /** Удаление сотрудников */
        val USERS_DELETE = OAuthScope("users:delete")
        /** Просмотр тегов */
        val GROUP_TAGS_READ = OAuthScope("group_tags:read")
        /** Создание, редактирование и удаление тегов */
        val GROUP_TAGS_WRITE = OAuthScope("group_tags:write")
        /** Просмотр ботов */
        val BOTS_READ = OAuthScope("bots:read")
        /** Управление ботами */
        val BOTS_WRITE = OAuthScope("bots:write")
        /** Самостоятельное управление адресом вебхука бота */
        val BOT_SELF_WEBHOOK_WRITE = OAuthScope("bot_self:webhook:write")
        /** Самостоятельное управление настройками бота */
        val BOT_SELF_WRITE = OAuthScope("bot_self:write")
        /** Просмотр информации о своем профиле */
        val PROFILE_READ = OAuthScope("profile:read")
        /** Изменение информации о своем профиле */
        val PROFILE_WRITE = OAuthScope("profile:write")
        /** Просмотр статуса профиля */
        val PROFILE_STATUS_READ = OAuthScope("profile_status:read")
        /** Изменение и удаление статуса профиля */
        val PROFILE_STATUS_WRITE = OAuthScope("profile_status:write")
        /** Изменение и удаление аватара профиля */
        val PROFILE_AVATAR_WRITE = OAuthScope("profile_avatar:write")
        /** Просмотр статуса сотрудника */
        val USER_STATUS_READ = OAuthScope("user_status:read")
        /** Изменение и удаление статуса сотрудника */
        val USER_STATUS_WRITE = OAuthScope("user_status:write")
        /** Изменение и удаление аватара сотрудника */
        val USER_AVATAR_WRITE = OAuthScope("user_avatar:write")
        /** Просмотр дополнительных полей */
        val CUSTOM_PROPERTIES_READ = OAuthScope("custom_properties:read")
        /** Просмотр информации о пространстве и его настроек */
        val COMPANY_READ = OAuthScope("company:read")
        /** Изменение названия пространства и основных настроек */
        val COMPANY_WRITE = OAuthScope("company:write")
        /** Получение и перевыпуск ссылки-приглашения в пространство */
        val INVITE_LINKS_WRITE = OAuthScope("invite_links:write")
        /** Просмотр журнала аудита */
        val AUDIT_EVENTS_READ = OAuthScope("audit_events:read")
        /** Просмотр списка всех чатов пространства */
        val COMPANY_CHATS_READ = OAuthScope("company_chats:read")
        /** Просмотр списка всех ботов пространства */
        val COMPANY_BOTS_READ = OAuthScope("company_bots:read")
        /** Просмотр истории сообщений пространства */
        val COMPANY_MESSAGES_READ = OAuthScope("company_messages:read")
        /** Просмотр напоминаний */
        val TASKS_READ = OAuthScope("tasks:read")
        /** Создание напоминаний */
        val TASKS_CREATE = OAuthScope("tasks:create")
        /** Изменение напоминания */
        val TASKS_UPDATE = OAuthScope("tasks:update")
        /** Удаление напоминания */
        val TASKS_DELETE = OAuthScope("tasks:delete")
        /** Скачивание файлов */
        val FILES_READ = OAuthScope("files:read")
        /** Получение данных для загрузки файлов */
        val UPLOADS_WRITE = OAuthScope("uploads:write")
        /** Открытие форм (представлений) */
        val VIEWS_WRITE = OAuthScope("views:write")
        /** Просмотр лога вебхуков */
        val WEBHOOKS_EVENTS_READ = OAuthScope("webhooks:events:read")
        /** Удаление записи в логе вебхука */
        val WEBHOOKS_EVENTS_DELETE = OAuthScope("webhooks:events:delete")
        /** Поиск по сотрудникам */
        val SEARCH_USERS = OAuthScope("search:users")
        /** Поиск по чатам */
        val SEARCH_CHATS = OAuthScope("search:chats")
        /** Поиск по сообщениям */
        val SEARCH_MESSAGES = OAuthScope("search:messages")
        /** Просмотр черновиков и отложенных сообщений */
        val DRAFTS_READ = OAuthScope("drafts:read")
        /** Создание, изменение и удаление черновиков и отложенных сообщений */
        val DRAFTS_WRITE = OAuthScope("drafts:write")
        /** Просмотр важных сообщений */
        val IMPORTANT_MESSAGES_READ = OAuthScope("important_messages:read")
        /** Добавление сообщений в важные и удаление из важных */
        val IMPORTANT_MESSAGES_WRITE = OAuthScope("important_messages:write")
        /** Просмотр доступных приложений, а у тех, что можно менять, их журнала, исходников и имён секретов */
        val APPS_READ = OAuthScope("apps:read")
        /** Создание, загрузка версий, изменение и удаление приложений и их секретов */
        val APPS_WRITE = OAuthScope("apps:write")
        /** Список функций приложений и вызов функций чтения (query) */
        val APP_FUNCTIONS_READ = OAuthScope("app_functions:read")
        /** Вызов функций приложений, которые меняют данные или действуют (mutation, action и job) */
        val APP_FUNCTIONS_USE = OAuthScope("app_functions:use")

        /** Every value this SDK version lists */
        val entries: List<OAuthScope> = listOf(CHATS_READ, CHATS_CREATE, CHATS_UPDATE, CHATS_MARK_UNREAD, CHATS_MARK_READ, CHATS_ARCHIVE, CHATS_LEAVE, VIDEO_ROOM_LINKS_CREATE, CHAT_MEMBERS_READ, CHAT_MEMBERS_WRITE, CHAT_EXPORTS_READ, CHAT_EXPORTS_WRITE, MESSAGES_READ, MESSAGES_CREATE, MESSAGES_UPDATE, MESSAGES_DELETE, REACTIONS_READ, REACTIONS_WRITE, PINS_WRITE, THREADS_READ, THREADS_CREATE, LINK_PREVIEWS_WRITE, USERS_READ, USERS_CREATE, USERS_UPDATE, USERS_DELETE, GROUP_TAGS_READ, GROUP_TAGS_WRITE, BOTS_READ, BOTS_WRITE, BOT_SELF_WEBHOOK_WRITE, BOT_SELF_WRITE, PROFILE_READ, PROFILE_WRITE, PROFILE_STATUS_READ, PROFILE_STATUS_WRITE, PROFILE_AVATAR_WRITE, USER_STATUS_READ, USER_STATUS_WRITE, USER_AVATAR_WRITE, CUSTOM_PROPERTIES_READ, COMPANY_READ, COMPANY_WRITE, INVITE_LINKS_WRITE, AUDIT_EVENTS_READ, COMPANY_CHATS_READ, COMPANY_BOTS_READ, COMPANY_MESSAGES_READ, TASKS_READ, TASKS_CREATE, TASKS_UPDATE, TASKS_DELETE, FILES_READ, UPLOADS_WRITE, VIEWS_WRITE, WEBHOOKS_EVENTS_READ, WEBHOOKS_EVENTS_DELETE, SEARCH_USERS, SEARCH_CHATS, SEARCH_MESSAGES, DRAFTS_READ, DRAFTS_WRITE, IMPORTANT_MESSAGES_READ, IMPORTANT_MESSAGES_WRITE, APPS_READ, APPS_WRITE, APP_FUNCTIONS_READ, APP_FUNCTIONS_USE)

        /** The same values as an array, like `values()` of an enum class */
        fun values(): Array<OAuthScope> = entries.toTypedArray()

        private val knownNames: Map<String, String> = mapOf("chats:read" to "CHATS_READ", "chats:create" to "CHATS_CREATE", "chats:update" to "CHATS_UPDATE", "chats:mark_unread" to "CHATS_MARK_UNREAD", "chats:mark_read" to "CHATS_MARK_READ", "chats:archive" to "CHATS_ARCHIVE", "chats:leave" to "CHATS_LEAVE", "video_room_links:create" to "VIDEO_ROOM_LINKS_CREATE", "chat_members:read" to "CHAT_MEMBERS_READ", "chat_members:write" to "CHAT_MEMBERS_WRITE", "chat_exports:read" to "CHAT_EXPORTS_READ", "chat_exports:write" to "CHAT_EXPORTS_WRITE", "messages:read" to "MESSAGES_READ", "messages:create" to "MESSAGES_CREATE", "messages:update" to "MESSAGES_UPDATE", "messages:delete" to "MESSAGES_DELETE", "reactions:read" to "REACTIONS_READ", "reactions:write" to "REACTIONS_WRITE", "pins:write" to "PINS_WRITE", "threads:read" to "THREADS_READ", "threads:create" to "THREADS_CREATE", "link_previews:write" to "LINK_PREVIEWS_WRITE", "users:read" to "USERS_READ", "users:create" to "USERS_CREATE", "users:update" to "USERS_UPDATE", "users:delete" to "USERS_DELETE", "group_tags:read" to "GROUP_TAGS_READ", "group_tags:write" to "GROUP_TAGS_WRITE", "bots:read" to "BOTS_READ", "bots:write" to "BOTS_WRITE", "bot_self:webhook:write" to "BOT_SELF_WEBHOOK_WRITE", "bot_self:write" to "BOT_SELF_WRITE", "profile:read" to "PROFILE_READ", "profile:write" to "PROFILE_WRITE", "profile_status:read" to "PROFILE_STATUS_READ", "profile_status:write" to "PROFILE_STATUS_WRITE", "profile_avatar:write" to "PROFILE_AVATAR_WRITE", "user_status:read" to "USER_STATUS_READ", "user_status:write" to "USER_STATUS_WRITE", "user_avatar:write" to "USER_AVATAR_WRITE", "custom_properties:read" to "CUSTOM_PROPERTIES_READ", "company:read" to "COMPANY_READ", "company:write" to "COMPANY_WRITE", "invite_links:write" to "INVITE_LINKS_WRITE", "audit_events:read" to "AUDIT_EVENTS_READ", "company_chats:read" to "COMPANY_CHATS_READ", "company_bots:read" to "COMPANY_BOTS_READ", "company_messages:read" to "COMPANY_MESSAGES_READ", "tasks:read" to "TASKS_READ", "tasks:create" to "TASKS_CREATE", "tasks:update" to "TASKS_UPDATE", "tasks:delete" to "TASKS_DELETE", "files:read" to "FILES_READ", "uploads:write" to "UPLOADS_WRITE", "views:write" to "VIEWS_WRITE", "webhooks:events:read" to "WEBHOOKS_EVENTS_READ", "webhooks:events:delete" to "WEBHOOKS_EVENTS_DELETE", "search:users" to "SEARCH_USERS", "search:chats" to "SEARCH_CHATS", "search:messages" to "SEARCH_MESSAGES", "drafts:read" to "DRAFTS_READ", "drafts:write" to "DRAFTS_WRITE", "important_messages:read" to "IMPORTANT_MESSAGES_READ", "important_messages:write" to "IMPORTANT_MESSAGES_WRITE", "apps:read" to "APPS_READ", "apps:write" to "APPS_WRITE", "app_functions:read" to "APP_FUNCTIONS_READ", "app_functions:use" to "APP_FUNCTIONS_USE")

        fun valueOf(name: String): OAuthScope =
            entries.firstOrNull { it.name == name } ?: throw IllegalArgumentException("No OAuthScope constant $name")
    }
}

/** Что передано в запросе на отзыв токена */
@Serializable
enum class OAuthTokenTypeHint(val value: String) {
    /** Токен сотрудника */
    @SerialName("access_token") ACCESS_TOKEN("access_token"),
    /** Токен обновления */
    @SerialName("refresh_token") REFRESH_TOKEN("refresh_token"),
}

/** Тип события webhook для реакций */
@Serializable
@JvmInline
value class ReactionEventType(val value: String) {
    /** Whether this SDK version lists the value */
    val isKnown: Boolean get() = value in knownNames
    /** Constant name of a listed value, the raw value otherwise */
    val name: String get() = knownNames[value] ?: value
    override fun toString(): String = value

    companion object {
        /** Создание */
        val NEW = ReactionEventType("new")
        /** Удаление */
        val DELETE = ReactionEventType("delete")

        /** Every value this SDK version lists */
        val entries: List<ReactionEventType> = listOf(NEW, DELETE)

        /** The same values as an array, like `values()` of an enum class */
        fun values(): Array<ReactionEventType> = entries.toTypedArray()

        private val knownNames: Map<String, String> = mapOf("new" to "NEW", "delete" to "DELETE")

        fun valueOf(name: String): ReactionEventType =
            entries.firstOrNull { it.name == name } ?: throw IllegalArgumentException("No ReactionEventType constant $name")
    }
}

/** Доступность данных о непрочитанном */
@Serializable
@JvmInline
value class ReadStateStatus(val value: String) {
    /** Whether this SDK version lists the value */
    val isKnown: Boolean get() = value in knownNames
    /** Constant name of a listed value, the raw value otherwise */
    val name: String get() = knownNames[value] ?: value
    override fun toString(): String = value

    companion object {
        /** Данные есть, приходят и остальные поля */
        val AVAILABLE = ReadStateStatus("available")
        /** Счётчики временно недоступны, остальных полей нет */
        val UNAVAILABLE = ReadStateStatus("unavailable")

        /** Every value this SDK version lists */
        val entries: List<ReadStateStatus> = listOf(AVAILABLE, UNAVAILABLE)

        /** The same values as an array, like `values()` of an enum class */
        fun values(): Array<ReadStateStatus> = entries.toTypedArray()

        private val knownNames: Map<String, String> = mapOf("available" to "AVAILABLE", "unavailable" to "UNAVAILABLE")

        fun valueOf(name: String): ReadStateStatus =
            entries.firstOrNull { it.name == name } ?: throw IllegalArgumentException("No ReadStateStatus constant $name")
    }
}

/** Тип сущности для поиска */
@Serializable
enum class SearchEntityType(val value: String) {
    /** Пользователь */
    @SerialName("User") USER("User"),
    /** Напоминание */
    @SerialName("Task") TASK("Task"),
}

/** Сортировка результатов поиска */
@Serializable
enum class SearchSortOrder(val value: String) {
    /** По релевантности */
    @SerialName("by_score") BY_SCORE("by_score"),
    /** По алфавиту */
    @SerialName("alphabetical") ALPHABETICAL("alphabetical"),
    /** По дате создания */
    @SerialName("creation") CREATION("creation"),
}

/** Порядок сортировки */
@Serializable
enum class SortOrder(val value: String) {
    /** По возрастанию */
    @SerialName("asc") ASC("asc"),
    /** По убыванию */
    @SerialName("desc") DESC("desc"),
}

/** Тип напоминания */
@Serializable
@JvmInline
value class TaskKind(val value: String) {
    /** Whether this SDK version lists the value */
    val isKnown: Boolean get() = value in knownNames
    /** Constant name of a listed value, the raw value otherwise */
    val name: String get() = knownNames[value] ?: value
    override fun toString(): String = value

    companion object {
        /** Позвонить контакту */
        val CALL = TaskKind("call")
        /** Встреча */
        val MEETING = TaskKind("meeting")
        /** Простое напоминание */
        val REMINDER = TaskKind("reminder")
        /** Событие */
        val EVENT = TaskKind("event")
        /** Написать письмо */
        val EMAIL = TaskKind("email")

        /** Every value this SDK version lists */
        val entries: List<TaskKind> = listOf(CALL, MEETING, REMINDER, EVENT, EMAIL)

        /** The same values as an array, like `values()` of an enum class */
        fun values(): Array<TaskKind> = entries.toTypedArray()

        private val knownNames: Map<String, String> = mapOf("call" to "CALL", "meeting" to "MEETING", "reminder" to "REMINDER", "event" to "EVENT", "email" to "EMAIL")

        fun valueOf(name: String): TaskKind =
            entries.firstOrNull { it.name == name } ?: throw IllegalArgumentException("No TaskKind constant $name")
    }
}

/** Статус напоминания */
@Serializable
@JvmInline
value class TaskStatus(val value: String) {
    /** Whether this SDK version lists the value */
    val isKnown: Boolean get() = value in knownNames
    /** Constant name of a listed value, the raw value otherwise */
    val name: String get() = knownNames[value] ?: value
    override fun toString(): String = value

    companion object {
        /** Выполнено */
        val DONE = TaskStatus("done")
        /** Активно */
        val UNDONE = TaskStatus("undone")

        /** Every value this SDK version lists */
        val entries: List<TaskStatus> = listOf(DONE, UNDONE)

        /** The same values as an array, like `values()` of an enum class */
        fun values(): Array<TaskStatus> = entries.toTypedArray()

        private val knownNames: Map<String, String> = mapOf("done" to "DONE", "undone" to "UNDONE")

        fun valueOf(name: String): TaskStatus =
            entries.firstOrNull { it.name == name } ?: throw IllegalArgumentException("No TaskStatus constant $name")
    }
}

/** Роль пользователя, допустимая при создании сотрудника. Для роли `guest` параметр `chat_ids` обязателен и должен содержать ровно один чат. */
@Serializable
enum class UserCreateRole(val value: String) {
    /** Администратор */
    @SerialName("admin") ADMIN("admin"),
    /** Сотрудник */
    @SerialName("user") USER("user"),
    /** Мульти-гость */
    @SerialName("multi_guest") MULTI_GUEST("multi_guest"),
    /** Гость */
    @SerialName("guest") GUEST("guest"),
}

/** Тип события webhook для пользователей */
@Serializable
@JvmInline
value class UserEventType(val value: String) {
    /** Whether this SDK version lists the value */
    val isKnown: Boolean get() = value in knownNames
    /** Constant name of a listed value, the raw value otherwise */
    val name: String get() = knownNames[value] ?: value
    override fun toString(): String = value

    companion object {
        /** Приглашение */
        val INVITE = UserEventType("invite")
        /** Подтверждение */
        val CONFIRM = UserEventType("confirm")
        /** Обновление */
        val UPDATE = UserEventType("update")
        /** Приостановка */
        val SUSPEND = UserEventType("suspend")
        /** Активация */
        val ACTIVATE = UserEventType("activate")
        /** Удаление */
        val DELETE = UserEventType("delete")

        /** Every value this SDK version lists */
        val entries: List<UserEventType> = listOf(INVITE, CONFIRM, UPDATE, SUSPEND, ACTIVATE, DELETE)

        /** The same values as an array, like `values()` of an enum class */
        fun values(): Array<UserEventType> = entries.toTypedArray()

        private val knownNames: Map<String, String> = mapOf("invite" to "INVITE", "confirm" to "CONFIRM", "update" to "UPDATE", "suspend" to "SUSPEND", "activate" to "ACTIVATE", "delete" to "DELETE")

        fun valueOf(name: String): UserEventType =
            entries.firstOrNull { it.name == name } ?: throw IllegalArgumentException("No UserEventType constant $name")
    }
}

/** Роль пользователя в системе */
@Serializable
@JvmInline
value class UserRole(val value: String) {
    /** Whether this SDK version lists the value */
    val isKnown: Boolean get() = value in knownNames
    /** Constant name of a listed value, the raw value otherwise */
    val name: String get() = knownNames[value] ?: value
    override fun toString(): String = value

    companion object {
        /** Администратор */
        val ADMIN = UserRole("admin")
        /** Сотрудник */
        val USER = UserRole("user")
        /** Мульти-гость */
        val MULTI_GUEST = UserRole("multi_guest")
        /** Гость */
        val GUEST = UserRole("guest")

        /** Every value this SDK version lists */
        val entries: List<UserRole> = listOf(ADMIN, USER, MULTI_GUEST, GUEST)

        /** The same values as an array, like `values()` of an enum class */
        fun values(): Array<UserRole> = entries.toTypedArray()

        private val knownNames: Map<String, String> = mapOf("admin" to "ADMIN", "user" to "USER", "multi_guest" to "MULTI_GUEST", "guest" to "GUEST")

        fun valueOf(name: String): UserRole =
            entries.firstOrNull { it.name == name } ?: throw IllegalArgumentException("No UserRole constant $name")
    }
}

/** Роль пользователя, допустимая при редактировании сотрудника. Роль `guest` передают вместе с `chat_ids`, в котором ровно один чат. */
@Serializable
enum class UserRoleInput(val value: String) {
    /** Администратор */
    @SerialName("admin") ADMIN("admin"),
    /** Сотрудник */
    @SerialName("user") USER("user"),
    /** Мульти-гость */
    @SerialName("multi_guest") MULTI_GUEST("multi_guest"),
    /** Гость */
    @SerialName("guest") GUEST("guest"),
}

/** Коды ошибок валидации */
@Serializable
@JvmInline
value class ValidationErrorCode(val value: String) {
    /** Whether this SDK version lists the value */
    val isKnown: Boolean get() = value in knownNames
    /** Constant name of a listed value, the raw value otherwise */
    val name: String get() = knownNames[value] ?: value
    override fun toString(): String = value

    companion object {
        /** Обязательное поле (не может быть пустым) */
        val BLANK = ValidationErrorCode("blank")
        /** Слишком длинное значение (пояснения вы получите в поле message) */
        val TOO_LONG = ValidationErrorCode("too_long")
        /** Поле не соответствует правилам (пояснения вы получите в поле message) */
        val INVALID = ValidationErrorCode("invalid")
        /** Поле имеет непредусмотренное значение */
        val INCLUSION = ValidationErrorCode("inclusion")
        /** Поле имеет недопустимое значение */
        val EXCLUSION = ValidationErrorCode("exclusion")
        /** Название для этого поля уже существует */
        val TAKEN = ValidationErrorCode("taken")
        /** Emoji статуса не может содержать значения отличные от Emoji символа */
        val WRONG_EMOJI = ValidationErrorCode("wrong_emoji")
        /** Объект не найден */
        val NOT_FOUND = ValidationErrorCode("not_found")
        /** Объект с такими данными уже есть. Конфликтующее поле приходит в key, если его удалось определить */
        val ALREADY_EXISTS = ValidationErrorCode("already_exists")
        /** Ошибка личного чата (пояснения вы получите в поле message) */
        val PERSONAL_CHAT = ValidationErrorCode("personal_chat")
        /** Отображаемая ошибка (пояснения вы получите в поле message) */
        val DISPLAYED_ERROR = ValidationErrorCode("displayed_error")
        /** Действие запрещено */
        val NOT_AUTHORIZED = ValidationErrorCode("not_authorized")
        /** Выбран слишком большой диапазон дат */
        val INVALID_DATE_RANGE = ValidationErrorCode("invalid_date_range")
        /** Некорректный URL вебхука */
        val INVALID_WEBHOOK_URL = ValidationErrorCode("invalid_webhook_url")
        /** Достигнут лимит запросов */
        val RATE_LIMIT = ValidationErrorCode("rate_limit")
        /** Превышен лимит активных сотрудников. Больше не возвращается */
        val LICENSES_LIMIT = ValidationErrorCode("licenses_limit")
        /** Превышен лимит количества реакций, которые может добавить пользователь (20 уникальных реакций) */
        val USER_LIMIT = ValidationErrorCode("user_limit")
        /** Превышен лимит количества уникальных реакций, которые можно добавить на сообщение (30 уникальных реакций) */
        val UNIQUE_LIMIT = ValidationErrorCode("unique_limit")
        /** Превышен лимит количества реакций, которые можно добавить на сообщение (1000 реакций) или лимит непрочитанных чатов и тредов для фильтра `unread` (50 000) */
        val GENERAL_LIMIT = ValidationErrorCode("general_limit")
        /** Запрос не выполнен: сбой на сервере или значение, которое сервер не смог разобрать, а текст в message всегда общий */
        val UNHANDLED = ValidationErrorCode("unhandled")
        /** Не удалось найти идентификатор события */
        val TRIGGER_NOT_FOUND = ValidationErrorCode("trigger_not_found")
        /** Время жизни идентификатора события истекло */
        val TRIGGER_EXPIRED = ValidationErrorCode("trigger_expired")
        /** Обязательный параметр не передан */
        val REQUIRED = ValidationErrorCode("required")
        /** Недопустимое значение (не входит в список допустимых) */
        val IN = ValidationErrorCode("in")
        /** Значение неприменимо в данном контексте (пояснения вы получите в поле message) */
        val NOT_APPLICABLE = ValidationErrorCode("not_applicable")
        /** Нельзя изменить свои собственные данные */
        val SELF_UPDATE = ValidationErrorCode("self_update")
        /** Нельзя изменить данные владельца */
        val OWNER_PROTECTED = ValidationErrorCode("owner_protected")
        /** Значение уже назначено */
        val ALREADY_ASSIGNED = ValidationErrorCode("already_assigned")
        /** Ближайшая отправка отложенного сообщения приходится на прошлое */
        val NEXT_SEND_AT_INVALID = ValidationErrorCode("next_send_at_invalid")
        /** Расписание отложенного сообщения не складывается в повтор */
        val SCHEDULE_INVALID = ValidationErrorCode("schedule_invalid")
        /** Расписание заканчивается раньше ближайшей отправки */
        val SCHEDULE_END_DATE_INVALID = ValidationErrorCode("schedule_end_date_invalid")
        /** Превышен лимит отложенных сообщений на чат (50) */
        val SCHEDULED_MESSAGES_LIMIT = ValidationErrorCode("scheduled_messages_limit")
        /** Отложенное сообщение нельзя превратить обратно в черновик */
        val DRAFT_TYPE_CHANGE_FORBIDDEN = ValidationErrorCode("draft_type_change_forbidden")
        /** Скачивание файла запрещено: нужен запрос из безопасного контура или в файле найден вирус */
        val CONFIDENTIAL_DOWNLOAD_DENIED = ValidationErrorCode("confidential_download_denied")
        /** Не удалось расшифровать файл */
        val DECRYPTION_FAILED = ValidationErrorCode("decryption_failed")
        /** Правило бота «Кто может добавлять бота в чаты» не разрешает вам добавить его: `id` таких ботов приходят в `value` */
        val BOT_ADD_DENIED = ValidationErrorCode("bot_add_denied")
        /** Бот с настройкой «Ограничить одним чатом» уже состоит в другой беседе или канале (архивные не в счёт): `id` таких ботов приходят в `value` */
        val SINGLE_CHAT_BOT_OCCUPIED = ValidationErrorCode("single_chat_bot_occupied")
        /** Бота с настройкой «Ограничить одним чатом» нельзя добавить в тег */
        val SINGLE_CHAT_BOT_TAG_DENIED = ValidationErrorCode("single_chat_bot_tag_denied")
        /** В тег можно добавить только бота, которого может добавить в чат любой сотрудник */
        val RESTRICTED_BOT_TAG_DENIED = ValidationErrorCode("restricted_bot_tag_denied")
        /** Настройки бота изменились во время запроса: повторите его */
        val BOT_CHANGED_CONCURRENTLY = ValidationErrorCode("bot_changed_concurrently")
        /** Поиск не уложился по времени: сузьте запрос и повторите */
        val TIMEOUT = ValidationErrorCode("timeout")
        /** Бесплатное пространство исчерпало суточный лимит писем-приглашений: остаток и время сброса — в `payload` */
        val DAILY_INVITES_LIMIT = ValidationErrorCode("daily_invites_limit")
        /** В пространстве запрещены голосовые сообщения: файл с `file_type: voice` не отправить */
        val VOICE_MESSAGES_DISABLED = ValidationErrorCode("voice_messages_disabled")
        /** Адрес вебхука должен быть URL с протоколом `http` или `https` и именем хоста */
        val WEBHOOK_URL_INVALID = ValidationErrorCode("webhook_url_invalid")
        /** Не удалось определить IP-адрес домена из адреса вебхука */
        val WEBHOOK_URL_UNRESOLVED = ValidationErrorCode("webhook_url_unresolved")
        /** Адрес вебхука ведёт во внутреннюю или зарезервированную сеть */
        val WEBHOOK_URL_FORBIDDEN = ValidationErrorCode("webhook_url_forbidden")
        /** Поле заполняется из SSO или нужно для входа через SSO, через API его не изменить (пояснения вы получите в поле message) */
        val BLOCKED_BY_SSO = ValidationErrorCode("blocked_by_sso")
        /** Недостаточно прав для выполнения действия (пояснения вы получите в поле message) */
        val FORBIDDEN = ValidationErrorCode("forbidden")
        /** Доступ запрещён (недостаточно прав) */
        val PERMISSION_DENIED = ValidationErrorCode("permission_denied")
        /** Доступ запрещён */
        val ACCESS_DENIED = ValidationErrorCode("access_denied")
        /** Некорректные параметры запроса (пояснения вы получите в поле message) */
        val WRONG_PARAMS = ValidationErrorCode("wrong_params")
        /** Требуется оплата */
        val PAYMENT_REQUIRED = ValidationErrorCode("payment_required")
        /** Значение слишком короткое (пояснения вы получите в поле message) */
        val MIN_LENGTH = ValidationErrorCode("min_length")
        /** Значение слишком длинное (пояснения вы получите в поле message) */
        val MAX_LENGTH = ValidationErrorCode("max_length")
        /** Использовано зарезервированное системное слово (here, all) */
        val USE_OF_SYSTEM_WORDS = ValidationErrorCode("use_of_system_words")
        /** Файл экспорта не найден или ещё не готов */
        val EXPORT_FILE_NOT_FOUND = ValidationErrorCode("export_file_not_found")
        /** Нельзя исключить владельца чата */
        val CANNOT_KICK_OWNER = ValidationErrorCode("cannot_kick_owner")
        /** Не удалось закрепить сообщение */
        val PIN_FAILED = ValidationErrorCode("pin_failed")
        /** Сообщение удалено */
        val MESSAGE_DELETED = ValidationErrorCode("message_deleted")
        /** Нельзя создать тред для сообщения, которое уже находится в треде */
        val THREAD_MESSAGE = ValidationErrorCode("thread_message")
        /** Представление не найдено или принадлежит другому боту */
        val VIEW_NOT_FOUND = ValidationErrorCode("view_not_found")
        /** Время на ответ об отправке формы истекло или ответ уже был принят */
        val SUBMIT_EXPIRED = ValidationErrorCode("submit_expired")
        /** Сервис временно недоступен: повторите запрос, после `502` на вызов функции приложения сначала проверьте результат */
        val SERVICE_UNAVAILABLE = ValidationErrorCode("service_unavailable")
        /** Текущая версия приложения не та, от которой сделана загрузка */
        val VERSION_CONFLICT = ValidationErrorCode("version_conflict")
        /** Права, хосты или события приложения изменились, а загрузка не подтверждает их */
        val CONSENT_REQUIRED = ValidationErrorCode("consent_required")
        /** Приложение собрано на версии `@pachca/app-sdk`, которую платформа не принимает: причина и команда обновления — в `message` */
        val SDK_OUTDATED = ValidationErrorCode("sdk_outdated")
        /** Платформа приложений не выполняет версию протокола сборки: принимаемые версии — в `payload.accepted`, проблема — в `payload.problems` */
        val PROTOCOL_UNSUPPORTED = ValidationErrorCode("protocol_unsupported")
        /** Объявления функций, подключения, коннекторы, `browser.ts` или `device.ts` не подходят: по проблеме на строку в `payload.problems` */
        val MANIFEST_INVALID = ValidationErrorCode("manifest_invalid")
        /** Сборка приложения не подходит (функции, схема, статика, исходники): по проблеме на строку в `payload.problems` */
        val ARTIFACT_INVALID = ValidationErrorCode("artifact_invalid")
        /** Данные приложения не подходят под схему новой версии: по проблеме на строку в `payload.problems` */
        val MIGRATION_BLOCKED = ValidationErrorCode("migration_blocked")
        /** Сбой платформы приложений при загрузке версии: после `503` повторите загрузку, после `500` повтор обычно не помогает */
        val RELEASE_FAILED = ValidationErrorCode("release_failed")
        /** Превышена квота пространства на приложения: проблема — в `payload.problems`, квота, предел и занятое — в `payload.quota`, `payload.limit`, `payload.used` */
        val QUOTA_EXCEEDED = ValidationErrorCode("quota_exceeded")
        /** Аргументы функции приложения не подходят под её схему или не JSON-объект */
        val PLATFORM_INVALID_ARGS = ValidationErrorCode("platform_invalid_args")
        /** Функция приложения вернула результат не по своей схеме или больше 2 МиБ */
        val PLATFORM_INVALID_RESULT = ValidationErrorCode("platform_invalid_result")
        /** У приложения нет такой функции, или у него нет загруженной версии */
        val PLATFORM_UNKNOWN_FUNCTION = ValidationErrorCode("platform_unknown_function")
        /** Функция приложения не открыта внешнему API (`callers`) */
        val PLATFORM_CALLER_FORBIDDEN = ValidationErrorCode("platform_caller_forbidden")
        /** Вызывающему не видно приложение, или он не входит ни в одну аудиторию функции */
        val PLATFORM_NOT_IN_AUDIENCE = ValidationErrorCode("platform_not_in_audience")
        /** Функцию, которая меняет данные (mutation, action или job), вызвали методом чтения */
        val PLATFORM_METHOD_NOT_ALLOWED = ValidationErrorCode("platform_method_not_allowed")
        /** Функция чтения попыталась изменить данные приложения */
        val PLATFORM_READ_ONLY = ValidationErrorCode("platform_read_only")
        /** Функция приложения упала: подробности в журнале приложения */
        val PLATFORM_FUNCTION_ERROR = ValidationErrorCode("platform_function_error")
        /** Функция приложения отказала сама: её сообщение в `message` */
        val PLATFORM_APP_ERROR = ValidationErrorCode("platform_app_error")
        /** Токену не хватает разрешения на вызов функции или прав Пачки, нужных её цепочке вызовов */
        val PLATFORM_SCOPE_REQUIRED = ValidationErrorCode("platform_scope_required")
        /** Слишком много вызовов функций приложения: повторите через `Retry-After` секунд */
        val PLATFORM_RATE_LIMITED = ValidationErrorCode("platform_rate_limited")
        /** Приложение сейчас не может выполнить функцию: повторите позже, после `502` сначала проверьте результат */
        val PLATFORM_APP_UNAVAILABLE = ValidationErrorCode("platform_app_unavailable")
        /** Вызов функции с этим ключом повтора ещё выполняется */
        val PLATFORM_IDEMPOTENCY_IN_PROGRESS = ValidationErrorCode("platform_idempotency_in_progress")
        /** Ключ повтора уже использован с другими аргументами функции */
        val PLATFORM_IDEMPOTENCY_CONFLICT = ValidationErrorCode("platform_idempotency_conflict")
        /** Сотруднику нужно открыть приложение и дать согласие */
        val PLATFORM_CONSENT_REQUIRED = ValidationErrorCode("platform_consent_required")
        /** Не удалось подтвердить токен вызова приложения */
        val PLATFORM_UNAUTHORIZED = ValidationErrorCode("platform_unauthorized")
        /** У исполнителя больше нет доступа к приложению */
        val PLATFORM_ACCESS_DENIED = ValidationErrorCode("platform_access_denied")
        /** Нужный функции бот не подключён */
        val PLATFORM_BOT_NOT_CONNECTED = ValidationErrorCode("platform_bot_not_connected")
        /** Боту не выданы необходимые права */
        val PLATFORM_BOT_SCOPE_MISSING = ValidationErrorCode("platform_bot_scope_missing")
        /** Сотруднику нужно подключить внешний сервис */
        val PLATFORM_CONNECTOR_CONSENT_REQUIRED = ValidationErrorCode("platform_connector_consent_required")
        /** Вход во внешний сервис доступен только сотруднику */
        val PLATFORM_CONNECTOR_USER_REQUIRED = ValidationErrorCode("platform_connector_user_required")
        /** Время ожидания истекло. Проверьте исход перед повтором */
        val PLATFORM_TIMEOUT = ValidationErrorCode("platform_timeout")
        /** Платформа не смогла запустить функцию */
        val PLATFORM_UNAVAILABLE = ValidationErrorCode("platform_unavailable")
        /** Отказ записи или постановки задания отменил всю транзакцию */
        val PLATFORM_TRANSACTION_ROLLED_BACK = ValidationErrorCode("platform_transaction_rolled_back")
        /** Изменился контракт вызываемой функции. Обновите типы и сборку */
        val PLATFORM_CONTRACT_CHANGED = ValidationErrorCode("platform_contract_changed")
        /** Другие изменения помешали функции, её изменения отменены: повторите вызов */
        val PLATFORM_CONFLICT = ValidationErrorCode("platform_conflict")
        /** Операция приложения превысила квоту пространства */
        val PLATFORM_QUOTA_EXCEEDED = ValidationErrorCode("platform_quota_exceeded")
        /** Связанная запись не найдена */
        val PLATFORM_REF_MISSING = ValidationErrorCode("platform_ref_missing")
        /** На удаляемую запись ещё ссылаются */
        val PLATFORM_REF_IN_USE = ValidationErrorCode("platform_ref_in_use")
        /** Размер файла превышает предел */
        val PLATFORM_FILE_TOO_LARGE = ValidationErrorCode("platform_file_too_large")
        /** Размер ответа превышает предел */
        val PLATFORM_RESPONSE_TOO_LARGE = ValidationErrorCode("platform_response_too_large")

        /** Every value this SDK version lists */
        val entries: List<ValidationErrorCode> = listOf(BLANK, TOO_LONG, INVALID, INCLUSION, EXCLUSION, TAKEN, WRONG_EMOJI, NOT_FOUND, ALREADY_EXISTS, PERSONAL_CHAT, DISPLAYED_ERROR, NOT_AUTHORIZED, INVALID_DATE_RANGE, INVALID_WEBHOOK_URL, RATE_LIMIT, LICENSES_LIMIT, USER_LIMIT, UNIQUE_LIMIT, GENERAL_LIMIT, UNHANDLED, TRIGGER_NOT_FOUND, TRIGGER_EXPIRED, REQUIRED, IN, NOT_APPLICABLE, SELF_UPDATE, OWNER_PROTECTED, ALREADY_ASSIGNED, NEXT_SEND_AT_INVALID, SCHEDULE_INVALID, SCHEDULE_END_DATE_INVALID, SCHEDULED_MESSAGES_LIMIT, DRAFT_TYPE_CHANGE_FORBIDDEN, CONFIDENTIAL_DOWNLOAD_DENIED, DECRYPTION_FAILED, BOT_ADD_DENIED, SINGLE_CHAT_BOT_OCCUPIED, SINGLE_CHAT_BOT_TAG_DENIED, RESTRICTED_BOT_TAG_DENIED, BOT_CHANGED_CONCURRENTLY, TIMEOUT, DAILY_INVITES_LIMIT, VOICE_MESSAGES_DISABLED, WEBHOOK_URL_INVALID, WEBHOOK_URL_UNRESOLVED, WEBHOOK_URL_FORBIDDEN, BLOCKED_BY_SSO, FORBIDDEN, PERMISSION_DENIED, ACCESS_DENIED, WRONG_PARAMS, PAYMENT_REQUIRED, MIN_LENGTH, MAX_LENGTH, USE_OF_SYSTEM_WORDS, EXPORT_FILE_NOT_FOUND, CANNOT_KICK_OWNER, PIN_FAILED, MESSAGE_DELETED, THREAD_MESSAGE, VIEW_NOT_FOUND, SUBMIT_EXPIRED, SERVICE_UNAVAILABLE, VERSION_CONFLICT, CONSENT_REQUIRED, SDK_OUTDATED, PROTOCOL_UNSUPPORTED, MANIFEST_INVALID, ARTIFACT_INVALID, MIGRATION_BLOCKED, RELEASE_FAILED, QUOTA_EXCEEDED, PLATFORM_INVALID_ARGS, PLATFORM_INVALID_RESULT, PLATFORM_UNKNOWN_FUNCTION, PLATFORM_CALLER_FORBIDDEN, PLATFORM_NOT_IN_AUDIENCE, PLATFORM_METHOD_NOT_ALLOWED, PLATFORM_READ_ONLY, PLATFORM_FUNCTION_ERROR, PLATFORM_APP_ERROR, PLATFORM_SCOPE_REQUIRED, PLATFORM_RATE_LIMITED, PLATFORM_APP_UNAVAILABLE, PLATFORM_IDEMPOTENCY_IN_PROGRESS, PLATFORM_IDEMPOTENCY_CONFLICT, PLATFORM_CONSENT_REQUIRED, PLATFORM_UNAUTHORIZED, PLATFORM_ACCESS_DENIED, PLATFORM_BOT_NOT_CONNECTED, PLATFORM_BOT_SCOPE_MISSING, PLATFORM_CONNECTOR_CONSENT_REQUIRED, PLATFORM_CONNECTOR_USER_REQUIRED, PLATFORM_TIMEOUT, PLATFORM_UNAVAILABLE, PLATFORM_TRANSACTION_ROLLED_BACK, PLATFORM_CONTRACT_CHANGED, PLATFORM_CONFLICT, PLATFORM_QUOTA_EXCEEDED, PLATFORM_REF_MISSING, PLATFORM_REF_IN_USE, PLATFORM_FILE_TOO_LARGE, PLATFORM_RESPONSE_TOO_LARGE)

        /** The same values as an array, like `values()` of an enum class */
        fun values(): Array<ValidationErrorCode> = entries.toTypedArray()

        private val knownNames: Map<String, String> = mapOf("blank" to "BLANK", "too_long" to "TOO_LONG", "invalid" to "INVALID", "inclusion" to "INCLUSION", "exclusion" to "EXCLUSION", "taken" to "TAKEN", "wrong_emoji" to "WRONG_EMOJI", "not_found" to "NOT_FOUND", "already_exists" to "ALREADY_EXISTS", "personal_chat" to "PERSONAL_CHAT", "displayed_error" to "DISPLAYED_ERROR", "not_authorized" to "NOT_AUTHORIZED", "invalid_date_range" to "INVALID_DATE_RANGE", "invalid_webhook_url" to "INVALID_WEBHOOK_URL", "rate_limit" to "RATE_LIMIT", "licenses_limit" to "LICENSES_LIMIT", "user_limit" to "USER_LIMIT", "unique_limit" to "UNIQUE_LIMIT", "general_limit" to "GENERAL_LIMIT", "unhandled" to "UNHANDLED", "trigger_not_found" to "TRIGGER_NOT_FOUND", "trigger_expired" to "TRIGGER_EXPIRED", "required" to "REQUIRED", "in" to "IN", "not_applicable" to "NOT_APPLICABLE", "self_update" to "SELF_UPDATE", "owner_protected" to "OWNER_PROTECTED", "already_assigned" to "ALREADY_ASSIGNED", "next_send_at_invalid" to "NEXT_SEND_AT_INVALID", "schedule_invalid" to "SCHEDULE_INVALID", "schedule_end_date_invalid" to "SCHEDULE_END_DATE_INVALID", "scheduled_messages_limit" to "SCHEDULED_MESSAGES_LIMIT", "draft_type_change_forbidden" to "DRAFT_TYPE_CHANGE_FORBIDDEN", "confidential_download_denied" to "CONFIDENTIAL_DOWNLOAD_DENIED", "decryption_failed" to "DECRYPTION_FAILED", "bot_add_denied" to "BOT_ADD_DENIED", "single_chat_bot_occupied" to "SINGLE_CHAT_BOT_OCCUPIED", "single_chat_bot_tag_denied" to "SINGLE_CHAT_BOT_TAG_DENIED", "restricted_bot_tag_denied" to "RESTRICTED_BOT_TAG_DENIED", "bot_changed_concurrently" to "BOT_CHANGED_CONCURRENTLY", "timeout" to "TIMEOUT", "daily_invites_limit" to "DAILY_INVITES_LIMIT", "voice_messages_disabled" to "VOICE_MESSAGES_DISABLED", "webhook_url_invalid" to "WEBHOOK_URL_INVALID", "webhook_url_unresolved" to "WEBHOOK_URL_UNRESOLVED", "webhook_url_forbidden" to "WEBHOOK_URL_FORBIDDEN", "blocked_by_sso" to "BLOCKED_BY_SSO", "forbidden" to "FORBIDDEN", "permission_denied" to "PERMISSION_DENIED", "access_denied" to "ACCESS_DENIED", "wrong_params" to "WRONG_PARAMS", "payment_required" to "PAYMENT_REQUIRED", "min_length" to "MIN_LENGTH", "max_length" to "MAX_LENGTH", "use_of_system_words" to "USE_OF_SYSTEM_WORDS", "export_file_not_found" to "EXPORT_FILE_NOT_FOUND", "cannot_kick_owner" to "CANNOT_KICK_OWNER", "pin_failed" to "PIN_FAILED", "message_deleted" to "MESSAGE_DELETED", "thread_message" to "THREAD_MESSAGE", "view_not_found" to "VIEW_NOT_FOUND", "submit_expired" to "SUBMIT_EXPIRED", "service_unavailable" to "SERVICE_UNAVAILABLE", "version_conflict" to "VERSION_CONFLICT", "consent_required" to "CONSENT_REQUIRED", "sdk_outdated" to "SDK_OUTDATED", "protocol_unsupported" to "PROTOCOL_UNSUPPORTED", "manifest_invalid" to "MANIFEST_INVALID", "artifact_invalid" to "ARTIFACT_INVALID", "migration_blocked" to "MIGRATION_BLOCKED", "release_failed" to "RELEASE_FAILED", "quota_exceeded" to "QUOTA_EXCEEDED", "platform_invalid_args" to "PLATFORM_INVALID_ARGS", "platform_invalid_result" to "PLATFORM_INVALID_RESULT", "platform_unknown_function" to "PLATFORM_UNKNOWN_FUNCTION", "platform_caller_forbidden" to "PLATFORM_CALLER_FORBIDDEN", "platform_not_in_audience" to "PLATFORM_NOT_IN_AUDIENCE", "platform_method_not_allowed" to "PLATFORM_METHOD_NOT_ALLOWED", "platform_read_only" to "PLATFORM_READ_ONLY", "platform_function_error" to "PLATFORM_FUNCTION_ERROR", "platform_app_error" to "PLATFORM_APP_ERROR", "platform_scope_required" to "PLATFORM_SCOPE_REQUIRED", "platform_rate_limited" to "PLATFORM_RATE_LIMITED", "platform_app_unavailable" to "PLATFORM_APP_UNAVAILABLE", "platform_idempotency_in_progress" to "PLATFORM_IDEMPOTENCY_IN_PROGRESS", "platform_idempotency_conflict" to "PLATFORM_IDEMPOTENCY_CONFLICT", "platform_consent_required" to "PLATFORM_CONSENT_REQUIRED", "platform_unauthorized" to "PLATFORM_UNAUTHORIZED", "platform_access_denied" to "PLATFORM_ACCESS_DENIED", "platform_bot_not_connected" to "PLATFORM_BOT_NOT_CONNECTED", "platform_bot_scope_missing" to "PLATFORM_BOT_SCOPE_MISSING", "platform_connector_consent_required" to "PLATFORM_CONNECTOR_CONSENT_REQUIRED", "platform_connector_user_required" to "PLATFORM_CONNECTOR_USER_REQUIRED", "platform_timeout" to "PLATFORM_TIMEOUT", "platform_unavailable" to "PLATFORM_UNAVAILABLE", "platform_transaction_rolled_back" to "PLATFORM_TRANSACTION_ROLLED_BACK", "platform_contract_changed" to "PLATFORM_CONTRACT_CHANGED", "platform_conflict" to "PLATFORM_CONFLICT", "platform_quota_exceeded" to "PLATFORM_QUOTA_EXCEEDED", "platform_ref_missing" to "PLATFORM_REF_MISSING", "platform_ref_in_use" to "PLATFORM_REF_IN_USE", "platform_file_too_large" to "PLATFORM_FILE_TOO_LARGE", "platform_response_too_large" to "PLATFORM_RESPONSE_TOO_LARGE")

        fun valueOf(name: String): ValidationErrorCode =
            entries.firstOrNull { it.name == name } ?: throw IllegalArgumentException("No ValidationErrorCode constant $name")
    }
}

/** Тип события видеозвонка */
@Serializable
@JvmInline
value class VideoCallEventType(val value: String) {
    /** Whether this SDK version lists the value */
    val isKnown: Boolean get() = value in knownNames
    /** Constant name of a listed value, the raw value otherwise */
    val name: String get() = knownNames[value] ?: value
    override fun toString(): String = value

    companion object {
        /** Видеозвонок начался */
        val STARTED = VideoCallEventType("started")
        /** Видеозвонок завершился */
        val FINISHED = VideoCallEventType("finished")
        /** Запись видеозвонка готова */
        val RECORDING_READY = VideoCallEventType("recording_ready")

        /** Every value this SDK version lists */
        val entries: List<VideoCallEventType> = listOf(STARTED, FINISHED, RECORDING_READY)

        /** The same values as an array, like `values()` of an enum class */
        fun values(): Array<VideoCallEventType> = entries.toTypedArray()

        private val knownNames: Map<String, String> = mapOf("started" to "STARTED", "finished" to "FINISHED", "recording_ready" to "RECORDING_READY")

        fun valueOf(name: String): VideoCallEventType =
            entries.firstOrNull { it.name == name } ?: throw IllegalArgumentException("No VideoCallEventType constant $name")
    }
}

/** Статус расшифровки голосового сообщения */
@Serializable
@JvmInline
value class VoiceTranscriptStatus(val value: String) {
    /** Whether this SDK version lists the value */
    val isKnown: Boolean get() = value in knownNames
    /** Constant name of a listed value, the raw value otherwise */
    val name: String get() = knownNames[value] ?: value
    override fun toString(): String = value

    companion object {
        /** Расшифровка запрошена и ещё не готова */
        val PENDING = VoiceTranscriptStatus("pending")
        /** Расшифровка не удалась */
        val FAILED = VoiceTranscriptStatus("failed")
        /** Расшифровка готова */
        val SUCCESS = VoiceTranscriptStatus("success")

        /** Every value this SDK version lists */
        val entries: List<VoiceTranscriptStatus> = listOf(PENDING, FAILED, SUCCESS)

        /** The same values as an array, like `values()` of an enum class */
        fun values(): Array<VoiceTranscriptStatus> = entries.toTypedArray()

        private val knownNames: Map<String, String> = mapOf("pending" to "PENDING", "failed" to "FAILED", "success" to "SUCCESS")

        fun valueOf(name: String): VoiceTranscriptStatus =
            entries.firstOrNull { it.name == name } ?: throw IllegalArgumentException("No VoiceTranscriptStatus constant $name")
    }
}

/** Тип события webhook */
@Serializable
@JvmInline
value class WebhookEventType(val value: String) {
    /** Whether this SDK version lists the value */
    val isKnown: Boolean get() = value in knownNames
    /** Constant name of a listed value, the raw value otherwise */
    val name: String get() = knownNames[value] ?: value
    override fun toString(): String = value

    companion object {
        /** Создание */
        val NEW = WebhookEventType("new")
        /** Обновление */
        val UPDATE = WebhookEventType("update")
        /** Удаление */
        val DELETE = WebhookEventType("delete")

        /** Every value this SDK version lists */
        val entries: List<WebhookEventType> = listOf(NEW, UPDATE, DELETE)

        /** The same values as an array, like `values()` of an enum class */
        fun values(): Array<WebhookEventType> = entries.toTypedArray()

        private val knownNames: Map<String, String> = mapOf("new" to "NEW", "update" to "UPDATE", "delete" to "DELETE")

        fun valueOf(name: String): WebhookEventType =
            entries.firstOrNull { it.name == name } ?: throw IllegalArgumentException("No WebhookEventType constant $name")
    }
}

@Serializable(with = AppAudienceRuleSerializer::class)
sealed interface AppAudienceRule

// AppAudienceRule carries no discriminator field: members are tried in the order
// they match the payload keys (most recognised, then fewest unrecognised, then
// fewest declared), and the first one that decodes wins.
object AppAudienceRuleSerializer : KSerializer<AppAudienceRule> {
    override val descriptor = buildClassSerialDescriptor("AppAudienceRule")

    private val shapes: List<Pair<Set<String>, (Json, JsonElement) -> AppAudienceRule>> = listOf(
        setOf("users") to { json, element -> json.decodeFromJsonElement(AppAudienceUsersRule.serializer(), element) },
        setOf("tags") to { json, element -> json.decodeFromJsonElement(AppAudienceTagsRule.serializer(), element) },
        setOf("chats") to { json, element -> json.decodeFromJsonElement(AppAudienceChatsRule.serializer(), element) },
        setOf("roles") to { json, element -> json.decodeFromJsonElement(AppAudienceRolesRule.serializer(), element) },
    )

    override fun serialize(encoder: Encoder, value: AppAudienceRule) {
        val jsonEncoder = encoder as? JsonEncoder ?: error("AppAudienceRuleSerializer only supports JSON")
        when (value) {
            is AppAudienceUsersRule -> jsonEncoder.encodeSerializableValue(AppAudienceUsersRule.serializer(), value)
            is AppAudienceTagsRule -> jsonEncoder.encodeSerializableValue(AppAudienceTagsRule.serializer(), value)
            is AppAudienceChatsRule -> jsonEncoder.encodeSerializableValue(AppAudienceChatsRule.serializer(), value)
            is AppAudienceRolesRule -> jsonEncoder.encodeSerializableValue(AppAudienceRolesRule.serializer(), value)
        }
    }

    override fun deserialize(decoder: Decoder): AppAudienceRule {
        val jsonDecoder = decoder as? JsonDecoder ?: error("AppAudienceRuleSerializer only supports JSON")
        val element = jsonDecoder.decodeJsonElement()
        val keys = element.jsonObject.keys
        // sortedWith is stable: a tie keeps the declared order.
        val ranked = shapes.sortedWith(
            compareByDescending<Pair<Set<String>, *>> { shape -> keys.count { it in shape.first } }
                .thenBy { shape -> keys.count { it !in shape.first } }
                .thenBy { shape -> shape.first.size },
        )
        var firstError: IllegalArgumentException? = null
        for (shape in ranked) {
            try {
                return shape.second(jsonDecoder.json, element)
            } catch (e: IllegalArgumentException) {
                // SerializationException is one: a wrong type or a missing required field.
                if (firstError == null) firstError = e
            }
        }
        throw firstError ?: kotlinx.serialization.SerializationException("No AppAudienceRule member matched the payload")
    }
}

@Serializable
data class AppAudienceUsersRule(
    val users: List<Int>,
) : AppAudienceRule

@Serializable
data class AppAudienceTagsRule(
    val tags: List<Int>,
) : AppAudienceRule

@Serializable
data class AppAudienceChatsRule(
    val chats: List<Int>,
) : AppAudienceRule

@Serializable
data class AppAudienceRolesRule(
    val roles: List<AppAudienceRole>,
) : AppAudienceRule

@Serializable(with = AuditEventDetailsUnionSerializer::class)
sealed interface AuditEventDetailsUnion

// AuditEventDetailsUnion carries no discriminator field: members are tried in the order
// they match the payload keys (most recognised, then fewest unrecognised, then
// fewest declared), and the first one that decodes wins.
object AuditEventDetailsUnionSerializer : KSerializer<AuditEventDetailsUnion> {
    override val descriptor = buildClassSerialDescriptor("AuditEventDetailsUnion")

    private val shapes: List<Pair<Set<String>, (Json, JsonElement) -> AuditEventDetailsUnion>> = listOf(
        setOf<String>() to { json, element -> json.decodeFromJsonElement(AuditDetailsEmpty.serializer(), element) },
        setOf("changed_attrs", "context") to { json, element -> json.decodeFromJsonElement(AuditDetailsUserUpdated.serializer(), element) },
        setOf("new_company_role", "previous_company_role", "initiator_id") to { json, element -> json.decodeFromJsonElement(AuditDetailsRoleChanged.serializer(), element) },
        setOf("name") to { json, element -> json.decodeFromJsonElement(AuditDetailsTagName.serializer(), element) },
        setOf("initiator_id") to { json, element -> json.decodeFromJsonElement(AuditDetailsInitiator.serializer(), element) },
        setOf("inviter_id") to { json, element -> json.decodeFromJsonElement(AuditDetailsInviter.serializer(), element) },
        setOf("old_name", "new_name") to { json, element -> json.decodeFromJsonElement(AuditDetailsChatRenamed.serializer(), element) },
        setOf("public_access") to { json, element -> json.decodeFromJsonElement(AuditDetailsChatPermission.serializer(), element) },
        setOf("chat_id", "tag_name") to { json, element -> json.decodeFromJsonElement(AuditDetailsTagChat.serializer(), element) },
        setOf("chat_id") to { json, element -> json.decodeFromJsonElement(AuditDetailsChatId.serializer(), element) },
        setOf("message_id") to { json, element -> json.decodeFromJsonElement(AuditDetailsMessageId.serializer(), element) },
        setOf("chat_id", "thread_chat_id", "source", "message_version_id") to { json, element -> json.decodeFromJsonElement(AuditDetailsMessage.serializer(), element) },
        setOf("scopes") to { json, element -> json.decodeFromJsonElement(AuditDetailsTokenScopes.serializer(), element) },
        setOf("chat_id", "message_id", "reason", "author_id") to { json, element -> json.decodeFromJsonElement(AuditDetailsKms.serializer(), element) },
        setOf("dlp_rule_id", "dlp_rule_name", "message_id", "chat_id", "user_id", "action_message", "conditions_matched") to { json, element -> json.decodeFromJsonElement(AuditDetailsDlp.serializer(), element) },
        setOf("search_type", "query_present", "cursor_present", "limit", "filters") to { json, element -> json.decodeFromJsonElement(AuditDetailsSearch.serializer(), element) },
        setOf("bot_id", "actor_id", "webhook_id", "application_id", "access_token_id", "access_token_preview", "scopes", "name") to { json, element -> json.decodeFromJsonElement(AuditDetailsBot.serializer(), element) },
        setOf("bot_id", "actor_id", "added_scopes", "removed_scopes", "bot_name", "webhook_id", "previous_scopes", "new_scopes") to { json, element -> json.decodeFromJsonElement(AuditDetailsBotScopes.serializer(), element) },
        setOf("bot_id", "actor_id", "changes", "bot_name", "webhook_id", "access_token_id", "access_token_preview", "application_id") to { json, element -> json.decodeFromJsonElement(AuditDetailsBotWebhookSettings.serializer(), element) },
        setOf("bot_id", "actor_id", "client_id", "changes", "application_id", "application_name", "bot_name", "webhook_id", "scopes", "access_token_id", "access_token_preview") to { json, element -> json.decodeFromJsonElement(AuditDetailsBotOAuthClient.serializer(), element) },
        setOf("client_id", "scopes", "application_id", "application_name", "bot_id", "bot_name", "authorization_grant_id") to { json, element -> json.decodeFromJsonElement(AuditDetailsOAuthAuthorizationGranted.serializer(), element) },
        setOf("client_id", "revoked_tokens_count", "user_id", "application_id", "application_name", "bot_id", "bot_name") to { json, element -> json.decodeFromJsonElement(AuditDetailsOAuthAuthorizationRevoked.serializer(), element) },
        setOf("client_id", "scopes", "device_name", "application_id", "application_name", "device_grant_id", "token_kind") to { json, element -> json.decodeFromJsonElement(AuditDetailsDeviceAuthorizationApproved.serializer(), element) },
        setOf("client_id", "scopes", "device_name", "application_id", "device_grant_id", "token_kind") to { json, element -> json.decodeFromJsonElement(AuditDetailsDeviceAuthorizationDenied.serializer(), element) },
        setOf("chat_id", "started_message_id") to { json, element -> json.decodeFromJsonElement(AuditDetailsVideoCallStarted.serializer(), element) },
        setOf("chat_id", "started_message_id", "duration", "max_members_count") to { json, element -> json.decodeFromJsonElement(AuditDetailsVideoCallFinished.serializer(), element) },
        setOf("chat_id", "started_message_id", "recording_id", "file_id", "duration", "size") to { json, element -> json.decodeFromJsonElement(AuditDetailsVideoCallRecording.serializer(), element) },
        setOf("bot_id", "actor_id", "client_id", "application_id", "application_name", "bot_name", "webhook_id", "scopes", "access_token_id", "access_token_preview") to { json, element -> json.decodeFromJsonElement(AuditDetailsBotOAuthClientSecretRotated.serializer(), element) },
        setOf("bot_id", "actor_id", "client_id", "deleted_access_tokens_count", "deleted_access_grants_count", "application_id", "application_name", "bot_name", "webhook_id", "scopes", "access_token_id", "access_token_preview") to { json, element -> json.decodeFromJsonElement(AuditDetailsBotOAuthClientDisabled.serializer(), element) },
        setOf("token_kind", "token_name", "resource_owner_id", "scopes", "access_token_id", "access_token_preview", "application_id", "application_name", "client_id", "bot_id", "bot_name", "device_name", "actor_id", "webhook_id", "user_id", "source", "reason", "automatic") to { json, element -> json.decodeFromJsonElement(AuditDetailsToken.serializer(), element) },
        setOf("token_kind", "token_name", "resource_owner_id", "current_scopes", "bot_id", "actor_id", "access_token_id", "access_token_preview", "application_id", "application_name", "client_id", "bot_name", "webhook_id", "name", "scopes") to { json, element -> json.decodeFromJsonElement(AuditDetailsBotTokenUpdated.serializer(), element) },
        setOf("method", "login_grant_id") to { json, element -> json.decodeFromJsonElement(AuditDetailsUserLoginQr.serializer(), element) },
        setOf("login_grant_id") to { json, element -> json.decodeFromJsonElement(AuditDetailsLoginGrantCreated.serializer(), element) },
        setOf("login_grant_id", "device") to { json, element -> json.decodeFromJsonElement(AuditDetailsLoginGrantApproved.serializer(), element) },
        setOf("login_grant_id", "device", "reason") to { json, element -> json.decodeFromJsonElement(AuditDetailsLoginGrantDenied.serializer(), element) },
        setOf("app_id", "devices", "device") to { json, element -> json.decodeFromJsonElement(AuditDetailsAppDevices.serializer(), element) },
        setOf("actor_id", "initiator_id", "via", "function", "method", "target", "allowed", "outcome", "error_code") to { json, element -> json.decodeFromJsonElement(AuditDetailsAppCall.serializer(), element) },
    )

    override fun serialize(encoder: Encoder, value: AuditEventDetailsUnion) {
        val jsonEncoder = encoder as? JsonEncoder ?: error("AuditEventDetailsUnionSerializer only supports JSON")
        when (value) {
            is AuditDetailsEmpty -> jsonEncoder.encodeSerializableValue(AuditDetailsEmpty.serializer(), value)
            is AuditDetailsUserUpdated -> jsonEncoder.encodeSerializableValue(AuditDetailsUserUpdated.serializer(), value)
            is AuditDetailsRoleChanged -> jsonEncoder.encodeSerializableValue(AuditDetailsRoleChanged.serializer(), value)
            is AuditDetailsTagName -> jsonEncoder.encodeSerializableValue(AuditDetailsTagName.serializer(), value)
            is AuditDetailsInitiator -> jsonEncoder.encodeSerializableValue(AuditDetailsInitiator.serializer(), value)
            is AuditDetailsInviter -> jsonEncoder.encodeSerializableValue(AuditDetailsInviter.serializer(), value)
            is AuditDetailsChatRenamed -> jsonEncoder.encodeSerializableValue(AuditDetailsChatRenamed.serializer(), value)
            is AuditDetailsChatPermission -> jsonEncoder.encodeSerializableValue(AuditDetailsChatPermission.serializer(), value)
            is AuditDetailsTagChat -> jsonEncoder.encodeSerializableValue(AuditDetailsTagChat.serializer(), value)
            is AuditDetailsChatId -> jsonEncoder.encodeSerializableValue(AuditDetailsChatId.serializer(), value)
            is AuditDetailsMessageId -> jsonEncoder.encodeSerializableValue(AuditDetailsMessageId.serializer(), value)
            is AuditDetailsMessage -> jsonEncoder.encodeSerializableValue(AuditDetailsMessage.serializer(), value)
            is AuditDetailsTokenScopes -> jsonEncoder.encodeSerializableValue(AuditDetailsTokenScopes.serializer(), value)
            is AuditDetailsKms -> jsonEncoder.encodeSerializableValue(AuditDetailsKms.serializer(), value)
            is AuditDetailsDlp -> jsonEncoder.encodeSerializableValue(AuditDetailsDlp.serializer(), value)
            is AuditDetailsSearch -> jsonEncoder.encodeSerializableValue(AuditDetailsSearch.serializer(), value)
            is AuditDetailsBot -> jsonEncoder.encodeSerializableValue(AuditDetailsBot.serializer(), value)
            is AuditDetailsBotScopes -> jsonEncoder.encodeSerializableValue(AuditDetailsBotScopes.serializer(), value)
            is AuditDetailsBotWebhookSettings -> jsonEncoder.encodeSerializableValue(AuditDetailsBotWebhookSettings.serializer(), value)
            is AuditDetailsBotOAuthClient -> jsonEncoder.encodeSerializableValue(AuditDetailsBotOAuthClient.serializer(), value)
            is AuditDetailsOAuthAuthorizationGranted -> jsonEncoder.encodeSerializableValue(AuditDetailsOAuthAuthorizationGranted.serializer(), value)
            is AuditDetailsOAuthAuthorizationRevoked -> jsonEncoder.encodeSerializableValue(AuditDetailsOAuthAuthorizationRevoked.serializer(), value)
            is AuditDetailsDeviceAuthorizationApproved -> jsonEncoder.encodeSerializableValue(AuditDetailsDeviceAuthorizationApproved.serializer(), value)
            is AuditDetailsDeviceAuthorizationDenied -> jsonEncoder.encodeSerializableValue(AuditDetailsDeviceAuthorizationDenied.serializer(), value)
            is AuditDetailsVideoCallStarted -> jsonEncoder.encodeSerializableValue(AuditDetailsVideoCallStarted.serializer(), value)
            is AuditDetailsVideoCallFinished -> jsonEncoder.encodeSerializableValue(AuditDetailsVideoCallFinished.serializer(), value)
            is AuditDetailsVideoCallRecording -> jsonEncoder.encodeSerializableValue(AuditDetailsVideoCallRecording.serializer(), value)
            is AuditDetailsBotOAuthClientSecretRotated -> jsonEncoder.encodeSerializableValue(AuditDetailsBotOAuthClientSecretRotated.serializer(), value)
            is AuditDetailsBotOAuthClientDisabled -> jsonEncoder.encodeSerializableValue(AuditDetailsBotOAuthClientDisabled.serializer(), value)
            is AuditDetailsToken -> jsonEncoder.encodeSerializableValue(AuditDetailsToken.serializer(), value)
            is AuditDetailsBotTokenUpdated -> jsonEncoder.encodeSerializableValue(AuditDetailsBotTokenUpdated.serializer(), value)
            is AuditDetailsUserLoginQr -> jsonEncoder.encodeSerializableValue(AuditDetailsUserLoginQr.serializer(), value)
            is AuditDetailsLoginGrantCreated -> jsonEncoder.encodeSerializableValue(AuditDetailsLoginGrantCreated.serializer(), value)
            is AuditDetailsLoginGrantApproved -> jsonEncoder.encodeSerializableValue(AuditDetailsLoginGrantApproved.serializer(), value)
            is AuditDetailsLoginGrantDenied -> jsonEncoder.encodeSerializableValue(AuditDetailsLoginGrantDenied.serializer(), value)
            is AuditDetailsAppDevices -> jsonEncoder.encodeSerializableValue(AuditDetailsAppDevices.serializer(), value)
            is AuditDetailsAppCall -> jsonEncoder.encodeSerializableValue(AuditDetailsAppCall.serializer(), value)
        }
    }

    override fun deserialize(decoder: Decoder): AuditEventDetailsUnion {
        val jsonDecoder = decoder as? JsonDecoder ?: error("AuditEventDetailsUnionSerializer only supports JSON")
        val element = jsonDecoder.decodeJsonElement()
        val keys = element.jsonObject.keys
        // sortedWith is stable: a tie keeps the declared order.
        val ranked = shapes.sortedWith(
            compareByDescending<Pair<Set<String>, *>> { shape -> keys.count { it in shape.first } }
                .thenBy { shape -> keys.count { it !in shape.first } }
                .thenBy { shape -> shape.first.size },
        )
        var firstError: IllegalArgumentException? = null
        for (shape in ranked) {
            try {
                return shape.second(jsonDecoder.json, element)
            } catch (e: IllegalArgumentException) {
                // SerializationException is one: a wrong type or a missing required field.
                if (firstError == null) firstError = e
            }
        }
        throw firstError ?: kotlinx.serialization.SerializationException("No AuditEventDetailsUnion member matched the payload")
    }
}

@Serializable
class AuditDetailsEmpty : AuditEventDetailsUnion

@Serializable
data class AuditDetailsUserUpdated(
    @SerialName("changed_attrs") val changedAttrs: List<String>,
    val context: String? = null,
) : AuditEventDetailsUnion

@Serializable
data class AuditDetailsRoleChanged(
    @SerialName("new_company_role") val newCompanyRole: String,
    @SerialName("previous_company_role") val previousCompanyRole: String,
    @SerialName("initiator_id") val initiatorId: Int,
) : AuditEventDetailsUnion

@Serializable
data class AuditDetailsTagName(
    val name: String,
) : AuditEventDetailsUnion

@Serializable
data class AuditDetailsInitiator(
    @SerialName("initiator_id") val initiatorId: Int,
) : AuditEventDetailsUnion

@Serializable
data class AuditDetailsInviter(
    @SerialName("inviter_id") val inviterId: Int,
) : AuditEventDetailsUnion

@Serializable
data class AuditDetailsChatRenamed(
    @SerialName("old_name") val oldName: String,
    @SerialName("new_name") val newName: String,
) : AuditEventDetailsUnion

@Serializable
data class AuditDetailsChatPermission(
    @SerialName("public_access") val publicAccess: Boolean,
) : AuditEventDetailsUnion

@Serializable
data class AuditDetailsTagChat(
    @SerialName("chat_id") val chatId: Int,
    @SerialName("tag_name") val tagName: String,
) : AuditEventDetailsUnion

@Serializable
data class AuditDetailsChatId(
    @SerialName("chat_id") val chatId: Int,
) : AuditEventDetailsUnion

@Serializable
data class AuditDetailsMessageId(
    @SerialName("message_id") val messageId: Int,
) : AuditEventDetailsUnion

@Serializable
data class AuditDetailsMessage(
    @SerialName("chat_id") val chatId: Int,
    @SerialName("thread_chat_id") val threadChatId: Int? = null,
    val source: String,
    @SerialName("message_version_id") val messageVersionId: Long? = null,
) : AuditEventDetailsUnion

@Serializable
data class AuditDetailsTokenScopes(
    val scopes: List<String>,
) : AuditEventDetailsUnion

@Serializable
data class AuditDetailsKms(
    @SerialName("chat_id") val chatId: Int,
    @SerialName("message_id") val messageId: Int,
    val reason: String,
    @SerialName("author_id") val authorId: Int? = null,
) : AuditEventDetailsUnion

@Serializable
data class AuditDetailsDlp(
    @SerialName("dlp_rule_id") val dlpRuleId: String,
    @SerialName("dlp_rule_name") val dlpRuleName: String,
    @SerialName("message_id") val messageId: Int,
    @SerialName("chat_id") val chatId: Int,
    @SerialName("user_id") val userId: Int,
    @SerialName("action_message") val actionMessage: String? = null,
    @SerialName("conditions_matched") val conditionsMatched: Boolean,
) : AuditEventDetailsUnion

@Serializable
data class AuditDetailsSearch(
    @SerialName("search_type") val searchType: String,
    @SerialName("query_present") val queryPresent: Boolean,
    @SerialName("cursor_present") val cursorPresent: Boolean,
    val limit: Int? = null,
    val filters: Map<String, JsonElement>? = null,
) : AuditEventDetailsUnion

@Serializable
data class AuditDetailsBot(
    @SerialName("bot_id") val botId: Int,
    @SerialName("actor_id") val actorId: Int? = null,
    @SerialName("webhook_id") val webhookId: Int? = null,
    @SerialName("application_id") val applicationId: Int? = null,
    @SerialName("access_token_id") val accessTokenId: Int? = null,
    @SerialName("access_token_preview") val accessTokenPreview: String? = null,
    val scopes: AuditDetailsBotScopesValue? = null,
    val name: AuditDetailsTokenNameChange? = null,
) : AuditEventDetailsUnion

@Serializable
data class AuditDetailsBotScopes(
    @SerialName("bot_id") val botId: Int,
    @SerialName("actor_id") val actorId: Int? = null,
    @SerialName("added_scopes") val addedScopes: List<String>,
    @SerialName("removed_scopes") val removedScopes: List<String>,
    @SerialName("bot_name") val botName: String? = null,
    @SerialName("webhook_id") val webhookId: Int,
    @SerialName("previous_scopes") val previousScopes: List<String>,
    @SerialName("new_scopes") val newScopes: List<String>,
) : AuditEventDetailsUnion

@Serializable
data class AuditDetailsBotWebhookSettings(
    @SerialName("bot_id") val botId: Int,
    @SerialName("actor_id") val actorId: Int? = null,
    val changes: Map<String, JsonElement>,
    @SerialName("bot_name") val botName: String? = null,
    @SerialName("webhook_id") val webhookId: Int? = null,
    @SerialName("access_token_id") val accessTokenId: Int? = null,
    @SerialName("access_token_preview") val accessTokenPreview: String? = null,
    @SerialName("application_id") val applicationId: Int? = null,
) : AuditEventDetailsUnion

@Serializable
data class AuditDetailsBotOAuthClient(
    @SerialName("bot_id") val botId: Int,
    @SerialName("actor_id") val actorId: Int? = null,
    @SerialName("client_id") val clientId: String,
    val changes: Map<String, JsonElement>? = null,
    @SerialName("application_id") val applicationId: Int? = null,
    @SerialName("application_name") val applicationName: String? = null,
    @SerialName("bot_name") val botName: String? = null,
    @SerialName("webhook_id") val webhookId: Int? = null,
    val scopes: List<String>? = null,
    @SerialName("access_token_id") val accessTokenId: Int? = null,
    @SerialName("access_token_preview") val accessTokenPreview: String? = null,
) : AuditEventDetailsUnion

@Serializable
data class AuditDetailsOAuthAuthorizationGranted(
    @SerialName("client_id") val clientId: String? = null,
    val scopes: List<String>,
    @SerialName("application_id") val applicationId: Int,
    @SerialName("application_name") val applicationName: String? = null,
    @SerialName("bot_id") val botId: Int? = null,
    @SerialName("bot_name") val botName: String? = null,
    @SerialName("authorization_grant_id") val authorizationGrantId: Int,
) : AuditEventDetailsUnion

@Serializable
data class AuditDetailsOAuthAuthorizationRevoked(
    @SerialName("client_id") val clientId: String,
    @SerialName("revoked_tokens_count") val revokedTokensCount: Int,
    @SerialName("user_id") val userId: Int? = null,
    @SerialName("application_id") val applicationId: Int,
    @SerialName("application_name") val applicationName: String? = null,
    @SerialName("bot_id") val botId: Int? = null,
    @SerialName("bot_name") val botName: String? = null,
) : AuditEventDetailsUnion

@Serializable
data class AuditDetailsDeviceAuthorizationApproved(
    @SerialName("client_id") val clientId: String,
    val scopes: List<String>,
    @SerialName("device_name") val deviceName: String? = null,
    @SerialName("application_id") val applicationId: Int? = null,
    @SerialName("application_name") val applicationName: String? = null,
    @SerialName("device_grant_id") val deviceGrantId: Int,
    @SerialName("token_kind") val tokenKind: String? = null,
) : AuditEventDetailsUnion

@Serializable
data class AuditDetailsDeviceAuthorizationDenied(
    @SerialName("client_id") val clientId: String,
    val scopes: List<String>,
    @SerialName("device_name") val deviceName: String? = null,
    @SerialName("application_id") val applicationId: Int? = null,
    @SerialName("device_grant_id") val deviceGrantId: Int,
    @SerialName("token_kind") val tokenKind: String? = null,
) : AuditEventDetailsUnion

@Serializable
data class AuditDetailsVideoCallStarted(
    @SerialName("chat_id") val chatId: Int,
    @SerialName("started_message_id") val startedMessageId: Int? = null,
) : AuditEventDetailsUnion

@Serializable
data class AuditDetailsVideoCallFinished(
    @SerialName("chat_id") val chatId: Int,
    @SerialName("started_message_id") val startedMessageId: Int? = null,
    val duration: Int? = null,
    @SerialName("max_members_count") val maxMembersCount: Int,
) : AuditEventDetailsUnion

@Serializable
data class AuditDetailsVideoCallRecording(
    @SerialName("chat_id") val chatId: Int,
    @SerialName("started_message_id") val startedMessageId: Int? = null,
    @SerialName("recording_id") val recordingId: Int,
    @SerialName("file_id") val fileId: Int,
    val duration: Int,
    val size: Long,
) : AuditEventDetailsUnion

@Serializable
data class AuditDetailsBotOAuthClientSecretRotated(
    @SerialName("bot_id") val botId: Int,
    @SerialName("actor_id") val actorId: Int? = null,
    @SerialName("client_id") val clientId: String,
    @SerialName("application_id") val applicationId: Int? = null,
    @SerialName("application_name") val applicationName: String? = null,
    @SerialName("bot_name") val botName: String? = null,
    @SerialName("webhook_id") val webhookId: Int? = null,
    val scopes: List<String>? = null,
    @SerialName("access_token_id") val accessTokenId: Int? = null,
    @SerialName("access_token_preview") val accessTokenPreview: String? = null,
) : AuditEventDetailsUnion

@Serializable
data class AuditDetailsBotOAuthClientDisabled(
    @SerialName("bot_id") val botId: Int,
    @SerialName("actor_id") val actorId: Int? = null,
    @SerialName("client_id") val clientId: String,
    @SerialName("deleted_access_tokens_count") val deletedAccessTokensCount: Int,
    @SerialName("deleted_access_grants_count") val deletedAccessGrantsCount: Int,
    @SerialName("application_id") val applicationId: Int? = null,
    @SerialName("application_name") val applicationName: String? = null,
    @SerialName("bot_name") val botName: String? = null,
    @SerialName("webhook_id") val webhookId: Int? = null,
    val scopes: List<String>? = null,
    @SerialName("access_token_id") val accessTokenId: Int? = null,
    @SerialName("access_token_preview") val accessTokenPreview: String? = null,
) : AuditEventDetailsUnion

@Serializable
data class AuditDetailsToken(
    @SerialName("token_kind") val tokenKind: String,
    @SerialName("token_name") val tokenName: String? = null,
    @SerialName("resource_owner_id") val resourceOwnerId: Int,
    val scopes: List<String>,
    @SerialName("access_token_id") val accessTokenId: Int,
    @SerialName("access_token_preview") val accessTokenPreview: String? = null,
    @SerialName("application_id") val applicationId: Int? = null,
    @SerialName("application_name") val applicationName: String? = null,
    @SerialName("client_id") val clientId: String? = null,
    @SerialName("bot_id") val botId: Int? = null,
    @SerialName("bot_name") val botName: String? = null,
    @SerialName("device_name") val deviceName: String? = null,
    @SerialName("actor_id") val actorId: Int? = null,
    @SerialName("webhook_id") val webhookId: Int? = null,
    @SerialName("user_id") val userId: Int? = null,
    val source: String? = null,
    val reason: String? = null,
    val automatic: Boolean? = null,
) : AuditEventDetailsUnion

@Serializable
data class AuditDetailsBotTokenUpdated(
    @SerialName("token_kind") val tokenKind: String,
    @SerialName("token_name") val tokenName: String? = null,
    @SerialName("resource_owner_id") val resourceOwnerId: Int,
    @SerialName("current_scopes") val currentScopes: List<String>,
    @SerialName("bot_id") val botId: Int? = null,
    @SerialName("actor_id") val actorId: Int? = null,
    @SerialName("access_token_id") val accessTokenId: Int,
    @SerialName("access_token_preview") val accessTokenPreview: String? = null,
    @SerialName("application_id") val applicationId: Int? = null,
    @SerialName("application_name") val applicationName: String? = null,
    @SerialName("client_id") val clientId: String? = null,
    @SerialName("bot_name") val botName: String? = null,
    @SerialName("webhook_id") val webhookId: Int,
    val name: AuditDetailsTokenNameChange? = null,
    val scopes: AuditDetailsTokenScopesChange? = null,
) : AuditEventDetailsUnion

@Serializable
data class AuditDetailsUserLoginQr(
    val method: String,
    @SerialName("login_grant_id") val loginGrantId: String,
) : AuditEventDetailsUnion

@Serializable
data class AuditDetailsLoginGrantCreated(
    @SerialName("login_grant_id") val loginGrantId: String,
) : AuditEventDetailsUnion

@Serializable
data class AuditDetailsLoginGrantApproved(
    @SerialName("login_grant_id") val loginGrantId: String,
    val device: AuditLoginGrantDevice,
) : AuditEventDetailsUnion

@Serializable
data class AuditDetailsLoginGrantDenied(
    @SerialName("login_grant_id") val loginGrantId: String,
    val device: AuditLoginGrantDevice,
    val reason: AuditLoginGrantDenyReason,
) : AuditEventDetailsUnion

@Serializable
data class AuditDetailsAppDevices(
    @SerialName("app_id") val appId: String,
    val devices: List<String>? = null,
    val device: String? = null,
) : AuditEventDetailsUnion

@Serializable
data class AuditDetailsAppCall(
    @SerialName("actor_id") val actorId: String,
    @SerialName("initiator_id") val initiatorId: String,
    val via: String,
    val function: String,
    val method: String,
    val target: String,
    val allowed: Boolean,
    val outcome: AuditAppCallOutcome? = null,
    @SerialName("error_code") val errorCode: String? = null,
) : AuditEventDetailsUnion

@Serializable
sealed interface ViewBlockUnion {
    val type: String
}

@Serializable
@SerialName("header")
data class ViewBlockHeader(
    override val type: String = "header",
    val text: String,
) : ViewBlockUnion

@Serializable
@SerialName("plain_text")
data class ViewBlockPlainText(
    override val type: String = "plain_text",
    val text: String,
) : ViewBlockUnion

@Serializable
@SerialName("markdown")
data class ViewBlockMarkdown(
    override val type: String = "markdown",
    val text: String,
) : ViewBlockUnion

@Serializable
@SerialName("divider")
data class ViewBlockDivider(
    override val type: String = "divider",
) : ViewBlockUnion

@Serializable
@SerialName("input")
data class ViewBlockInput(
    override val type: String = "input",
    val name: String,
    val label: String,
    val placeholder: String? = null,
    val multiline: Boolean? = null,
    @SerialName("initial_value") val initialValue: String? = null,
    @SerialName("min_length") val minLength: Int? = null,
    @SerialName("max_length") val maxLength: Int? = null,
    val required: Boolean? = null,
    val hint: String? = null,
) : ViewBlockUnion

@Serializable
@SerialName("select")
data class ViewBlockSelect(
    override val type: String = "select",
    val name: String,
    val label: String,
    val options: List<ViewBlockSelectOption>,
    val required: Boolean? = null,
    val hint: String? = null,
) : ViewBlockUnion

@Serializable
@SerialName("radio")
data class ViewBlockRadio(
    override val type: String = "radio",
    val name: String,
    val label: String,
    val options: List<ViewBlockSelectableOption>,
    val required: Boolean? = null,
    val hint: String? = null,
) : ViewBlockUnion

@Serializable
@SerialName("checkbox")
data class ViewBlockCheckbox(
    override val type: String = "checkbox",
    val name: String,
    val label: String,
    val options: List<ViewBlockCheckboxOption>,
    val required: Boolean? = null,
    val hint: String? = null,
) : ViewBlockUnion

@Serializable
@SerialName("date")
data class ViewBlockDate(
    override val type: String = "date",
    val name: String,
    val label: String,
    @SerialName("initial_date") val initialDate: String? = null,
    val required: Boolean? = null,
    val hint: String? = null,
) : ViewBlockUnion

@Serializable
@SerialName("time")
data class ViewBlockTime(
    override val type: String = "time",
    val name: String,
    val label: String,
    @SerialName("initial_time") val initialTime: String? = null,
    val required: Boolean? = null,
    val hint: String? = null,
) : ViewBlockUnion

@Serializable
@SerialName("file_input")
data class ViewBlockFileInput(
    override val type: String = "file_input",
    val name: String,
    val label: String,
    val filetypes: List<String>? = null,
    @SerialName("max_files") val maxFiles: Int? = null,
    val required: Boolean? = null,
    val hint: String? = null,
) : ViewBlockUnion

@Serializable(with = WebhookPayloadUnionSerializer::class)
sealed interface WebhookPayloadUnion {
    val type: String
}

object WebhookPayloadUnionSerializer : KSerializer<WebhookPayloadUnion> {
    override val descriptor = buildClassSerialDescriptor("WebhookPayloadUnion")

    override fun serialize(encoder: Encoder, value: WebhookPayloadUnion) {
        val jsonEncoder = encoder as? JsonEncoder ?: error("WebhookPayloadUnionSerializer only supports JSON")
        when (value) {
            is MessageWebhookPayload -> jsonEncoder.encodeSerializableValue(MessageWebhookPayload.serializer(), value)
            is ReactionWebhookPayload -> jsonEncoder.encodeSerializableValue(ReactionWebhookPayload.serializer(), value)
            is ButtonWebhookPayload -> jsonEncoder.encodeSerializableValue(ButtonWebhookPayload.serializer(), value)
            is ViewSubmitWebhookPayload -> jsonEncoder.encodeSerializableValue(ViewSubmitWebhookPayload.serializer(), value)
            is ChatMemberWebhookPayload -> jsonEncoder.encodeSerializableValue(ChatMemberWebhookPayload.serializer(), value)
            is CompanyMemberWebhookPayload -> jsonEncoder.encodeSerializableValue(CompanyMemberWebhookPayload.serializer(), value)
            is LinkSharedWebhookPayload -> jsonEncoder.encodeSerializableValue(LinkSharedWebhookPayload.serializer(), value)
            is VideoCallWebhookPayload -> jsonEncoder.encodeSerializableValue(VideoCallWebhookPayload.serializer(), value)
        }
    }

    override fun deserialize(decoder: Decoder): WebhookPayloadUnion {
        val jsonDecoder = decoder as? JsonDecoder ?: error("WebhookPayloadUnionSerializer only supports JSON")
        val element = jsonDecoder.decodeJsonElement()
        val type = element.jsonObject["type"]?.jsonPrimitive?.contentOrNull
        val event = element.jsonObject["event"]?.jsonPrimitive?.contentOrNull
        return when {
            type == "message" && event == "link_shared" -> jsonDecoder.json.decodeFromJsonElement(LinkSharedWebhookPayload.serializer(), element)
            type == "message" -> jsonDecoder.json.decodeFromJsonElement(MessageWebhookPayload.serializer(), element)
            type == "reaction" -> jsonDecoder.json.decodeFromJsonElement(ReactionWebhookPayload.serializer(), element)
            type == "button" -> jsonDecoder.json.decodeFromJsonElement(ButtonWebhookPayload.serializer(), element)
            type == "view" -> jsonDecoder.json.decodeFromJsonElement(ViewSubmitWebhookPayload.serializer(), element)
            type == "chat_member" -> jsonDecoder.json.decodeFromJsonElement(ChatMemberWebhookPayload.serializer(), element)
            type == "company_member" -> jsonDecoder.json.decodeFromJsonElement(CompanyMemberWebhookPayload.serializer(), element)
            type == "video_call" -> jsonDecoder.json.decodeFromJsonElement(VideoCallWebhookPayload.serializer(), element)
            else -> error("Unknown WebhookPayloadUnion type: $type")
        }
    }
}

@Serializable
@SerialName("message")
data class MessageWebhookPayload(
    override val type: String = "message",
    val id: Int,
    val event: WebhookEventType,
    @SerialName("entity_type") val entityType: MessageEntityType,
    @SerialName("entity_id") val entityId: Int,
    val content: String,
    @SerialName("user_id") val userId: Int,
    @Serializable(with = OffsetDateTimeSerializer::class) @SerialName("created_at") val createdAt: OffsetDateTime,
    @Serializable(with = OffsetDateTimeSerializer::class) @SerialName("changed_at") val changedAt: OffsetDateTime? = null,
    val url: String,
    @SerialName("chat_id") val chatId: Int,
    @SerialName("parent_message_id") val parentMessageId: Int? = null,
    val thread: WebhookMessageThread? = null,
    val source: MessageSource? = null,
    val application: MessageApplication? = null,
    @SerialName("webhook_timestamp") val webhookTimestamp: Int,
) : WebhookPayloadUnion

@Serializable
@SerialName("reaction")
data class ReactionWebhookPayload(
    override val type: String = "reaction",
    val event: ReactionEventType,
    @SerialName("chat_id") val chatId: Int? = null,
    @SerialName("message_id") val messageId: Int,
    val code: String,
    val name: String,
    @SerialName("user_id") val userId: Int,
    @Serializable(with = OffsetDateTimeSerializer::class) @SerialName("created_at") val createdAt: OffsetDateTime,
    @SerialName("webhook_timestamp") val webhookTimestamp: Int,
) : WebhookPayloadUnion

@Serializable
@SerialName("button")
data class ButtonWebhookPayload(
    override val type: String = "button",
    @SerialName("message_id") val messageId: Int,
    @SerialName("trigger_id") val triggerId: String,
    val data: String,
    @SerialName("user_id") val userId: Int,
    @SerialName("chat_id") val chatId: Int,
    @SerialName("webhook_timestamp") val webhookTimestamp: Int,
) : WebhookPayloadUnion {
    val event: String = "click"
}

@Serializable
@SerialName("view")
data class ViewSubmitWebhookPayload(
    override val type: String = "view",
    @SerialName("callback_id") val callbackId: String? = null,
    @SerialName("private_metadata") val privateMetadata: String? = null,
    @SerialName("chat_id") val chatId: Int? = null,
    @SerialName("user_id") val userId: Int,
    @SerialName("view_id") val viewId: String,
    @SerialName("submit_id") val submitId: String,
    val data: Map<String, JsonElement>,
    @SerialName("webhook_timestamp") val webhookTimestamp: Int,
) : WebhookPayloadUnion {
    val event: String = "submit"
}

@Serializable
@SerialName("chat_member")
data class ChatMemberWebhookPayload(
    override val type: String = "chat_member",
    val event: MemberEventType,
    @SerialName("chat_id") val chatId: Int,
    @SerialName("thread_id") val threadId: Int? = null,
    @SerialName("user_ids") val userIds: List<Int>,
    @Serializable(with = OffsetDateTimeSerializer::class) @SerialName("created_at") val createdAt: OffsetDateTime,
    @SerialName("webhook_timestamp") val webhookTimestamp: Int,
) : WebhookPayloadUnion

@Serializable
@SerialName("company_member")
data class CompanyMemberWebhookPayload(
    override val type: String = "company_member",
    val event: UserEventType,
    @SerialName("user_ids") val userIds: List<Int>,
    @Serializable(with = OffsetDateTimeSerializer::class) @SerialName("created_at") val createdAt: OffsetDateTime,
    @SerialName("webhook_timestamp") val webhookTimestamp: Int,
) : WebhookPayloadUnion

@Serializable
@SerialName("message")
data class LinkSharedWebhookPayload(
    override val type: String = "message",
    @SerialName("chat_id") val chatId: Int,
    @SerialName("message_id") val messageId: Int,
    val links: List<WebhookLink>,
    @SerialName("user_id") val userId: Int,
    @SerialName("entity_type") val entityType: MessageEntityType,
    @SerialName("entity_id") val entityId: Int? = null,
    val thread: WebhookMessageThread? = null,
    val source: MessageSource? = null,
    val application: MessageApplication? = null,
    @Serializable(with = OffsetDateTimeSerializer::class) @SerialName("created_at") val createdAt: OffsetDateTime,
    @SerialName("webhook_timestamp") val webhookTimestamp: Int,
) : WebhookPayloadUnion {
    val event: String = "link_shared"
}

@Serializable
@SerialName("video_call")
data class VideoCallWebhookPayload(
    override val type: String = "video_call",
    val event: VideoCallEventType,
    @SerialName("video_room_id") val videoRoomId: Int,
    @SerialName("chat_id") val chatId: Int,
    @SerialName("owner_id") val ownerId: Int,
    val thread: WebhookVideoCallThread? = null,
    @Serializable(with = OffsetDateTimeSerializer::class) @SerialName("started_at") val startedAt: OffsetDateTime? = null,
    @Serializable(with = OffsetDateTimeSerializer::class) @SerialName("finished_at") val finishedAt: OffsetDateTime? = null,
    val duration: Int? = null,
    val members: List<WebhookVideoCallMember>? = null,
    @SerialName("recording_id") val recordingId: Int? = null,
    @SerialName("file_id") val fileId: Int? = null,
    val url: String? = null,
    val size: Long? = null,
    @SerialName("webhook_timestamp") val webhookTimestamp: Int,
) : WebhookPayloadUnion

/**
 * Скоупы токена в записях до 7 октября 2026 года: массив у bot_token_created, объект с полями `previous` и `new` у bot_token_updated, если скоупы передали в запросе.
 */
@Serializable(with = AuditDetailsBotScopesValueSerializer::class)
sealed interface AuditDetailsBotScopesValue {
    data class StringList(val value: kotlin.collections.List<kotlin.String>) : AuditDetailsBotScopesValue
    data class AuditDetailsTokenScopesChange(val value: com.pachca.sdk.AuditDetailsTokenScopesChange) : AuditDetailsBotScopesValue
}

object AuditDetailsBotScopesValueSerializer : KSerializer<AuditDetailsBotScopesValue> {
    override val descriptor = buildClassSerialDescriptor("AuditDetailsBotScopesValue")

    override fun serialize(encoder: Encoder, value: AuditDetailsBotScopesValue) {
        val jsonEncoder = encoder as? JsonEncoder ?: error("AuditDetailsBotScopesValueSerializer only supports JSON")
        val element = when (value) {
            is AuditDetailsBotScopesValue.StringList -> jsonEncoder.json.encodeToJsonElement(value.value)
            is AuditDetailsBotScopesValue.AuditDetailsTokenScopesChange -> jsonEncoder.json.encodeToJsonElement(value.value)
        }
        jsonEncoder.encodeJsonElement(element)
    }

    override fun deserialize(decoder: Decoder): AuditDetailsBotScopesValue {
        val jsonDecoder = decoder as? JsonDecoder ?: error("AuditDetailsBotScopesValueSerializer only supports JSON")
        val element = jsonDecoder.decodeJsonElement()
        val json = jsonDecoder.json
        return when {
            element is JsonArray -> AuditDetailsBotScopesValue.StringList(json.decodeFromJsonElement<kotlin.collections.List<kotlin.String>>(element))
            element is JsonObject -> AuditDetailsBotScopesValue.AuditDetailsTokenScopesChange(json.decodeFromJsonElement<com.pachca.sdk.AuditDetailsTokenScopesChange>(element))
            else -> throw SerializationException("AuditDetailsBotScopesValue takes StringList or AuditDetailsTokenScopesChange, got $element")
        }
    }
}

@Serializable
data class AccessTokenInfo(
    val id: Long,
    val token: String,
    val name: String? = null,
    @SerialName("user_id") val userId: Long,
    val scopes: List<OAuthScope>,
    @Serializable(with = OffsetDateTimeSerializer::class) @SerialName("created_at") val createdAt: OffsetDateTime,
    @Serializable(with = OffsetDateTimeSerializer::class) @SerialName("revoked_at") val revokedAt: OffsetDateTime? = null,
    @SerialName("expires_in") val expiresIn: Int? = null,
    @Serializable(with = OffsetDateTimeSerializer::class) @SerialName("last_used_at") val lastUsedAt: OffsetDateTime? = null,
    @Serializable(with = OffsetDateTimeSerializer::class) @SerialName("authorized_at") val authorizedAt: OffsetDateTime? = null,
)

@Serializable
data class AddMembersRequest(
    @SerialName("member_ids") val memberIds: List<Int>,
    val silent: Boolean? = false,
)

@Serializable
data class AddTagsRequest(
    @SerialName("group_tag_ids") val groupTagIds: List<Int>,
)

@Serializable
data class ApiError(
    val errors: List<ApiErrorItem>,
    /** HTTP status code of the answer, set by the client. An empty body or one that is not JSON leaves errors empty. */
    @Transient val statusCode: Int? = null,
) : Exception()
 {
    override val message: String
        get() = when {
            errors.isEmpty() -> if (statusCode != null) "HTTP $statusCode" else "api error"
            errors.size == 1 -> errors[0].message
            else -> "Errors: " + errors.joinToString("; ") { it.message }
        }
}

@Serializable
data class ApiErrorItem(
    val key: String,
    val value: JsonElement? = null,
    val message: String,
    val code: ValidationErrorCode,
    val payload: Map<String, JsonElement>? = null,
)

@Serializable
data class AppAccess(
    val rules: List<AppAudienceRule>? = null,
)

@Serializable
data class AppAccessRequest(
    val rules: List<AppAudienceRule>? = null,
)

@Serializable
data class AppAudience(
    val key: String,
    val name: String,
    val docs: String,
    val rules: List<AppAudienceRule>,
)

@Serializable
data class AppAudienceRequest(
    val rules: List<AppAudienceRule>,
)

@Serializable
data class AppBotConnection(
    val name: String,
    @SerialName("app_id") val appId: String,
    @SerialName("app_name") val appName: String,
    @SerialName("bot_id") val botId: Long? = null,
    @SerialName("bot_name") val botName: String? = null,
    val scopes: List<String>,
    @SerialName("declared_scopes") val declaredScopes: List<String>,
    val active: Boolean,
    @Serializable(with = OffsetDateTimeSerializer::class) @SerialName("created_at") val createdAt: OffsetDateTime? = null,
    @Serializable(with = OffsetDateTimeSerializer::class) @SerialName("revoked_at") val revokedAt: OffsetDateTime? = null,
    @Serializable(with = OffsetDateTimeSerializer::class) @SerialName("last_used_at") val lastUsedAt: OffsetDateTime? = null,
    val functions: List<String>,
    val affected: List<AppFunctionRef>,
    val history: List<AppBotEvent>,
)

@Serializable
data class AppBotEvent(
    val action: AppBotAction,
    val at: Long,
    val scopes: List<String>? = null,
    @SerialName("actor_id") val actorId: Long? = null,
    @SerialName("actor_name") val actorName: String? = null,
)

@Serializable
data class AppBotRequest(
    @SerialName("bot_id") val botId: Long,
    val scopes: List<String>,
)

@Serializable
data class AppConnector(
    val name: String,
    val hosts: List<String>,
    val scopes: List<String>,
    val configured: Boolean,
    val enabled: Boolean,
    @SerialName("redirect_uri") val redirectUri: String,
)

@Serializable
data class AppConnectorRequest(
    @SerialName("authorize_url") val authorizeUrl: String,
    @SerialName("token_url") val tokenUrl: String,
    @SerialName("client_id") val clientId: String,
    @SerialName("client_secret") val clientSecret: String,
)

@Serializable
data class AppConsentRequired(
    val hash: String,
    val items: List<AppPermissionItem>,
    val entries: List<AppEntry>,
    val diff: List<AppEntryDiff>,
    val migrations: List<String>,
    val queue: List<AppQueueImpact>,
    val affected: List<AppConsumerImpact>,
    val warnings: List<String>,
)

@Serializable
data class AppConsumerImpact(
    @SerialName("app_id") val appId: String,
    @SerialName("app_name") val appName: String,
    val fn: String,
    @SerialName("target_fn") val targetFn: String,
    @SerialName("as") val `as`: AppCallSide,
    val reason: String,
    @SerialName("new_scopes") val newScopes: List<String>,
    @SerialName("new_connectors") val newConnectors: List<String>,
)

@Serializable
data class AppContractConnector(
    @SerialName("app_id") val appId: String,
    val name: String,
    val scopes: List<String>,
)

@Serializable
data class AppCreateRequest(
    val name: String,
    val id: String? = null,
)

@Serializable
data class AppDependencies(
    val data: List<AppDependency>,
    val versions: List<AppVersionActivity>,
)

@Serializable
data class AppDependency(
    @SerialName("app_id") val appId: String,
    @SerialName("app_name") val appName: String,
    val direction: AppDependencyDirection,
    val fn: String,
    val step: String? = null,
    @SerialName("target_fn") val targetFn: String,
    val via: AppCallSide,
    val compatible: Boolean,
)

@Serializable
data class AppEntry(
    val fn: String,
    val kind: AppEntryKind,
    val match: AppEntryMatch? = null,
    val rights: AppEntryRights,
)

@Serializable
data class AppEntryDiff(
    val fn: String,
    val status: AppEntryChange,
    val match: AppEntryMatch? = null,
    val added: AppEntryRights? = null,
    val removed: AppEntryRights? = null,
)

@Serializable
data class AppEntryMatch(
    val event: String,
    val data: String? = null,
    @SerialName("callback_id") val callbackId: String? = null,
    val addressing: List<String>? = null,
)

@Serializable
data class AppEntryRights(
    val callers: List<String>? = null,
    val audiences: List<String>? = null,
    val read: List<String>? = null,
    val write: List<String>? = null,
    val files: List<String>? = null,
    val bot: List<String>? = null,
    val user: List<String>? = null,
    val fetch: List<String>? = null,
    val apps: List<String>? = null,
    val bots: List<String>? = null,
    val schedules: List<String>? = null,
    val reaches: List<String>? = null,
)

@Serializable
data class AppFunction(
    val fn: String,
    val kind: AppFunctionKind,
    val docs: String? = null,
    val args: Map<String, JsonElement>? = null,
    val returns: Map<String, JsonElement>? = null,
    val errors: List<String>? = null,
    @SerialName("consent_required") val consentRequired: Boolean? = null,
)

@Serializable
data class AppFunctionCallRequest(
    val args: Map<String, JsonElement>? = null,
    @SerialName("idempotency_key") val idempotencyKey: String? = null,
)

@Serializable
data class AppFunctionCallers(
    val ui: Boolean,
    val api: Boolean,
)

@Serializable
data class AppFunctionContract(
    val fn: String,
    val kind: AppFunctionKind,
    val docs: String,
    val args: Map<String, JsonElement>? = null,
    val returns: Map<String, JsonElement>? = null,
    val errors: List<String>? = null,
    val callers: AppFunctionCallers,
    val audiences: List<String>,
    val scopes: List<String>? = null,
    val connectors: List<AppContractConnector>? = null,
    @SerialName("requires_user") val requiresUser: Boolean? = null,
    @SerialName("requires_direct_user") val requiresDirectUser: Boolean? = null,
)

@Serializable
data class AppFunctionError(
    val errors: List<AppFunctionErrorItem>,
)

@Serializable
data class AppFunctionErrorItem(
    val key: String,
    val value: JsonElement? = null,
    val message: String,
    val payload: Map<String, JsonElement>? = null,
    val code: String,
)

@Serializable
data class AppFunctionRef(
    @SerialName("app_id") val appId: String,
    @SerialName("app_name") val appName: String,
    val fn: String,
)

@Serializable
data class AppLimits(
    @SerialName("args_bytes") val argsBytes: Long,
    @SerialName("result_bytes") val resultBytes: Long,
    @SerialName("fetch_request_bytes") val fetchRequestBytes: Long,
    @SerialName("fetch_response_bytes") val fetchResponseBytes: Long,
    @SerialName("call_timeout_ms") val callTimeoutMs: Long,
    @SerialName("job_timeout_ms") val jobTimeoutMs: Long,
    @SerialName("jobs_per_app") val jobsPerApp: Long,
    @SerialName("job_calls") val jobCalls: Long,
    @SerialName("job_depth") val jobDepth: Long,
    val source: Map<String, AppLimitSource>,
)

@Serializable
data class AppLogEntry(
    @Serializable(with = OffsetDateTimeSerializer::class) val time: OffsetDateTime,
    val kind: AppLogKind,
    val text: String,
    val allowed: Boolean,
    val reason: String? = null,
    val actor: String? = null,
    @SerialName("actor_name") val actorName: String? = null,
    val via: String? = null,
    @SerialName("via_name") val viaName: String? = null,
    val initiator: String? = null,
    @SerialName("initiator_name") val initiatorName: String? = null,
)

@Serializable
data class AppPermissionItem(
    val kind: AppPermissionKind,
    val text: String,
    val scope: String? = null,
    val new: Boolean? = null,
    val removed: Boolean? = null,
)

@Serializable
data class AppQueueImpact(
    @SerialName("entry_fn") val entryFn: String? = null,
    val fn: String,
    val step: String? = null,
    val count: Int,
    val reason: String,
)

@Serializable
data class AppRelease(
    val preview: Boolean? = null,
    val version: Int,
    val hash: String,
    val approve: String? = null,
    val items: List<AppPermissionItem>,
    val entries: List<AppEntry>? = null,
    val diff: List<AppEntryDiff>? = null,
    val migrations: List<String>,
    val warnings: List<String>,
    val queue: List<AppQueueImpact>,
    val affected: List<AppConsumerImpact>,
)

@Serializable
data class AppSchedule(
    val id: String,
    @SerialName("app_id") val appId: String,
    @SerialName("app_name") val appName: String,
    val name: String,
    val description: String? = null,
    val fn: String,
    @SerialName("as") val `as`: AppCallSide,
    @SerialName("user_id") val userId: String? = null,
    val state: AppScheduleState,
    val at: Long? = null,
    val delay: Long? = null,
    val interval: Long? = null,
    val cron: String? = null,
    @SerialName("expires_at") val expiresAt: Long? = null,
    @SerialName("next_at") val nextAt: Long? = null,
    @SerialName("scheduled_at") val scheduledAt: Long? = null,
    @SerialName("started_at") val startedAt: Long? = null,
    val error: String? = null,
    val scopes: List<String>,
    val run: AppScheduleCurrentRun? = null,
    val history: List<AppScheduleRun>,
)

@Serializable
data class AppScheduleCall(
    @SerialName("app_id") val appId: String? = null,
    @SerialName("app_name") val appName: String? = null,
    val fn: String,
    val state: AppScheduleCallState,
)

@Serializable
data class AppScheduleCurrentRun(
    val id: String,
    val state: AppScheduleRunState,
    val phase: AppScheduleRunPhase? = null,
    val step: String? = null,
    @SerialName("scheduled_at") val scheduledAt: Long,
    @SerialName("started_at") val startedAt: Long? = null,
)

@Serializable
data class AppScheduleRun(
    val id: String,
    val state: AppScheduleRunState,
    @SerialName("scheduled_at") val scheduledAt: Long,
    @SerialName("started_at") val startedAt: Long? = null,
    val error: String? = null,
    val result: String? = null,
    val steps: List<AppScheduleStep>,
    val calls: List<AppScheduleCall>,
)

@Serializable
data class AppScheduleStep(
    val id: String,
    val step: String? = null,
    val fn: String,
    val type: AppScheduleStepType,
    val state: AppScheduleStepState,
    val attempt: Int,
    @SerialName("scheduled_at") val scheduledAt: Long? = null,
    @SerialName("started_at") val startedAt: Long? = null,
    @SerialName("finished_at") val finishedAt: Long? = null,
    val error: String? = null,
)

@Serializable
data class AppSecret(
    val name: String,
    val declared: Boolean,
    val set: Boolean,
)

@Serializable
data class AppSecretRequest(
    val value: String,
)

@Serializable
data class AppSource(
    val version: Int,
    val files: Map<String, String>,
)

@Serializable
data class AppUpdateRequest(
    val name: String? = null,
    val icon: String? = null,
    val listed: Boolean? = null,
)

@Serializable
data class AppVersionActivity(
    val version: Int,
    val active: Int,
    val current: Boolean,
)

@Serializable
data class AppVersionRequest(
    val code: String,
    val app: Map<String, JsonElement>,
    val schema: Map<String, JsonElement>,
    val static: Map<String, String>,
    val source: Map<String, String>? = null,
    @SerialName("base_version") val baseVersion: Int,
    val approve: String? = null,
    val force: Boolean? = null,
    val preview: Boolean? = null,
)

@Serializable
data class AuditDetailsTokenNameChange(
    val previous: String? = null,
    val new: String? = null,
)

@Serializable
data class AuditDetailsTokenScopesChange(
    val previous: List<String>,
    val new: List<String>,
)

@Serializable
data class AuditEvent(
    val id: String,
    @Serializable(with = OffsetDateTimeSerializer::class) @SerialName("created_at") val createdAt: OffsetDateTime,
    @SerialName("event_key") val eventKey: AuditEventKey,
    @SerialName("entity_id") val entityId: String,
    @SerialName("entity_type") val entityType: String,
    @SerialName("actor_id") val actorId: String,
    @SerialName("actor_type") val actorType: String,
    val details: AuditEventDetailsUnion,
    @SerialName("ip_address") val ipAddress: String? = null,
    @SerialName("user_agent") val userAgent: String? = null,
)

@Serializable
data class AuditLoginGrantDevice(
    val name: String,
    val platform: AuditLoginGrantDevicePlatform,
    @SerialName("os_version") val osVersion: String? = null,
    @SerialName("app_version") val appVersion: String? = null,
)

@Serializable
data class AvatarData(
    @SerialName("image_url") val imageUrl: String,
)

@Serializable
data class BotAccessToken(
    val id: Long,
    val token: String,
    val name: String? = null,
    @SerialName("user_id") val userId: Long,
    val scopes: List<String>,
    @Serializable(with = OffsetDateTimeSerializer::class) @SerialName("created_at") val createdAt: OffsetDateTime,
    @Serializable(with = OffsetDateTimeSerializer::class) @SerialName("revoked_at") val revokedAt: OffsetDateTime? = null,
    @SerialName("expires_in") val expiresIn: Int? = null,
    @Serializable(with = OffsetDateTimeSerializer::class) @SerialName("last_used_at") val lastUsedAt: OffsetDateTime? = null,
    @Serializable(with = OffsetDateTimeSerializer::class) @SerialName("authorized_at") val authorizedAt: OffsetDateTime? = null,
)

@Serializable
data class BotCreateRequestWebhook(
    val name: String,
    val nickname: String? = null,
    @SerialName("outgoing_url") val outgoingUrl: String? = null,
    val events: List<BotEventName>? = null,
    @SerialName("trigger_on") val triggerOn: BotTriggerOn? = BotTriggerOn.COMMANDS,
    val commands: List<String>? = null,
    val scopes: List<String>? = null,
    val template: String? = null,
    @SerialName("template_engine") val templateEngine: BotTemplateEngine? = null,
    @SerialName("challenge_key") val challengeKey: String? = null,
    @SerialName("link_preview_enabled") val linkPreviewEnabled: Boolean? = true,
    @SerialName("ignore_self_messages") val ignoreSelfMessages: Boolean? = false,
    @SerialName("events_history_enabled") val eventsHistoryEnabled: Boolean? = false,
    @SerialName("who_can_add") val whoCanAdd: BotWhoCanAdd? = BotWhoCanAdd.CREATOR,
    @SerialName("can_edit") val canEdit: List<BotCanEdit>? = null,
    @SerialName("single_chat") val singleChat: Boolean? = false,
    val kind: BotWebhookKind? = null,
    @SerialName("unfurl_domains") val unfurlDomains: List<String>? = null,
)

@Serializable
data class BotCreateRequest(
    val empty: Boolean? = false,
    val webhook: BotCreateRequestWebhook,
    @SerialName("oauth_client") val oauthClient: BotOAuthClientRequest? = null,
    val promo: BotPromoRequest? = null,
)

@Serializable
data class BotCreateResponse(
    val id: Int,
    val name: String,
    val nickname: String,
    @SerialName("avatar_url") val avatarUrl: String? = null,
    @SerialName("creator_id") val creatorId: Int? = null,
    @Serializable(with = OffsetDateTimeSerializer::class) @SerialName("created_at") val createdAt: OffsetDateTime,
    @SerialName("authorized_users_count") val authorizedUsersCount: Int,
    @Serializable(with = OffsetDateTimeSerializer::class) @SerialName("last_used_at") val lastUsedAt: OffsetDateTime? = null,
    val webhook: BotWebhook,
    @SerialName("oauth_client_enabled") val oauthClientEnabled: Boolean,
    @SerialName("oauth_client") val oauthClient: BotOAuthClient? = null,
    val promo: BotPromo? = null,
    val permissions: BotPermissions,
    @SerialName("client_secret") val clientSecret: String? = null,
    @SerialName("access_token") val accessToken: String? = null,
)

@Serializable
data class BotOAuthClient(
    @SerialName("client_id") val clientId: String,
    @SerialName("client_secret_preview") val clientSecretPreview: String,
    val confidential: Boolean,
    @SerialName("redirect_uris") val redirectUris: List<String>,
    val scopes: List<String>,
)

@Serializable
data class BotOAuthClientRequest(
    val confidential: Boolean? = null,
    @SerialName("redirect_uris") val redirectUris: List<String>? = null,
    val scopes: List<String>? = null,
)

@Serializable
data class BotPermissions(
    @SerialName("update_oauth_client") val updateOauthClient: Boolean,
    @SerialName("recreate_token") val recreateToken: Boolean,
    val destroy: Boolean,
)

@Serializable
data class BotPromo(
    val description: String? = null,
    val published: Boolean,
    @SerialName("promo_images") val promoImages: List<BotPromoImage>,
)

@Serializable
data class BotPromoImage(
    val key: String,
    val url: String,
)

@Serializable
data class BotPromoRequest(
    val description: String? = null,
    val published: Boolean? = null,
    @SerialName("promo_images") val promoImages: List<String>? = null,
)

@Serializable
data class BotResponse(
    val id: Int,
    val name: String,
    val nickname: String,
    @SerialName("avatar_url") val avatarUrl: String? = null,
    @SerialName("creator_id") val creatorId: Int? = null,
    @Serializable(with = OffsetDateTimeSerializer::class) @SerialName("created_at") val createdAt: OffsetDateTime,
    @SerialName("authorized_users_count") val authorizedUsersCount: Int,
    @Serializable(with = OffsetDateTimeSerializer::class) @SerialName("last_used_at") val lastUsedAt: OffsetDateTime? = null,
    val webhook: BotWebhook,
    @SerialName("oauth_client_enabled") val oauthClientEnabled: Boolean,
    @SerialName("oauth_client") val oauthClient: BotOAuthClient? = null,
    val promo: BotPromo? = null,
    val permissions: BotPermissions,
    @SerialName("client_secret") val clientSecret: String? = null,
)

@Serializable
data class BotScopeCatalog(
    val scopes: List<BotScopeCatalogItem>,
    val groups: List<BotScopeCatalogGroup>,
    val presets: List<BotScopeCatalogPreset>,
)

@Serializable
data class BotScopeCatalogGroup(
    val id: String,
    val title: String,
    val description: String,
)

@Serializable
data class BotScopeCatalogItem(
    val id: String,
    val title: String,
    val group: String,
    val preset: List<String>,
)

@Serializable
data class BotScopeCatalogPreset(
    val id: String,
    val title: String,
)

@Serializable
data class BotSelfResponse(
    val id: Int,
    @SerialName("oauth_client") val oauthClient: BotOAuthClient? = null,
    val webhook: BotSelfWebhook,
)

@Serializable
data class BotSelfTokenResponse(
    val id: Int,
    @SerialName("oauth_client") val oauthClient: BotOAuthClient? = null,
    val webhook: BotSelfWebhook,
    @SerialName("access_token") val accessToken: String,
)

@Serializable
data class BotSelfWebhook(
    val name: String,
    val nickname: String,
    @SerialName("outgoing_url") val outgoingUrl: String? = null,
    val events: List<BotEventName>,
    @SerialName("trigger_on") val triggerOn: BotTriggerOn,
    val commands: List<String>,
    val scopes: List<String>,
    val template: String? = null,
    @SerialName("template_engine") val templateEngine: BotTemplateEngine,
    @SerialName("challenge_key") val challengeKey: String? = null,
    @SerialName("link_preview_enabled") val linkPreviewEnabled: Boolean,
    @SerialName("ignore_self_messages") val ignoreSelfMessages: Boolean,
    @SerialName("events_history_enabled") val eventsHistoryEnabled: Boolean,
    @SerialName("single_chat") val singleChat: Boolean,
    @SerialName("can_edit") val canEdit: List<BotCanEdit>,
    @SerialName("who_can_add") val whoCanAdd: BotWhoCanAdd,
)

@Serializable
data class BotTokenCreateRequest(
    val name: String,
    val scopes: List<String>? = null,
)

@Serializable
data class BotTokenUpdateRequest(
    val name: String? = null,
    val scopes: List<String>? = null,
)

@KeepGeneratedSerializer
@Serializable(with = BotUpdateRequestWebhookSerializer::class)
data class BotUpdateRequestWebhook(
    val name: String? = null,
    val nickname: String? = null,
    @SerialName("outgoing_url") val outgoingUrl: String? = null,
    val events: List<BotEventName>? = null,
    @SerialName("trigger_on") val triggerOn: BotTriggerOn? = null,
    val commands: List<String>? = null,
    val scopes: List<String>? = null,
    val template: String? = null,
    @SerialName("template_engine") val templateEngine: BotTemplateEngine? = null,
    @SerialName("challenge_key") val challengeKey: String? = null,
    @SerialName("link_preview_enabled") val linkPreviewEnabled: Boolean? = null,
    @SerialName("ignore_self_messages") val ignoreSelfMessages: Boolean? = null,
    @SerialName("events_history_enabled") val eventsHistoryEnabled: Boolean? = null,
    @SerialName("who_can_add") val whoCanAdd: BotWhoCanAdd? = null,
    @SerialName("can_edit") val canEdit: List<BotCanEdit>? = null,
    @SerialName("single_chat") val singleChat: Boolean? = null,
    val kind: BotWebhookKind? = null,
    @SerialName("unfurl_domains") val unfurlDomains: List<String>? = null,
    /** Fields to send as null: kind. An unset field stays out of the body. */
    @Transient val nullFields: Set<String> = emptySet(),
)

internal object BotUpdateRequestWebhookSerializer : NullFieldsSerializer<BotUpdateRequestWebhook>(
    BotUpdateRequestWebhook.generatedSerializer(), "BotUpdateRequestWebhook", mapOf("kind" to "kind"), { it.nullFields },
)

@KeepGeneratedSerializer
@Serializable(with = BotUpdateRequestSerializer::class)
data class BotUpdateRequest(
    val webhook: BotUpdateRequestWebhook? = null,
    @SerialName("oauth_client") val oauthClient: BotOAuthClientRequest? = null,
    val promo: BotPromoRequest? = null,
    /** Fields to send as null: oauthClient. An unset field stays out of the body. */
    @Transient val nullFields: Set<String> = emptySet(),
)

internal object BotUpdateRequestSerializer : NullFieldsSerializer<BotUpdateRequest>(
    BotUpdateRequest.generatedSerializer(), "BotUpdateRequest", mapOf("oauthClient" to "oauth_client"), { it.nullFields },
)

@Serializable
data class BotWebhook(
    val name: String,
    val nickname: String,
    @SerialName("outgoing_url") val outgoingUrl: String? = null,
    val events: List<BotEventName>,
    @SerialName("trigger_on") val triggerOn: BotTriggerOn,
    val commands: List<String>,
    val scopes: List<String>,
    val template: String? = null,
    @SerialName("template_engine") val templateEngine: BotTemplateEngine,
    @SerialName("challenge_key") val challengeKey: String? = null,
    @SerialName("link_preview_enabled") val linkPreviewEnabled: Boolean,
    @SerialName("ignore_self_messages") val ignoreSelfMessages: Boolean,
    @SerialName("events_history_enabled") val eventsHistoryEnabled: Boolean,
    @SerialName("single_chat") val singleChat: Boolean,
    @SerialName("can_edit") val canEdit: List<BotCanEdit>,
    @SerialName("who_can_add") val whoCanAdd: BotWhoCanAdd,
    val kind: BotWebhookKind? = null,
    @SerialName("unfurl_domains") val unfurlDomains: List<String>,
    @Serializable(with = OffsetDateTimeSerializer::class) @SerialName("last_request_at") val lastRequestAt: OffsetDateTime? = null,
    val url: String? = null,
    @SerialName("secret_token") val secretToken: String? = null,
    @SerialName("last_request_body") val lastRequestBody: String? = null,
)

@Serializable
data class BotWebhookSelfUpdateRequestWebhook(
    @SerialName("outgoing_url") val outgoingUrl: String,
)

@Serializable
data class BotWebhookSelfUpdateRequest(
    val webhook: BotWebhookSelfUpdateRequestWebhook,
)

@Serializable
data class Button(
    val text: String,
    val url: String? = null,
    val data: String? = null,
)

@Serializable
data class Chat(
    val id: Int,
    val name: String,
    @Serializable(with = OffsetDateTimeSerializer::class) @SerialName("created_at") val createdAt: OffsetDateTime,
    @SerialName("owner_id") val ownerId: Int,
    @SerialName("member_ids") val memberIds: List<Int>,
    @SerialName("group_tag_ids") val groupTagIds: List<Int>,
    val channel: Boolean,
    val archived: Boolean,
    val personal: Boolean,
    val public: Boolean,
    @Serializable(with = OffsetDateTimeSerializer::class) @SerialName("last_message_at") val lastMessageAt: OffsetDateTime,
    @SerialName("meet_room_url") val meetRoomUrl: String,
    @SerialName("avatar_url") val avatarUrl: String? = null,
    @SerialName("read_state") val readState: ReadState? = null,
)

@Serializable
data class ChatCreateRequestChat(
    val name: String,
    @SerialName("member_ids") val memberIds: List<Int>? = null,
    @SerialName("group_tag_ids") val groupTagIds: List<Int>? = null,
    val channel: Boolean? = false,
    val public: Boolean? = false,
)

@Serializable
data class ChatCreateRequest(
    val chat: ChatCreateRequestChat,
)

@Serializable
data class ChatExport(
    val id: Int,
)

@Serializable
data class ChatReadPosition(
    @SerialName("last_read_message_id") val lastReadMessageId: Int? = null,
)

@Serializable
data class ChatUpdateRequestChat(
    val name: String? = null,
    val public: Boolean? = null,
)

@Serializable
data class ChatUpdateRequest(
    val chat: ChatUpdateRequestChat,
)

@Serializable
data class Company(
    val id: Int,
    val name: String,
    @SerialName("owner_id") val ownerId: Int,
    @SerialName("show_personal_data") val showPersonalData: Boolean,
    @SerialName("use_global_threads") val useGlobalThreads: Boolean,
    @SerialName("integrations_management") val integrationsManagement: CompanyManagementAccess,
    @SerialName("api_management") val apiManagement: CompanyManagementAccess,
    val plan: String,
    @SerialName("export_personal_chats") val exportPersonalChats: Boolean? = null,
)

@Serializable
data class CompanyBotResponse(
    val id: Int,
    @SerialName("oauth_client") val oauthClient: BotOAuthClient? = null,
    val webhook: CompanyBotWebhook,
)

@Serializable
data class CompanyBotWebhook(
    val name: String,
    val nickname: String,
    @SerialName("outgoing_url") val outgoingUrl: String? = null,
    val events: List<BotEventName>? = null,
    @SerialName("trigger_on") val triggerOn: BotTriggerOn? = null,
    val commands: List<String>? = null,
    val scopes: List<String>? = null,
    val template: String? = null,
    @SerialName("template_engine") val templateEngine: BotTemplateEngine? = null,
    @SerialName("challenge_key") val challengeKey: String? = null,
    @SerialName("link_preview_enabled") val linkPreviewEnabled: Boolean? = null,
    @SerialName("ignore_self_messages") val ignoreSelfMessages: Boolean? = null,
    @SerialName("events_history_enabled") val eventsHistoryEnabled: Boolean? = null,
    @SerialName("single_chat") val singleChat: Boolean? = null,
    @SerialName("can_edit") val canEdit: List<BotCanEdit>? = null,
    @SerialName("who_can_add") val whoCanAdd: BotWhoCanAdd? = null,
)

@Serializable
data class CompanyUpdateRequest(
    val name: String? = null,
    @SerialName("show_personal_data") val showPersonalData: Boolean? = null,
    @SerialName("use_global_threads") val useGlobalThreads: Boolean? = null,
)

@Serializable
data class CustomProperty(
    val id: Int,
    val name: String,
    @SerialName("data_type") val dataType: CustomPropertyDataType,
    val value: String? = null,
)

@Serializable
data class CustomPropertyDefinition(
    val id: Int,
    val name: String,
    @SerialName("data_type") val dataType: CustomPropertyDataType,
)

@Serializable
data class Draft(
    val id: Int,
    @SerialName("entity_type") val entityType: MessageEntityType? = null,
    @SerialName("entity_id") val entityId: Int? = null,
    @SerialName("chat_id") val chatId: Int? = null,
    val content: String,
    @SerialName("parent_message_id") val parentMessageId: Int? = null,
    val files: List<File>,
    @SerialName("voice_content") val voiceContent: VoiceContent? = null,
    val schedule: DraftSchedule? = null,
    @Serializable(with = OffsetDateTimeSerializer::class) @SerialName("next_send_at") val nextSendAt: OffsetDateTime? = null,
    @Serializable(with = OffsetDateTimeSerializer::class) @SerialName("created_at") val createdAt: OffsetDateTime,
    @Serializable(with = OffsetDateTimeSerializer::class) @SerialName("updated_at") val updatedAt: OffsetDateTime,
)

@KeepGeneratedSerializer
@Serializable(with = DraftCreateRequestDraftSerializer::class)
data class DraftCreateRequestDraft(
    @SerialName("entity_type") val entityType: MessageEntityType,
    @SerialName("entity_id") val entityId: Int,
    val content: String? = null,
    @SerialName("parent_message_id") val parentMessageId: Int? = null,
    val files: List<DraftFileRequest>? = null,
    val schedule: DraftScheduleRequest? = null,
    /** Fields to send as null: parentMessageId, schedule. An unset field stays out of the body. */
    @Transient val nullFields: Set<String> = emptySet(),
)

internal object DraftCreateRequestDraftSerializer : NullFieldsSerializer<DraftCreateRequestDraft>(
    DraftCreateRequestDraft.generatedSerializer(), "DraftCreateRequestDraft", mapOf("parentMessageId" to "parent_message_id", "schedule" to "schedule"), { it.nullFields },
)

@Serializable
data class DraftCreateRequest(
    val draft: DraftCreateRequestDraft,
)

@Serializable
data class DraftFileRequest(
    val id: Int? = null,
    val key: String,
    val name: String,
    @SerialName("file_type") val fileType: FileType? = null,
    val size: Long? = null,
    val width: Int? = null,
    val height: Int? = null,
    @SerialName("duration_ms") val durationMs: Int? = null,
    val waveform: String? = null,
)

@Serializable
data class DraftRepetition(
    val interval: DraftRepetitionInterval,
    val days: List<Int>? = null,
    @SerialName("nth_day") val nthDay: Int? = null,
)

@KeepGeneratedSerializer
@Serializable(with = DraftRepetitionRequestSerializer::class)
data class DraftRepetitionRequest(
    val interval: DraftRepetitionInterval,
    val days: List<Int>? = null,
    @SerialName("nth_day") val nthDay: Int? = null,
    /** Fields to send as null: nthDay. An unset field stays out of the body. */
    @Transient val nullFields: Set<String> = emptySet(),
)

internal object DraftRepetitionRequestSerializer : NullFieldsSerializer<DraftRepetitionRequest>(
    DraftRepetitionRequest.generatedSerializer(), "DraftRepetitionRequest", mapOf("nthDay" to "nth_day"), { it.nullFields },
)

@Serializable
data class DraftSchedule(
    @Serializable(with = OffsetDateTimeSerializer::class) @SerialName("start_date") val startDate: OffsetDateTime,
    @Serializable(with = OffsetDateTimeSerializer::class) @SerialName("end_date") val endDate: OffsetDateTime? = null,
    val repetition: DraftRepetition,
)

@KeepGeneratedSerializer
@Serializable(with = DraftScheduleRequestSerializer::class)
data class DraftScheduleRequest(
    @Serializable(with = OffsetDateTimeSerializer::class) @SerialName("start_date") val startDate: OffsetDateTime,
    @Serializable(with = OffsetDateTimeSerializer::class) @SerialName("end_date") val endDate: OffsetDateTime? = null,
    val repetition: DraftRepetitionRequest,
    /** Fields to send as null: endDate. An unset field stays out of the body. */
    @Transient val nullFields: Set<String> = emptySet(),
)

internal object DraftScheduleRequestSerializer : NullFieldsSerializer<DraftScheduleRequest>(
    DraftScheduleRequest.generatedSerializer(), "DraftScheduleRequest", mapOf("endDate" to "end_date"), { it.nullFields },
)

@KeepGeneratedSerializer
@Serializable(with = DraftUpdateRequestDraftSerializer::class)
data class DraftUpdateRequestDraft(
    val content: String? = null,
    @SerialName("parent_message_id") val parentMessageId: Int? = null,
    val files: List<DraftFileRequest>? = null,
    val schedule: DraftScheduleRequest? = null,
    /** Fields to send as null: parentMessageId, schedule. An unset field stays out of the body. */
    @Transient val nullFields: Set<String> = emptySet(),
)

internal object DraftUpdateRequestDraftSerializer : NullFieldsSerializer<DraftUpdateRequestDraft>(
    DraftUpdateRequestDraft.generatedSerializer(), "DraftUpdateRequestDraft", mapOf("parentMessageId" to "parent_message_id", "schedule" to "schedule"), { it.nullFields },
)

@Serializable
data class DraftUpdateRequest(
    val draft: DraftUpdateRequestDraft,
)

@Serializable
data class ExportRequest(
    @SerialName("start_at") val startAt: String,
    @SerialName("end_at") val endAt: String,
    @SerialName("webhook_url") val webhookUrl: String? = null,
    @SerialName("chat_ids") val chatIds: List<Int>? = null,
    @SerialName("skip_chats_file") val skipChatsFile: Boolean? = false,
)

@Serializable
data class ExportWebhookPayload(
    val type: String,
    val event: String,
    @SerialName("export_id") val exportId: Int,
    @Serializable(with = OffsetDateTimeSerializer::class) @SerialName("created_at") val createdAt: OffsetDateTime,
)

@Serializable
data class File(
    val id: Int,
    val key: String,
    val name: String,
    @SerialName("file_type") val fileType: FileType,
    val url: String,
    val width: Int? = null,
    val height: Int? = null,
    @SerialName("duration_ms") val durationMs: Int? = null,
)

@Serializable
data class FileUploadRequest(
    @SerialName("Content-Disposition") val contentDisposition: String,
    val policy: String,
    @SerialName("x-amz-credential") val xAmzCredential: String,
    @SerialName("x-amz-algorithm") val xAmzAlgorithm: String,
    @SerialName("x-amz-date") val xAmzDate: String,
    @SerialName("x-amz-signature") val xAmzSignature: String,
    val key: String,
    val acl: String? = null,
    val bucket: String? = null,
    @Transient val file: ByteArray = ByteArray(0),
)

@Serializable
data class Forwarding(
    @SerialName("original_message_id") val originalMessageId: Int,
    @SerialName("original_chat_id") val originalChatId: Int,
    @SerialName("author_id") val authorId: Int,
    @Serializable(with = OffsetDateTimeSerializer::class) @SerialName("original_created_at") val originalCreatedAt: OffsetDateTime,
    @SerialName("original_thread_id") val originalThreadId: Int? = null,
    @SerialName("original_thread_message_id") val originalThreadMessageId: Int? = null,
    @SerialName("original_thread_parent_chat_id") val originalThreadParentChatId: Int? = null,
)

@Serializable
data class GroupTag(
    val id: Int,
    val name: String,
    @SerialName("users_count") val usersCount: Int,
)

@Serializable
data class GroupTagRequestGroupTag(
    val name: String,
)

@Serializable
data class GroupTagRequest(
    @SerialName("group_tag") val groupTag: GroupTagRequestGroupTag,
)

@Serializable
data class ImportantMessageRequest(
    @SerialName("message_id") val messageId: Int,
)

@Serializable
data class InviteLink(
    val url: String,
    @Serializable(with = OffsetDateTimeSerializer::class) @SerialName("expires_at") val expiresAt: OffsetDateTime,
)

@Serializable
data class LinkPreviewImage(
    val key: String,
    val name: String,
    val size: Int? = null,
)

@Serializable
data class LinkPreview(
    val title: String,
    val description: String,
    @SerialName("image_url") val imageUrl: String? = null,
    val image: LinkPreviewImage? = null,
)

@Serializable
data class LinkPreviewsRequest(
    @SerialName("link_previews") val linkPreviews: Map<String, LinkPreview>,
)

@Serializable
data class MarkChatUnreadRequest(
    @SerialName("message_id") val messageId: Int? = null,
)

@Serializable
data class MessageThread(
    val id: Long,
    @SerialName("chat_id") val chatId: Long,
)

@Serializable
data class Message(
    val id: Int,
    @SerialName("entity_type") val entityType: MessageEntityType,
    @SerialName("entity_id") val entityId: Int,
    @SerialName("chat_id") val chatId: Int,
    @SerialName("root_chat_id") val rootChatId: Int,
    val content: String,
    @SerialName("user_id") val userId: Int,
    @Serializable(with = OffsetDateTimeSerializer::class) @SerialName("created_at") val createdAt: OffsetDateTime,
    val url: String,
    val files: List<File>,
    @SerialName("voice_content") val voiceContent: VoiceContent? = null,
    val buttons: List<List<Button>>? = null,
    val widget: MessageWidget? = null,
    val thread: MessageThread? = null,
    val forwarding: Forwarding? = null,
    @SerialName("parent_message_id") val parentMessageId: Int? = null,
    @SerialName("display_avatar_url") val displayAvatarUrl: String? = null,
    @SerialName("display_name") val displayName: String? = null,
    @Serializable(with = OffsetDateTimeSerializer::class) @SerialName("changed_at") val changedAt: OffsetDateTime? = null,
    @Serializable(with = OffsetDateTimeSerializer::class) @SerialName("deleted_at") val deletedAt: OffsetDateTime? = null,
    val important: Boolean,
    val source: MessageSource? = null,
    val application: MessageApplication? = null,
)

@Serializable
data class MessageApplication(
    val id: Int,
    val name: String,
)

@Serializable
data class MessageCreateRequestFile(
    val key: String,
    val name: String,
    @SerialName("file_type") val fileType: FileType? = null,
    val size: Long? = null,
    val width: Int? = null,
    val height: Int? = null,
    @SerialName("duration_ms") val durationMs: Int? = null,
    val waveform: String? = null,
)

@Serializable
data class MessageCreateRequestMessage(
    @SerialName("entity_type") val entityType: MessageEntityType? = MessageEntityType.DISCUSSION,
    @SerialName("entity_id") val entityId: Int,
    val content: String? = null,
    val files: List<MessageCreateRequestFile>? = null,
    val buttons: List<List<Button>>? = null,
    val widget: MessageWidgetRequest? = null,
    @SerialName("parent_message_id") val parentMessageId: Int? = null,
    @SerialName("display_avatar_url") val displayAvatarUrl: String? = null,
    @SerialName("display_name") val displayName: String? = null,
    @SerialName("skip_invite_mentions") val skipInviteMentions: Boolean? = false,
)

@Serializable
data class MessageCreateRequest(
    val message: MessageCreateRequestMessage,
    @SerialName("link_preview") val linkPreview: Boolean? = false,
)

@Serializable
data class MessageHistoryFile(
    val id: Int? = null,
    val name: String? = null,
    @SerialName("file_type") val fileType: FileType? = null,
    val size: Long? = null,
)

@Serializable
data class MessageHistoryMessage(
    val id: Int,
    @SerialName("chat_id") val chatId: Int,
    @SerialName("thread_chat_id") val threadChatId: Int? = null,
    @SerialName("user_id") val userId: Int,
    @SerialName("author_id") val authorId: Int? = null,
    @Serializable(with = OffsetDateTimeSerializer::class) @SerialName("created_at") val createdAt: OffsetDateTime,
    @Serializable(with = OffsetDateTimeSerializer::class) @SerialName("deleted_at") val deletedAt: OffsetDateTime? = null,
)

@Serializable
data class MessageHistoryMeta(
    @SerialName("history_is_partial") val historyIsPartial: Boolean,
    val truncated: Boolean,
)

@Serializable
data class MessageHistoryResponse(
    val message: MessageHistoryMessage,
    val data: List<MessageHistoryState>,
    val meta: MessageHistoryMeta,
)

@Serializable
data class MessageHistoryState(
    @SerialName("version_id") val versionId: Long? = null,
    @SerialName("editor_id") val editorId: Int? = null,
    @Serializable(with = OffsetDateTimeSerializer::class) @SerialName("changed_at") val changedAt: OffsetDateTime? = null,
    val action: MessageHistoryAction,
    val source: MessageHistorySource? = null,
    @SerialName("dlp_masked") val dlpMasked: Boolean,
    val text: String? = null,
    @SerialName("text_unavailable_reason") val textUnavailableReason: MessageTextUnavailableReason? = null,
    val content: String? = null,
    val files: List<MessageHistoryFile>,
)

@Serializable
data class MessageUpdateRequestFile(
    val key: String,
    val name: String,
    @SerialName("file_type") val fileType: FileType? = null,
    val size: Long? = null,
    val width: Int? = null,
    val height: Int? = null,
    @SerialName("duration_ms") val durationMs: Int? = null,
    val waveform: String? = null,
)

@KeepGeneratedSerializer
@Serializable(with = MessageUpdateRequestMessageSerializer::class)
data class MessageUpdateRequestMessage(
    val content: String? = null,
    val files: List<MessageUpdateRequestFile>? = null,
    val buttons: List<List<Button>>? = null,
    val widget: MessageWidgetRequest? = null,
    @SerialName("display_avatar_url") val displayAvatarUrl: String? = null,
    @SerialName("display_name") val displayName: String? = null,
    /** Fields to send as null: widget. An unset field stays out of the body. */
    @Transient val nullFields: Set<String> = emptySet(),
)

internal object MessageUpdateRequestMessageSerializer : NullFieldsSerializer<MessageUpdateRequestMessage>(
    MessageUpdateRequestMessage.generatedSerializer(), "MessageUpdateRequestMessage", mapOf("widget" to "widget"), { it.nullFields },
)

@Serializable
data class MessageUpdateRequest(
    val message: MessageUpdateRequestMessage,
)

@Serializable
data class MessageWidget(
    @SerialName("app_id") val appId: String,
    val name: String,
    val args: Map<String, JsonElement>,
    val height: Int,
    val path: String? = null,
)

@Serializable
data class MessageWidgetRequest(
    @SerialName("app_id") val appId: String,
    val name: String,
    val args: Map<String, JsonElement>? = null,
    val height: Int? = null,
    val path: String? = null,
)

@Serializable
data class OAuthError(
    val error: OAuthErrorCode,
    @SerialName("error_description") val errorDescription: String,
) : Exception()
 {
    override val message: String get() = error.value
}

@Serializable
data class OAuthRevokeRequest(
    val token: String,
    @SerialName("token_type_hint") val tokenTypeHint: OAuthTokenTypeHint? = null,
    @SerialName("client_id") val clientId: String? = null,
    @SerialName("client_secret") val clientSecret: String? = null,
)

@Serializable
data class OAuthToken(
    @SerialName("access_token") val accessToken: String,
    @SerialName("token_type") val tokenType: String,
    @SerialName("refresh_token") val refreshToken: String,
    val scope: String,
    @SerialName("created_at") val createdAt: Long,
)

@Serializable
data class OAuthTokenRequest(
    @SerialName("grant_type") val grantType: String,
    val code: String,
    @SerialName("redirect_uri") val redirectUri: String,
    @SerialName("client_id") val clientId: String? = null,
    @SerialName("client_secret") val clientSecret: String? = null,
    @SerialName("code_verifier") val codeVerifier: String? = null,
)

@Serializable
data class OpenViewRequestView(
    val title: String,
    @SerialName("close_text") val closeText: String? = "Отменить",
    @SerialName("submit_text") val submitText: String? = "Отправить",
    val blocks: List<ViewBlockUnion>,
)

@Serializable
data class OpenViewRequest(
    val type: String,
    @SerialName("trigger_id") val triggerId: String,
    @SerialName("private_metadata") val privateMetadata: String? = null,
    @SerialName("callback_id") val callbackId: String? = null,
    val view: OpenViewRequestView,
)

@Serializable
data class OpenViewResult(
    val success: Boolean,
)

@Serializable
data class PachcaApp(
    val id: String,
    val name: String,
    val icon: String? = null,
    @SerialName("bot_id") val botId: Long? = null,
    @SerialName("avatar_url") val avatarUrl: String? = null,
    val listed: Boolean? = null,
    @SerialName("created_by_id") val createdById: Long? = null,
    val version: Int? = null,
    val hash: String? = null,
    @Serializable(with = OffsetDateTimeSerializer::class) @SerialName("created_at") val createdAt: OffsetDateTime? = null,
)

@Serializable
data class PaginationMetaPaginate(
    @SerialName("next_page") val nextPage: String,
    @SerialName("prev_page") val prevPage: String? = null,
    @SerialName("has_next") val hasNext: Boolean? = null,
    @SerialName("has_prev") val hasPrev: Boolean? = null,
)

@Serializable
data class PaginationMeta(
    val paginate: PaginationMetaPaginate,
)

@Serializable
data class ProfileUpdateRequestCustomProperty(
    val id: Int,
    val value: String,
)

@Serializable
data class ProfileUpdateRequestUser(
    @SerialName("first_name") val firstName: String? = null,
    @SerialName("last_name") val lastName: String? = null,
    @SerialName("phone_number") val phoneNumber: String? = null,
    val nickname: String? = null,
    val department: String? = null,
    val title: String? = null,
    @SerialName("time_zone") val timeZone: String? = null,
    @SerialName("custom_properties") val customProperties: List<ProfileUpdateRequestCustomProperty>? = null,
)

@Serializable
data class ProfileUpdateRequest(
    val user: ProfileUpdateRequestUser,
)

@Serializable
data class Reaction(
    @SerialName("user_id") val userId: Int,
    @Serializable(with = OffsetDateTimeSerializer::class) @SerialName("created_at") val createdAt: OffsetDateTime,
    val code: String,
    val name: String,
)

@Serializable
data class ReactionRequest(
    val code: String,
    val name: String? = null,
)

@Serializable
data class ReadState(
    val status: ReadStateStatus,
    @SerialName("last_read_message_id") val lastReadMessageId: Long? = null,
    @SerialName("last_message_id") val lastMessageId: Long? = null,
    @SerialName("unread_count") val unreadCount: Int? = null,
    @SerialName("manually_unread") val manuallyUnread: Boolean? = null,
    @SerialName("has_unread_mention") val hasUnreadMention: Boolean? = null,
    @SerialName("notifications_muted") val notificationsMuted: Boolean? = null,
)

@Serializable
data class SearchPaginationMetaPaginate(
    @SerialName("next_page") val nextPage: String,
    @SerialName("has_next") val hasNext: Boolean,
)

@Serializable
data class SearchPaginationMeta(
    val total: Int,
    val paginate: SearchPaginationMetaPaginate,
)

@KeepGeneratedSerializer
@Serializable(with = StatusUpdateRequestStatusSerializer::class)
data class StatusUpdateRequestStatus(
    val emoji: String? = null,
    val title: String? = null,
    @Serializable(with = OffsetDateTimeSerializer::class) @SerialName("expires_at") val expiresAt: OffsetDateTime? = null,
    @SerialName("is_away") val isAway: Boolean? = null,
    @SerialName("away_message") val awayMessage: String? = null,
    /** Fields to send as null: expiresAt, awayMessage. An unset field stays out of the body. */
    @Transient val nullFields: Set<String> = emptySet(),
)

internal object StatusUpdateRequestStatusSerializer : NullFieldsSerializer<StatusUpdateRequestStatus>(
    StatusUpdateRequestStatus.generatedSerializer(), "StatusUpdateRequestStatus", mapOf("expiresAt" to "expires_at", "awayMessage" to "away_message"), { it.nullFields },
)

@Serializable
data class StatusUpdateRequest(
    val status: StatusUpdateRequestStatus,
)

@Serializable
data class SubmitViewResponseRequest(
    @SerialName("submit_id") val submitId: String,
    val errors: Map<String, String>? = null,
)

@Serializable
data class SubmitViewResponseResult(
    val success: Boolean,
)

@Serializable
data class Task(
    val id: Int,
    val kind: TaskKind,
    val content: String,
    @Serializable(with = OffsetDateTimeSerializer::class) @SerialName("due_at") val dueAt: OffsetDateTime? = null,
    val priority: Int,
    @SerialName("user_id") val userId: Int,
    @SerialName("chat_id") val chatId: Int? = null,
    val status: TaskStatus,
    @Serializable(with = OffsetDateTimeSerializer::class) @SerialName("created_at") val createdAt: OffsetDateTime,
    @SerialName("performer_ids") val performerIds: List<Int>,
    @SerialName("all_day") val allDay: Boolean,
    @SerialName("custom_properties") val customProperties: List<CustomProperty>,
)

@Serializable
data class TaskCreateRequestCustomProperty(
    val id: Int,
    val value: String,
)

@Serializable
data class TaskCreateRequestTask(
    val kind: TaskKind? = TaskKind.REMINDER,
    val content: String? = null,
    @Serializable(with = OffsetDateTimeSerializer::class) @SerialName("due_at") val dueAt: OffsetDateTime? = null,
    val priority: Int? = 1,
    @SerialName("performer_ids") val performerIds: List<Int>? = null,
    @SerialName("chat_id") val chatId: Int? = null,
    @SerialName("all_day") val allDay: Boolean? = null,
    @SerialName("custom_properties") val customProperties: List<TaskCreateRequestCustomProperty>? = null,
)

@Serializable
data class TaskCreateRequest(
    val task: TaskCreateRequestTask,
)

@Serializable
data class TaskUpdateRequestCustomProperty(
    val id: Int,
    val value: String,
)

@Serializable
data class TaskUpdateRequestTask(
    val kind: TaskKind? = null,
    val content: String? = null,
    @Serializable(with = OffsetDateTimeSerializer::class) @SerialName("due_at") val dueAt: OffsetDateTime? = null,
    val priority: Int? = null,
    @SerialName("performer_ids") val performerIds: List<Int>? = null,
    val status: TaskStatus? = null,
    @SerialName("all_day") val allDay: Boolean? = null,
    @Serializable(with = OffsetDateTimeSerializer::class) @SerialName("done_at") val doneAt: OffsetDateTime? = null,
    @SerialName("custom_properties") val customProperties: List<TaskUpdateRequestCustomProperty>? = null,
)

@Serializable
data class TaskUpdateRequest(
    val task: TaskUpdateRequestTask,
)

@Serializable
data class Thread(
    val id: Long,
    @SerialName("chat_id") val chatId: Long,
    @SerialName("message_id") val messageId: Long? = null,
    @SerialName("message_chat_id") val messageChatId: Long? = null,
    @Serializable(with = OffsetDateTimeSerializer::class) @SerialName("updated_at") val updatedAt: OffsetDateTime,
    @SerialName("read_state") val readState: ReadState? = null,
)

@Serializable
data class UpdateMemberRoleRequest(
    val role: ChatMemberRole,
)

@Serializable
data class UploadParams(
    @SerialName("Content-Disposition") val contentDisposition: String,
    val acl: String? = null,
    val policy: String,
    @SerialName("x-amz-credential") val xAmzCredential: String,
    @SerialName("x-amz-algorithm") val xAmzAlgorithm: String,
    @SerialName("x-amz-date") val xAmzDate: String,
    @SerialName("x-amz-signature") val xAmzSignature: String,
    val key: String,
    val bucket: String? = null,
    @SerialName("direct_url") val directUrl: String,
)

@Serializable
data class User(
    val id: Int,
    @SerialName("first_name") val firstName: String? = null,
    @SerialName("last_name") val lastName: String? = null,
    val nickname: String,
    val email: String? = null,
    @SerialName("phone_number") val phoneNumber: String? = null,
    val department: String? = null,
    val title: String? = null,
    val role: UserRole,
    val suspended: Boolean,
    @SerialName("invite_status") val inviteStatus: InviteStatus,
    @SerialName("inviter_id") val inviterId: Int? = null,
    @SerialName("list_tags") val listTags: List<String>,
    @SerialName("custom_properties") val customProperties: List<CustomProperty>,
    @SerialName("user_status") val userStatus: UserStatus? = null,
    val bot: Boolean,
    val sso: Boolean,
    @Serializable(with = OffsetDateTimeSerializer::class) @SerialName("created_at") val createdAt: OffsetDateTime,
    @Serializable(with = OffsetDateTimeSerializer::class) @SerialName("last_activity_at") val lastActivityAt: OffsetDateTime? = null,
    @SerialName("time_zone") val timeZone: String? = null,
    @SerialName("image_url") val imageUrl: String? = null,
)

@Serializable
data class UserCreateRequestCustomProperty(
    val id: Int,
    val value: String,
)

@Serializable
data class UserCreateRequestUser(
    @SerialName("first_name") val firstName: String? = null,
    @SerialName("last_name") val lastName: String? = null,
    val email: String,
    @SerialName("phone_number") val phoneNumber: String? = null,
    val nickname: String? = null,
    val department: String? = null,
    val title: String? = null,
    val role: UserCreateRole? = null,
    val suspended: Boolean? = false,
    @SerialName("list_tags") val listTags: List<String>? = null,
    @SerialName("chat_ids") val chatIds: List<Int>? = null,
    @SerialName("custom_properties") val customProperties: List<UserCreateRequestCustomProperty>? = null,
)

@Serializable
data class UserCreateRequest(
    val user: UserCreateRequestUser,
    @SerialName("skip_email_notify") val skipEmailNotify: Boolean? = false,
)

@Serializable
data class UserStatusAwayMessage(
    val text: String,
)

@Serializable
data class UserStatus(
    val emoji: String,
    val title: String,
    @Serializable(with = OffsetDateTimeSerializer::class) @SerialName("expires_at") val expiresAt: OffsetDateTime? = null,
    @SerialName("is_away") val isAway: Boolean,
    @SerialName("away_message") val awayMessage: UserStatusAwayMessage? = null,
)

@Serializable
data class UserUpdateRequestCustomProperty(
    val id: Int,
    val value: String,
)

@Serializable
data class UserUpdateRequestUser(
    @SerialName("first_name") val firstName: String? = null,
    @SerialName("last_name") val lastName: String? = null,
    val email: String? = null,
    @SerialName("phone_number") val phoneNumber: String? = null,
    val nickname: String? = null,
    val department: String? = null,
    val title: String? = null,
    val role: UserRoleInput? = null,
    @SerialName("chat_ids") val chatIds: List<Int>? = null,
    val suspended: Boolean? = null,
    @SerialName("list_tags") val listTags: List<String>? = null,
    @SerialName("custom_properties") val customProperties: List<UserUpdateRequestCustomProperty>? = null,
)

@Serializable
data class UserUpdateRequest(
    val user: UserUpdateRequestUser,
)

@Serializable
data class VideoRoomLink(
    val id: Long,
    val url: String,
    @SerialName("external_guests_allowed") val externalGuestsAllowed: Boolean,
)

@Serializable
data class VideoRoomLinkCreateRequest(
    @SerialName("external_guests_allowed") val externalGuestsAllowed: Boolean? = false,
)

@Serializable
data class ViewBlock(
    val type: String,
    val text: String? = null,
    val name: String? = null,
    val label: String? = null,
    @Serializable(with = OffsetDateTimeSerializer::class) @SerialName("initial_date") val initialDate: OffsetDateTime? = null,
)

@Serializable
data class ViewBlockCheckboxOption(
    val text: String,
    val value: String,
    val description: String? = null,
    val checked: Boolean? = null,
)

@Serializable
data class ViewBlockSelectOption(
    val text: String,
    val value: String,
    val description: String? = null,
    val selected: Boolean? = null,
)

@Serializable
data class ViewBlockSelectableOption(
    val text: String,
    val value: String,
    val description: String? = null,
    val checked: Boolean? = null,
)

@Serializable
data class VoiceContent(
    @SerialName("duration_ms") val durationMs: Int,
    val waveform: String,
    val transcript: String? = null,
    @SerialName("transcript_status") val transcriptStatus: VoiceTranscriptStatus? = null,
)

@Serializable
data class WebhookEvent(
    val id: String,
    @SerialName("event_type") val eventType: String,
    val payload: WebhookPayloadUnion,
    @Serializable(with = OffsetDateTimeSerializer::class) @SerialName("created_at") val createdAt: OffsetDateTime,
)

@Serializable
data class WebhookEventsStream(
    val url: String,
    @Serializable(with = OffsetDateTimeSerializer::class) @SerialName("expires_at") val expiresAt: OffsetDateTime,
)

@Serializable
data class WebhookLink(
    val url: String,
    val domain: String,
    val skip: Boolean,
)

@Serializable
data class WebhookMessageThread(
    @SerialName("message_id") val messageId: Int? = null,
    @SerialName("message_chat_id") val messageChatId: Int? = null,
)

@Serializable
data class WebhookVideoCallMember(
    @SerialName("user_id") val userId: Int,
    @Serializable(with = OffsetDateTimeSerializer::class) @SerialName("joined_at") val joinedAt: OffsetDateTime,
    @Serializable(with = OffsetDateTimeSerializer::class) @SerialName("left_at") val leftAt: OffsetDateTime,
)

@Serializable
data class WebhookVideoCallThread(
    val id: Int,
    @SerialName("chat_id") val chatId: Int,
    @SerialName("message_id") val messageId: Int? = null,
    @SerialName("message_chat_id") val messageChatId: Int? = null,
)

@Serializable
data class UpdateBotAvatarRequest(
    @Transient val image: ByteArray = ByteArray(0),
)

@Serializable
data class CreateChatResponseMeta(
    @SerialName("not_found_member_ids") val notFoundMemberIds: List<Int>,
    @SerialName("not_found_group_tag_ids") val notFoundGroupTagIds: List<Int>,
)

@Serializable
data class UpdateChatAvatarRequest(
    @Transient val image: ByteArray = ByteArray(0),
)

@Serializable
data class UpdateProfileAvatarRequest(
    @Transient val image: ByteArray = ByteArray(0),
)

@Serializable
data class UpdateUserAvatarRequest(
    @Transient val image: ByteArray = ByteArray(0),
)

@Serializable
data class ListAppFunctionsResponse(
    val data: List<AppFunction>,
)

@Serializable
data class SearchAppFunctionsResponse(
    val data: List<AppFunction>,
)

@Serializable
data class ListAppsResponse(
    val data: List<PachcaApp>,
)

@Serializable
data class SearchAppsResponse(
    val data: List<PachcaApp>,
)

@Serializable
data class ListAppAudiencesResponse(
    val data: List<AppAudience>,
)

@Serializable
data class UpdateAppAudienceResponse(
    val data: List<AppAudience>,
)

@Serializable
data class ListAppBotsResponse(
    val data: List<AppBotConnection>,
)

@Serializable
data class ListAppConnectorsResponse(
    val data: List<AppConnector>,
)

@Serializable
data class ListAppFunctionContractsResponse(
    val data: List<AppFunctionContract>,
)

@Serializable
data class GetAppDependenciesResponse(
    val data: List<AppDependency>,
)

@Serializable
data class ListAppLogsResponse(
    val data: List<AppLogEntry>,
)

@Serializable
data class ListAppSchedulesResponse(
    val data: List<AppSchedule>,
)

@Serializable
data class ListAppSecretsResponse(
    val data: List<AppSecret>,
)

@Serializable
data class GetAuditEventsResponse(
    val data: List<AuditEvent>,
    val meta: PaginationMeta,
)

@Serializable
data class ListBotsResponse(
    val data: List<BotResponse>,
    val meta: PaginationMeta,
)

@Serializable
data class ListBotTokensResponse(
    val data: List<BotAccessToken>,
    val meta: PaginationMeta,
)

@Serializable
data class CreateChatResponse(
    val data: Chat,
    val meta: CreateChatResponseMeta,
)

@Serializable
data class ListChatsResponse(
    val data: List<Chat>,
    val meta: PaginationMeta,
)

@Serializable
data class ListMembersResponse(
    val data: List<User>,
    val meta: PaginationMeta,
)

@Serializable
data class ListPinnedMessagesResponse(
    val data: List<Message>,
    val meta: PaginationMeta,
)

@Serializable
data class ListCompanyBotsResponse(
    val data: List<CompanyBotResponse>,
    val meta: PaginationMeta,
)

@Serializable
data class ListCompanyChatsResponse(
    val data: List<Chat>,
    val meta: PaginationMeta,
)

@Serializable
data class GetMessageHistoryResponse(
    val data: List<MessageHistoryState>,
)

@Serializable
data class ListPropertiesResponse(
    val data: List<CustomPropertyDefinition>,
)

@Serializable
data class ListDraftsResponse(
    val data: List<Draft>,
    val meta: PaginationMeta,
)

@Serializable
data class ListTagsResponse(
    val data: List<GroupTag>,
    val meta: PaginationMeta,
)

@Serializable
data class GetTagUsersResponse(
    val data: List<User>,
    val meta: PaginationMeta,
)

@Serializable
data class ListImportantMessagesResponse(
    val data: List<Message>,
    val meta: PaginationMeta,
)

@Serializable
data class ListChatMessagesResponse(
    val data: List<Message>,
    val meta: PaginationMeta,
)

@Serializable
data class ListReactionsResponse(
    val data: List<Reaction>,
    val meta: PaginationMeta,
)

@Serializable
data class ListReadMembersResponse(
    val data: List<Int>,
    val meta: PaginationMeta,
)

@Serializable
data class SearchChatsResponse(
    val data: List<Chat>,
    val meta: SearchPaginationMeta,
)

@Serializable
data class SearchMessagesResponse(
    val data: List<Message>,
    val meta: SearchPaginationMeta,
)

@Serializable
data class SearchUsersResponse(
    val data: List<User>,
    val meta: SearchPaginationMeta,
)

@Serializable
data class ListTasksResponse(
    val data: List<Task>,
    val meta: PaginationMeta,
)

@Serializable
data class ListThreadsResponse(
    val data: List<Thread>,
    val meta: PaginationMeta,
)

@Serializable
data class ListUsersResponse(
    val data: List<User>,
    val meta: PaginationMeta,
)

@Serializable
data class GetWebhookEventsResponse(
    val data: List<WebhookEvent>,
    val meta: PaginationMeta,
)

@Serializable
data class PachcaAppDataWrapper(val data: PachcaApp)

@Serializable
data class AppAccessDataWrapper(val data: AppAccess)

@Serializable
data class AppLimitsDataWrapper(val data: AppLimits)

@Serializable
data class AppSourceDataWrapper(val data: AppSource)

@Serializable
data class AppReleaseDataWrapper(val data: AppRelease)

@Serializable
data class BotResponseDataWrapper(val data: BotResponse)

@Serializable
data class WebhookEventsStreamDataWrapper(val data: WebhookEventsStream)

@Serializable
data class BotSelfTokenResponseDataWrapper(val data: BotSelfTokenResponse)

@Serializable
data class BotCreateResponseDataWrapper(val data: BotCreateResponse)

@Serializable
data class BotAccessTokenDataWrapper(val data: BotAccessToken)

@Serializable
data class BotSelfResponseDataWrapper(val data: BotSelfResponse)

@Serializable
data class AvatarDataDataWrapper(val data: AvatarData)

@Serializable
data class ChatDataWrapper(val data: Chat)

@Serializable
data class ChatExportDataWrapper(val data: ChatExport)

@Serializable
data class VideoRoomLinkDataWrapper(val data: VideoRoomLink)

@Serializable
data class ChatReadPositionDataWrapper(val data: ChatReadPosition)

@Serializable
data class MessageDataWrapper(val data: Message)

@Serializable
data class CompanyDataWrapper(val data: Company)

@Serializable
data class InviteLinkDataWrapper(val data: InviteLink)

@Serializable
data class DraftDataWrapper(val data: Draft)

@Serializable
data class GroupTagDataWrapper(val data: GroupTag)

@Serializable
data class ThreadDataWrapper(val data: Thread)

@Serializable
data class AccessTokenInfoDataWrapper(val data: AccessTokenInfo)

@Serializable
data class UserDataWrapper(val data: User)

@Serializable
data class UserStatusDataWrapper(val data: UserStatus)

@Serializable
data class TaskDataWrapper(val data: Task)
