#nullable enable

using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace Pachca.Sdk;

/// <summary>Роль в пространстве для правила аудитории</summary>
[JsonConverter(typeof(AppAudienceRoleConverter))]
public readonly struct AppAudienceRole : IEquatable<AppAudienceRole>
{
    private readonly string? _value;

    public AppAudienceRole(string value) => _value = value ?? throw new ArgumentNullException(nameof(value));

    /// <summary>Владелец пространства</summary>
    public static AppAudienceRole Owner { get; } = new("owner");
    /// <summary>Администратор</summary>
    public static AppAudienceRole Admin { get; } = new("admin");
    /// <summary>Сотрудник</summary>
    public static AppAudienceRole User { get; } = new("user");
    /// <summary>Мульти-гость</summary>
    public static AppAudienceRole MultiGuest { get; } = new("multi_guest");
    /// <summary>Гость</summary>
    public static AppAudienceRole Guest { get; } = new("guest");

    /// <summary>Every value this SDK version lists</summary>
    public static IReadOnlyList<AppAudienceRole> Values { get; } = Array.AsReadOnly(new[] { Owner, Admin, User, MultiGuest, Guest });

    /// <summary>The value as it travels in JSON</summary>
    public string Value => _value ?? "";

    /// <summary>Whether this SDK version lists the value</summary>
    public bool IsKnown
    {
        get
        {
            foreach (var known in Values)
                if (Equals(known)) return true;
            return false;
        }
    }

    public static bool operator ==(AppAudienceRole left, AppAudienceRole right) => left.Equals(right);
    public static bool operator !=(AppAudienceRole left, AppAudienceRole right) => !left.Equals(right);
    public static implicit operator AppAudienceRole(string value) => new(value);
    public bool Equals(AppAudienceRole other) => string.Equals(Value, other.Value, StringComparison.Ordinal);
    public override bool Equals(object? obj) => obj is AppAudienceRole other && Equals(other);
    public override int GetHashCode() => StringComparer.Ordinal.GetHashCode(Value);
    public override string ToString() => Value;
}

internal class AppAudienceRoleConverter : JsonConverter<AppAudienceRole>
{
    public override AppAudienceRole Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options) =>
        new(reader.GetString() ?? "");

    public override void Write(Utf8JsonWriter writer, AppAudienceRole value, JsonSerializerOptions options) =>
        writer.WriteStringValue(value.Value);
}

/// <summary>Что случилось с подключением бота</summary>
[JsonConverter(typeof(AppBotActionConverter))]
public readonly struct AppBotAction : IEquatable<AppBotAction>
{
    private readonly string? _value;

    public AppBotAction(string value) => _value = value ?? throw new ArgumentNullException(nameof(value));

    /// <summary>Бота подключили или заменили права подключения</summary>
    public static AppBotAction Connected { get; } = new("connected");
    /// <summary>Подключение отозвали</summary>
    public static AppBotAction Revoked { get; } = new("revoked");

    /// <summary>Every value this SDK version lists</summary>
    public static IReadOnlyList<AppBotAction> Values { get; } = Array.AsReadOnly(new[] { Connected, Revoked });

    /// <summary>The value as it travels in JSON</summary>
    public string Value => _value ?? "";

    /// <summary>Whether this SDK version lists the value</summary>
    public bool IsKnown
    {
        get
        {
            foreach (var known in Values)
                if (Equals(known)) return true;
            return false;
        }
    }

    public static bool operator ==(AppBotAction left, AppBotAction right) => left.Equals(right);
    public static bool operator !=(AppBotAction left, AppBotAction right) => !left.Equals(right);
    public static implicit operator AppBotAction(string value) => new(value);
    public bool Equals(AppBotAction other) => string.Equals(Value, other.Value, StringComparison.Ordinal);
    public override bool Equals(object? obj) => obj is AppBotAction other && Equals(other);
    public override int GetHashCode() => StringComparer.Ordinal.GetHashCode(Value);
    public override string ToString() => Value;
}

internal class AppBotActionConverter : JsonConverter<AppBotAction>
{
    public override AppBotAction Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options) =>
        new(reader.GetString() ?? "");

    public override void Write(Utf8JsonWriter writer, AppBotAction value, JsonSerializerOptions options) =>
        writer.WriteStringValue(value.Value);
}

/// <summary>От чьего имени приложение обращается к функции</summary>
[JsonConverter(typeof(AppCallSideConverter))]
public readonly struct AppCallSide : IEquatable<AppCallSide>
{
    private readonly string? _value;

    public AppCallSide(string value) => _value = value ?? throw new ArgumentNullException(nameof(value));

    /// <summary>От имени сотрудника</summary>
    public static AppCallSide User { get; } = new("user");
    /// <summary>От бота приложения</summary>
    public static AppCallSide Bot { get; } = new("bot");

    /// <summary>Every value this SDK version lists</summary>
    public static IReadOnlyList<AppCallSide> Values { get; } = Array.AsReadOnly(new[] { User, Bot });

    /// <summary>The value as it travels in JSON</summary>
    public string Value => _value ?? "";

    /// <summary>Whether this SDK version lists the value</summary>
    public bool IsKnown
    {
        get
        {
            foreach (var known in Values)
                if (Equals(known)) return true;
            return false;
        }
    }

    public static bool operator ==(AppCallSide left, AppCallSide right) => left.Equals(right);
    public static bool operator !=(AppCallSide left, AppCallSide right) => !left.Equals(right);
    public static implicit operator AppCallSide(string value) => new(value);
    public bool Equals(AppCallSide other) => string.Equals(Value, other.Value, StringComparison.Ordinal);
    public override bool Equals(object? obj) => obj is AppCallSide other && Equals(other);
    public override int GetHashCode() => StringComparer.Ordinal.GetHashCode(Value);
    public override string ToString() => Value;
}

internal class AppCallSideConverter : JsonConverter<AppCallSide>
{
    public override AppCallSide Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options) =>
        new(reader.GetString() ?? "");

    public override void Write(Utf8JsonWriter writer, AppCallSide value, JsonSerializerOptions options) =>
        writer.WriteStringValue(value.Value);
}

/// <summary>Направление вызова между приложениями</summary>
[JsonConverter(typeof(AppDependencyDirectionConverter))]
public readonly struct AppDependencyDirection : IEquatable<AppDependencyDirection>
{
    private readonly string? _value;

    public AppDependencyDirection(string value) => _value = value ?? throw new ArgumentNullException(nameof(value));

    /// <summary>Другое приложение вызывает это</summary>
    public static AppDependencyDirection Incoming { get; } = new("incoming");
    /// <summary>Это приложение вызывает другое</summary>
    public static AppDependencyDirection Outgoing { get; } = new("outgoing");

    /// <summary>Every value this SDK version lists</summary>
    public static IReadOnlyList<AppDependencyDirection> Values { get; } = Array.AsReadOnly(new[] { Incoming, Outgoing });

    /// <summary>The value as it travels in JSON</summary>
    public string Value => _value ?? "";

    /// <summary>Whether this SDK version lists the value</summary>
    public bool IsKnown
    {
        get
        {
            foreach (var known in Values)
                if (Equals(known)) return true;
            return false;
        }
    }

    public static bool operator ==(AppDependencyDirection left, AppDependencyDirection right) => left.Equals(right);
    public static bool operator !=(AppDependencyDirection left, AppDependencyDirection right) => !left.Equals(right);
    public static implicit operator AppDependencyDirection(string value) => new(value);
    public bool Equals(AppDependencyDirection other) => string.Equals(Value, other.Value, StringComparison.Ordinal);
    public override bool Equals(object? obj) => obj is AppDependencyDirection other && Equals(other);
    public override int GetHashCode() => StringComparer.Ordinal.GetHashCode(Value);
    public override string ToString() => Value;
}

internal class AppDependencyDirectionConverter : JsonConverter<AppDependencyDirection>
{
    public override AppDependencyDirection Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options) =>
        new(reader.GetString() ?? "");

    public override void Write(Utf8JsonWriter writer, AppDependencyDirection value, JsonSerializerOptions options) =>
        writer.WriteStringValue(value.Value);
}

/// <summary>Как изменилась точка входа относительно текущей версии</summary>
[JsonConverter(typeof(AppEntryChangeConverter))]
public readonly struct AppEntryChange : IEquatable<AppEntryChange>
{
    private readonly string? _value;

    public AppEntryChange(string value) => _value = value ?? throw new ArgumentNullException(nameof(value));

    /// <summary>Новая точка входа</summary>
    public static AppEntryChange Added { get; } = new("added");
    /// <summary>Точки входа больше нет</summary>
    public static AppEntryChange Removed { get; } = new("removed");
    /// <summary>Права точки входа изменились</summary>
    public static AppEntryChange Changed { get; } = new("changed");

    /// <summary>Every value this SDK version lists</summary>
    public static IReadOnlyList<AppEntryChange> Values { get; } = Array.AsReadOnly(new[] { Added, Removed, Changed });

    /// <summary>The value as it travels in JSON</summary>
    public string Value => _value ?? "";

    /// <summary>Whether this SDK version lists the value</summary>
    public bool IsKnown
    {
        get
        {
            foreach (var known in Values)
                if (Equals(known)) return true;
            return false;
        }
    }

    public static bool operator ==(AppEntryChange left, AppEntryChange right) => left.Equals(right);
    public static bool operator !=(AppEntryChange left, AppEntryChange right) => !left.Equals(right);
    public static implicit operator AppEntryChange(string value) => new(value);
    public bool Equals(AppEntryChange other) => string.Equals(Value, other.Value, StringComparison.Ordinal);
    public override bool Equals(object? obj) => obj is AppEntryChange other && Equals(other);
    public override int GetHashCode() => StringComparer.Ordinal.GetHashCode(Value);
    public override string ToString() => Value;
}

internal class AppEntryChangeConverter : JsonConverter<AppEntryChange>
{
    public override AppEntryChange Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options) =>
        new(reader.GetString() ?? "");

    public override void Write(Utf8JsonWriter writer, AppEntryChange value, JsonSerializerOptions options) =>
        writer.WriteStringValue(value.Value);
}

/// <summary>Вид точки входа приложения</summary>
[JsonConverter(typeof(AppEntryKindConverter))]
public readonly struct AppEntryKind : IEquatable<AppEntryKind>
{
    private readonly string? _value;

    public AppEntryKind(string value) => _value = value ?? throw new ArgumentNullException(nameof(value));

    /// <summary>Запрос: читает базу</summary>
    public static AppEntryKind Query { get; } = new("query");
    /// <summary>Мутация: меняет базу</summary>
    public static AppEntryKind Mutation { get; } = new("mutation");
    /// <summary>Действие: сеть, Пачка, файлы и вызов других функций</summary>
    public static AppEntryKind Action { get; } = new("action");
    /// <summary>Задание: внешний вызов, который выполняется не больше одного раза</summary>
    public static AppEntryKind Job { get; } = new("job");
    /// <summary>Вебхук: принимает запросы внешнего сервиса</summary>
    public static AppEntryKind Webhook { get; } = new("webhook");
    /// <summary>Обработчик события Пачки</summary>
    public static AppEntryKind PachcaEvent { get; } = new("pachcaEvent");
    /// <summary>Виджет: блоки в сообщении чата для того, кто смотрит</summary>
    public static AppEntryKind Widget { get; } = new("widget");

    /// <summary>Every value this SDK version lists</summary>
    public static IReadOnlyList<AppEntryKind> Values { get; } = Array.AsReadOnly(new[] { Query, Mutation, Action, Job, Webhook, PachcaEvent, Widget });

    /// <summary>The value as it travels in JSON</summary>
    public string Value => _value ?? "";

    /// <summary>Whether this SDK version lists the value</summary>
    public bool IsKnown
    {
        get
        {
            foreach (var known in Values)
                if (Equals(known)) return true;
            return false;
        }
    }

    public static bool operator ==(AppEntryKind left, AppEntryKind right) => left.Equals(right);
    public static bool operator !=(AppEntryKind left, AppEntryKind right) => !left.Equals(right);
    public static implicit operator AppEntryKind(string value) => new(value);
    public bool Equals(AppEntryKind other) => string.Equals(Value, other.Value, StringComparison.Ordinal);
    public override bool Equals(object? obj) => obj is AppEntryKind other && Equals(other);
    public override int GetHashCode() => StringComparer.Ordinal.GetHashCode(Value);
    public override string ToString() => Value;
}

internal class AppEntryKindConverter : JsonConverter<AppEntryKind>
{
    public override AppEntryKind Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options) =>
        new(reader.GetString() ?? "");

    public override void Write(Utf8JsonWriter writer, AppEntryKind value, JsonSerializerOptions options) =>
        writer.WriteStringValue(value.Value);
}

/// <summary>Вид функции приложения</summary>
[JsonConverter(typeof(AppFunctionKindConverter))]
public readonly struct AppFunctionKind : IEquatable<AppFunctionKind>
{
    private readonly string? _value;

    public AppFunctionKind(string value) => _value = value ?? throw new ArgumentNullException(nameof(value));

    /// <summary>Читает данные приложения, вызывается методом чтения</summary>
    public static AppFunctionKind Query { get; } = new("query");
    /// <summary>Меняет данные приложения</summary>
    public static AppFunctionKind Mutation { get; } = new("mutation");
    /// <summary>Действует: меняет данные, обращается к API Пачки или во внешнюю сеть</summary>
    public static AppFunctionKind Action { get; } = new("action");
    /// <summary>Ставит задание в очередь и возвращает его номер, а выполняется задание после ответа</summary>
    public static AppFunctionKind Job { get; } = new("job");

    /// <summary>Every value this SDK version lists</summary>
    public static IReadOnlyList<AppFunctionKind> Values { get; } = Array.AsReadOnly(new[] { Query, Mutation, Action, Job });

    /// <summary>The value as it travels in JSON</summary>
    public string Value => _value ?? "";

    /// <summary>Whether this SDK version lists the value</summary>
    public bool IsKnown
    {
        get
        {
            foreach (var known in Values)
                if (Equals(known)) return true;
            return false;
        }
    }

    public static bool operator ==(AppFunctionKind left, AppFunctionKind right) => left.Equals(right);
    public static bool operator !=(AppFunctionKind left, AppFunctionKind right) => !left.Equals(right);
    public static implicit operator AppFunctionKind(string value) => new(value);
    public bool Equals(AppFunctionKind other) => string.Equals(Value, other.Value, StringComparison.Ordinal);
    public override bool Equals(object? obj) => obj is AppFunctionKind other && Equals(other);
    public override int GetHashCode() => StringComparer.Ordinal.GetHashCode(Value);
    public override string ToString() => Value;
}

internal class AppFunctionKindConverter : JsonConverter<AppFunctionKind>
{
    public override AppFunctionKind Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options) =>
        new(reader.GetString() ?? "");

    public override void Write(Utf8JsonWriter writer, AppFunctionKind value, JsonSerializerOptions options) =>
        writer.WriteStringValue(value.Value);
}

/// <summary>Откуда значение лимита</summary>
[JsonConverter(typeof(AppLimitSourceConverter))]
public readonly struct AppLimitSource : IEquatable<AppLimitSource>
{
    private readonly string? _value;

    public AppLimitSource(string value) => _value = value ?? throw new ArgumentNullException(nameof(value));

    /// <summary>Общее значение платформы приложений</summary>
    public static AppLimitSource Default { get; } = new("default");
    /// <summary>Задано этому пространству</summary>
    public static AppLimitSource Company { get; } = new("company");

    /// <summary>Every value this SDK version lists</summary>
    public static IReadOnlyList<AppLimitSource> Values { get; } = Array.AsReadOnly(new[] { Default, Company });

    /// <summary>The value as it travels in JSON</summary>
    public string Value => _value ?? "";

    /// <summary>Whether this SDK version lists the value</summary>
    public bool IsKnown
    {
        get
        {
            foreach (var known in Values)
                if (Equals(known)) return true;
            return false;
        }
    }

    public static bool operator ==(AppLimitSource left, AppLimitSource right) => left.Equals(right);
    public static bool operator !=(AppLimitSource left, AppLimitSource right) => !left.Equals(right);
    public static implicit operator AppLimitSource(string value) => new(value);
    public bool Equals(AppLimitSource other) => string.Equals(Value, other.Value, StringComparison.Ordinal);
    public override bool Equals(object? obj) => obj is AppLimitSource other && Equals(other);
    public override int GetHashCode() => StringComparer.Ordinal.GetHashCode(Value);
    public override string ToString() => Value;
}

internal class AppLimitSourceConverter : JsonConverter<AppLimitSource>
{
    public override AppLimitSource Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options) =>
        new(reader.GetString() ?? "");

    public override void Write(Utf8JsonWriter writer, AppLimitSource value, JsonSerializerOptions options) =>
        writer.WriteStringValue(value.Value);
}

/// <summary>Вид записи журнала приложения</summary>
[JsonConverter(typeof(AppLogKindConverter))]
public readonly struct AppLogKind : IEquatable<AppLogKind>
{
    private readonly string? _value;

    public AppLogKind(string value) => _value = value ?? throw new ArgumentNullException(nameof(value));

    /// <summary>Ошибка задания, обработчика вебхука или события либо ответ с ошибкой на запрос к адресу приложения. Ошибки функций, вызванных с экрана, не записываются</summary>
    public static AppLogKind Function { get; } = new("function");
    /// <summary>Запрос функции во внешнюю сеть</summary>
    public static AppLogKind Fetch { get; } = new("fetch");
    /// <summary>Запрос к API Пачки</summary>
    public static AppLogKind Pachca { get; } = new("pachca");
    /// <summary>Вызов вебхука приложения</summary>
    public static AppLogKind Webhook { get; } = new("webhook");
    /// <summary>Фронт приложения нарушил ограничения браузера</summary>
    public static AppLogKind Csp { get; } = new("csp");
    /// <summary>Событие Пачки для приложения: принято или не принято, причина в `reason`</summary>
    public static AppLogKind Event { get; } = new("event");
    /// <summary>Загрузка версии или отказ в ней (с кодом отказа в `reason`), предупреждение платформы о версии</summary>
    public static AppLogKind Platform { get; } = new("platform");
    /// <summary>Вызов функции через внешний API</summary>
    public static AppLogKind Api { get; } = new("api");
    /// <summary>Сброс доступа после смены аудитории или роли: сколько сотрудников и закрытых соединений</summary>
    public static AppLogKind Access { get; } = new("access");
    /// <summary>Виджет не собрался или на его кнопку пришёл отказ, причина в `reason`</summary>
    public static AppLogKind Widget { get; } = new("widget");
    /// <summary>Расписание остановили, возобновили или отменили в настройках приложения или через API</summary>
    public static AppLogKind Schedule { get; } = new("schedule");

    /// <summary>Every value this SDK version lists</summary>
    public static IReadOnlyList<AppLogKind> Values { get; } = Array.AsReadOnly(new[] { Function, Fetch, Pachca, Webhook, Csp, Event, Platform, Api, Access, Widget, Schedule });

    /// <summary>The value as it travels in JSON</summary>
    public string Value => _value ?? "";

    /// <summary>Whether this SDK version lists the value</summary>
    public bool IsKnown
    {
        get
        {
            foreach (var known in Values)
                if (Equals(known)) return true;
            return false;
        }
    }

    public static bool operator ==(AppLogKind left, AppLogKind right) => left.Equals(right);
    public static bool operator !=(AppLogKind left, AppLogKind right) => !left.Equals(right);
    public static implicit operator AppLogKind(string value) => new(value);
    public bool Equals(AppLogKind other) => string.Equals(Value, other.Value, StringComparison.Ordinal);
    public override bool Equals(object? obj) => obj is AppLogKind other && Equals(other);
    public override int GetHashCode() => StringComparer.Ordinal.GetHashCode(Value);
    public override string ToString() => Value;
}

internal class AppLogKindConverter : JsonConverter<AppLogKind>
{
    public override AppLogKind Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options) =>
        new(reader.GetString() ?? "");

    public override void Write(Utf8JsonWriter writer, AppLogKind value, JsonSerializerOptions options) =>
        writer.WriteStringValue(value.Value);
}

/// <summary>Вид записи в списке прав приложения</summary>
[JsonConverter(typeof(AppPermissionKindConverter))]
public readonly struct AppPermissionKind : IEquatable<AppPermissionKind>
{
    private readonly string? _value;

    public AppPermissionKind(string value) => _value = value ?? throw new ArgumentNullException(nameof(value));

    /// <summary>Право бота приложения</summary>
    public static AppPermissionKind Bot { get; } = new("bot");
    /// <summary>Право от имени пользователя</summary>
    public static AppPermissionKind User { get; } = new("user");
    /// <summary>Событие Пачки, на которое подписан бот</summary>
    public static AppPermissionKind Event { get; } = new("event");
    /// <summary>Сеть и устройства: хост запросов, хост фронта, вебхук, ключ внешнего сервиса, коннектор, прокси, камера, микрофон или геолокация</summary>
    public static AppPermissionKind Net { get; } = new("net");
    /// <summary>Предупреждение, например об опасной комбинации прав</summary>
    public static AppPermissionKind Warn { get; } = new("warn");

    /// <summary>Every value this SDK version lists</summary>
    public static IReadOnlyList<AppPermissionKind> Values { get; } = Array.AsReadOnly(new[] { Bot, User, Event, Net, Warn });

    /// <summary>The value as it travels in JSON</summary>
    public string Value => _value ?? "";

    /// <summary>Whether this SDK version lists the value</summary>
    public bool IsKnown
    {
        get
        {
            foreach (var known in Values)
                if (Equals(known)) return true;
            return false;
        }
    }

    public static bool operator ==(AppPermissionKind left, AppPermissionKind right) => left.Equals(right);
    public static bool operator !=(AppPermissionKind left, AppPermissionKind right) => !left.Equals(right);
    public static implicit operator AppPermissionKind(string value) => new(value);
    public bool Equals(AppPermissionKind other) => string.Equals(Value, other.Value, StringComparison.Ordinal);
    public override bool Equals(object? obj) => obj is AppPermissionKind other && Equals(other);
    public override int GetHashCode() => StringComparer.Ordinal.GetHashCode(Value);
    public override string ToString() => Value;
}

internal class AppPermissionKindConverter : JsonConverter<AppPermissionKind>
{
    public override AppPermissionKind Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options) =>
        new(reader.GetString() ?? "");

    public override void Write(Utf8JsonWriter writer, AppPermissionKind value, JsonSerializerOptions options) =>
        writer.WriteStringValue(value.Value);
}

/// <summary>Состояние вызова другого задания</summary>
[JsonConverter(typeof(AppScheduleCallStateConverter))]
public readonly struct AppScheduleCallState : IEquatable<AppScheduleCallState>
{
    private readonly string? _value;

    public AppScheduleCallState(string value) => _value = value ?? throw new ArgumentNullException(nameof(value));

    /// <summary>Ещё не передан</summary>
    public static AppScheduleCallState Pending { get; } = new("pending");
    /// <summary>Принят, задание выполняется</summary>
    public static AppScheduleCallState Delivered { get; } = new("delivered");
    /// <summary>Задание закончено, результат получен</summary>
    public static AppScheduleCallState Returned { get; } = new("returned");
    /// <summary>Отменён</summary>
    public static AppScheduleCallState Canceled { get; } = new("canceled");

    /// <summary>Every value this SDK version lists</summary>
    public static IReadOnlyList<AppScheduleCallState> Values { get; } = Array.AsReadOnly(new[] { Pending, Delivered, Returned, Canceled });

    /// <summary>The value as it travels in JSON</summary>
    public string Value => _value ?? "";

    /// <summary>Whether this SDK version lists the value</summary>
    public bool IsKnown
    {
        get
        {
            foreach (var known in Values)
                if (Equals(known)) return true;
            return false;
        }
    }

    public static bool operator ==(AppScheduleCallState left, AppScheduleCallState right) => left.Equals(right);
    public static bool operator !=(AppScheduleCallState left, AppScheduleCallState right) => !left.Equals(right);
    public static implicit operator AppScheduleCallState(string value) => new(value);
    public bool Equals(AppScheduleCallState other) => string.Equals(Value, other.Value, StringComparison.Ordinal);
    public override bool Equals(object? obj) => obj is AppScheduleCallState other && Equals(other);
    public override int GetHashCode() => StringComparer.Ordinal.GetHashCode(Value);
    public override string ToString() => Value;
}

internal class AppScheduleCallStateConverter : JsonConverter<AppScheduleCallState>
{
    public override AppScheduleCallState Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options) =>
        new(reader.GetString() ?? "");

    public override void Write(Utf8JsonWriter writer, AppScheduleCallState value, JsonSerializerOptions options) =>
        writer.WriteStringValue(value.Value);
}

/// <summary>Чем занят незаконченный запуск</summary>
[JsonConverter(typeof(AppScheduleRunPhaseConverter))]
public readonly struct AppScheduleRunPhase : IEquatable<AppScheduleRunPhase>
{
    private readonly string? _value;

    public AppScheduleRunPhase(string value) => _value = value ?? throw new ArgumentNullException(nameof(value));

    /// <summary>Обработчик работает</summary>
    public static AppScheduleRunPhase Running { get; } = new("running");
    /// <summary>Ждёт свободного места в очереди заданий</summary>
    public static AppScheduleRunPhase Ready { get; } = new("ready");
    /// <summary>Ждёт своего срока, срока отложенного шага или результата вызванного задания</summary>
    public static AppScheduleRunPhase Waiting { get; } = new("waiting");

    /// <summary>Every value this SDK version lists</summary>
    public static IReadOnlyList<AppScheduleRunPhase> Values { get; } = Array.AsReadOnly(new[] { Running, Ready, Waiting });

    /// <summary>The value as it travels in JSON</summary>
    public string Value => _value ?? "";

    /// <summary>Whether this SDK version lists the value</summary>
    public bool IsKnown
    {
        get
        {
            foreach (var known in Values)
                if (Equals(known)) return true;
            return false;
        }
    }

    public static bool operator ==(AppScheduleRunPhase left, AppScheduleRunPhase right) => left.Equals(right);
    public static bool operator !=(AppScheduleRunPhase left, AppScheduleRunPhase right) => !left.Equals(right);
    public static implicit operator AppScheduleRunPhase(string value) => new(value);
    public bool Equals(AppScheduleRunPhase other) => string.Equals(Value, other.Value, StringComparison.Ordinal);
    public override bool Equals(object? obj) => obj is AppScheduleRunPhase other && Equals(other);
    public override int GetHashCode() => StringComparer.Ordinal.GetHashCode(Value);
    public override string ToString() => Value;
}

internal class AppScheduleRunPhaseConverter : JsonConverter<AppScheduleRunPhase>
{
    public override AppScheduleRunPhase Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options) =>
        new(reader.GetString() ?? "");

    public override void Write(Utf8JsonWriter writer, AppScheduleRunPhase value, JsonSerializerOptions options) =>
        writer.WriteStringValue(value.Value);
}

/// <summary>Состояние запуска</summary>
[JsonConverter(typeof(AppScheduleRunStateConverter))]
public readonly struct AppScheduleRunState : IEquatable<AppScheduleRunState>
{
    private readonly string? _value;

    public AppScheduleRunState(string value) => _value = value ?? throw new ArgumentNullException(nameof(value));

    /// <summary>Ещё не начался</summary>
    public static AppScheduleRunState Pending { get; } = new("pending");
    /// <summary>Начался и не закончен, в том числе пока ждёт отложенного шага или другого задания</summary>
    public static AppScheduleRunState Running { get; } = new("running");
    /// <summary>Закончен</summary>
    public static AppScheduleRunState Success { get; } = new("success");
    /// <summary>Закончен с ошибкой</summary>
    public static AppScheduleRunState Failed { get; } = new("failed");
    /// <summary>Отменён</summary>
    public static AppScheduleRunState Canceled { get; } = new("canceled");
    /// <summary>Не состоялся: причина в `error`</summary>
    public static AppScheduleRunState Skipped { get; } = new("skipped");

    /// <summary>Every value this SDK version lists</summary>
    public static IReadOnlyList<AppScheduleRunState> Values { get; } = Array.AsReadOnly(new[] { Pending, Running, Success, Failed, Canceled, Skipped });

    /// <summary>The value as it travels in JSON</summary>
    public string Value => _value ?? "";

    /// <summary>Whether this SDK version lists the value</summary>
    public bool IsKnown
    {
        get
        {
            foreach (var known in Values)
                if (Equals(known)) return true;
            return false;
        }
    }

    public static bool operator ==(AppScheduleRunState left, AppScheduleRunState right) => left.Equals(right);
    public static bool operator !=(AppScheduleRunState left, AppScheduleRunState right) => !left.Equals(right);
    public static implicit operator AppScheduleRunState(string value) => new(value);
    public bool Equals(AppScheduleRunState other) => string.Equals(Value, other.Value, StringComparison.Ordinal);
    public override bool Equals(object? obj) => obj is AppScheduleRunState other && Equals(other);
    public override int GetHashCode() => StringComparer.Ordinal.GetHashCode(Value);
    public override string ToString() => Value;
}

internal class AppScheduleRunStateConverter : JsonConverter<AppScheduleRunState>
{
    public override AppScheduleRunState Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options) =>
        new(reader.GetString() ?? "");

    public override void Write(Utf8JsonWriter writer, AppScheduleRunState value, JsonSerializerOptions options) =>
        writer.WriteStringValue(value.Value);
}

/// <summary>Состояние расписания</summary>
[JsonConverter(typeof(AppScheduleStateConverter))]
public readonly struct AppScheduleState : IEquatable<AppScheduleState>
{
    private readonly string? _value;

    public AppScheduleState(string value) => _value = value ?? throw new ArgumentNullException(nameof(value));

    /// <summary>Работает: ждёт следующего срока или его запуск идёт</summary>
    public static AppScheduleState Active { get; } = new("active");
    /// <summary>Приостановлено человеком или потому, что задания больше нет в версии</summary>
    public static AppScheduleState Paused { get; } = new("paused");
    /// <summary>Ждёт согласия сотрудника на права задания, после него продолжится само</summary>
    public static AppScheduleState ConsentRequired { get; } = new("consent_required");
    /// <summary>Разовое расписание отработало, или его срок прошёл на паузе</summary>
    public static AppScheduleState Done { get; } = new("done");
    /// <summary>Отменено, возобновить нельзя</summary>
    public static AppScheduleState Canceled { get; } = new("canceled");

    /// <summary>Every value this SDK version lists</summary>
    public static IReadOnlyList<AppScheduleState> Values { get; } = Array.AsReadOnly(new[] { Active, Paused, ConsentRequired, Done, Canceled });

    /// <summary>The value as it travels in JSON</summary>
    public string Value => _value ?? "";

    /// <summary>Whether this SDK version lists the value</summary>
    public bool IsKnown
    {
        get
        {
            foreach (var known in Values)
                if (Equals(known)) return true;
            return false;
        }
    }

    public static bool operator ==(AppScheduleState left, AppScheduleState right) => left.Equals(right);
    public static bool operator !=(AppScheduleState left, AppScheduleState right) => !left.Equals(right);
    public static implicit operator AppScheduleState(string value) => new(value);
    public bool Equals(AppScheduleState other) => string.Equals(Value, other.Value, StringComparison.Ordinal);
    public override bool Equals(object? obj) => obj is AppScheduleState other && Equals(other);
    public override int GetHashCode() => StringComparer.Ordinal.GetHashCode(Value);
    public override string ToString() => Value;
}

internal class AppScheduleStateConverter : JsonConverter<AppScheduleState>
{
    public override AppScheduleState Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options) =>
        new(reader.GetString() ?? "");

    public override void Write(Utf8JsonWriter writer, AppScheduleState value, JsonSerializerOptions options) =>
        writer.WriteStringValue(value.Value);
}

/// <summary>Состояние шага</summary>
[JsonConverter(typeof(AppScheduleStepStateConverter))]
public readonly struct AppScheduleStepState : IEquatable<AppScheduleStepState>
{
    private readonly string? _value;

    public AppScheduleStepState(string value) => _value = value ?? throw new ArgumentNullException(nameof(value));

    /// <summary>Ждёт места в очереди</summary>
    public static AppScheduleStepState Ready { get; } = new("ready");
    /// <summary>Ждёт своего срока или результата вызванного задания</summary>
    public static AppScheduleStepState Waiting { get; } = new("waiting");
    /// <summary>Выполняется</summary>
    public static AppScheduleStepState Running { get; } = new("running");
    /// <summary>Выполнен</summary>
    public static AppScheduleStepState Success { get; } = new("success");
    /// <summary>Закончен с ошибкой</summary>
    public static AppScheduleStepState Failed { get; } = new("failed");
    /// <summary>Отменён</summary>
    public static AppScheduleStepState Canceled { get; } = new("canceled");

    /// <summary>Every value this SDK version lists</summary>
    public static IReadOnlyList<AppScheduleStepState> Values { get; } = Array.AsReadOnly(new[] { Ready, Waiting, Running, Success, Failed, Canceled });

    /// <summary>The value as it travels in JSON</summary>
    public string Value => _value ?? "";

    /// <summary>Whether this SDK version lists the value</summary>
    public bool IsKnown
    {
        get
        {
            foreach (var known in Values)
                if (Equals(known)) return true;
            return false;
        }
    }

    public static bool operator ==(AppScheduleStepState left, AppScheduleStepState right) => left.Equals(right);
    public static bool operator !=(AppScheduleStepState left, AppScheduleStepState right) => !left.Equals(right);
    public static implicit operator AppScheduleStepState(string value) => new(value);
    public bool Equals(AppScheduleStepState other) => string.Equals(Value, other.Value, StringComparison.Ordinal);
    public override bool Equals(object? obj) => obj is AppScheduleStepState other && Equals(other);
    public override int GetHashCode() => StringComparer.Ordinal.GetHashCode(Value);
    public override string ToString() => Value;
}

internal class AppScheduleStepStateConverter : JsonConverter<AppScheduleStepState>
{
    public override AppScheduleStepState Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options) =>
        new(reader.GetString() ?? "");

    public override void Write(Utf8JsonWriter writer, AppScheduleStepState value, JsonSerializerOptions options) =>
        writer.WriteStringValue(value.Value);
}

/// <summary>Вид шага задания</summary>
[JsonConverter(typeof(AppScheduleStepTypeConverter))]
public readonly struct AppScheduleStepType : IEquatable<AppScheduleStepType>
{
    private readonly string? _value;

    public AppScheduleStepType(string value) => _value = value ?? throw new ArgumentNullException(nameof(value));

    /// <summary>Обращается к сети, Пачке и другим функциям</summary>
    public static AppScheduleStepType Action { get; } = new("action");
    /// <summary>Меняет базу одной транзакцией</summary>
    public static AppScheduleStepType Mutation { get; } = new("mutation");

    /// <summary>Every value this SDK version lists</summary>
    public static IReadOnlyList<AppScheduleStepType> Values { get; } = Array.AsReadOnly(new[] { Action, Mutation });

    /// <summary>The value as it travels in JSON</summary>
    public string Value => _value ?? "";

    /// <summary>Whether this SDK version lists the value</summary>
    public bool IsKnown
    {
        get
        {
            foreach (var known in Values)
                if (Equals(known)) return true;
            return false;
        }
    }

    public static bool operator ==(AppScheduleStepType left, AppScheduleStepType right) => left.Equals(right);
    public static bool operator !=(AppScheduleStepType left, AppScheduleStepType right) => !left.Equals(right);
    public static implicit operator AppScheduleStepType(string value) => new(value);
    public bool Equals(AppScheduleStepType other) => string.Equals(Value, other.Value, StringComparison.Ordinal);
    public override bool Equals(object? obj) => obj is AppScheduleStepType other && Equals(other);
    public override int GetHashCode() => StringComparer.Ordinal.GetHashCode(Value);
    public override string ToString() => Value;
}

internal class AppScheduleStepTypeConverter : JsonConverter<AppScheduleStepType>
{
    public override AppScheduleStepType Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options) =>
        new(reader.GetString() ?? "");

    public override void Write(Utf8JsonWriter writer, AppScheduleStepType value, JsonSerializerOptions options) =>
        writer.WriteStringValue(value.Value);
}

/// <summary>Чем кончился вызов</summary>
[JsonConverter(typeof(AuditAppCallOutcomeConverter))]
public readonly struct AuditAppCallOutcome : IEquatable<AuditAppCallOutcome>
{
    private readonly string? _value;

    public AuditAppCallOutcome(string value) => _value = value ?? throw new ArgumentNullException(nameof(value));

    /// <summary>Функция или метод выполнились</summary>
    public static AuditAppCallOutcome Ok { get; } = new("ok");
    /// <summary>Вызов не разрешён, функция не запускалась</summary>
    public static AuditAppCallOutcome Refused { get; } = new("refused");
    /// <summary>Ответ с ошибкой</summary>
    public static AuditAppCallOutcome Failed { get; } = new("failed");
    /// <summary>Ответа нет, действие могло выполниться</summary>
    public static AuditAppCallOutcome Unknown { get; } = new("unknown");

    /// <summary>Every value this SDK version lists</summary>
    public static IReadOnlyList<AuditAppCallOutcome> Values { get; } = Array.AsReadOnly(new[] { Ok, Refused, Failed, Unknown });

    /// <summary>The value as it travels in JSON</summary>
    public string Value => _value ?? "";

    /// <summary>Whether this SDK version lists the value</summary>
    public bool IsKnown
    {
        get
        {
            foreach (var known in Values)
                if (Equals(known)) return true;
            return false;
        }
    }

    public static bool operator ==(AuditAppCallOutcome left, AuditAppCallOutcome right) => left.Equals(right);
    public static bool operator !=(AuditAppCallOutcome left, AuditAppCallOutcome right) => !left.Equals(right);
    public static implicit operator AuditAppCallOutcome(string value) => new(value);
    public bool Equals(AuditAppCallOutcome other) => string.Equals(Value, other.Value, StringComparison.Ordinal);
    public override bool Equals(object? obj) => obj is AuditAppCallOutcome other && Equals(other);
    public override int GetHashCode() => StringComparer.Ordinal.GetHashCode(Value);
    public override string ToString() => Value;
}

internal class AuditAppCallOutcomeConverter : JsonConverter<AuditAppCallOutcome>
{
    public override AuditAppCallOutcome Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options) =>
        new(reader.GetString() ?? "");

    public override void Write(Utf8JsonWriter writer, AuditAppCallOutcome value, JsonSerializerOptions options) =>
        writer.WriteStringValue(value.Value);
}

/// <summary>Тип аудит-события</summary>
[JsonConverter(typeof(AuditEventKeyConverter))]
public readonly struct AuditEventKey : IEquatable<AuditEventKey>
{
    private readonly string? _value;

    public AuditEventKey(string value) => _value = value ?? throw new ArgumentNullException(nameof(value));

    /// <summary>Пользователь успешно вошел в систему</summary>
    public static AuditEventKey UserLogin { get; } = new("user_login");
    /// <summary>Пользователь вышел из системы</summary>
    public static AuditEventKey UserLogout { get; } = new("user_logout");
    /// <summary>Неудачная попытка двухфакторной аутентификации</summary>
    public static AuditEventKey User2faFail { get; } = new("user_2fa_fail");
    /// <summary>Успешная двухфакторная аутентификация</summary>
    public static AuditEventKey User2faSuccess { get; } = new("user_2fa_success");
    /// <summary>Двухфакторная аутентификация отключена у сотрудника</summary>
    public static AuditEventKey User2faDisabled { get; } = new("user_2fa_disabled");
    /// <summary>Создан QR-код для входа в мобильное приложение</summary>
    public static AuditEventKey LoginGrantCreated { get; } = new("login_grant_created");
    /// <summary>Сотрудник подтвердил вход по QR-коду</summary>
    public static AuditEventKey LoginGrantApproved { get; } = new("login_grant_approved");
    /// <summary>Вход по QR-коду отклонён</summary>
    public static AuditEventKey LoginGrantDenied { get; } = new("login_grant_denied");
    /// <summary>Создана новая учетная запись пользователя</summary>
    public static AuditEventKey UserCreated { get; } = new("user_created");
    /// <summary>Учетная запись пользователя удалена</summary>
    public static AuditEventKey UserDeleted { get; } = new("user_deleted");
    /// <summary>Роль пользователя была изменена</summary>
    public static AuditEventKey UserRoleChanged { get; } = new("user_role_changed");
    /// <summary>Данные пользователя обновлены</summary>
    public static AuditEventKey UserUpdated { get; } = new("user_updated");
    /// <summary>Создан новый тег</summary>
    public static AuditEventKey TagCreated { get; } = new("tag_created");
    /// <summary>Тег удален</summary>
    public static AuditEventKey TagDeleted { get; } = new("tag_deleted");
    /// <summary>Пользователь добавлен в тег</summary>
    public static AuditEventKey UserAddedToTag { get; } = new("user_added_to_tag");
    /// <summary>Пользователь удален из тега</summary>
    public static AuditEventKey UserRemovedFromTag { get; } = new("user_removed_from_tag");
    /// <summary>Создан новый чат</summary>
    public static AuditEventKey ChatCreated { get; } = new("chat_created");
    /// <summary>Чат переименован</summary>
    public static AuditEventKey ChatRenamed { get; } = new("chat_renamed");
    /// <summary>Изменены права доступа к чату</summary>
    public static AuditEventKey ChatPermissionChanged { get; } = new("chat_permission_changed");
    /// <summary>Пользователь присоединился к чату</summary>
    public static AuditEventKey UserChatJoin { get; } = new("user_chat_join");
    /// <summary>Участник вышел из чата сам, его исключили или перевели в гости. Уход вместе с тегом записывает событие `user_removed_from_tag` или `tag_removed_from_chat`.</summary>
    public static AuditEventKey UserChatLeave { get; } = new("user_chat_leave");
    /// <summary>Тег добавлен в чат</summary>
    public static AuditEventKey TagAddedToChat { get; } = new("tag_added_to_chat");
    /// <summary>Тег удален из чата</summary>
    public static AuditEventKey TagRemovedFromChat { get; } = new("tag_removed_from_chat");
    /// <summary>Сообщение отредактировано</summary>
    public static AuditEventKey MessageUpdated { get; } = new("message_updated");
    /// <summary>Сообщение удалено</summary>
    public static AuditEventKey MessageDeleted { get; } = new("message_deleted");
    /// <summary>Сообщение создано</summary>
    public static AuditEventKey MessageCreated { get; } = new("message_created");
    /// <summary>Реакция добавлена</summary>
    public static AuditEventKey ReactionCreated { get; } = new("reaction_created");
    /// <summary>Реакция удалена</summary>
    public static AuditEventKey ReactionDeleted { get; } = new("reaction_deleted");
    /// <summary>Тред создан</summary>
    public static AuditEventKey ThreadCreated { get; } = new("thread_created");
    /// <summary>Создан новый токен доступа</summary>
    public static AuditEventKey AccessTokenCreated { get; } = new("access_token_created");
    /// <summary>Токен доступа обновлен</summary>
    public static AuditEventKey AccessTokenUpdated { get; } = new("access_token_updated");
    /// <summary>Токен доступа удален</summary>
    public static AuditEventKey AccessTokenDestroy { get; } = new("access_token_destroy");
    /// <summary>Данные зашифрованы</summary>
    public static AuditEventKey KmsEncrypt { get; } = new("kms_encrypt");
    /// <summary>Данные расшифрованы</summary>
    public static AuditEventKey KmsDecrypt { get; } = new("kms_decrypt");
    /// <summary>Начат перенос ключей данных под новый ключ шифрования</summary>
    public static AuditEventKey KmsKeyMigrationStarted { get; } = new("kms_key_migration_started");
    /// <summary>Завершён перенос ключей данных под новый ключ шифрования</summary>
    public static AuditEventKey KmsKeyMigrationCompleted { get; } = new("kms_key_migration_completed");
    /// <summary>Доступ к журналам аудита получен</summary>
    public static AuditEventKey AuditEventsAccessed { get; } = new("audit_events_accessed");
    /// <summary>Получен список всех чатов пространства</summary>
    public static AuditEventKey CompanyChatsAccessed { get; } = new("company_chats_accessed");
    /// <summary>Получен список всех ботов пространства</summary>
    public static AuditEventKey CompanyBotsAccessed { get; } = new("company_bots_accessed");
    /// <summary>Получена история сообщения</summary>
    public static AuditEventKey CompanyMessagesAccessed { get; } = new("company_messages_accessed");
    /// <summary>Срабатывание правила DLP-системы</summary>
    public static AuditEventKey DlpViolationDetected { get; } = new("dlp_violation_detected");
    /// <summary>Поиск сотрудников через API</summary>
    public static AuditEventKey SearchUsersApi { get; } = new("search_users_api");
    /// <summary>Поиск чатов через API</summary>
    public static AuditEventKey SearchChatsApi { get; } = new("search_chats_api");
    /// <summary>Поиск сообщений через API</summary>
    public static AuditEventKey SearchMessagesApi { get; } = new("search_messages_api");
    /// <summary>Изменены скоупы токена бота</summary>
    public static AuditEventKey BotScopesUpdated { get; } = new("bot_scopes_updated");
    /// <summary>Изменены настройки исходящего вебхука бота</summary>
    public static AuditEventKey BotWebhookSettingsUpdated { get; } = new("bot_webhook_settings_updated");
    /// <summary>Токен бота перевыпущен (ротация)</summary>
    public static AuditEventKey BotTokenRecreated { get; } = new("bot_token_recreated");
    /// <summary>Бот удалён</summary>
    public static AuditEventKey BotDeleted { get; } = new("bot_deleted");
    /// <summary>Изменены параметры OAuth-клиента бота</summary>
    public static AuditEventKey BotOauthClientUpdated { get; } = new("bot_oauth_client_updated");
    /// <summary>У бота выключена авторизация от имени сотрудника</summary>
    public static AuditEventKey BotOauthClientDisabled { get; } = new("bot_oauth_client_disabled");
    /// <summary>Обновлён секрет OAuth-клиента бота</summary>
    public static AuditEventKey BotOauthClientSecretRotated { get; } = new("bot_oauth_client_secret_rotated");
    /// <summary>Выпущен секрет OAuth-клиента бота</summary>
    public static AuditEventKey BotOauthClientSecretIssued { get; } = new("bot_oauth_client_secret_issued");
    /// <summary>Выпущен токен бота</summary>
    public static AuditEventKey BotTokenCreated { get; } = new("bot_token_created");
    /// <summary>Изменены имя или скоупы токена бота</summary>
    public static AuditEventKey BotTokenUpdated { get; } = new("bot_token_updated");
    /// <summary>Отдельный токен бота перевыпущен</summary>
    public static AuditEventKey BotTokenReissued { get; } = new("bot_token_reissued");
    /// <summary>Токен бота удалён</summary>
    public static AuditEventKey BotTokenDeleted { get; } = new("bot_token_deleted");
    /// <summary>Пользователь выдал OAuth-клиенту доступ к своим данным</summary>
    public static AuditEventKey OauthAuthorizationGranted { get; } = new("oauth_authorization_granted");
    /// <summary>Доступ OAuth-клиента к данным пользователя отозван</summary>
    public static AuditEventKey OauthAuthorizationRevoked { get; } = new("oauth_authorization_revoked");
    /// <summary>OAuth-клиент отозвал выданный ему токен</summary>
    public static AuditEventKey OauthTokenRevoked { get; } = new("oauth_token_revoked");
    /// <summary>Сотрудник подтвердил вход приложения с устройства</summary>
    public static AuditEventKey OauthDeviceAuthorizationApproved { get; } = new("oauth_device_authorization_approved");
    /// <summary>Сотрудник отклонил вход приложения с устройства</summary>
    public static AuditEventKey OauthDeviceAuthorizationDenied { get; } = new("oauth_device_authorization_denied");
    /// <summary>Видеозвонок начат</summary>
    public static AuditEventKey VideoCallStarted { get; } = new("video_call_started");
    /// <summary>Видеозвонок завершён</summary>
    public static AuditEventKey VideoCallFinished { get; } = new("video_call_finished");
    /// <summary>Запись видеозвонка готова</summary>
    public static AuditEventKey VideoCallRecordingReady { get; } = new("video_call_recording_ready");
    /// <summary>Отключена интеграция с Exchange</summary>
    public static AuditEventKey ExchangeDisabled { get; } = new("exchange_disabled");
    /// <summary>Сотрудник разрешил приложению камеру, микрофон или геопозицию и запомнил выбор</summary>
    public static AuditEventKey EmbeddedAppDevicesGranted { get; } = new("embedded_app_devices_granted");
    /// <summary>Сотрудник отключил запомненный доступ приложения к устройству</summary>
    public static AuditEventKey EmbeddedAppDeviceDisabled { get; } = new("embedded_app_device_disabled");
    /// <summary>Приложение вызвало функцию другого приложения или метод API от подключённого бота</summary>
    public static AuditEventKey EmbeddedAppCall { get; } = new("embedded_app_call");

    /// <summary>Every value this SDK version lists</summary>
    public static IReadOnlyList<AuditEventKey> Values { get; } = Array.AsReadOnly(new[] { UserLogin, UserLogout, User2faFail, User2faSuccess, User2faDisabled, LoginGrantCreated, LoginGrantApproved, LoginGrantDenied, UserCreated, UserDeleted, UserRoleChanged, UserUpdated, TagCreated, TagDeleted, UserAddedToTag, UserRemovedFromTag, ChatCreated, ChatRenamed, ChatPermissionChanged, UserChatJoin, UserChatLeave, TagAddedToChat, TagRemovedFromChat, MessageUpdated, MessageDeleted, MessageCreated, ReactionCreated, ReactionDeleted, ThreadCreated, AccessTokenCreated, AccessTokenUpdated, AccessTokenDestroy, KmsEncrypt, KmsDecrypt, KmsKeyMigrationStarted, KmsKeyMigrationCompleted, AuditEventsAccessed, CompanyChatsAccessed, CompanyBotsAccessed, CompanyMessagesAccessed, DlpViolationDetected, SearchUsersApi, SearchChatsApi, SearchMessagesApi, BotScopesUpdated, BotWebhookSettingsUpdated, BotTokenRecreated, BotDeleted, BotOauthClientUpdated, BotOauthClientDisabled, BotOauthClientSecretRotated, BotOauthClientSecretIssued, BotTokenCreated, BotTokenUpdated, BotTokenReissued, BotTokenDeleted, OauthAuthorizationGranted, OauthAuthorizationRevoked, OauthTokenRevoked, OauthDeviceAuthorizationApproved, OauthDeviceAuthorizationDenied, VideoCallStarted, VideoCallFinished, VideoCallRecordingReady, ExchangeDisabled, EmbeddedAppDevicesGranted, EmbeddedAppDeviceDisabled, EmbeddedAppCall });

    /// <summary>The value as it travels in JSON</summary>
    public string Value => _value ?? "";

    /// <summary>Whether this SDK version lists the value</summary>
    public bool IsKnown
    {
        get
        {
            foreach (var known in Values)
                if (Equals(known)) return true;
            return false;
        }
    }

    public static bool operator ==(AuditEventKey left, AuditEventKey right) => left.Equals(right);
    public static bool operator !=(AuditEventKey left, AuditEventKey right) => !left.Equals(right);
    public static implicit operator AuditEventKey(string value) => new(value);
    public bool Equals(AuditEventKey other) => string.Equals(Value, other.Value, StringComparison.Ordinal);
    public override bool Equals(object? obj) => obj is AuditEventKey other && Equals(other);
    public override int GetHashCode() => StringComparer.Ordinal.GetHashCode(Value);
    public override string ToString() => Value;
}

internal class AuditEventKeyConverter : JsonConverter<AuditEventKey>
{
    public override AuditEventKey Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options) =>
        new(reader.GetString() ?? "");

    public override void Write(Utf8JsonWriter writer, AuditEventKey value, JsonSerializerOptions options) =>
        writer.WriteStringValue(value.Value);
}

/// <summary>Причина отказа во входе по QR-коду</summary>
[JsonConverter(typeof(AuditLoginGrantDenyReasonConverter))]
public readonly struct AuditLoginGrantDenyReason : IEquatable<AuditLoginGrantDenyReason>
{
    private readonly string? _value;

    public AuditLoginGrantDenyReason(string value) => _value = value ?? throw new ArgumentNullException(nameof(value));

    /// <summary>Сотрудник отклонил вход</summary>
    public static AuditLoginGrantDenyReason Denied { get; } = new("denied");
    /// <summary>Сотрудник ввёл не те цифры, что показало устройство</summary>
    public static AuditLoginGrantDenyReason VerificationFailed { get; } = new("verification_failed");

    /// <summary>Every value this SDK version lists</summary>
    public static IReadOnlyList<AuditLoginGrantDenyReason> Values { get; } = Array.AsReadOnly(new[] { Denied, VerificationFailed });

    /// <summary>The value as it travels in JSON</summary>
    public string Value => _value ?? "";

    /// <summary>Whether this SDK version lists the value</summary>
    public bool IsKnown
    {
        get
        {
            foreach (var known in Values)
                if (Equals(known)) return true;
            return false;
        }
    }

    public static bool operator ==(AuditLoginGrantDenyReason left, AuditLoginGrantDenyReason right) => left.Equals(right);
    public static bool operator !=(AuditLoginGrantDenyReason left, AuditLoginGrantDenyReason right) => !left.Equals(right);
    public static implicit operator AuditLoginGrantDenyReason(string value) => new(value);
    public bool Equals(AuditLoginGrantDenyReason other) => string.Equals(Value, other.Value, StringComparison.Ordinal);
    public override bool Equals(object? obj) => obj is AuditLoginGrantDenyReason other && Equals(other);
    public override int GetHashCode() => StringComparer.Ordinal.GetHashCode(Value);
    public override string ToString() => Value;
}

internal class AuditLoginGrantDenyReasonConverter : JsonConverter<AuditLoginGrantDenyReason>
{
    public override AuditLoginGrantDenyReason Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options) =>
        new(reader.GetString() ?? "");

    public override void Write(Utf8JsonWriter writer, AuditLoginGrantDenyReason value, JsonSerializerOptions options) =>
        writer.WriteStringValue(value.Value);
}

/// <summary>Платформа мобильного приложения, в котором выполняется вход по QR-коду</summary>
[JsonConverter(typeof(AuditLoginGrantDevicePlatformConverter))]
public readonly struct AuditLoginGrantDevicePlatform : IEquatable<AuditLoginGrantDevicePlatform>
{
    private readonly string? _value;

    public AuditLoginGrantDevicePlatform(string value) => _value = value ?? throw new ArgumentNullException(nameof(value));

    /// <summary>Приложение для iOS</summary>
    public static AuditLoginGrantDevicePlatform IOS { get; } = new("iOS");
    /// <summary>Приложение для Android</summary>
    public static AuditLoginGrantDevicePlatform Android { get; } = new("Android");
    /// <summary>Приложение для Android из RuStore</summary>
    public static AuditLoginGrantDevicePlatform Rustore { get; } = new("Rustore");
    /// <summary>Приложение для Android из AppGallery</summary>
    public static AuditLoginGrantDevicePlatform Appgallery { get; } = new("Appgallery");

    /// <summary>Every value this SDK version lists</summary>
    public static IReadOnlyList<AuditLoginGrantDevicePlatform> Values { get; } = Array.AsReadOnly(new[] { IOS, Android, Rustore, Appgallery });

    /// <summary>The value as it travels in JSON</summary>
    public string Value => _value ?? "";

    /// <summary>Whether this SDK version lists the value</summary>
    public bool IsKnown
    {
        get
        {
            foreach (var known in Values)
                if (Equals(known)) return true;
            return false;
        }
    }

    public static bool operator ==(AuditLoginGrantDevicePlatform left, AuditLoginGrantDevicePlatform right) => left.Equals(right);
    public static bool operator !=(AuditLoginGrantDevicePlatform left, AuditLoginGrantDevicePlatform right) => !left.Equals(right);
    public static implicit operator AuditLoginGrantDevicePlatform(string value) => new(value);
    public bool Equals(AuditLoginGrantDevicePlatform other) => string.Equals(Value, other.Value, StringComparison.Ordinal);
    public override bool Equals(object? obj) => obj is AuditLoginGrantDevicePlatform other && Equals(other);
    public override int GetHashCode() => StringComparer.Ordinal.GetHashCode(Value);
    public override string ToString() => Value;
}

internal class AuditLoginGrantDevicePlatformConverter : JsonConverter<AuditLoginGrantDevicePlatform>
{
    public override AuditLoginGrantDevicePlatform Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options) =>
        new(reader.GetString() ?? "");

    public override void Write(Utf8JsonWriter writer, AuditLoginGrantDevicePlatform value, JsonSerializerOptions options) =>
        writer.WriteStringValue(value.Value);
}

/// <summary>Роль, которой разрешено редактировать настройки бота</summary>
[JsonConverter(typeof(BotCanEditConverter))]
public readonly struct BotCanEdit : IEquatable<BotCanEdit>
{
    private readonly string? _value;

    public BotCanEdit(string value) => _value = value ?? throw new ArgumentNullException(nameof(value));

    /// <summary>Администраторы компании</summary>
    public static BotCanEdit Admin { get; } = new("admin");
    /// <summary>Владельцы и администраторы неархивных бесед и каналов, в которые добавлен бот</summary>
    public static BotCanEdit ChatOwners { get; } = new("chat_owners");

    /// <summary>Every value this SDK version lists</summary>
    public static IReadOnlyList<BotCanEdit> Values { get; } = Array.AsReadOnly(new[] { Admin, ChatOwners });

    /// <summary>The value as it travels in JSON</summary>
    public string Value => _value ?? "";

    /// <summary>Whether this SDK version lists the value</summary>
    public bool IsKnown
    {
        get
        {
            foreach (var known in Values)
                if (Equals(known)) return true;
            return false;
        }
    }

    public static bool operator ==(BotCanEdit left, BotCanEdit right) => left.Equals(right);
    public static bool operator !=(BotCanEdit left, BotCanEdit right) => !left.Equals(right);
    public static implicit operator BotCanEdit(string value) => new(value);
    public bool Equals(BotCanEdit other) => string.Equals(Value, other.Value, StringComparison.Ordinal);
    public override bool Equals(object? obj) => obj is BotCanEdit other && Equals(other);
    public override int GetHashCode() => StringComparer.Ordinal.GetHashCode(Value);
    public override string ToString() => Value;
}

internal class BotCanEditConverter : JsonConverter<BotCanEdit>
{
    public override BotCanEdit Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options) =>
        new(reader.GetString() ?? "");

    public override void Write(Utf8JsonWriter writer, BotCanEdit value, JsonSerializerOptions options) =>
        writer.WriteStringValue(value.Value);
}

/// <summary>Событие исходящего вебхука бота</summary>
[JsonConverter(typeof(BotEventNameConverter))]
public readonly struct BotEventName : IEquatable<BotEventName>
{
    private readonly string? _value;

    public BotEventName(string value) => _value = value ?? throw new ArgumentNullException(nameof(value));

    /// <summary>Новое сообщение</summary>
    public static BotEventName MessageNew { get; } = new("message_new");
    /// <summary>Сообщение отредактировано</summary>
    public static BotEventName MessageUpdate { get; } = new("message_update");
    /// <summary>Сообщение удалено</summary>
    public static BotEventName MessageDelete { get; } = new("message_delete");
    /// <summary>Добавлена реакция</summary>
    public static BotEventName ReactionNew { get; } = new("reaction_new");
    /// <summary>Реакция удалена</summary>
    public static BotEventName ReactionDelete { get; } = new("reaction_delete");
    /// <summary>Нажата кнопка</summary>
    public static BotEventName ButtonClick { get; } = new("button_click");
    /// <summary>В сообщении отправлена ссылка (для unfurl)</summary>
    public static BotEventName MessageLinkShared { get; } = new("message_link_shared");
    /// <summary>Участник добавлен в чат</summary>
    public static BotEventName ChatMemberAdd { get; } = new("chat_member_add");
    /// <summary>Участник удалён из чата или вышел сам</summary>
    public static BotEventName ChatMemberRemove { get; } = new("chat_member_remove");
    /// <summary>Сотрудник приглашён в компанию</summary>
    public static BotEventName CompanyMemberInvite { get; } = new("company_member_invite");
    /// <summary>Сотрудник подтвердил приглашение</summary>
    public static BotEventName CompanyMemberConfirm { get; } = new("company_member_confirm");
    /// <summary>Сотрудник деактивирован</summary>
    public static BotEventName CompanyMemberSuspend { get; } = new("company_member_suspend");
    /// <summary>Сотрудник активирован</summary>
    public static BotEventName CompanyMemberActivate { get; } = new("company_member_activate");
    /// <summary>Сотрудник удалён из компании</summary>
    public static BotEventName CompanyMemberDelete { get; } = new("company_member_delete");
    /// <summary>Данные сотрудника изменены</summary>
    public static BotEventName CompanyMemberUpdate { get; } = new("company_member_update");
    /// <summary>Видеозвонок начался</summary>
    public static BotEventName VideoCallStarted { get; } = new("video_call_started");
    /// <summary>Видеозвонок завершился</summary>
    public static BotEventName VideoCallFinished { get; } = new("video_call_finished");
    /// <summary>Запись видеозвонка готова</summary>
    public static BotEventName VideoCallRecordingReady { get; } = new("video_call_recording_ready");

    /// <summary>Every value this SDK version lists</summary>
    public static IReadOnlyList<BotEventName> Values { get; } = Array.AsReadOnly(new[] { MessageNew, MessageUpdate, MessageDelete, ReactionNew, ReactionDelete, ButtonClick, MessageLinkShared, ChatMemberAdd, ChatMemberRemove, CompanyMemberInvite, CompanyMemberConfirm, CompanyMemberSuspend, CompanyMemberActivate, CompanyMemberDelete, CompanyMemberUpdate, VideoCallStarted, VideoCallFinished, VideoCallRecordingReady });

    /// <summary>The value as it travels in JSON</summary>
    public string Value => _value ?? "";

    /// <summary>Whether this SDK version lists the value</summary>
    public bool IsKnown
    {
        get
        {
            foreach (var known in Values)
                if (Equals(known)) return true;
            return false;
        }
    }

    public static bool operator ==(BotEventName left, BotEventName right) => left.Equals(right);
    public static bool operator !=(BotEventName left, BotEventName right) => !left.Equals(right);
    public static implicit operator BotEventName(string value) => new(value);
    public bool Equals(BotEventName other) => string.Equals(Value, other.Value, StringComparison.Ordinal);
    public override bool Equals(object? obj) => obj is BotEventName other && Equals(other);
    public override int GetHashCode() => StringComparer.Ordinal.GetHashCode(Value);
    public override string ToString() => Value;
}

internal class BotEventNameConverter : JsonConverter<BotEventName>
{
    public override BotEventName Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options) =>
        new(reader.GetString() ?? "");

    public override void Write(Utf8JsonWriter writer, BotEventName value, JsonSerializerOptions options) =>
        writer.WriteStringValue(value.Value);
}

/// <summary>Шаблонизатор для форматирования входящих вебхуков</summary>
[JsonConverter(typeof(BotTemplateEngineConverter))]
public readonly struct BotTemplateEngine : IEquatable<BotTemplateEngine>
{
    private readonly string? _value;

    public BotTemplateEngine(string value) => _value = value ?? throw new ArgumentNullException(nameof(value));

    /// <summary>Liquid — условия, циклы и фильтры</summary>
    public static BotTemplateEngine Liquid { get; } = new("liquid");
    /// <summary>Mustache — простая подстановка без логики</summary>
    public static BotTemplateEngine Mustache { get; } = new("mustache");

    /// <summary>Every value this SDK version lists</summary>
    public static IReadOnlyList<BotTemplateEngine> Values { get; } = Array.AsReadOnly(new[] { Liquid, Mustache });

    /// <summary>The value as it travels in JSON</summary>
    public string Value => _value ?? "";

    /// <summary>Whether this SDK version lists the value</summary>
    public bool IsKnown
    {
        get
        {
            foreach (var known in Values)
                if (Equals(known)) return true;
            return false;
        }
    }

    public static bool operator ==(BotTemplateEngine left, BotTemplateEngine right) => left.Equals(right);
    public static bool operator !=(BotTemplateEngine left, BotTemplateEngine right) => !left.Equals(right);
    public static implicit operator BotTemplateEngine(string value) => new(value);
    public bool Equals(BotTemplateEngine other) => string.Equals(Value, other.Value, StringComparison.Ordinal);
    public override bool Equals(object? obj) => obj is BotTemplateEngine other && Equals(other);
    public override int GetHashCode() => StringComparer.Ordinal.GetHashCode(Value);
    public override string ToString() => Value;
}

internal class BotTemplateEngineConverter : JsonConverter<BotTemplateEngine>
{
    public override BotTemplateEngine Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options) =>
        new(reader.GetString() ?? "");

    public override void Write(Utf8JsonWriter writer, BotTemplateEngine value, JsonSerializerOptions options) =>
        writer.WriteStringValue(value.Value);
}

/// <summary>Условие срабатывания исходящего вебхука бота</summary>
[JsonConverter(typeof(BotTriggerOnConverter))]
public readonly struct BotTriggerOn : IEquatable<BotTriggerOn>
{
    private readonly string? _value;

    public BotTriggerOn(string value) => _value = value ?? throw new ArgumentNullException(nameof(value));

    /// <summary>Только на команды (триггер-слова) из commands</summary>
    public static BotTriggerOn Commands { get; } = new("commands");
    /// <summary>На все сообщения в чатах, где есть бот</summary>
    public static BotTriggerOn AllMessages { get; } = new("all_messages");
    /// <summary>На развёртывание ссылок (link previews)</summary>
    public static BotTriggerOn Unfurl { get; } = new("unfurl");

    /// <summary>Every value this SDK version lists</summary>
    public static IReadOnlyList<BotTriggerOn> Values { get; } = Array.AsReadOnly(new[] { Commands, AllMessages, Unfurl });

    /// <summary>The value as it travels in JSON</summary>
    public string Value => _value ?? "";

    /// <summary>Whether this SDK version lists the value</summary>
    public bool IsKnown
    {
        get
        {
            foreach (var known in Values)
                if (Equals(known)) return true;
            return false;
        }
    }

    public static bool operator ==(BotTriggerOn left, BotTriggerOn right) => left.Equals(right);
    public static bool operator !=(BotTriggerOn left, BotTriggerOn right) => !left.Equals(right);
    public static implicit operator BotTriggerOn(string value) => new(value);
    public bool Equals(BotTriggerOn other) => string.Equals(Value, other.Value, StringComparison.Ordinal);
    public override bool Equals(object? obj) => obj is BotTriggerOn other && Equals(other);
    public override int GetHashCode() => StringComparer.Ordinal.GetHashCode(Value);
    public override string ToString() => Value;
}

internal class BotTriggerOnConverter : JsonConverter<BotTriggerOn>
{
    public override BotTriggerOn Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options) =>
        new(reader.GetString() ?? "");

    public override void Write(Utf8JsonWriter writer, BotTriggerOn value, JsonSerializerOptions options) =>
        writer.WriteStringValue(value.Value);
}

/// <summary>Источник входящего вебхука бота</summary>
[JsonConverter(typeof(BotWebhookKindConverter))]
public readonly struct BotWebhookKind : IEquatable<BotWebhookKind>
{
    private readonly string? _value;

    public BotWebhookKind(string value) => _value = value ?? throw new ArgumentNullException(nameof(value));

    /// <summary>Свой формат: сообщение собирается из тела запроса по шаблону бота</summary>
    public static BotWebhookKind Simple { get; } = new("simple");
    /// <summary>GitLab: Пачка сама разбирает запрос и собирает сообщение</summary>
    public static BotWebhookKind Gitlab { get; } = new("gitlab");
    /// <summary>Grafana: Пачка сама разбирает запрос и собирает сообщение</summary>
    public static BotWebhookKind Grafana { get; } = new("grafana");

    /// <summary>Every value this SDK version lists</summary>
    public static IReadOnlyList<BotWebhookKind> Values { get; } = Array.AsReadOnly(new[] { Simple, Gitlab, Grafana });

    /// <summary>The value as it travels in JSON</summary>
    public string Value => _value ?? "";

    /// <summary>Whether this SDK version lists the value</summary>
    public bool IsKnown
    {
        get
        {
            foreach (var known in Values)
                if (Equals(known)) return true;
            return false;
        }
    }

    public static bool operator ==(BotWebhookKind left, BotWebhookKind right) => left.Equals(right);
    public static bool operator !=(BotWebhookKind left, BotWebhookKind right) => !left.Equals(right);
    public static implicit operator BotWebhookKind(string value) => new(value);
    public bool Equals(BotWebhookKind other) => string.Equals(Value, other.Value, StringComparison.Ordinal);
    public override bool Equals(object? obj) => obj is BotWebhookKind other && Equals(other);
    public override int GetHashCode() => StringComparer.Ordinal.GetHashCode(Value);
    public override string ToString() => Value;
}

internal class BotWebhookKindConverter : JsonConverter<BotWebhookKind>
{
    public override BotWebhookKind Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options) =>
        new(reader.GetString() ?? "");

    public override void Write(Utf8JsonWriter writer, BotWebhookKind value, JsonSerializerOptions options) =>
        writer.WriteStringValue(value.Value);
}

/// <summary>Кто может добавлять бота в чаты</summary>
[JsonConverter(typeof(BotWhoCanAddConverter))]
public readonly struct BotWhoCanAdd : IEquatable<BotWhoCanAdd>
{
    private readonly string? _value;

    public BotWhoCanAdd(string value) => _value = value ?? throw new ArgumentNullException(nameof(value));

    /// <summary>Только создатель бота</summary>
    public static BotWhoCanAdd Creator { get; } = new("creator");
    /// <summary>Создатель и администраторы компании</summary>
    public static BotWhoCanAdd CreatorAdmin { get; } = new("creator_admin");
    /// <summary>Создатель, администраторы и участники компании</summary>
    public static BotWhoCanAdd CreatorAdminUser { get; } = new("creator_admin_user");
    /// <summary>Публичный бот: добавить его может любой сотрудник, кроме гостей и мульти-гостей</summary>
    public static BotWhoCanAdd Anyone { get; } = new("anyone");

    /// <summary>Every value this SDK version lists</summary>
    public static IReadOnlyList<BotWhoCanAdd> Values { get; } = Array.AsReadOnly(new[] { Creator, CreatorAdmin, CreatorAdminUser, Anyone });

    /// <summary>The value as it travels in JSON</summary>
    public string Value => _value ?? "";

    /// <summary>Whether this SDK version lists the value</summary>
    public bool IsKnown
    {
        get
        {
            foreach (var known in Values)
                if (Equals(known)) return true;
            return false;
        }
    }

    public static bool operator ==(BotWhoCanAdd left, BotWhoCanAdd right) => left.Equals(right);
    public static bool operator !=(BotWhoCanAdd left, BotWhoCanAdd right) => !left.Equals(right);
    public static implicit operator BotWhoCanAdd(string value) => new(value);
    public bool Equals(BotWhoCanAdd other) => string.Equals(Value, other.Value, StringComparison.Ordinal);
    public override bool Equals(object? obj) => obj is BotWhoCanAdd other && Equals(other);
    public override int GetHashCode() => StringComparer.Ordinal.GetHashCode(Value);
    public override string ToString() => Value;
}

internal class BotWhoCanAddConverter : JsonConverter<BotWhoCanAdd>
{
    public override BotWhoCanAdd Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options) =>
        new(reader.GetString() ?? "");

    public override void Write(Utf8JsonWriter writer, BotWhoCanAdd value, JsonSerializerOptions options) =>
        writer.WriteStringValue(value.Value);
}

/// <summary>Состояние чатов в выборке</summary>
[JsonConverter(typeof(ChatActivityConverter))]
public enum ChatActivity
{
    /// <summary>Только активные чаты</summary>
    Active,
    /// <summary>Только архивные чаты</summary>
    Archived,
}

internal class ChatActivityConverter : JsonConverter<ChatActivity>
{
    public override ChatActivity Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        var value = reader.GetString();
        return value switch
        {
            "active" => ChatActivity.Active,
            "archived" => ChatActivity.Archived,
            _ => throw new JsonException($"Unknown ChatActivity value: {value}"),
        };
    }

    public override void Write(Utf8JsonWriter writer, ChatActivity value, JsonSerializerOptions options)
    {
        var str = value switch
        {
            ChatActivity.Active => "active",
            ChatActivity.Archived => "archived",
            _ => value.ToString(),
        };
        writer.WriteStringValue(str);
    }
}

/// <summary>Доступность чатов для пользователя</summary>
[JsonConverter(typeof(ChatAvailabilityConverter))]
public enum ChatAvailability
{
    /// <summary>Чаты, где пользователь является участником</summary>
    IsMember,
    /// <summary>Все открытые чаты компании, вне зависимости от участия в них пользователя</summary>
    Public,
}

internal class ChatAvailabilityConverter : JsonConverter<ChatAvailability>
{
    public override ChatAvailability Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        var value = reader.GetString();
        return value switch
        {
            "is_member" => ChatAvailability.IsMember,
            "public" => ChatAvailability.Public,
            _ => throw new JsonException($"Unknown ChatAvailability value: {value}"),
        };
    }

    public override void Write(Utf8JsonWriter writer, ChatAvailability value, JsonSerializerOptions options)
    {
        var str = value switch
        {
            ChatAvailability.IsMember => "is_member",
            ChatAvailability.Public => "public",
            _ => value.ToString(),
        };
        writer.WriteStringValue(str);
    }
}

/// <summary>Роль участника чата</summary>
[JsonConverter(typeof(ChatMemberRoleConverter))]
public enum ChatMemberRole
{
    /// <summary>Админ</summary>
    Admin,
    /// <summary>Редактор (доступно только для каналов)</summary>
    Editor,
    /// <summary>Участник или подписчик</summary>
    Member,
}

internal class ChatMemberRoleConverter : JsonConverter<ChatMemberRole>
{
    public override ChatMemberRole Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        var value = reader.GetString();
        return value switch
        {
            "admin" => ChatMemberRole.Admin,
            "editor" => ChatMemberRole.Editor,
            "member" => ChatMemberRole.Member,
            _ => throw new JsonException($"Unknown ChatMemberRole value: {value}"),
        };
    }

    public override void Write(Utf8JsonWriter writer, ChatMemberRole value, JsonSerializerOptions options)
    {
        var str = value switch
        {
            ChatMemberRole.Admin => "admin",
            ChatMemberRole.Editor => "editor",
            ChatMemberRole.Member => "member",
            _ => value.ToString(),
        };
        writer.WriteStringValue(str);
    }
}

/// <summary>Роль участника чата (с фильтром все)</summary>
[JsonConverter(typeof(ChatMemberRoleFilterConverter))]
public enum ChatMemberRoleFilter
{
    /// <summary>Любая роль</summary>
    All,
    /// <summary>Создатель</summary>
    Owner,
    /// <summary>Админ</summary>
    Admin,
    /// <summary>Редактор</summary>
    Editor,
    /// <summary>Участник/подписчик</summary>
    Member,
}

internal class ChatMemberRoleFilterConverter : JsonConverter<ChatMemberRoleFilter>
{
    public override ChatMemberRoleFilter Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        var value = reader.GetString();
        return value switch
        {
            "all" => ChatMemberRoleFilter.All,
            "owner" => ChatMemberRoleFilter.Owner,
            "admin" => ChatMemberRoleFilter.Admin,
            "editor" => ChatMemberRoleFilter.Editor,
            "member" => ChatMemberRoleFilter.Member,
            _ => throw new JsonException($"Unknown ChatMemberRoleFilter value: {value}"),
        };
    }

    public override void Write(Utf8JsonWriter writer, ChatMemberRoleFilter value, JsonSerializerOptions options)
    {
        var str = value switch
        {
            ChatMemberRoleFilter.All => "all",
            ChatMemberRoleFilter.Owner => "owner",
            ChatMemberRoleFilter.Admin => "admin",
            ChatMemberRoleFilter.Editor => "editor",
            ChatMemberRoleFilter.Member => "member",
            _ => value.ToString(),
        };
        writer.WriteStringValue(str);
    }
}

/// <summary>Поле сортировки чатов</summary>
[JsonConverter(typeof(ChatSortFieldConverter))]
public enum ChatSortField
{
    /// <summary>По идентификатору чата</summary>
    Id,
    /// <summary>По дате и времени создания последнего сообщения</summary>
    LastMessageAt,
}

internal class ChatSortFieldConverter : JsonConverter<ChatSortField>
{
    public override ChatSortField Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        var value = reader.GetString();
        return value switch
        {
            "id" => ChatSortField.Id,
            "last_message_at" => ChatSortField.LastMessageAt,
            _ => throw new JsonException($"Unknown ChatSortField value: {value}"),
        };
    }

    public override void Write(Utf8JsonWriter writer, ChatSortField value, JsonSerializerOptions options)
    {
        var str = value switch
        {
            ChatSortField.Id => "id",
            ChatSortField.LastMessageAt => "last_message_at",
            _ => value.ToString(),
        };
        writer.WriteStringValue(str);
    }
}

/// <summary>Тип чата</summary>
[JsonConverter(typeof(ChatSubtypeConverter))]
public enum ChatSubtype
{
    /// <summary>Канал или беседа</summary>
    Discussion,
    /// <summary>Тред</summary>
    Thread,
}

internal class ChatSubtypeConverter : JsonConverter<ChatSubtype>
{
    public override ChatSubtype Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        var value = reader.GetString();
        return value switch
        {
            "discussion" => ChatSubtype.Discussion,
            "thread" => ChatSubtype.Thread,
            _ => throw new JsonException($"Unknown ChatSubtype value: {value}"),
        };
    }

    public override void Write(Utf8JsonWriter writer, ChatSubtype value, JsonSerializerOptions options)
    {
        var str = value switch
        {
            ChatSubtype.Discussion => "discussion",
            ChatSubtype.Thread => "thread",
            _ => value.ToString(),
        };
        writer.WriteStringValue(str);
    }
}

/// <summary>Кто может пользоваться возможностью в пространстве</summary>
[JsonConverter(typeof(CompanyManagementAccessConverter))]
public readonly struct CompanyManagementAccess : IEquatable<CompanyManagementAccess>
{
    private readonly string? _value;

    public CompanyManagementAccess(string value) => _value = value ?? throw new ArgumentNullException(nameof(value));

    /// <summary>Все сотрудники</summary>
    public static CompanyManagementAccess All { get; } = new("all");
    /// <summary>Только администраторы</summary>
    public static CompanyManagementAccess Admins { get; } = new("admins");

    /// <summary>Every value this SDK version lists</summary>
    public static IReadOnlyList<CompanyManagementAccess> Values { get; } = Array.AsReadOnly(new[] { All, Admins });

    /// <summary>The value as it travels in JSON</summary>
    public string Value => _value ?? "";

    /// <summary>Whether this SDK version lists the value</summary>
    public bool IsKnown
    {
        get
        {
            foreach (var known in Values)
                if (Equals(known)) return true;
            return false;
        }
    }

    public static bool operator ==(CompanyManagementAccess left, CompanyManagementAccess right) => left.Equals(right);
    public static bool operator !=(CompanyManagementAccess left, CompanyManagementAccess right) => !left.Equals(right);
    public static implicit operator CompanyManagementAccess(string value) => new(value);
    public bool Equals(CompanyManagementAccess other) => string.Equals(Value, other.Value, StringComparison.Ordinal);
    public override bool Equals(object? obj) => obj is CompanyManagementAccess other && Equals(other);
    public override int GetHashCode() => StringComparer.Ordinal.GetHashCode(Value);
    public override string ToString() => Value;
}

internal class CompanyManagementAccessConverter : JsonConverter<CompanyManagementAccess>
{
    public override CompanyManagementAccess Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options) =>
        new(reader.GetString() ?? "");

    public override void Write(Utf8JsonWriter writer, CompanyManagementAccess value, JsonSerializerOptions options) =>
        writer.WriteStringValue(value.Value);
}

/// <summary>Тип данных дополнительного поля</summary>
[JsonConverter(typeof(CustomPropertyDataTypeConverter))]
public readonly struct CustomPropertyDataType : IEquatable<CustomPropertyDataType>
{
    private readonly string? _value;

    public CustomPropertyDataType(string value) => _value = value ?? throw new ArgumentNullException(nameof(value));

    /// <summary>Строковое значение</summary>
    public static CustomPropertyDataType String { get; } = new("string");
    /// <summary>Числовое значение</summary>
    public static CustomPropertyDataType Number { get; } = new("number");
    /// <summary>Дата</summary>
    public static CustomPropertyDataType Date { get; } = new("date");
    /// <summary>Ссылка</summary>
    public static CustomPropertyDataType Link { get; } = new("link");

    /// <summary>Every value this SDK version lists</summary>
    public static IReadOnlyList<CustomPropertyDataType> Values { get; } = Array.AsReadOnly(new[] { String, Number, Date, Link });

    /// <summary>The value as it travels in JSON</summary>
    public string Value => _value ?? "";

    /// <summary>Whether this SDK version lists the value</summary>
    public bool IsKnown
    {
        get
        {
            foreach (var known in Values)
                if (Equals(known)) return true;
            return false;
        }
    }

    public static bool operator ==(CustomPropertyDataType left, CustomPropertyDataType right) => left.Equals(right);
    public static bool operator !=(CustomPropertyDataType left, CustomPropertyDataType right) => !left.Equals(right);
    public static implicit operator CustomPropertyDataType(string value) => new(value);
    public bool Equals(CustomPropertyDataType other) => string.Equals(Value, other.Value, StringComparison.Ordinal);
    public override bool Equals(object? obj) => obj is CustomPropertyDataType other && Equals(other);
    public override int GetHashCode() => StringComparer.Ordinal.GetHashCode(Value);
    public override string ToString() => Value;
}

internal class CustomPropertyDataTypeConverter : JsonConverter<CustomPropertyDataType>
{
    public override CustomPropertyDataType Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options) =>
        new(reader.GetString() ?? "");

    public override void Write(Utf8JsonWriter writer, CustomPropertyDataType value, JsonSerializerOptions options) =>
        writer.WriteStringValue(value.Value);
}

/// <summary>Периодичность повтора отложенного сообщения</summary>
[JsonConverter(typeof(DraftRepetitionIntervalConverter))]
public readonly struct DraftRepetitionInterval : IEquatable<DraftRepetitionInterval>
{
    private readonly string? _value;

    public DraftRepetitionInterval(string value) => _value = value ?? throw new ArgumentNullException(nameof(value));

    /// <summary>Один раз</summary>
    public static DraftRepetitionInterval Once { get; } = new("once");
    /// <summary>Каждый день</summary>
    public static DraftRepetitionInterval Daily { get; } = new("daily");
    /// <summary>Каждую неделю</summary>
    public static DraftRepetitionInterval Weekly { get; } = new("weekly");
    /// <summary>Каждый месяц</summary>
    public static DraftRepetitionInterval Monthly { get; } = new("monthly");
    /// <summary>Раз в два месяца</summary>
    public static DraftRepetitionInterval Every2Months { get; } = new("every_2_months");
    /// <summary>Раз в три месяца</summary>
    public static DraftRepetitionInterval Every3Months { get; } = new("every_3_months");
    /// <summary>Раз в четыре месяца</summary>
    public static DraftRepetitionInterval Every4Months { get; } = new("every_4_months");
    /// <summary>Раз в полгода</summary>
    public static DraftRepetitionInterval Every6Months { get; } = new("every_6_months");
    /// <summary>Раз в год</summary>
    public static DraftRepetitionInterval Yearly { get; } = new("yearly");

    /// <summary>Every value this SDK version lists</summary>
    public static IReadOnlyList<DraftRepetitionInterval> Values { get; } = Array.AsReadOnly(new[] { Once, Daily, Weekly, Monthly, Every2Months, Every3Months, Every4Months, Every6Months, Yearly });

    /// <summary>The value as it travels in JSON</summary>
    public string Value => _value ?? "";

    /// <summary>Whether this SDK version lists the value</summary>
    public bool IsKnown
    {
        get
        {
            foreach (var known in Values)
                if (Equals(known)) return true;
            return false;
        }
    }

    public static bool operator ==(DraftRepetitionInterval left, DraftRepetitionInterval right) => left.Equals(right);
    public static bool operator !=(DraftRepetitionInterval left, DraftRepetitionInterval right) => !left.Equals(right);
    public static implicit operator DraftRepetitionInterval(string value) => new(value);
    public bool Equals(DraftRepetitionInterval other) => string.Equals(Value, other.Value, StringComparison.Ordinal);
    public override bool Equals(object? obj) => obj is DraftRepetitionInterval other && Equals(other);
    public override int GetHashCode() => StringComparer.Ordinal.GetHashCode(Value);
    public override string ToString() => Value;
}

internal class DraftRepetitionIntervalConverter : JsonConverter<DraftRepetitionInterval>
{
    public override DraftRepetitionInterval Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options) =>
        new(reader.GetString() ?? "");

    public override void Write(Utf8JsonWriter writer, DraftRepetitionInterval value, JsonSerializerOptions options) =>
        writer.WriteStringValue(value.Value);
}

/// <summary>Что возвращать в списке черновиков</summary>
[JsonConverter(typeof(DraftTypeConverter))]
public enum DraftType
{
    /// <summary>Обычные черновики</summary>
    Regular,
    /// <summary>Отложенные сообщения</summary>
    Scheduled,
    /// <summary>И черновики, и отложенные сообщения</summary>
    All,
}

internal class DraftTypeConverter : JsonConverter<DraftType>
{
    public override DraftType Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        var value = reader.GetString();
        return value switch
        {
            "regular" => DraftType.Regular,
            "scheduled" => DraftType.Scheduled,
            "all" => DraftType.All,
            _ => throw new JsonException($"Unknown DraftType value: {value}"),
        };
    }

    public override void Write(Utf8JsonWriter writer, DraftType value, JsonSerializerOptions options)
    {
        var str = value switch
        {
            DraftType.Regular => "regular",
            DraftType.Scheduled => "scheduled",
            DraftType.All => "all",
            _ => value.ToString(),
        };
        writer.WriteStringValue(str);
    }
}

/// <summary>Что отдать вместо исходного файла</summary>
[JsonConverter(typeof(FileTargetConverter))]
public enum FileTarget
{
    /// <summary>Документ, переведённый в PDF</summary>
    PdfPreview,
    /// <summary>Первая страница документа картинкой</summary>
    PdfFirstPage,
    /// <summary>Уменьшенная копия изображения</summary>
    Thumb,
    /// <summary>Изображение как есть</summary>
    Image,
}

internal class FileTargetConverter : JsonConverter<FileTarget>
{
    public override FileTarget Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        var value = reader.GetString();
        return value switch
        {
            "pdf_preview" => FileTarget.PdfPreview,
            "pdf_first_page" => FileTarget.PdfFirstPage,
            "thumb" => FileTarget.Thumb,
            "image" => FileTarget.Image,
            _ => throw new JsonException($"Unknown FileTarget value: {value}"),
        };
    }

    public override void Write(Utf8JsonWriter writer, FileTarget value, JsonSerializerOptions options)
    {
        var str = value switch
        {
            FileTarget.PdfPreview => "pdf_preview",
            FileTarget.PdfFirstPage => "pdf_first_page",
            FileTarget.Thumb => "thumb",
            FileTarget.Image => "image",
            _ => value.ToString(),
        };
        writer.WriteStringValue(str);
    }
}

/// <summary>Тип файла</summary>
[JsonConverter(typeof(FileTypeConverter))]
public readonly struct FileType : IEquatable<FileType>
{
    private readonly string? _value;

    public FileType(string value) => _value = value ?? throw new ArgumentNullException(nameof(value));

    /// <summary>Обычный файл</summary>
    public static FileType File { get; } = new("file");
    /// <summary>Изображение</summary>
    public static FileType Image { get; } = new("image");
    /// <summary>Аудиофайл</summary>
    public static FileType Audio { get; } = new("audio");
    /// <summary>Голосовое сообщение</summary>
    public static FileType Voice { get; } = new("voice");
    /// <summary>Видеофайл</summary>
    public static FileType Video { get; } = new("video");

    /// <summary>Every value this SDK version lists</summary>
    public static IReadOnlyList<FileType> Values { get; } = Array.AsReadOnly(new[] { File, Image, Audio, Voice, Video });

    /// <summary>The value as it travels in JSON</summary>
    public string Value => _value ?? "";

    /// <summary>Whether this SDK version lists the value</summary>
    public bool IsKnown
    {
        get
        {
            foreach (var known in Values)
                if (Equals(known)) return true;
            return false;
        }
    }

    public static bool operator ==(FileType left, FileType right) => left.Equals(right);
    public static bool operator !=(FileType left, FileType right) => !left.Equals(right);
    public static implicit operator FileType(string value) => new(value);
    public bool Equals(FileType other) => string.Equals(Value, other.Value, StringComparison.Ordinal);
    public override bool Equals(object? obj) => obj is FileType other && Equals(other);
    public override int GetHashCode() => StringComparer.Ordinal.GetHashCode(Value);
    public override string ToString() => Value;
}

internal class FileTypeConverter : JsonConverter<FileType>
{
    public override FileType Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options) =>
        new(reader.GetString() ?? "");

    public override void Write(Utf8JsonWriter writer, FileType value, JsonSerializerOptions options) =>
        writer.WriteStringValue(value.Value);
}

/// <summary>Статус приглашения пользователя</summary>
[JsonConverter(typeof(InviteStatusConverter))]
public readonly struct InviteStatus : IEquatable<InviteStatus>
{
    private readonly string? _value;

    public InviteStatus(string value) => _value = value ?? throw new ArgumentNullException(nameof(value));

    /// <summary>Принято</summary>
    public static InviteStatus Confirmed { get; } = new("confirmed");
    /// <summary>Отправлено</summary>
    public static InviteStatus Sent { get; } = new("sent");

    /// <summary>Every value this SDK version lists</summary>
    public static IReadOnlyList<InviteStatus> Values { get; } = Array.AsReadOnly(new[] { Confirmed, Sent });

    /// <summary>The value as it travels in JSON</summary>
    public string Value => _value ?? "";

    /// <summary>Whether this SDK version lists the value</summary>
    public bool IsKnown
    {
        get
        {
            foreach (var known in Values)
                if (Equals(known)) return true;
            return false;
        }
    }

    public static bool operator ==(InviteStatus left, InviteStatus right) => left.Equals(right);
    public static bool operator !=(InviteStatus left, InviteStatus right) => !left.Equals(right);
    public static implicit operator InviteStatus(string value) => new(value);
    public bool Equals(InviteStatus other) => string.Equals(Value, other.Value, StringComparison.Ordinal);
    public override bool Equals(object? obj) => obj is InviteStatus other && Equals(other);
    public override int GetHashCode() => StringComparer.Ordinal.GetHashCode(Value);
    public override string ToString() => Value;
}

internal class InviteStatusConverter : JsonConverter<InviteStatus>
{
    public override InviteStatus Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options) =>
        new(reader.GetString() ?? "");

    public override void Write(Utf8JsonWriter writer, InviteStatus value, JsonSerializerOptions options) =>
        writer.WriteStringValue(value.Value);
}

/// <summary>Тип события webhook для участников</summary>
[JsonConverter(typeof(MemberEventTypeConverter))]
public readonly struct MemberEventType : IEquatable<MemberEventType>
{
    private readonly string? _value;

    public MemberEventType(string value) => _value = value ?? throw new ArgumentNullException(nameof(value));

    /// <summary>Добавление</summary>
    public static MemberEventType Add { get; } = new("add");
    /// <summary>Удаление</summary>
    public static MemberEventType Remove { get; } = new("remove");

    /// <summary>Every value this SDK version lists</summary>
    public static IReadOnlyList<MemberEventType> Values { get; } = Array.AsReadOnly(new[] { Add, Remove });

    /// <summary>The value as it travels in JSON</summary>
    public string Value => _value ?? "";

    /// <summary>Whether this SDK version lists the value</summary>
    public bool IsKnown
    {
        get
        {
            foreach (var known in Values)
                if (Equals(known)) return true;
            return false;
        }
    }

    public static bool operator ==(MemberEventType left, MemberEventType right) => left.Equals(right);
    public static bool operator !=(MemberEventType left, MemberEventType right) => !left.Equals(right);
    public static implicit operator MemberEventType(string value) => new(value);
    public bool Equals(MemberEventType other) => string.Equals(Value, other.Value, StringComparison.Ordinal);
    public override bool Equals(object? obj) => obj is MemberEventType other && Equals(other);
    public override int GetHashCode() => StringComparer.Ordinal.GetHashCode(Value);
    public override string ToString() => Value;
}

internal class MemberEventTypeConverter : JsonConverter<MemberEventType>
{
    public override MemberEventType Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options) =>
        new(reader.GetString() ?? "");

    public override void Write(Utf8JsonWriter writer, MemberEventType value, JsonSerializerOptions options) =>
        writer.WriteStringValue(value.Value);
}

/// <summary>Тип сущности для сообщений</summary>
[JsonConverter(typeof(MessageEntityTypeConverter))]
public readonly struct MessageEntityType : IEquatable<MessageEntityType>
{
    private readonly string? _value;

    public MessageEntityType(string value) => _value = value ?? throw new ArgumentNullException(nameof(value));

    /// <summary>Беседа или канал</summary>
    public static MessageEntityType Discussion { get; } = new("discussion");
    /// <summary>Тред</summary>
    public static MessageEntityType Thread { get; } = new("thread");
    /// <summary>Пользователь</summary>
    public static MessageEntityType User { get; } = new("user");

    /// <summary>Every value this SDK version lists</summary>
    public static IReadOnlyList<MessageEntityType> Values { get; } = Array.AsReadOnly(new[] { Discussion, Thread, User });

    /// <summary>The value as it travels in JSON</summary>
    public string Value => _value ?? "";

    /// <summary>Whether this SDK version lists the value</summary>
    public bool IsKnown
    {
        get
        {
            foreach (var known in Values)
                if (Equals(known)) return true;
            return false;
        }
    }

    public static bool operator ==(MessageEntityType left, MessageEntityType right) => left.Equals(right);
    public static bool operator !=(MessageEntityType left, MessageEntityType right) => !left.Equals(right);
    public static implicit operator MessageEntityType(string value) => new(value);
    public bool Equals(MessageEntityType other) => string.Equals(Value, other.Value, StringComparison.Ordinal);
    public override bool Equals(object? obj) => obj is MessageEntityType other && Equals(other);
    public override int GetHashCode() => StringComparer.Ordinal.GetHashCode(Value);
    public override string ToString() => Value;
}

internal class MessageEntityTypeConverter : JsonConverter<MessageEntityType>
{
    public override MessageEntityType Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options) =>
        new(reader.GetString() ?? "");

    public override void Write(Utf8JsonWriter writer, MessageEntityType value, JsonSerializerOptions options) =>
        writer.WriteStringValue(value.Value);
}

/// <summary>Что произошло с состоянием сообщения</summary>
[JsonConverter(typeof(MessageHistoryActionConverter))]
public readonly struct MessageHistoryAction : IEquatable<MessageHistoryAction>
{
    private readonly string? _value;

    public MessageHistoryAction(string value) => _value = value ?? throw new ArgumentNullException(nameof(value));

    /// <summary>Сообщение отредактировали</summary>
    public static MessageHistoryAction Edited { get; } = new("edited");
    /// <summary>Сообщение удалили</summary>
    public static MessageHistoryAction Deleted { get; } = new("deleted");
    /// <summary>Текущее состояние сообщения</summary>
    public static MessageHistoryAction Current { get; } = new("current");
    /// <summary>Старая запись, по которой не определить, правка это или удаление</summary>
    public static MessageHistoryAction Unknown { get; } = new("unknown");

    /// <summary>Every value this SDK version lists</summary>
    public static IReadOnlyList<MessageHistoryAction> Values { get; } = Array.AsReadOnly(new[] { Edited, Deleted, Current, Unknown });

    /// <summary>The value as it travels in JSON</summary>
    public string Value => _value ?? "";

    /// <summary>Whether this SDK version lists the value</summary>
    public bool IsKnown
    {
        get
        {
            foreach (var known in Values)
                if (Equals(known)) return true;
            return false;
        }
    }

    public static bool operator ==(MessageHistoryAction left, MessageHistoryAction right) => left.Equals(right);
    public static bool operator !=(MessageHistoryAction left, MessageHistoryAction right) => !left.Equals(right);
    public static implicit operator MessageHistoryAction(string value) => new(value);
    public bool Equals(MessageHistoryAction other) => string.Equals(Value, other.Value, StringComparison.Ordinal);
    public override bool Equals(object? obj) => obj is MessageHistoryAction other && Equals(other);
    public override int GetHashCode() => StringComparer.Ordinal.GetHashCode(Value);
    public override string ToString() => Value;
}

internal class MessageHistoryActionConverter : JsonConverter<MessageHistoryAction>
{
    public override MessageHistoryAction Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options) =>
        new(reader.GetString() ?? "");

    public override void Write(Utf8JsonWriter writer, MessageHistoryAction value, JsonSerializerOptions options) =>
        writer.WriteStringValue(value.Value);
}

/// <summary>Кто изменил сообщение</summary>
[JsonConverter(typeof(MessageHistorySourceConverter))]
public readonly struct MessageHistorySource : IEquatable<MessageHistorySource>
{
    private readonly string? _value;

    public MessageHistorySource(string value) => _value = value ?? throw new ArgumentNullException(nameof(value));

    /// <summary>Сотрудник</summary>
    public static MessageHistorySource Employee { get; } = new("employee");
    /// <summary>Бот</summary>
    public static MessageHistorySource Bot { get; } = new("bot");
    /// <summary>Правило DLP заменило текст</summary>
    public static MessageHistorySource Dlp { get; } = new("dlp");
    /// <summary>Сама Пачка, например когда прикрепляет к сообщению картинку по ссылке</summary>
    public static MessageHistorySource System { get; } = new("system");

    /// <summary>Every value this SDK version lists</summary>
    public static IReadOnlyList<MessageHistorySource> Values { get; } = Array.AsReadOnly(new[] { Employee, Bot, Dlp, System });

    /// <summary>The value as it travels in JSON</summary>
    public string Value => _value ?? "";

    /// <summary>Whether this SDK version lists the value</summary>
    public bool IsKnown
    {
        get
        {
            foreach (var known in Values)
                if (Equals(known)) return true;
            return false;
        }
    }

    public static bool operator ==(MessageHistorySource left, MessageHistorySource right) => left.Equals(right);
    public static bool operator !=(MessageHistorySource left, MessageHistorySource right) => !left.Equals(right);
    public static implicit operator MessageHistorySource(string value) => new(value);
    public bool Equals(MessageHistorySource other) => string.Equals(Value, other.Value, StringComparison.Ordinal);
    public override bool Equals(object? obj) => obj is MessageHistorySource other && Equals(other);
    public override int GetHashCode() => StringComparer.Ordinal.GetHashCode(Value);
    public override string ToString() => Value;
}

internal class MessageHistorySourceConverter : JsonConverter<MessageHistorySource>
{
    public override MessageHistorySource Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options) =>
        new(reader.GetString() ?? "");

    public override void Write(Utf8JsonWriter writer, MessageHistorySource value, JsonSerializerOptions options) =>
        writer.WriteStringValue(value.Value);
}

/// <summary>Сортировка результатов поиска сообщений</summary>
[JsonConverter(typeof(MessageSearchSortConverter))]
public enum MessageSearchSort
{
    /// <summary>По дате создания (хронология)</summary>
    CreatedAt,
    /// <summary>По релевантности</summary>
    Relevance,
}

internal class MessageSearchSortConverter : JsonConverter<MessageSearchSort>
{
    public override MessageSearchSort Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        var value = reader.GetString();
        return value switch
        {
            "created_at" => MessageSearchSort.CreatedAt,
            "relevance" => MessageSearchSort.Relevance,
            _ => throw new JsonException($"Unknown MessageSearchSort value: {value}"),
        };
    }

    public override void Write(Utf8JsonWriter writer, MessageSearchSort value, JsonSerializerOptions options)
    {
        var str = value switch
        {
            MessageSearchSort.CreatedAt => "created_at",
            MessageSearchSort.Relevance => "relevance",
            _ => value.ToString(),
        };
        writer.WriteStringValue(str);
    }
}

[JsonConverter(typeof(MessageSortFieldConverter))]
public enum MessageSortField
{
    /// <summary>По идентификатору сообщения</summary>
    Id,
}

internal class MessageSortFieldConverter : JsonConverter<MessageSortField>
{
    public override MessageSortField Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        var value = reader.GetString();
        return value switch
        {
            "id" => MessageSortField.Id,
            _ => throw new JsonException($"Unknown MessageSortField value: {value}"),
        };
    }

    public override void Write(Utf8JsonWriter writer, MessageSortField value, JsonSerializerOptions options)
    {
        var str = value switch
        {
            MessageSortField.Id => "id",
            _ => value.ToString(),
        };
        writer.WriteStringValue(str);
    }
}

/// <summary>Через что отправлено сообщение токеном сотрудника</summary>
[JsonConverter(typeof(MessageSourceConverter))]
public readonly struct MessageSource : IEquatable<MessageSource>
{
    private readonly string? _value;

    public MessageSource(string value) => _value = value ?? throw new ArgumentNullException(nameof(value));

    /// <summary>Через программу, которой сотрудник выдал доступ: Pachca CLI, клиент MCP или бота с авторизацией от имени сотрудника</summary>
    public static MessageSource Application { get; } = new("application");
    /// <summary>Персональным токеном сотрудника</summary>
    public static MessageSource PersonalToken { get; } = new("personal_token");

    /// <summary>Every value this SDK version lists</summary>
    public static IReadOnlyList<MessageSource> Values { get; } = Array.AsReadOnly(new[] { Application, PersonalToken });

    /// <summary>The value as it travels in JSON</summary>
    public string Value => _value ?? "";

    /// <summary>Whether this SDK version lists the value</summary>
    public bool IsKnown
    {
        get
        {
            foreach (var known in Values)
                if (Equals(known)) return true;
            return false;
        }
    }

    public static bool operator ==(MessageSource left, MessageSource right) => left.Equals(right);
    public static bool operator !=(MessageSource left, MessageSource right) => !left.Equals(right);
    public static implicit operator MessageSource(string value) => new(value);
    public bool Equals(MessageSource other) => string.Equals(Value, other.Value, StringComparison.Ordinal);
    public override bool Equals(object? obj) => obj is MessageSource other && Equals(other);
    public override int GetHashCode() => StringComparer.Ordinal.GetHashCode(Value);
    public override string ToString() => Value;
}

internal class MessageSourceConverter : JsonConverter<MessageSource>
{
    public override MessageSource Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options) =>
        new(reader.GetString() ?? "");

    public override void Write(Utf8JsonWriter writer, MessageSource value, JsonSerializerOptions options) =>
        writer.WriteStringValue(value.Value);
}

/// <summary>Почему текст состояния не пришёл</summary>
[JsonConverter(typeof(MessageTextUnavailableReasonConverter))]
public readonly struct MessageTextUnavailableReason : IEquatable<MessageTextUnavailableReason>
{
    private readonly string? _value;

    public MessageTextUnavailableReason(string value) => _value = value ?? throw new ArgumentNullException(nameof(value));

    /// <summary>Сообщение из личной переписки, а выгрузка личных переписок в пространстве выключена</summary>
    public static MessageTextUnavailableReason PersonalChatRule { get; } = new("personal_chat_rule");
    /// <summary>Старое зашифрованное состояние, для которого не сохранился ключ</summary>
    public static MessageTextUnavailableReason NoKeySnapshot { get; } = new("no_key_snapshot");
    /// <summary>Текст не удалось расшифровать</summary>
    public static MessageTextUnavailableReason DecryptFailed { get; } = new("decrypt_failed");

    /// <summary>Every value this SDK version lists</summary>
    public static IReadOnlyList<MessageTextUnavailableReason> Values { get; } = Array.AsReadOnly(new[] { PersonalChatRule, NoKeySnapshot, DecryptFailed });

    /// <summary>The value as it travels in JSON</summary>
    public string Value => _value ?? "";

    /// <summary>Whether this SDK version lists the value</summary>
    public bool IsKnown
    {
        get
        {
            foreach (var known in Values)
                if (Equals(known)) return true;
            return false;
        }
    }

    public static bool operator ==(MessageTextUnavailableReason left, MessageTextUnavailableReason right) => left.Equals(right);
    public static bool operator !=(MessageTextUnavailableReason left, MessageTextUnavailableReason right) => !left.Equals(right);
    public static implicit operator MessageTextUnavailableReason(string value) => new(value);
    public bool Equals(MessageTextUnavailableReason other) => string.Equals(Value, other.Value, StringComparison.Ordinal);
    public override bool Equals(object? obj) => obj is MessageTextUnavailableReason other && Equals(other);
    public override int GetHashCode() => StringComparer.Ordinal.GetHashCode(Value);
    public override string ToString() => Value;
}

internal class MessageTextUnavailableReasonConverter : JsonConverter<MessageTextUnavailableReason>
{
    public override MessageTextUnavailableReason Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options) =>
        new(reader.GetString() ?? "");

    public override void Write(Utf8JsonWriter writer, MessageTextUnavailableReason value, JsonSerializerOptions options) =>
        writer.WriteStringValue(value.Value);
}

/// <summary>Код ошибки OAuth</summary>
[JsonConverter(typeof(OAuthErrorCodeConverter))]
public readonly struct OAuthErrorCode : IEquatable<OAuthErrorCode>
{
    private readonly string? _value;

    public OAuthErrorCode(string value) => _value = value ?? throw new ArgumentNullException(nameof(value));

    /// <summary>Токен не передан, не найден, истёк или отозван</summary>
    public static OAuthErrorCode InvalidToken { get; } = new("invalid_token");
    /// <summary>У токена нет скоупа, который нужен методу</summary>
    public static OAuthErrorCode InsufficientScope { get; } = new("insufficient_scope");
    /// <summary>Скоуп у токена есть, но роль его владельца не позволяет действие</summary>
    public static OAuthErrorCode RoleForbidden { get; } = new("role_forbidden");
    /// <summary>В запросе нет обязательного параметра или он передан неверно</summary>
    public static OAuthErrorCode InvalidRequest { get; } = new("invalid_request");
    /// <summary>Неверный `client_id` или `client_secret`</summary>
    public static OAuthErrorCode InvalidClient { get; } = new("invalid_client");
    /// <summary>Код истёк, уже использован, выдан для другого `redirect_uri` или не подходит `code_verifier`</summary>
    public static OAuthErrorCode InvalidGrant { get; } = new("invalid_grant");
    /// <summary>Значение `grant_type` не поддерживается</summary>
    public static OAuthErrorCode UnsupportedGrantType { get; } = new("unsupported_grant_type");
    /// <summary>Токен выдан другому боту или клиент не подтвердил себя</summary>
    public static OAuthErrorCode UnauthorizedClient { get; } = new("unauthorized_client");

    /// <summary>Every value this SDK version lists</summary>
    public static IReadOnlyList<OAuthErrorCode> Values { get; } = Array.AsReadOnly(new[] { InvalidToken, InsufficientScope, RoleForbidden, InvalidRequest, InvalidClient, InvalidGrant, UnsupportedGrantType, UnauthorizedClient });

    /// <summary>The value as it travels in JSON</summary>
    public string Value => _value ?? "";

    /// <summary>Whether this SDK version lists the value</summary>
    public bool IsKnown
    {
        get
        {
            foreach (var known in Values)
                if (Equals(known)) return true;
            return false;
        }
    }

    public static bool operator ==(OAuthErrorCode left, OAuthErrorCode right) => left.Equals(right);
    public static bool operator !=(OAuthErrorCode left, OAuthErrorCode right) => !left.Equals(right);
    public static implicit operator OAuthErrorCode(string value) => new(value);
    public bool Equals(OAuthErrorCode other) => string.Equals(Value, other.Value, StringComparison.Ordinal);
    public override bool Equals(object? obj) => obj is OAuthErrorCode other && Equals(other);
    public override int GetHashCode() => StringComparer.Ordinal.GetHashCode(Value);
    public override string ToString() => Value;
}

internal class OAuthErrorCodeConverter : JsonConverter<OAuthErrorCode>
{
    public override OAuthErrorCode Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options) =>
        new(reader.GetString() ?? "");

    public override void Write(Utf8JsonWriter writer, OAuthErrorCode value, JsonSerializerOptions options) =>
        writer.WriteStringValue(value.Value);
}

/// <summary>Скоуп доступа OAuth токена</summary>
[JsonConverter(typeof(OAuthScopeConverter))]
public readonly struct OAuthScope : IEquatable<OAuthScope>
{
    private readonly string? _value;

    public OAuthScope(string value) => _value = value ?? throw new ArgumentNullException(nameof(value));

    /// <summary>Просмотр чатов и списка чатов</summary>
    public static OAuthScope ChatsRead { get; } = new("chats:read");
    /// <summary>Создание новых чатов</summary>
    public static OAuthScope ChatsCreate { get; } = new("chats:create");
    /// <summary>Изменение настроек чата</summary>
    public static OAuthScope ChatsUpdate { get; } = new("chats:update");
    /// <summary>Отметка собственных чатов непрочитанными</summary>
    public static OAuthScope ChatsMarkUnread { get; } = new("chats:mark_unread");
    /// <summary>Отметка собственных чатов прочитанными</summary>
    public static OAuthScope ChatsMarkRead { get; } = new("chats:mark_read");
    /// <summary>Архивация и разархивация чатов</summary>
    public static OAuthScope ChatsArchive { get; } = new("chats:archive");
    /// <summary>Выход из чатов</summary>
    public static OAuthScope ChatsLeave { get; } = new("chats:leave");
    /// <summary>Создание ссылок на видеозвонки с возможностью приглашать внешних гостей</summary>
    public static OAuthScope VideoRoomLinksCreate { get; } = new("video_room_links:create");
    /// <summary>Просмотр участников чата</summary>
    public static OAuthScope ChatMembersRead { get; } = new("chat_members:read");
    /// <summary>Добавление, изменение и удаление участников чата</summary>
    public static OAuthScope ChatMembersWrite { get; } = new("chat_members:write");
    /// <summary>Скачивание экспортов чата</summary>
    public static OAuthScope ChatExportsRead { get; } = new("chat_exports:read");
    /// <summary>Создание экспортов чата</summary>
    public static OAuthScope ChatExportsWrite { get; } = new("chat_exports:write");
    /// <summary>Просмотр сообщений в чатах</summary>
    public static OAuthScope MessagesRead { get; } = new("messages:read");
    /// <summary>Отправка сообщений</summary>
    public static OAuthScope MessagesCreate { get; } = new("messages:create");
    /// <summary>Редактирование сообщений</summary>
    public static OAuthScope MessagesUpdate { get; } = new("messages:update");
    /// <summary>Удаление сообщений</summary>
    public static OAuthScope MessagesDelete { get; } = new("messages:delete");
    /// <summary>Просмотр реакций на сообщения</summary>
    public static OAuthScope ReactionsRead { get; } = new("reactions:read");
    /// <summary>Добавление и удаление реакций</summary>
    public static OAuthScope ReactionsWrite { get; } = new("reactions:write");
    /// <summary>Закрепление и открепление сообщений</summary>
    public static OAuthScope PinsWrite { get; } = new("pins:write");
    /// <summary>Просмотр тредов (комментариев)</summary>
    public static OAuthScope ThreadsRead { get; } = new("threads:read");
    /// <summary>Создание тредов (комментариев)</summary>
    public static OAuthScope ThreadsCreate { get; } = new("threads:create");
    /// <summary>Unfurl (разворачивание ссылок)</summary>
    public static OAuthScope LinkPreviewsWrite { get; } = new("link_previews:write");
    /// <summary>Просмотр информации о сотрудниках и списка сотрудников</summary>
    public static OAuthScope UsersRead { get; } = new("users:read");
    /// <summary>Создание новых сотрудников</summary>
    public static OAuthScope UsersCreate { get; } = new("users:create");
    /// <summary>Редактирование данных сотрудника</summary>
    public static OAuthScope UsersUpdate { get; } = new("users:update");
    /// <summary>Удаление сотрудников</summary>
    public static OAuthScope UsersDelete { get; } = new("users:delete");
    /// <summary>Просмотр тегов</summary>
    public static OAuthScope GroupTagsRead { get; } = new("group_tags:read");
    /// <summary>Создание, редактирование и удаление тегов</summary>
    public static OAuthScope GroupTagsWrite { get; } = new("group_tags:write");
    /// <summary>Просмотр ботов</summary>
    public static OAuthScope BotsRead { get; } = new("bots:read");
    /// <summary>Управление ботами</summary>
    public static OAuthScope BotsWrite { get; } = new("bots:write");
    /// <summary>Самостоятельное управление адресом вебхука бота</summary>
    public static OAuthScope BotSelfWebhookWrite { get; } = new("bot_self:webhook:write");
    /// <summary>Самостоятельное управление настройками бота</summary>
    public static OAuthScope BotSelfWrite { get; } = new("bot_self:write");
    /// <summary>Просмотр информации о своем профиле</summary>
    public static OAuthScope ProfileRead { get; } = new("profile:read");
    /// <summary>Изменение информации о своем профиле</summary>
    public static OAuthScope ProfileWrite { get; } = new("profile:write");
    /// <summary>Просмотр статуса профиля</summary>
    public static OAuthScope ProfileStatusRead { get; } = new("profile_status:read");
    /// <summary>Изменение и удаление статуса профиля</summary>
    public static OAuthScope ProfileStatusWrite { get; } = new("profile_status:write");
    /// <summary>Изменение и удаление аватара профиля</summary>
    public static OAuthScope ProfileAvatarWrite { get; } = new("profile_avatar:write");
    /// <summary>Просмотр статуса сотрудника</summary>
    public static OAuthScope UserStatusRead { get; } = new("user_status:read");
    /// <summary>Изменение и удаление статуса сотрудника</summary>
    public static OAuthScope UserStatusWrite { get; } = new("user_status:write");
    /// <summary>Изменение и удаление аватара сотрудника</summary>
    public static OAuthScope UserAvatarWrite { get; } = new("user_avatar:write");
    /// <summary>Просмотр дополнительных полей</summary>
    public static OAuthScope CustomPropertiesRead { get; } = new("custom_properties:read");
    /// <summary>Просмотр информации о пространстве и его настроек</summary>
    public static OAuthScope CompanyRead { get; } = new("company:read");
    /// <summary>Изменение названия пространства и основных настроек</summary>
    public static OAuthScope CompanyWrite { get; } = new("company:write");
    /// <summary>Получение и перевыпуск ссылки-приглашения в пространство</summary>
    public static OAuthScope InviteLinksWrite { get; } = new("invite_links:write");
    /// <summary>Просмотр журнала аудита</summary>
    public static OAuthScope AuditEventsRead { get; } = new("audit_events:read");
    /// <summary>Просмотр списка всех чатов пространства</summary>
    public static OAuthScope CompanyChatsRead { get; } = new("company_chats:read");
    /// <summary>Просмотр списка всех ботов пространства</summary>
    public static OAuthScope CompanyBotsRead { get; } = new("company_bots:read");
    /// <summary>Просмотр истории сообщений пространства</summary>
    public static OAuthScope CompanyMessagesRead { get; } = new("company_messages:read");
    /// <summary>Просмотр напоминаний</summary>
    public static OAuthScope TasksRead { get; } = new("tasks:read");
    /// <summary>Создание напоминаний</summary>
    public static OAuthScope TasksCreate { get; } = new("tasks:create");
    /// <summary>Изменение напоминания</summary>
    public static OAuthScope TasksUpdate { get; } = new("tasks:update");
    /// <summary>Удаление напоминания</summary>
    public static OAuthScope TasksDelete { get; } = new("tasks:delete");
    /// <summary>Скачивание файлов</summary>
    public static OAuthScope FilesRead { get; } = new("files:read");
    /// <summary>Получение данных для загрузки файлов</summary>
    public static OAuthScope UploadsWrite { get; } = new("uploads:write");
    /// <summary>Открытие форм (представлений)</summary>
    public static OAuthScope ViewsWrite { get; } = new("views:write");
    /// <summary>Просмотр лога вебхуков</summary>
    public static OAuthScope WebhooksEventsRead { get; } = new("webhooks:events:read");
    /// <summary>Удаление записи в логе вебхука</summary>
    public static OAuthScope WebhooksEventsDelete { get; } = new("webhooks:events:delete");
    /// <summary>Поиск по сотрудникам</summary>
    public static OAuthScope SearchUsers { get; } = new("search:users");
    /// <summary>Поиск по чатам</summary>
    public static OAuthScope SearchChats { get; } = new("search:chats");
    /// <summary>Поиск по сообщениям</summary>
    public static OAuthScope SearchMessages { get; } = new("search:messages");
    /// <summary>Просмотр черновиков и отложенных сообщений</summary>
    public static OAuthScope DraftsRead { get; } = new("drafts:read");
    /// <summary>Создание, изменение и удаление черновиков и отложенных сообщений</summary>
    public static OAuthScope DraftsWrite { get; } = new("drafts:write");
    /// <summary>Просмотр важных сообщений</summary>
    public static OAuthScope ImportantMessagesRead { get; } = new("important_messages:read");
    /// <summary>Добавление сообщений в важные и удаление из важных</summary>
    public static OAuthScope ImportantMessagesWrite { get; } = new("important_messages:write");
    /// <summary>Просмотр доступных приложений, а у тех, что можно менять, их журнала, исходников и имён секретов</summary>
    public static OAuthScope AppsRead { get; } = new("apps:read");
    /// <summary>Создание, загрузка версий, изменение и удаление приложений и их секретов</summary>
    public static OAuthScope AppsWrite { get; } = new("apps:write");
    /// <summary>Список функций приложений и вызов функций чтения (query)</summary>
    public static OAuthScope AppFunctionsRead { get; } = new("app_functions:read");
    /// <summary>Вызов функций приложений, которые меняют данные или действуют (mutation, action и job)</summary>
    public static OAuthScope AppFunctionsUse { get; } = new("app_functions:use");

    /// <summary>Every value this SDK version lists</summary>
    public static IReadOnlyList<OAuthScope> Values { get; } = Array.AsReadOnly(new[] { ChatsRead, ChatsCreate, ChatsUpdate, ChatsMarkUnread, ChatsMarkRead, ChatsArchive, ChatsLeave, VideoRoomLinksCreate, ChatMembersRead, ChatMembersWrite, ChatExportsRead, ChatExportsWrite, MessagesRead, MessagesCreate, MessagesUpdate, MessagesDelete, ReactionsRead, ReactionsWrite, PinsWrite, ThreadsRead, ThreadsCreate, LinkPreviewsWrite, UsersRead, UsersCreate, UsersUpdate, UsersDelete, GroupTagsRead, GroupTagsWrite, BotsRead, BotsWrite, BotSelfWebhookWrite, BotSelfWrite, ProfileRead, ProfileWrite, ProfileStatusRead, ProfileStatusWrite, ProfileAvatarWrite, UserStatusRead, UserStatusWrite, UserAvatarWrite, CustomPropertiesRead, CompanyRead, CompanyWrite, InviteLinksWrite, AuditEventsRead, CompanyChatsRead, CompanyBotsRead, CompanyMessagesRead, TasksRead, TasksCreate, TasksUpdate, TasksDelete, FilesRead, UploadsWrite, ViewsWrite, WebhooksEventsRead, WebhooksEventsDelete, SearchUsers, SearchChats, SearchMessages, DraftsRead, DraftsWrite, ImportantMessagesRead, ImportantMessagesWrite, AppsRead, AppsWrite, AppFunctionsRead, AppFunctionsUse });

    /// <summary>The value as it travels in JSON</summary>
    public string Value => _value ?? "";

    /// <summary>Whether this SDK version lists the value</summary>
    public bool IsKnown
    {
        get
        {
            foreach (var known in Values)
                if (Equals(known)) return true;
            return false;
        }
    }

    public static bool operator ==(OAuthScope left, OAuthScope right) => left.Equals(right);
    public static bool operator !=(OAuthScope left, OAuthScope right) => !left.Equals(right);
    public static implicit operator OAuthScope(string value) => new(value);
    public bool Equals(OAuthScope other) => string.Equals(Value, other.Value, StringComparison.Ordinal);
    public override bool Equals(object? obj) => obj is OAuthScope other && Equals(other);
    public override int GetHashCode() => StringComparer.Ordinal.GetHashCode(Value);
    public override string ToString() => Value;
}

internal class OAuthScopeConverter : JsonConverter<OAuthScope>
{
    public override OAuthScope Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options) =>
        new(reader.GetString() ?? "");

    public override void Write(Utf8JsonWriter writer, OAuthScope value, JsonSerializerOptions options) =>
        writer.WriteStringValue(value.Value);
}

/// <summary>Что передано в запросе на отзыв токена</summary>
[JsonConverter(typeof(OAuthTokenTypeHintConverter))]
public enum OAuthTokenTypeHint
{
    /// <summary>Токен сотрудника</summary>
    AccessToken,
    /// <summary>Токен обновления</summary>
    RefreshToken,
}

internal class OAuthTokenTypeHintConverter : JsonConverter<OAuthTokenTypeHint>
{
    public override OAuthTokenTypeHint Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        var value = reader.GetString();
        return value switch
        {
            "access_token" => OAuthTokenTypeHint.AccessToken,
            "refresh_token" => OAuthTokenTypeHint.RefreshToken,
            _ => throw new JsonException($"Unknown OAuthTokenTypeHint value: {value}"),
        };
    }

    public override void Write(Utf8JsonWriter writer, OAuthTokenTypeHint value, JsonSerializerOptions options)
    {
        var str = value switch
        {
            OAuthTokenTypeHint.AccessToken => "access_token",
            OAuthTokenTypeHint.RefreshToken => "refresh_token",
            _ => value.ToString(),
        };
        writer.WriteStringValue(str);
    }
}

/// <summary>Тип события webhook для реакций</summary>
[JsonConverter(typeof(ReactionEventTypeConverter))]
public readonly struct ReactionEventType : IEquatable<ReactionEventType>
{
    private readonly string? _value;

    public ReactionEventType(string value) => _value = value ?? throw new ArgumentNullException(nameof(value));

    /// <summary>Создание</summary>
    public static ReactionEventType New { get; } = new("new");
    /// <summary>Удаление</summary>
    public static ReactionEventType Delete { get; } = new("delete");

    /// <summary>Every value this SDK version lists</summary>
    public static IReadOnlyList<ReactionEventType> Values { get; } = Array.AsReadOnly(new[] { New, Delete });

    /// <summary>The value as it travels in JSON</summary>
    public string Value => _value ?? "";

    /// <summary>Whether this SDK version lists the value</summary>
    public bool IsKnown
    {
        get
        {
            foreach (var known in Values)
                if (Equals(known)) return true;
            return false;
        }
    }

    public static bool operator ==(ReactionEventType left, ReactionEventType right) => left.Equals(right);
    public static bool operator !=(ReactionEventType left, ReactionEventType right) => !left.Equals(right);
    public static implicit operator ReactionEventType(string value) => new(value);
    public bool Equals(ReactionEventType other) => string.Equals(Value, other.Value, StringComparison.Ordinal);
    public override bool Equals(object? obj) => obj is ReactionEventType other && Equals(other);
    public override int GetHashCode() => StringComparer.Ordinal.GetHashCode(Value);
    public override string ToString() => Value;
}

internal class ReactionEventTypeConverter : JsonConverter<ReactionEventType>
{
    public override ReactionEventType Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options) =>
        new(reader.GetString() ?? "");

    public override void Write(Utf8JsonWriter writer, ReactionEventType value, JsonSerializerOptions options) =>
        writer.WriteStringValue(value.Value);
}

/// <summary>Доступность данных о непрочитанном</summary>
[JsonConverter(typeof(ReadStateStatusConverter))]
public readonly struct ReadStateStatus : IEquatable<ReadStateStatus>
{
    private readonly string? _value;

    public ReadStateStatus(string value) => _value = value ?? throw new ArgumentNullException(nameof(value));

    /// <summary>Данные есть, приходят и остальные поля</summary>
    public static ReadStateStatus Available { get; } = new("available");
    /// <summary>Счётчики временно недоступны, остальных полей нет</summary>
    public static ReadStateStatus Unavailable { get; } = new("unavailable");

    /// <summary>Every value this SDK version lists</summary>
    public static IReadOnlyList<ReadStateStatus> Values { get; } = Array.AsReadOnly(new[] { Available, Unavailable });

    /// <summary>The value as it travels in JSON</summary>
    public string Value => _value ?? "";

    /// <summary>Whether this SDK version lists the value</summary>
    public bool IsKnown
    {
        get
        {
            foreach (var known in Values)
                if (Equals(known)) return true;
            return false;
        }
    }

    public static bool operator ==(ReadStateStatus left, ReadStateStatus right) => left.Equals(right);
    public static bool operator !=(ReadStateStatus left, ReadStateStatus right) => !left.Equals(right);
    public static implicit operator ReadStateStatus(string value) => new(value);
    public bool Equals(ReadStateStatus other) => string.Equals(Value, other.Value, StringComparison.Ordinal);
    public override bool Equals(object? obj) => obj is ReadStateStatus other && Equals(other);
    public override int GetHashCode() => StringComparer.Ordinal.GetHashCode(Value);
    public override string ToString() => Value;
}

internal class ReadStateStatusConverter : JsonConverter<ReadStateStatus>
{
    public override ReadStateStatus Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options) =>
        new(reader.GetString() ?? "");

    public override void Write(Utf8JsonWriter writer, ReadStateStatus value, JsonSerializerOptions options) =>
        writer.WriteStringValue(value.Value);
}

/// <summary>Тип сущности для поиска</summary>
[JsonConverter(typeof(SearchEntityTypeConverter))]
public enum SearchEntityType
{
    /// <summary>Пользователь</summary>
    User,
    /// <summary>Напоминание</summary>
    Task,
}

internal class SearchEntityTypeConverter : JsonConverter<SearchEntityType>
{
    public override SearchEntityType Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        var value = reader.GetString();
        return value switch
        {
            "User" => SearchEntityType.User,
            "Task" => SearchEntityType.Task,
            _ => throw new JsonException($"Unknown SearchEntityType value: {value}"),
        };
    }

    public override void Write(Utf8JsonWriter writer, SearchEntityType value, JsonSerializerOptions options)
    {
        var str = value switch
        {
            SearchEntityType.User => "User",
            SearchEntityType.Task => "Task",
            _ => value.ToString(),
        };
        writer.WriteStringValue(str);
    }
}

/// <summary>Сортировка результатов поиска</summary>
[JsonConverter(typeof(SearchSortOrderConverter))]
public enum SearchSortOrder
{
    /// <summary>По релевантности</summary>
    ByScore,
    /// <summary>По алфавиту</summary>
    Alphabetical,
    /// <summary>По дате создания</summary>
    Creation,
}

internal class SearchSortOrderConverter : JsonConverter<SearchSortOrder>
{
    public override SearchSortOrder Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        var value = reader.GetString();
        return value switch
        {
            "by_score" => SearchSortOrder.ByScore,
            "alphabetical" => SearchSortOrder.Alphabetical,
            "creation" => SearchSortOrder.Creation,
            _ => throw new JsonException($"Unknown SearchSortOrder value: {value}"),
        };
    }

    public override void Write(Utf8JsonWriter writer, SearchSortOrder value, JsonSerializerOptions options)
    {
        var str = value switch
        {
            SearchSortOrder.ByScore => "by_score",
            SearchSortOrder.Alphabetical => "alphabetical",
            SearchSortOrder.Creation => "creation",
            _ => value.ToString(),
        };
        writer.WriteStringValue(str);
    }
}

/// <summary>Порядок сортировки</summary>
[JsonConverter(typeof(SortOrderConverter))]
public enum SortOrder
{
    /// <summary>По возрастанию</summary>
    Asc,
    /// <summary>По убыванию</summary>
    Desc,
}

internal class SortOrderConverter : JsonConverter<SortOrder>
{
    public override SortOrder Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        var value = reader.GetString();
        return value switch
        {
            "asc" => SortOrder.Asc,
            "desc" => SortOrder.Desc,
            _ => throw new JsonException($"Unknown SortOrder value: {value}"),
        };
    }

    public override void Write(Utf8JsonWriter writer, SortOrder value, JsonSerializerOptions options)
    {
        var str = value switch
        {
            SortOrder.Asc => "asc",
            SortOrder.Desc => "desc",
            _ => value.ToString(),
        };
        writer.WriteStringValue(str);
    }
}

/// <summary>Тип напоминания</summary>
[JsonConverter(typeof(TaskKindConverter))]
public readonly struct TaskKind : IEquatable<TaskKind>
{
    private readonly string? _value;

    public TaskKind(string value) => _value = value ?? throw new ArgumentNullException(nameof(value));

    /// <summary>Позвонить контакту</summary>
    public static TaskKind Call { get; } = new("call");
    /// <summary>Встреча</summary>
    public static TaskKind Meeting { get; } = new("meeting");
    /// <summary>Простое напоминание</summary>
    public static TaskKind Reminder { get; } = new("reminder");
    /// <summary>Событие</summary>
    public static TaskKind Event { get; } = new("event");
    /// <summary>Написать письмо</summary>
    public static TaskKind Email { get; } = new("email");

    /// <summary>Every value this SDK version lists</summary>
    public static IReadOnlyList<TaskKind> Values { get; } = Array.AsReadOnly(new[] { Call, Meeting, Reminder, Event, Email });

    /// <summary>The value as it travels in JSON</summary>
    public string Value => _value ?? "";

    /// <summary>Whether this SDK version lists the value</summary>
    public bool IsKnown
    {
        get
        {
            foreach (var known in Values)
                if (Equals(known)) return true;
            return false;
        }
    }

    public static bool operator ==(TaskKind left, TaskKind right) => left.Equals(right);
    public static bool operator !=(TaskKind left, TaskKind right) => !left.Equals(right);
    public static implicit operator TaskKind(string value) => new(value);
    public bool Equals(TaskKind other) => string.Equals(Value, other.Value, StringComparison.Ordinal);
    public override bool Equals(object? obj) => obj is TaskKind other && Equals(other);
    public override int GetHashCode() => StringComparer.Ordinal.GetHashCode(Value);
    public override string ToString() => Value;
}

internal class TaskKindConverter : JsonConverter<TaskKind>
{
    public override TaskKind Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options) =>
        new(reader.GetString() ?? "");

    public override void Write(Utf8JsonWriter writer, TaskKind value, JsonSerializerOptions options) =>
        writer.WriteStringValue(value.Value);
}

/// <summary>Статус напоминания</summary>
[JsonConverter(typeof(TaskStatusConverter))]
public readonly struct TaskStatus : IEquatable<TaskStatus>
{
    private readonly string? _value;

    public TaskStatus(string value) => _value = value ?? throw new ArgumentNullException(nameof(value));

    /// <summary>Выполнено</summary>
    public static TaskStatus Done { get; } = new("done");
    /// <summary>Активно</summary>
    public static TaskStatus Undone { get; } = new("undone");

    /// <summary>Every value this SDK version lists</summary>
    public static IReadOnlyList<TaskStatus> Values { get; } = Array.AsReadOnly(new[] { Done, Undone });

    /// <summary>The value as it travels in JSON</summary>
    public string Value => _value ?? "";

    /// <summary>Whether this SDK version lists the value</summary>
    public bool IsKnown
    {
        get
        {
            foreach (var known in Values)
                if (Equals(known)) return true;
            return false;
        }
    }

    public static bool operator ==(TaskStatus left, TaskStatus right) => left.Equals(right);
    public static bool operator !=(TaskStatus left, TaskStatus right) => !left.Equals(right);
    public static implicit operator TaskStatus(string value) => new(value);
    public bool Equals(TaskStatus other) => string.Equals(Value, other.Value, StringComparison.Ordinal);
    public override bool Equals(object? obj) => obj is TaskStatus other && Equals(other);
    public override int GetHashCode() => StringComparer.Ordinal.GetHashCode(Value);
    public override string ToString() => Value;
}

internal class TaskStatusConverter : JsonConverter<TaskStatus>
{
    public override TaskStatus Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options) =>
        new(reader.GetString() ?? "");

    public override void Write(Utf8JsonWriter writer, TaskStatus value, JsonSerializerOptions options) =>
        writer.WriteStringValue(value.Value);
}

/// <summary>Роль пользователя, допустимая при создании сотрудника. Для роли `guest` параметр `chat_ids` обязателен и должен содержать ровно один чат.</summary>
[JsonConverter(typeof(UserCreateRoleConverter))]
public enum UserCreateRole
{
    /// <summary>Администратор</summary>
    Admin,
    /// <summary>Сотрудник</summary>
    User,
    /// <summary>Мульти-гость</summary>
    MultiGuest,
    /// <summary>Гость</summary>
    Guest,
}

internal class UserCreateRoleConverter : JsonConverter<UserCreateRole>
{
    public override UserCreateRole Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        var value = reader.GetString();
        return value switch
        {
            "admin" => UserCreateRole.Admin,
            "user" => UserCreateRole.User,
            "multi_guest" => UserCreateRole.MultiGuest,
            "guest" => UserCreateRole.Guest,
            _ => throw new JsonException($"Unknown UserCreateRole value: {value}"),
        };
    }

    public override void Write(Utf8JsonWriter writer, UserCreateRole value, JsonSerializerOptions options)
    {
        var str = value switch
        {
            UserCreateRole.Admin => "admin",
            UserCreateRole.User => "user",
            UserCreateRole.MultiGuest => "multi_guest",
            UserCreateRole.Guest => "guest",
            _ => value.ToString(),
        };
        writer.WriteStringValue(str);
    }
}

/// <summary>Тип события webhook для пользователей</summary>
[JsonConverter(typeof(UserEventTypeConverter))]
public readonly struct UserEventType : IEquatable<UserEventType>
{
    private readonly string? _value;

    public UserEventType(string value) => _value = value ?? throw new ArgumentNullException(nameof(value));

    /// <summary>Приглашение</summary>
    public static UserEventType Invite { get; } = new("invite");
    /// <summary>Подтверждение</summary>
    public static UserEventType Confirm { get; } = new("confirm");
    /// <summary>Обновление</summary>
    public static UserEventType Update { get; } = new("update");
    /// <summary>Приостановка</summary>
    public static UserEventType Suspend { get; } = new("suspend");
    /// <summary>Активация</summary>
    public static UserEventType Activate { get; } = new("activate");
    /// <summary>Удаление</summary>
    public static UserEventType Delete { get; } = new("delete");

    /// <summary>Every value this SDK version lists</summary>
    public static IReadOnlyList<UserEventType> Values { get; } = Array.AsReadOnly(new[] { Invite, Confirm, Update, Suspend, Activate, Delete });

    /// <summary>The value as it travels in JSON</summary>
    public string Value => _value ?? "";

    /// <summary>Whether this SDK version lists the value</summary>
    public bool IsKnown
    {
        get
        {
            foreach (var known in Values)
                if (Equals(known)) return true;
            return false;
        }
    }

    public static bool operator ==(UserEventType left, UserEventType right) => left.Equals(right);
    public static bool operator !=(UserEventType left, UserEventType right) => !left.Equals(right);
    public static implicit operator UserEventType(string value) => new(value);
    public bool Equals(UserEventType other) => string.Equals(Value, other.Value, StringComparison.Ordinal);
    public override bool Equals(object? obj) => obj is UserEventType other && Equals(other);
    public override int GetHashCode() => StringComparer.Ordinal.GetHashCode(Value);
    public override string ToString() => Value;
}

internal class UserEventTypeConverter : JsonConverter<UserEventType>
{
    public override UserEventType Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options) =>
        new(reader.GetString() ?? "");

    public override void Write(Utf8JsonWriter writer, UserEventType value, JsonSerializerOptions options) =>
        writer.WriteStringValue(value.Value);
}

/// <summary>Роль пользователя в системе</summary>
[JsonConverter(typeof(UserRoleConverter))]
public readonly struct UserRole : IEquatable<UserRole>
{
    private readonly string? _value;

    public UserRole(string value) => _value = value ?? throw new ArgumentNullException(nameof(value));

    /// <summary>Администратор</summary>
    public static UserRole Admin { get; } = new("admin");
    /// <summary>Сотрудник</summary>
    public static UserRole User { get; } = new("user");
    /// <summary>Мульти-гость</summary>
    public static UserRole MultiGuest { get; } = new("multi_guest");
    /// <summary>Гость</summary>
    public static UserRole Guest { get; } = new("guest");

    /// <summary>Every value this SDK version lists</summary>
    public static IReadOnlyList<UserRole> Values { get; } = Array.AsReadOnly(new[] { Admin, User, MultiGuest, Guest });

    /// <summary>The value as it travels in JSON</summary>
    public string Value => _value ?? "";

    /// <summary>Whether this SDK version lists the value</summary>
    public bool IsKnown
    {
        get
        {
            foreach (var known in Values)
                if (Equals(known)) return true;
            return false;
        }
    }

    public static bool operator ==(UserRole left, UserRole right) => left.Equals(right);
    public static bool operator !=(UserRole left, UserRole right) => !left.Equals(right);
    public static implicit operator UserRole(string value) => new(value);
    public bool Equals(UserRole other) => string.Equals(Value, other.Value, StringComparison.Ordinal);
    public override bool Equals(object? obj) => obj is UserRole other && Equals(other);
    public override int GetHashCode() => StringComparer.Ordinal.GetHashCode(Value);
    public override string ToString() => Value;
}

internal class UserRoleConverter : JsonConverter<UserRole>
{
    public override UserRole Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options) =>
        new(reader.GetString() ?? "");

    public override void Write(Utf8JsonWriter writer, UserRole value, JsonSerializerOptions options) =>
        writer.WriteStringValue(value.Value);
}

/// <summary>Роль пользователя, допустимая при редактировании сотрудника. Роль `guest` передают вместе с `chat_ids`, в котором ровно один чат.</summary>
[JsonConverter(typeof(UserRoleInputConverter))]
public enum UserRoleInput
{
    /// <summary>Администратор</summary>
    Admin,
    /// <summary>Сотрудник</summary>
    User,
    /// <summary>Мульти-гость</summary>
    MultiGuest,
    /// <summary>Гость</summary>
    Guest,
}

internal class UserRoleInputConverter : JsonConverter<UserRoleInput>
{
    public override UserRoleInput Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        var value = reader.GetString();
        return value switch
        {
            "admin" => UserRoleInput.Admin,
            "user" => UserRoleInput.User,
            "multi_guest" => UserRoleInput.MultiGuest,
            "guest" => UserRoleInput.Guest,
            _ => throw new JsonException($"Unknown UserRoleInput value: {value}"),
        };
    }

    public override void Write(Utf8JsonWriter writer, UserRoleInput value, JsonSerializerOptions options)
    {
        var str = value switch
        {
            UserRoleInput.Admin => "admin",
            UserRoleInput.User => "user",
            UserRoleInput.MultiGuest => "multi_guest",
            UserRoleInput.Guest => "guest",
            _ => value.ToString(),
        };
        writer.WriteStringValue(str);
    }
}

/// <summary>Коды ошибок валидации</summary>
[JsonConverter(typeof(ValidationErrorCodeConverter))]
public readonly struct ValidationErrorCode : IEquatable<ValidationErrorCode>
{
    private readonly string? _value;

    public ValidationErrorCode(string value) => _value = value ?? throw new ArgumentNullException(nameof(value));

    /// <summary>Обязательное поле (не может быть пустым)</summary>
    public static ValidationErrorCode Blank { get; } = new("blank");
    /// <summary>Слишком длинное значение (пояснения вы получите в поле message)</summary>
    public static ValidationErrorCode TooLong { get; } = new("too_long");
    /// <summary>Поле не соответствует правилам (пояснения вы получите в поле message)</summary>
    public static ValidationErrorCode Invalid { get; } = new("invalid");
    /// <summary>Поле имеет непредусмотренное значение</summary>
    public static ValidationErrorCode Inclusion { get; } = new("inclusion");
    /// <summary>Поле имеет недопустимое значение</summary>
    public static ValidationErrorCode Exclusion { get; } = new("exclusion");
    /// <summary>Название для этого поля уже существует</summary>
    public static ValidationErrorCode Taken { get; } = new("taken");
    /// <summary>Emoji статуса не может содержать значения отличные от Emoji символа</summary>
    public static ValidationErrorCode WrongEmoji { get; } = new("wrong_emoji");
    /// <summary>Объект не найден</summary>
    public static ValidationErrorCode NotFound { get; } = new("not_found");
    /// <summary>Объект с такими данными уже есть. Конфликтующее поле приходит в key, если его удалось определить</summary>
    public static ValidationErrorCode AlreadyExists { get; } = new("already_exists");
    /// <summary>Ошибка личного чата (пояснения вы получите в поле message)</summary>
    public static ValidationErrorCode PersonalChat { get; } = new("personal_chat");
    /// <summary>Отображаемая ошибка (пояснения вы получите в поле message)</summary>
    public static ValidationErrorCode DisplayedError { get; } = new("displayed_error");
    /// <summary>Действие запрещено</summary>
    public static ValidationErrorCode NotAuthorized { get; } = new("not_authorized");
    /// <summary>Выбран слишком большой диапазон дат</summary>
    public static ValidationErrorCode InvalidDateRange { get; } = new("invalid_date_range");
    /// <summary>Некорректный URL вебхука</summary>
    public static ValidationErrorCode InvalidWebhookUrl { get; } = new("invalid_webhook_url");
    /// <summary>Достигнут лимит запросов</summary>
    public static ValidationErrorCode RateLimit { get; } = new("rate_limit");
    /// <summary>Превышен лимит активных сотрудников. Больше не возвращается</summary>
    public static ValidationErrorCode LicensesLimit { get; } = new("licenses_limit");
    /// <summary>Превышен лимит количества реакций, которые может добавить пользователь (20 уникальных реакций)</summary>
    public static ValidationErrorCode UserLimit { get; } = new("user_limit");
    /// <summary>Превышен лимит количества уникальных реакций, которые можно добавить на сообщение (30 уникальных реакций)</summary>
    public static ValidationErrorCode UniqueLimit { get; } = new("unique_limit");
    /// <summary>Превышен лимит количества реакций, которые можно добавить на сообщение (1000 реакций) или лимит непрочитанных чатов и тредов для фильтра `unread` (50 000)</summary>
    public static ValidationErrorCode GeneralLimit { get; } = new("general_limit");
    /// <summary>Запрос не выполнен: сбой на сервере или значение, которое сервер не смог разобрать, а текст в message всегда общий</summary>
    public static ValidationErrorCode Unhandled { get; } = new("unhandled");
    /// <summary>Не удалось найти идентификатор события</summary>
    public static ValidationErrorCode TriggerNotFound { get; } = new("trigger_not_found");
    /// <summary>Время жизни идентификатора события истекло</summary>
    public static ValidationErrorCode TriggerExpired { get; } = new("trigger_expired");
    /// <summary>Обязательный параметр не передан</summary>
    public static ValidationErrorCode Required { get; } = new("required");
    /// <summary>Недопустимое значение (не входит в список допустимых)</summary>
    public static ValidationErrorCode In { get; } = new("in");
    /// <summary>Значение неприменимо в данном контексте (пояснения вы получите в поле message)</summary>
    public static ValidationErrorCode NotApplicable { get; } = new("not_applicable");
    /// <summary>Нельзя изменить свои собственные данные</summary>
    public static ValidationErrorCode SelfUpdate { get; } = new("self_update");
    /// <summary>Нельзя изменить данные владельца</summary>
    public static ValidationErrorCode OwnerProtected { get; } = new("owner_protected");
    /// <summary>Значение уже назначено</summary>
    public static ValidationErrorCode AlreadyAssigned { get; } = new("already_assigned");
    /// <summary>Ближайшая отправка отложенного сообщения приходится на прошлое</summary>
    public static ValidationErrorCode NextSendAtInvalid { get; } = new("next_send_at_invalid");
    /// <summary>Расписание отложенного сообщения не складывается в повтор</summary>
    public static ValidationErrorCode ScheduleInvalid { get; } = new("schedule_invalid");
    /// <summary>Расписание заканчивается раньше ближайшей отправки</summary>
    public static ValidationErrorCode ScheduleEndDateInvalid { get; } = new("schedule_end_date_invalid");
    /// <summary>Превышен лимит отложенных сообщений на чат (50)</summary>
    public static ValidationErrorCode ScheduledMessagesLimit { get; } = new("scheduled_messages_limit");
    /// <summary>Отложенное сообщение нельзя превратить обратно в черновик</summary>
    public static ValidationErrorCode DraftTypeChangeForbidden { get; } = new("draft_type_change_forbidden");
    /// <summary>Скачивание файла запрещено: нужен запрос из безопасного контура или в файле найден вирус</summary>
    public static ValidationErrorCode ConfidentialDownloadDenied { get; } = new("confidential_download_denied");
    /// <summary>Не удалось расшифровать файл</summary>
    public static ValidationErrorCode DecryptionFailed { get; } = new("decryption_failed");
    /// <summary>Правило бота «Кто может добавлять бота в чаты» не разрешает вам добавить его: `id` таких ботов приходят в `value`</summary>
    public static ValidationErrorCode BotAddDenied { get; } = new("bot_add_denied");
    /// <summary>Бот с настройкой «Ограничить одним чатом» уже состоит в другой беседе или канале (архивные не в счёт): `id` таких ботов приходят в `value`</summary>
    public static ValidationErrorCode SingleChatBotOccupied { get; } = new("single_chat_bot_occupied");
    /// <summary>Бота с настройкой «Ограничить одним чатом» нельзя добавить в тег</summary>
    public static ValidationErrorCode SingleChatBotTagDenied { get; } = new("single_chat_bot_tag_denied");
    /// <summary>В тег можно добавить только бота, которого может добавить в чат любой сотрудник</summary>
    public static ValidationErrorCode RestrictedBotTagDenied { get; } = new("restricted_bot_tag_denied");
    /// <summary>Настройки бота изменились во время запроса: повторите его</summary>
    public static ValidationErrorCode BotChangedConcurrently { get; } = new("bot_changed_concurrently");
    /// <summary>Поиск не уложился по времени: сузьте запрос и повторите</summary>
    public static ValidationErrorCode Timeout { get; } = new("timeout");
    /// <summary>Бесплатное пространство исчерпало суточный лимит писем-приглашений: остаток и время сброса — в `payload`</summary>
    public static ValidationErrorCode DailyInvitesLimit { get; } = new("daily_invites_limit");
    /// <summary>В пространстве запрещены голосовые сообщения: файл с `file_type: voice` не отправить</summary>
    public static ValidationErrorCode VoiceMessagesDisabled { get; } = new("voice_messages_disabled");
    /// <summary>Адрес вебхука должен быть URL с протоколом `http` или `https` и именем хоста</summary>
    public static ValidationErrorCode WebhookUrlInvalid { get; } = new("webhook_url_invalid");
    /// <summary>Не удалось определить IP-адрес домена из адреса вебхука</summary>
    public static ValidationErrorCode WebhookUrlUnresolved { get; } = new("webhook_url_unresolved");
    /// <summary>Адрес вебхука ведёт во внутреннюю или зарезервированную сеть</summary>
    public static ValidationErrorCode WebhookUrlForbidden { get; } = new("webhook_url_forbidden");
    /// <summary>Поле заполняется из SSO или нужно для входа через SSO, через API его не изменить (пояснения вы получите в поле message)</summary>
    public static ValidationErrorCode BlockedBySso { get; } = new("blocked_by_sso");
    /// <summary>Недостаточно прав для выполнения действия (пояснения вы получите в поле message)</summary>
    public static ValidationErrorCode Forbidden { get; } = new("forbidden");
    /// <summary>Доступ запрещён (недостаточно прав)</summary>
    public static ValidationErrorCode PermissionDenied { get; } = new("permission_denied");
    /// <summary>Доступ запрещён</summary>
    public static ValidationErrorCode AccessDenied { get; } = new("access_denied");
    /// <summary>Некорректные параметры запроса (пояснения вы получите в поле message)</summary>
    public static ValidationErrorCode WrongParams { get; } = new("wrong_params");
    /// <summary>Требуется оплата</summary>
    public static ValidationErrorCode PaymentRequired { get; } = new("payment_required");
    /// <summary>Значение слишком короткое (пояснения вы получите в поле message)</summary>
    public static ValidationErrorCode MinLength { get; } = new("min_length");
    /// <summary>Значение слишком длинное (пояснения вы получите в поле message)</summary>
    public static ValidationErrorCode MaxLength { get; } = new("max_length");
    /// <summary>Использовано зарезервированное системное слово (here, all)</summary>
    public static ValidationErrorCode UseOfSystemWords { get; } = new("use_of_system_words");
    /// <summary>Файл экспорта не найден или ещё не готов</summary>
    public static ValidationErrorCode ExportFileNotFound { get; } = new("export_file_not_found");
    /// <summary>Нельзя исключить владельца чата</summary>
    public static ValidationErrorCode CannotKickOwner { get; } = new("cannot_kick_owner");
    /// <summary>Не удалось закрепить сообщение</summary>
    public static ValidationErrorCode PinFailed { get; } = new("pin_failed");
    /// <summary>Сообщение удалено</summary>
    public static ValidationErrorCode MessageDeleted { get; } = new("message_deleted");
    /// <summary>Нельзя создать тред для сообщения, которое уже находится в треде</summary>
    public static ValidationErrorCode ThreadMessage { get; } = new("thread_message");
    /// <summary>Представление не найдено или принадлежит другому боту</summary>
    public static ValidationErrorCode ViewNotFound { get; } = new("view_not_found");
    /// <summary>Время на ответ об отправке формы истекло или ответ уже был принят</summary>
    public static ValidationErrorCode SubmitExpired { get; } = new("submit_expired");
    /// <summary>Сервис временно недоступен: повторите запрос, после `502` на вызов функции приложения сначала проверьте результат</summary>
    public static ValidationErrorCode ServiceUnavailable { get; } = new("service_unavailable");
    /// <summary>Текущая версия приложения не та, от которой сделана загрузка</summary>
    public static ValidationErrorCode VersionConflict { get; } = new("version_conflict");
    /// <summary>Права, хосты или события приложения изменились, а загрузка не подтверждает их</summary>
    public static ValidationErrorCode ConsentRequired { get; } = new("consent_required");
    /// <summary>Приложение собрано на версии `@pachca/app-sdk`, которую платформа не принимает: причина и команда обновления — в `message`</summary>
    public static ValidationErrorCode SdkOutdated { get; } = new("sdk_outdated");
    /// <summary>Платформа приложений не выполняет версию протокола сборки: принимаемые версии — в `payload.accepted`, проблема — в `payload.problems`</summary>
    public static ValidationErrorCode ProtocolUnsupported { get; } = new("protocol_unsupported");
    /// <summary>Объявления функций, подключения, коннекторы, `browser.ts` или `device.ts` не подходят: по проблеме на строку в `payload.problems`</summary>
    public static ValidationErrorCode ManifestInvalid { get; } = new("manifest_invalid");
    /// <summary>Сборка приложения не подходит (функции, схема, статика, исходники): по проблеме на строку в `payload.problems`</summary>
    public static ValidationErrorCode ArtifactInvalid { get; } = new("artifact_invalid");
    /// <summary>Данные приложения не подходят под схему новой версии: по проблеме на строку в `payload.problems`</summary>
    public static ValidationErrorCode MigrationBlocked { get; } = new("migration_blocked");
    /// <summary>Сбой платформы приложений при загрузке версии: после `503` повторите загрузку, после `500` повтор обычно не помогает</summary>
    public static ValidationErrorCode ReleaseFailed { get; } = new("release_failed");
    /// <summary>Превышена квота пространства на приложения: проблема — в `payload.problems`, квота, предел и занятое — в `payload.quota`, `payload.limit`, `payload.used`</summary>
    public static ValidationErrorCode QuotaExceeded { get; } = new("quota_exceeded");
    /// <summary>Аргументы функции приложения не подходят под её схему или не JSON-объект</summary>
    public static ValidationErrorCode PlatformInvalidArgs { get; } = new("platform_invalid_args");
    /// <summary>Функция приложения вернула результат не по своей схеме или больше 2 МиБ</summary>
    public static ValidationErrorCode PlatformInvalidResult { get; } = new("platform_invalid_result");
    /// <summary>У приложения нет такой функции, или у него нет загруженной версии</summary>
    public static ValidationErrorCode PlatformUnknownFunction { get; } = new("platform_unknown_function");
    /// <summary>Функция приложения не открыта внешнему API (`callers`)</summary>
    public static ValidationErrorCode PlatformCallerForbidden { get; } = new("platform_caller_forbidden");
    /// <summary>Вызывающему не видно приложение, или он не входит ни в одну аудиторию функции</summary>
    public static ValidationErrorCode PlatformNotInAudience { get; } = new("platform_not_in_audience");
    /// <summary>Функцию, которая меняет данные (mutation, action или job), вызвали методом чтения</summary>
    public static ValidationErrorCode PlatformMethodNotAllowed { get; } = new("platform_method_not_allowed");
    /// <summary>Функция чтения попыталась изменить данные приложения</summary>
    public static ValidationErrorCode PlatformReadOnly { get; } = new("platform_read_only");
    /// <summary>Функция приложения упала: подробности в журнале приложения</summary>
    public static ValidationErrorCode PlatformFunctionError { get; } = new("platform_function_error");
    /// <summary>Функция приложения отказала сама: её сообщение в `message`</summary>
    public static ValidationErrorCode PlatformAppError { get; } = new("platform_app_error");
    /// <summary>Токену не хватает разрешения на вызов функции или прав Пачки, нужных её цепочке вызовов</summary>
    public static ValidationErrorCode PlatformScopeRequired { get; } = new("platform_scope_required");
    /// <summary>Слишком много вызовов функций приложения: повторите через `Retry-After` секунд</summary>
    public static ValidationErrorCode PlatformRateLimited { get; } = new("platform_rate_limited");
    /// <summary>Приложение сейчас не может выполнить функцию: повторите позже, после `502` сначала проверьте результат</summary>
    public static ValidationErrorCode PlatformAppUnavailable { get; } = new("platform_app_unavailable");
    /// <summary>Вызов функции с этим ключом повтора ещё выполняется</summary>
    public static ValidationErrorCode PlatformIdempotencyInProgress { get; } = new("platform_idempotency_in_progress");
    /// <summary>Ключ повтора уже использован с другими аргументами функции</summary>
    public static ValidationErrorCode PlatformIdempotencyConflict { get; } = new("platform_idempotency_conflict");
    /// <summary>Сотруднику нужно открыть приложение и дать согласие</summary>
    public static ValidationErrorCode PlatformConsentRequired { get; } = new("platform_consent_required");
    /// <summary>Не удалось подтвердить токен вызова приложения</summary>
    public static ValidationErrorCode PlatformUnauthorized { get; } = new("platform_unauthorized");
    /// <summary>У исполнителя больше нет доступа к приложению</summary>
    public static ValidationErrorCode PlatformAccessDenied { get; } = new("platform_access_denied");
    /// <summary>Нужный функции бот не подключён</summary>
    public static ValidationErrorCode PlatformBotNotConnected { get; } = new("platform_bot_not_connected");
    /// <summary>Боту не выданы необходимые права</summary>
    public static ValidationErrorCode PlatformBotScopeMissing { get; } = new("platform_bot_scope_missing");
    /// <summary>Сотруднику нужно подключить внешний сервис</summary>
    public static ValidationErrorCode PlatformConnectorConsentRequired { get; } = new("platform_connector_consent_required");
    /// <summary>Вход во внешний сервис доступен только сотруднику</summary>
    public static ValidationErrorCode PlatformConnectorUserRequired { get; } = new("platform_connector_user_required");
    /// <summary>Время ожидания истекло. Проверьте исход перед повтором</summary>
    public static ValidationErrorCode PlatformTimeout { get; } = new("platform_timeout");
    /// <summary>Платформа не смогла запустить функцию</summary>
    public static ValidationErrorCode PlatformUnavailable { get; } = new("platform_unavailable");
    /// <summary>Отказ записи или постановки задания отменил всю транзакцию</summary>
    public static ValidationErrorCode PlatformTransactionRolledBack { get; } = new("platform_transaction_rolled_back");
    /// <summary>Изменился контракт вызываемой функции. Обновите типы и сборку</summary>
    public static ValidationErrorCode PlatformContractChanged { get; } = new("platform_contract_changed");
    /// <summary>Другие изменения помешали функции, её изменения отменены: повторите вызов</summary>
    public static ValidationErrorCode PlatformConflict { get; } = new("platform_conflict");
    /// <summary>Операция приложения превысила квоту пространства</summary>
    public static ValidationErrorCode PlatformQuotaExceeded { get; } = new("platform_quota_exceeded");
    /// <summary>Связанная запись не найдена</summary>
    public static ValidationErrorCode PlatformRefMissing { get; } = new("platform_ref_missing");
    /// <summary>На удаляемую запись ещё ссылаются</summary>
    public static ValidationErrorCode PlatformRefInUse { get; } = new("platform_ref_in_use");
    /// <summary>Размер файла превышает предел</summary>
    public static ValidationErrorCode PlatformFileTooLarge { get; } = new("platform_file_too_large");
    /// <summary>Размер ответа превышает предел</summary>
    public static ValidationErrorCode PlatformResponseTooLarge { get; } = new("platform_response_too_large");

    /// <summary>Every value this SDK version lists</summary>
    public static IReadOnlyList<ValidationErrorCode> Values { get; } = Array.AsReadOnly(new[] { Blank, TooLong, Invalid, Inclusion, Exclusion, Taken, WrongEmoji, NotFound, AlreadyExists, PersonalChat, DisplayedError, NotAuthorized, InvalidDateRange, InvalidWebhookUrl, RateLimit, LicensesLimit, UserLimit, UniqueLimit, GeneralLimit, Unhandled, TriggerNotFound, TriggerExpired, Required, In, NotApplicable, SelfUpdate, OwnerProtected, AlreadyAssigned, NextSendAtInvalid, ScheduleInvalid, ScheduleEndDateInvalid, ScheduledMessagesLimit, DraftTypeChangeForbidden, ConfidentialDownloadDenied, DecryptionFailed, BotAddDenied, SingleChatBotOccupied, SingleChatBotTagDenied, RestrictedBotTagDenied, BotChangedConcurrently, Timeout, DailyInvitesLimit, VoiceMessagesDisabled, WebhookUrlInvalid, WebhookUrlUnresolved, WebhookUrlForbidden, BlockedBySso, Forbidden, PermissionDenied, AccessDenied, WrongParams, PaymentRequired, MinLength, MaxLength, UseOfSystemWords, ExportFileNotFound, CannotKickOwner, PinFailed, MessageDeleted, ThreadMessage, ViewNotFound, SubmitExpired, ServiceUnavailable, VersionConflict, ConsentRequired, SdkOutdated, ProtocolUnsupported, ManifestInvalid, ArtifactInvalid, MigrationBlocked, ReleaseFailed, QuotaExceeded, PlatformInvalidArgs, PlatformInvalidResult, PlatformUnknownFunction, PlatformCallerForbidden, PlatformNotInAudience, PlatformMethodNotAllowed, PlatformReadOnly, PlatformFunctionError, PlatformAppError, PlatformScopeRequired, PlatformRateLimited, PlatformAppUnavailable, PlatformIdempotencyInProgress, PlatformIdempotencyConflict, PlatformConsentRequired, PlatformUnauthorized, PlatformAccessDenied, PlatformBotNotConnected, PlatformBotScopeMissing, PlatformConnectorConsentRequired, PlatformConnectorUserRequired, PlatformTimeout, PlatformUnavailable, PlatformTransactionRolledBack, PlatformContractChanged, PlatformConflict, PlatformQuotaExceeded, PlatformRefMissing, PlatformRefInUse, PlatformFileTooLarge, PlatformResponseTooLarge });

    /// <summary>The value as it travels in JSON</summary>
    public string Value => _value ?? "";

    /// <summary>Whether this SDK version lists the value</summary>
    public bool IsKnown
    {
        get
        {
            foreach (var known in Values)
                if (Equals(known)) return true;
            return false;
        }
    }

    public static bool operator ==(ValidationErrorCode left, ValidationErrorCode right) => left.Equals(right);
    public static bool operator !=(ValidationErrorCode left, ValidationErrorCode right) => !left.Equals(right);
    public static implicit operator ValidationErrorCode(string value) => new(value);
    public bool Equals(ValidationErrorCode other) => string.Equals(Value, other.Value, StringComparison.Ordinal);
    public override bool Equals(object? obj) => obj is ValidationErrorCode other && Equals(other);
    public override int GetHashCode() => StringComparer.Ordinal.GetHashCode(Value);
    public override string ToString() => Value;
}

internal class ValidationErrorCodeConverter : JsonConverter<ValidationErrorCode>
{
    public override ValidationErrorCode Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options) =>
        new(reader.GetString() ?? "");

    public override void Write(Utf8JsonWriter writer, ValidationErrorCode value, JsonSerializerOptions options) =>
        writer.WriteStringValue(value.Value);
}

/// <summary>Тип события видеозвонка</summary>
[JsonConverter(typeof(VideoCallEventTypeConverter))]
public readonly struct VideoCallEventType : IEquatable<VideoCallEventType>
{
    private readonly string? _value;

    public VideoCallEventType(string value) => _value = value ?? throw new ArgumentNullException(nameof(value));

    /// <summary>Видеозвонок начался</summary>
    public static VideoCallEventType Started { get; } = new("started");
    /// <summary>Видеозвонок завершился</summary>
    public static VideoCallEventType Finished { get; } = new("finished");
    /// <summary>Запись видеозвонка готова</summary>
    public static VideoCallEventType RecordingReady { get; } = new("recording_ready");

    /// <summary>Every value this SDK version lists</summary>
    public static IReadOnlyList<VideoCallEventType> Values { get; } = Array.AsReadOnly(new[] { Started, Finished, RecordingReady });

    /// <summary>The value as it travels in JSON</summary>
    public string Value => _value ?? "";

    /// <summary>Whether this SDK version lists the value</summary>
    public bool IsKnown
    {
        get
        {
            foreach (var known in Values)
                if (Equals(known)) return true;
            return false;
        }
    }

    public static bool operator ==(VideoCallEventType left, VideoCallEventType right) => left.Equals(right);
    public static bool operator !=(VideoCallEventType left, VideoCallEventType right) => !left.Equals(right);
    public static implicit operator VideoCallEventType(string value) => new(value);
    public bool Equals(VideoCallEventType other) => string.Equals(Value, other.Value, StringComparison.Ordinal);
    public override bool Equals(object? obj) => obj is VideoCallEventType other && Equals(other);
    public override int GetHashCode() => StringComparer.Ordinal.GetHashCode(Value);
    public override string ToString() => Value;
}

internal class VideoCallEventTypeConverter : JsonConverter<VideoCallEventType>
{
    public override VideoCallEventType Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options) =>
        new(reader.GetString() ?? "");

    public override void Write(Utf8JsonWriter writer, VideoCallEventType value, JsonSerializerOptions options) =>
        writer.WriteStringValue(value.Value);
}

/// <summary>Статус расшифровки голосового сообщения</summary>
[JsonConverter(typeof(VoiceTranscriptStatusConverter))]
public readonly struct VoiceTranscriptStatus : IEquatable<VoiceTranscriptStatus>
{
    private readonly string? _value;

    public VoiceTranscriptStatus(string value) => _value = value ?? throw new ArgumentNullException(nameof(value));

    /// <summary>Расшифровка запрошена и ещё не готова</summary>
    public static VoiceTranscriptStatus Pending { get; } = new("pending");
    /// <summary>Расшифровка не удалась</summary>
    public static VoiceTranscriptStatus Failed { get; } = new("failed");
    /// <summary>Расшифровка готова</summary>
    public static VoiceTranscriptStatus Success { get; } = new("success");

    /// <summary>Every value this SDK version lists</summary>
    public static IReadOnlyList<VoiceTranscriptStatus> Values { get; } = Array.AsReadOnly(new[] { Pending, Failed, Success });

    /// <summary>The value as it travels in JSON</summary>
    public string Value => _value ?? "";

    /// <summary>Whether this SDK version lists the value</summary>
    public bool IsKnown
    {
        get
        {
            foreach (var known in Values)
                if (Equals(known)) return true;
            return false;
        }
    }

    public static bool operator ==(VoiceTranscriptStatus left, VoiceTranscriptStatus right) => left.Equals(right);
    public static bool operator !=(VoiceTranscriptStatus left, VoiceTranscriptStatus right) => !left.Equals(right);
    public static implicit operator VoiceTranscriptStatus(string value) => new(value);
    public bool Equals(VoiceTranscriptStatus other) => string.Equals(Value, other.Value, StringComparison.Ordinal);
    public override bool Equals(object? obj) => obj is VoiceTranscriptStatus other && Equals(other);
    public override int GetHashCode() => StringComparer.Ordinal.GetHashCode(Value);
    public override string ToString() => Value;
}

internal class VoiceTranscriptStatusConverter : JsonConverter<VoiceTranscriptStatus>
{
    public override VoiceTranscriptStatus Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options) =>
        new(reader.GetString() ?? "");

    public override void Write(Utf8JsonWriter writer, VoiceTranscriptStatus value, JsonSerializerOptions options) =>
        writer.WriteStringValue(value.Value);
}

/// <summary>Тип события webhook</summary>
[JsonConverter(typeof(WebhookEventTypeConverter))]
public readonly struct WebhookEventType : IEquatable<WebhookEventType>
{
    private readonly string? _value;

    public WebhookEventType(string value) => _value = value ?? throw new ArgumentNullException(nameof(value));

    /// <summary>Создание</summary>
    public static WebhookEventType New { get; } = new("new");
    /// <summary>Обновление</summary>
    public static WebhookEventType Update { get; } = new("update");
    /// <summary>Удаление</summary>
    public static WebhookEventType Delete { get; } = new("delete");

    /// <summary>Every value this SDK version lists</summary>
    public static IReadOnlyList<WebhookEventType> Values { get; } = Array.AsReadOnly(new[] { New, Update, Delete });

    /// <summary>The value as it travels in JSON</summary>
    public string Value => _value ?? "";

    /// <summary>Whether this SDK version lists the value</summary>
    public bool IsKnown
    {
        get
        {
            foreach (var known in Values)
                if (Equals(known)) return true;
            return false;
        }
    }

    public static bool operator ==(WebhookEventType left, WebhookEventType right) => left.Equals(right);
    public static bool operator !=(WebhookEventType left, WebhookEventType right) => !left.Equals(right);
    public static implicit operator WebhookEventType(string value) => new(value);
    public bool Equals(WebhookEventType other) => string.Equals(Value, other.Value, StringComparison.Ordinal);
    public override bool Equals(object? obj) => obj is WebhookEventType other && Equals(other);
    public override int GetHashCode() => StringComparer.Ordinal.GetHashCode(Value);
    public override string ToString() => Value;
}

internal class WebhookEventTypeConverter : JsonConverter<WebhookEventType>
{
    public override WebhookEventType Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options) =>
        new(reader.GetString() ?? "");

    public override void Write(Utf8JsonWriter writer, WebhookEventType value, JsonSerializerOptions options) =>
        writer.WriteStringValue(value.Value);
}

[JsonConverter(typeof(AppAudienceRuleConverter))]
public abstract class AppAudienceRule
{
}

// AppAudienceRule carries no discriminator field: members are tried in the order
// they match the payload keys (most recognised, then fewest unrecognised, then
// fewest declared), and the first one that decodes wins.
internal sealed class AppAudienceRuleConverter : JsonConverter<AppAudienceRule>
{
    private static readonly (Type Type, HashSet<string> Keys)[] Shapes =
    {
        (typeof(AppAudienceUsersRule), new HashSet<string> { "users" }),
        (typeof(AppAudienceTagsRule), new HashSet<string> { "tags" }),
        (typeof(AppAudienceChatsRule), new HashSet<string> { "chats" }),
        (typeof(AppAudienceRolesRule), new HashSet<string> { "roles" }),
    };

    public override AppAudienceRule Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        using var document = JsonDocument.ParseValue(ref reader);
        var root = document.RootElement;
        var keys = new HashSet<string>();
        if (root.ValueKind == JsonValueKind.Object)
        {
            foreach (var property in root.EnumerateObject()) keys.Add(property.Name);
        }
        // OrderBy is stable: a tie keeps the declared order.
        var ranked = Shapes
            .Select(shape => (shape.Type, Matched: keys.Count(shape.Keys.Contains), Declared: shape.Keys.Count))
            .OrderByDescending(c => c.Matched)
            .ThenBy(c => keys.Count - c.Matched)
            .ThenBy(c => c.Declared);
        var raw = root.GetRawText();
        JsonException? firstError = null;
        foreach (var candidate in ranked)
        {
            // System.Text.Json fills a missing field with its default: a member that
            // misses a required key, in itself or in a model nested in it, gives way
            // to the next one here.
            var missing = UnionRequiredKeys.Missing(candidate.Type.Name, root);
            if (missing != null)
            {
                firstError ??= new JsonException(missing);
                continue;
            }
            try
            {
                return (AppAudienceRule)JsonSerializer.Deserialize(raw, candidate.Type, options)!;
            }
            catch (JsonException e)
            {
                firstError ??= e;
            }
        }
        throw firstError ?? new JsonException("No AppAudienceRule member matched the payload");
    }

    public override void Write(Utf8JsonWriter writer, AppAudienceRule value, JsonSerializerOptions options)
    {
        JsonSerializer.Serialize(writer, (object)value, value.GetType(), options);
    }
}

public class AppAudienceUsersRule : AppAudienceRule
{
    [JsonPropertyName("users")]
    public List<int> Users { get; set; } = default!;
}

public class AppAudienceTagsRule : AppAudienceRule
{
    [JsonPropertyName("tags")]
    public List<int> Tags { get; set; } = default!;
}

public class AppAudienceChatsRule : AppAudienceRule
{
    [JsonPropertyName("chats")]
    public List<int> Chats { get; set; } = default!;
}

public class AppAudienceRolesRule : AppAudienceRule
{
    [JsonPropertyName("roles")]
    public List<AppAudienceRole> Roles { get; set; } = default!;
}

[JsonConverter(typeof(AuditEventDetailsUnionConverter))]
public abstract class AuditEventDetailsUnion
{
}

// AuditEventDetailsUnion carries no discriminator field: members are tried in the order
// they match the payload keys (most recognised, then fewest unrecognised, then
// fewest declared), and the first one that decodes wins.
internal sealed class AuditEventDetailsUnionConverter : JsonConverter<AuditEventDetailsUnion>
{
    private static readonly (Type Type, HashSet<string> Keys)[] Shapes =
    {
        (typeof(AuditDetailsEmpty), new HashSet<string>()),
        (typeof(AuditDetailsUserUpdated), new HashSet<string> { "changed_attrs", "context" }),
        (typeof(AuditDetailsRoleChanged), new HashSet<string> { "new_company_role", "previous_company_role", "initiator_id" }),
        (typeof(AuditDetailsTagName), new HashSet<string> { "name" }),
        (typeof(AuditDetailsInitiator), new HashSet<string> { "initiator_id" }),
        (typeof(AuditDetailsInviter), new HashSet<string> { "inviter_id" }),
        (typeof(AuditDetailsChatRenamed), new HashSet<string> { "old_name", "new_name" }),
        (typeof(AuditDetailsChatPermission), new HashSet<string> { "public_access" }),
        (typeof(AuditDetailsTagChat), new HashSet<string> { "chat_id", "tag_name" }),
        (typeof(AuditDetailsChatId), new HashSet<string> { "chat_id" }),
        (typeof(AuditDetailsMessageId), new HashSet<string> { "message_id" }),
        (typeof(AuditDetailsMessage), new HashSet<string> { "chat_id", "thread_chat_id", "source", "message_version_id" }),
        (typeof(AuditDetailsTokenScopes), new HashSet<string> { "scopes" }),
        (typeof(AuditDetailsKms), new HashSet<string> { "chat_id", "message_id", "reason", "author_id" }),
        (typeof(AuditDetailsDlp), new HashSet<string> { "dlp_rule_id", "dlp_rule_name", "message_id", "chat_id", "user_id", "action_message", "conditions_matched" }),
        (typeof(AuditDetailsSearch), new HashSet<string> { "search_type", "query_present", "cursor_present", "limit", "filters" }),
        (typeof(AuditDetailsBot), new HashSet<string> { "bot_id", "actor_id", "webhook_id", "application_id", "access_token_id", "access_token_preview", "scopes", "name" }),
        (typeof(AuditDetailsBotScopes), new HashSet<string> { "bot_id", "actor_id", "added_scopes", "removed_scopes", "bot_name", "webhook_id", "previous_scopes", "new_scopes" }),
        (typeof(AuditDetailsBotWebhookSettings), new HashSet<string> { "bot_id", "actor_id", "changes", "bot_name", "webhook_id", "access_token_id", "access_token_preview", "application_id" }),
        (typeof(AuditDetailsBotOAuthClient), new HashSet<string> { "bot_id", "actor_id", "client_id", "changes", "application_id", "application_name", "bot_name", "webhook_id", "scopes", "access_token_id", "access_token_preview" }),
        (typeof(AuditDetailsOAuthAuthorizationGranted), new HashSet<string> { "client_id", "scopes", "application_id", "application_name", "bot_id", "bot_name", "authorization_grant_id" }),
        (typeof(AuditDetailsOAuthAuthorizationRevoked), new HashSet<string> { "client_id", "revoked_tokens_count", "user_id", "application_id", "application_name", "bot_id", "bot_name" }),
        (typeof(AuditDetailsDeviceAuthorizationApproved), new HashSet<string> { "client_id", "scopes", "device_name", "application_id", "application_name", "device_grant_id", "token_kind" }),
        (typeof(AuditDetailsDeviceAuthorizationDenied), new HashSet<string> { "client_id", "scopes", "device_name", "application_id", "device_grant_id", "token_kind" }),
        (typeof(AuditDetailsVideoCallStarted), new HashSet<string> { "chat_id", "started_message_id" }),
        (typeof(AuditDetailsVideoCallFinished), new HashSet<string> { "chat_id", "started_message_id", "duration", "max_members_count" }),
        (typeof(AuditDetailsVideoCallRecording), new HashSet<string> { "chat_id", "started_message_id", "recording_id", "file_id", "duration", "size" }),
        (typeof(AuditDetailsBotOAuthClientSecretRotated), new HashSet<string> { "bot_id", "actor_id", "client_id", "application_id", "application_name", "bot_name", "webhook_id", "scopes", "access_token_id", "access_token_preview" }),
        (typeof(AuditDetailsBotOAuthClientDisabled), new HashSet<string> { "bot_id", "actor_id", "client_id", "deleted_access_tokens_count", "deleted_access_grants_count", "application_id", "application_name", "bot_name", "webhook_id", "scopes", "access_token_id", "access_token_preview" }),
        (typeof(AuditDetailsToken), new HashSet<string> { "token_kind", "token_name", "resource_owner_id", "scopes", "access_token_id", "access_token_preview", "application_id", "application_name", "client_id", "bot_id", "bot_name", "device_name", "actor_id", "webhook_id", "user_id", "source", "reason", "automatic" }),
        (typeof(AuditDetailsBotTokenUpdated), new HashSet<string> { "token_kind", "token_name", "resource_owner_id", "current_scopes", "bot_id", "actor_id", "access_token_id", "access_token_preview", "application_id", "application_name", "client_id", "bot_name", "webhook_id", "name", "scopes" }),
        (typeof(AuditDetailsUserLoginQr), new HashSet<string> { "method", "login_grant_id" }),
        (typeof(AuditDetailsLoginGrantCreated), new HashSet<string> { "login_grant_id" }),
        (typeof(AuditDetailsLoginGrantApproved), new HashSet<string> { "login_grant_id", "device" }),
        (typeof(AuditDetailsLoginGrantDenied), new HashSet<string> { "login_grant_id", "device", "reason" }),
        (typeof(AuditDetailsAppDevices), new HashSet<string> { "app_id", "devices", "device" }),
        (typeof(AuditDetailsAppCall), new HashSet<string> { "actor_id", "initiator_id", "via", "function", "method", "target", "allowed", "outcome", "error_code" }),
    };

    public override AuditEventDetailsUnion Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        using var document = JsonDocument.ParseValue(ref reader);
        var root = document.RootElement;
        var keys = new HashSet<string>();
        if (root.ValueKind == JsonValueKind.Object)
        {
            foreach (var property in root.EnumerateObject()) keys.Add(property.Name);
        }
        // OrderBy is stable: a tie keeps the declared order.
        var ranked = Shapes
            .Select(shape => (shape.Type, Matched: keys.Count(shape.Keys.Contains), Declared: shape.Keys.Count))
            .OrderByDescending(c => c.Matched)
            .ThenBy(c => keys.Count - c.Matched)
            .ThenBy(c => c.Declared);
        var raw = root.GetRawText();
        JsonException? firstError = null;
        foreach (var candidate in ranked)
        {
            // System.Text.Json fills a missing field with its default: a member that
            // misses a required key, in itself or in a model nested in it, gives way
            // to the next one here.
            var missing = UnionRequiredKeys.Missing(candidate.Type.Name, root);
            if (missing != null)
            {
                firstError ??= new JsonException(missing);
                continue;
            }
            try
            {
                return (AuditEventDetailsUnion)JsonSerializer.Deserialize(raw, candidate.Type, options)!;
            }
            catch (JsonException e)
            {
                firstError ??= e;
            }
        }
        throw firstError ?? new JsonException("No AuditEventDetailsUnion member matched the payload");
    }

    public override void Write(Utf8JsonWriter writer, AuditEventDetailsUnion value, JsonSerializerOptions options)
    {
        JsonSerializer.Serialize(writer, (object)value, value.GetType(), options);
    }
}

public class AuditDetailsEmpty : AuditEventDetailsUnion
{
}

public class AuditDetailsUserUpdated : AuditEventDetailsUnion
{
    [JsonPropertyName("changed_attrs")]
    public List<string> ChangedAttrs { get; set; } = default!;
    [JsonPropertyName("context")]
    public string? Context { get; set; }
}

public class AuditDetailsRoleChanged : AuditEventDetailsUnion
{
    [JsonPropertyName("new_company_role")]
    public string NewCompanyRole { get; set; } = default!;
    [JsonPropertyName("previous_company_role")]
    public string PreviousCompanyRole { get; set; } = default!;
    [JsonPropertyName("initiator_id")]
    public int InitiatorId { get; set; } = default!;
}

public class AuditDetailsTagName : AuditEventDetailsUnion
{
    [JsonPropertyName("name")]
    public string Name { get; set; } = default!;
}

public class AuditDetailsInitiator : AuditEventDetailsUnion
{
    [JsonPropertyName("initiator_id")]
    public int InitiatorId { get; set; } = default!;
}

public class AuditDetailsInviter : AuditEventDetailsUnion
{
    [JsonPropertyName("inviter_id")]
    public int InviterId { get; set; } = default!;
}

public class AuditDetailsChatRenamed : AuditEventDetailsUnion
{
    [JsonPropertyName("old_name")]
    public string OldName { get; set; } = default!;
    [JsonPropertyName("new_name")]
    public string NewName { get; set; } = default!;
}

public class AuditDetailsChatPermission : AuditEventDetailsUnion
{
    [JsonPropertyName("public_access")]
    public bool PublicAccess { get; set; } = default!;
}

public class AuditDetailsTagChat : AuditEventDetailsUnion
{
    [JsonPropertyName("chat_id")]
    public int ChatId { get; set; } = default!;
    [JsonPropertyName("tag_name")]
    public string TagName { get; set; } = default!;
}

public class AuditDetailsChatId : AuditEventDetailsUnion
{
    [JsonPropertyName("chat_id")]
    public int ChatId { get; set; } = default!;
}

public class AuditDetailsMessageId : AuditEventDetailsUnion
{
    [JsonPropertyName("message_id")]
    public int MessageId { get; set; } = default!;
}

public class AuditDetailsMessage : AuditEventDetailsUnion
{
    [JsonPropertyName("chat_id")]
    public int ChatId { get; set; } = default!;
    [JsonPropertyName("thread_chat_id")]
    public int? ThreadChatId { get; set; }
    [JsonPropertyName("source")]
    public string Source { get; set; } = default!;
    [JsonPropertyName("message_version_id")]
    public long? MessageVersionId { get; set; }
}

public class AuditDetailsTokenScopes : AuditEventDetailsUnion
{
    [JsonPropertyName("scopes")]
    public List<string> Scopes { get; set; } = default!;
}

public class AuditDetailsKms : AuditEventDetailsUnion
{
    [JsonPropertyName("chat_id")]
    public int ChatId { get; set; } = default!;
    [JsonPropertyName("message_id")]
    public int MessageId { get; set; } = default!;
    [JsonPropertyName("reason")]
    public string Reason { get; set; } = default!;
    [JsonPropertyName("author_id")]
    public int? AuthorId { get; set; }
}

public class AuditDetailsDlp : AuditEventDetailsUnion
{
    [JsonPropertyName("dlp_rule_id")]
    public string DlpRuleId { get; set; } = default!;
    [JsonPropertyName("dlp_rule_name")]
    public string DlpRuleName { get; set; } = default!;
    [JsonPropertyName("message_id")]
    public int MessageId { get; set; } = default!;
    [JsonPropertyName("chat_id")]
    public int ChatId { get; set; } = default!;
    [JsonPropertyName("user_id")]
    public int UserId { get; set; } = default!;
    [JsonPropertyName("action_message")]
    public string? ActionMessage { get; set; }
    [JsonPropertyName("conditions_matched")]
    public bool ConditionsMatched { get; set; } = default!;
}

public class AuditDetailsSearch : AuditEventDetailsUnion
{
    [JsonPropertyName("search_type")]
    public string SearchType { get; set; } = default!;
    [JsonPropertyName("query_present")]
    public bool QueryPresent { get; set; } = default!;
    [JsonPropertyName("cursor_present")]
    public bool CursorPresent { get; set; } = default!;
    [JsonPropertyName("limit")]
    public int? Limit { get; set; }
    [JsonPropertyName("filters")]
    public Dictionary<string, object>? Filters { get; set; }
}

public class AuditDetailsBot : AuditEventDetailsUnion
{
    [JsonPropertyName("bot_id")]
    public int BotId { get; set; } = default!;
    [JsonPropertyName("actor_id")]
    public int? ActorId { get; set; }
    [JsonPropertyName("webhook_id")]
    public int? WebhookId { get; set; }
    [JsonPropertyName("application_id")]
    public int? ApplicationId { get; set; }
    [JsonPropertyName("access_token_id")]
    public int? AccessTokenId { get; set; }
    [JsonPropertyName("access_token_preview")]
    public string? AccessTokenPreview { get; set; }
    [JsonPropertyName("scopes")]
    public AuditDetailsBotScopesValue? Scopes { get; set; }
    [JsonPropertyName("name")]
    public AuditDetailsTokenNameChange? Name { get; set; }
}

public class AuditDetailsBotScopes : AuditEventDetailsUnion
{
    [JsonPropertyName("bot_id")]
    public int BotId { get; set; } = default!;
    [JsonPropertyName("actor_id")]
    public int? ActorId { get; set; }
    [JsonPropertyName("added_scopes")]
    public List<string> AddedScopes { get; set; } = default!;
    [JsonPropertyName("removed_scopes")]
    public List<string> RemovedScopes { get; set; } = default!;
    [JsonPropertyName("bot_name")]
    public string? BotName { get; set; }
    [JsonPropertyName("webhook_id")]
    public int WebhookId { get; set; } = default!;
    [JsonPropertyName("previous_scopes")]
    public List<string> PreviousScopes { get; set; } = default!;
    [JsonPropertyName("new_scopes")]
    public List<string> NewScopes { get; set; } = default!;
}

public class AuditDetailsBotWebhookSettings : AuditEventDetailsUnion
{
    [JsonPropertyName("bot_id")]
    public int BotId { get; set; } = default!;
    [JsonPropertyName("actor_id")]
    public int? ActorId { get; set; }
    [JsonPropertyName("changes")]
    public Dictionary<string, object> Changes { get; set; } = default!;
    [JsonPropertyName("bot_name")]
    public string? BotName { get; set; }
    [JsonPropertyName("webhook_id")]
    public int? WebhookId { get; set; }
    [JsonPropertyName("access_token_id")]
    public int? AccessTokenId { get; set; }
    [JsonPropertyName("access_token_preview")]
    public string? AccessTokenPreview { get; set; }
    [JsonPropertyName("application_id")]
    public int? ApplicationId { get; set; }
}

public class AuditDetailsBotOAuthClient : AuditEventDetailsUnion
{
    [JsonPropertyName("bot_id")]
    public int BotId { get; set; } = default!;
    [JsonPropertyName("actor_id")]
    public int? ActorId { get; set; }
    [JsonPropertyName("client_id")]
    public string ClientId { get; set; } = default!;
    [JsonPropertyName("changes")]
    public Dictionary<string, object>? Changes { get; set; }
    [JsonPropertyName("application_id")]
    public int? ApplicationId { get; set; }
    [JsonPropertyName("application_name")]
    public string? ApplicationName { get; set; }
    [JsonPropertyName("bot_name")]
    public string? BotName { get; set; }
    [JsonPropertyName("webhook_id")]
    public int? WebhookId { get; set; }
    [JsonPropertyName("scopes")]
    public List<string>? Scopes { get; set; }
    [JsonPropertyName("access_token_id")]
    public int? AccessTokenId { get; set; }
    [JsonPropertyName("access_token_preview")]
    public string? AccessTokenPreview { get; set; }
}

public class AuditDetailsOAuthAuthorizationGranted : AuditEventDetailsUnion
{
    [JsonPropertyName("client_id")]
    public string? ClientId { get; set; }
    [JsonPropertyName("scopes")]
    public List<string> Scopes { get; set; } = default!;
    [JsonPropertyName("application_id")]
    public int ApplicationId { get; set; } = default!;
    [JsonPropertyName("application_name")]
    public string? ApplicationName { get; set; }
    [JsonPropertyName("bot_id")]
    public int? BotId { get; set; }
    [JsonPropertyName("bot_name")]
    public string? BotName { get; set; }
    [JsonPropertyName("authorization_grant_id")]
    public int AuthorizationGrantId { get; set; } = default!;
}

public class AuditDetailsOAuthAuthorizationRevoked : AuditEventDetailsUnion
{
    [JsonPropertyName("client_id")]
    public string ClientId { get; set; } = default!;
    [JsonPropertyName("revoked_tokens_count")]
    public int RevokedTokensCount { get; set; } = default!;
    [JsonPropertyName("user_id")]
    public int? UserId { get; set; }
    [JsonPropertyName("application_id")]
    public int ApplicationId { get; set; } = default!;
    [JsonPropertyName("application_name")]
    public string? ApplicationName { get; set; }
    [JsonPropertyName("bot_id")]
    public int? BotId { get; set; }
    [JsonPropertyName("bot_name")]
    public string? BotName { get; set; }
}

public class AuditDetailsDeviceAuthorizationApproved : AuditEventDetailsUnion
{
    [JsonPropertyName("client_id")]
    public string ClientId { get; set; } = default!;
    [JsonPropertyName("scopes")]
    public List<string> Scopes { get; set; } = default!;
    [JsonPropertyName("device_name")]
    public string? DeviceName { get; set; }
    [JsonPropertyName("application_id")]
    public int? ApplicationId { get; set; }
    [JsonPropertyName("application_name")]
    public string? ApplicationName { get; set; }
    [JsonPropertyName("device_grant_id")]
    public int DeviceGrantId { get; set; } = default!;
    [JsonPropertyName("token_kind")]
    public string? TokenKind { get; set; }
}

public class AuditDetailsDeviceAuthorizationDenied : AuditEventDetailsUnion
{
    [JsonPropertyName("client_id")]
    public string ClientId { get; set; } = default!;
    [JsonPropertyName("scopes")]
    public List<string> Scopes { get; set; } = default!;
    [JsonPropertyName("device_name")]
    public string? DeviceName { get; set; }
    [JsonPropertyName("application_id")]
    public int? ApplicationId { get; set; }
    [JsonPropertyName("device_grant_id")]
    public int DeviceGrantId { get; set; } = default!;
    [JsonPropertyName("token_kind")]
    public string? TokenKind { get; set; }
}

public class AuditDetailsVideoCallStarted : AuditEventDetailsUnion
{
    [JsonPropertyName("chat_id")]
    public int ChatId { get; set; } = default!;
    [JsonPropertyName("started_message_id")]
    public int? StartedMessageId { get; set; }
}

public class AuditDetailsVideoCallFinished : AuditEventDetailsUnion
{
    [JsonPropertyName("chat_id")]
    public int ChatId { get; set; } = default!;
    [JsonPropertyName("started_message_id")]
    public int? StartedMessageId { get; set; }
    [JsonPropertyName("duration")]
    public int? Duration { get; set; }
    [JsonPropertyName("max_members_count")]
    public int MaxMembersCount { get; set; } = default!;
}

public class AuditDetailsVideoCallRecording : AuditEventDetailsUnion
{
    [JsonPropertyName("chat_id")]
    public int ChatId { get; set; } = default!;
    [JsonPropertyName("started_message_id")]
    public int? StartedMessageId { get; set; }
    [JsonPropertyName("recording_id")]
    public int RecordingId { get; set; } = default!;
    [JsonPropertyName("file_id")]
    public int FileId { get; set; } = default!;
    [JsonPropertyName("duration")]
    public int Duration { get; set; } = default!;
    [JsonPropertyName("size")]
    public long Size { get; set; } = default!;
}

public class AuditDetailsBotOAuthClientSecretRotated : AuditEventDetailsUnion
{
    [JsonPropertyName("bot_id")]
    public int BotId { get; set; } = default!;
    [JsonPropertyName("actor_id")]
    public int? ActorId { get; set; }
    [JsonPropertyName("client_id")]
    public string ClientId { get; set; } = default!;
    [JsonPropertyName("application_id")]
    public int? ApplicationId { get; set; }
    [JsonPropertyName("application_name")]
    public string? ApplicationName { get; set; }
    [JsonPropertyName("bot_name")]
    public string? BotName { get; set; }
    [JsonPropertyName("webhook_id")]
    public int? WebhookId { get; set; }
    [JsonPropertyName("scopes")]
    public List<string>? Scopes { get; set; }
    [JsonPropertyName("access_token_id")]
    public int? AccessTokenId { get; set; }
    [JsonPropertyName("access_token_preview")]
    public string? AccessTokenPreview { get; set; }
}

public class AuditDetailsBotOAuthClientDisabled : AuditEventDetailsUnion
{
    [JsonPropertyName("bot_id")]
    public int BotId { get; set; } = default!;
    [JsonPropertyName("actor_id")]
    public int? ActorId { get; set; }
    [JsonPropertyName("client_id")]
    public string ClientId { get; set; } = default!;
    [JsonPropertyName("deleted_access_tokens_count")]
    public int DeletedAccessTokensCount { get; set; } = default!;
    [JsonPropertyName("deleted_access_grants_count")]
    public int DeletedAccessGrantsCount { get; set; } = default!;
    [JsonPropertyName("application_id")]
    public int? ApplicationId { get; set; }
    [JsonPropertyName("application_name")]
    public string? ApplicationName { get; set; }
    [JsonPropertyName("bot_name")]
    public string? BotName { get; set; }
    [JsonPropertyName("webhook_id")]
    public int? WebhookId { get; set; }
    [JsonPropertyName("scopes")]
    public List<string>? Scopes { get; set; }
    [JsonPropertyName("access_token_id")]
    public int? AccessTokenId { get; set; }
    [JsonPropertyName("access_token_preview")]
    public string? AccessTokenPreview { get; set; }
}

public class AuditDetailsToken : AuditEventDetailsUnion
{
    [JsonPropertyName("token_kind")]
    public string TokenKind { get; set; } = default!;
    [JsonPropertyName("token_name")]
    public string? TokenName { get; set; }
    [JsonPropertyName("resource_owner_id")]
    public int ResourceOwnerId { get; set; } = default!;
    [JsonPropertyName("scopes")]
    public List<string> Scopes { get; set; } = default!;
    [JsonPropertyName("access_token_id")]
    public int AccessTokenId { get; set; } = default!;
    [JsonPropertyName("access_token_preview")]
    public string? AccessTokenPreview { get; set; }
    [JsonPropertyName("application_id")]
    public int? ApplicationId { get; set; }
    [JsonPropertyName("application_name")]
    public string? ApplicationName { get; set; }
    [JsonPropertyName("client_id")]
    public string? ClientId { get; set; }
    [JsonPropertyName("bot_id")]
    public int? BotId { get; set; }
    [JsonPropertyName("bot_name")]
    public string? BotName { get; set; }
    [JsonPropertyName("device_name")]
    public string? DeviceName { get; set; }
    [JsonPropertyName("actor_id")]
    public int? ActorId { get; set; }
    [JsonPropertyName("webhook_id")]
    public int? WebhookId { get; set; }
    [JsonPropertyName("user_id")]
    public int? UserId { get; set; }
    [JsonPropertyName("source")]
    public string? Source { get; set; }
    [JsonPropertyName("reason")]
    public string? Reason { get; set; }
    [JsonPropertyName("automatic")]
    public bool? Automatic { get; set; }
}

public class AuditDetailsBotTokenUpdated : AuditEventDetailsUnion
{
    [JsonPropertyName("token_kind")]
    public string TokenKind { get; set; } = default!;
    [JsonPropertyName("token_name")]
    public string? TokenName { get; set; }
    [JsonPropertyName("resource_owner_id")]
    public int ResourceOwnerId { get; set; } = default!;
    [JsonPropertyName("current_scopes")]
    public List<string> CurrentScopes { get; set; } = default!;
    [JsonPropertyName("bot_id")]
    public int? BotId { get; set; }
    [JsonPropertyName("actor_id")]
    public int? ActorId { get; set; }
    [JsonPropertyName("access_token_id")]
    public int AccessTokenId { get; set; } = default!;
    [JsonPropertyName("access_token_preview")]
    public string? AccessTokenPreview { get; set; }
    [JsonPropertyName("application_id")]
    public int? ApplicationId { get; set; }
    [JsonPropertyName("application_name")]
    public string? ApplicationName { get; set; }
    [JsonPropertyName("client_id")]
    public string? ClientId { get; set; }
    [JsonPropertyName("bot_name")]
    public string? BotName { get; set; }
    [JsonPropertyName("webhook_id")]
    public int WebhookId { get; set; } = default!;
    [JsonPropertyName("name")]
    public AuditDetailsTokenNameChange? Name { get; set; }
    [JsonPropertyName("scopes")]
    public AuditDetailsTokenScopesChange? Scopes { get; set; }
}

public class AuditDetailsUserLoginQr : AuditEventDetailsUnion
{
    [JsonPropertyName("method")]
    public string Method { get; set; } = default!;
    [JsonPropertyName("login_grant_id")]
    public string LoginGrantId { get; set; } = default!;
}

public class AuditDetailsLoginGrantCreated : AuditEventDetailsUnion
{
    [JsonPropertyName("login_grant_id")]
    public string LoginGrantId { get; set; } = default!;
}

public class AuditDetailsLoginGrantApproved : AuditEventDetailsUnion
{
    [JsonPropertyName("login_grant_id")]
    public string LoginGrantId { get; set; } = default!;
    [JsonPropertyName("device")]
    public AuditLoginGrantDevice Device { get; set; } = default!;
}

public class AuditDetailsLoginGrantDenied : AuditEventDetailsUnion
{
    [JsonPropertyName("login_grant_id")]
    public string LoginGrantId { get; set; } = default!;
    [JsonPropertyName("device")]
    public AuditLoginGrantDevice Device { get; set; } = default!;
    [JsonPropertyName("reason")]
    public AuditLoginGrantDenyReason Reason { get; set; } = default!;
}

public class AuditDetailsAppDevices : AuditEventDetailsUnion
{
    [JsonPropertyName("app_id")]
    public string AppId { get; set; } = default!;
    [JsonPropertyName("devices")]
    public List<string>? Devices { get; set; }
    [JsonPropertyName("device")]
    public string? Device { get; set; }
}

public class AuditDetailsAppCall : AuditEventDetailsUnion
{
    [JsonPropertyName("actor_id")]
    public string ActorId { get; set; } = default!;
    [JsonPropertyName("initiator_id")]
    public string InitiatorId { get; set; } = default!;
    [JsonPropertyName("via")]
    public string Via { get; set; } = default!;
    [JsonPropertyName("function")]
    public string Function { get; set; } = default!;
    [JsonPropertyName("method")]
    public string Method { get; set; } = default!;
    [JsonPropertyName("target")]
    public string Target { get; set; } = default!;
    [JsonPropertyName("allowed")]
    public bool Allowed { get; set; } = default!;
    [JsonPropertyName("outcome")]
    public AuditAppCallOutcome? Outcome { get; set; }
    [JsonPropertyName("error_code")]
    public string? ErrorCode { get; set; }
}

[JsonPolymorphic(TypeDiscriminatorPropertyName = "type")]
[JsonDerivedType(typeof(ViewBlockHeader), "header")]
[JsonDerivedType(typeof(ViewBlockPlainText), "plain_text")]
[JsonDerivedType(typeof(ViewBlockMarkdown), "markdown")]
[JsonDerivedType(typeof(ViewBlockDivider), "divider")]
[JsonDerivedType(typeof(ViewBlockInput), "input")]
[JsonDerivedType(typeof(ViewBlockSelect), "select")]
[JsonDerivedType(typeof(ViewBlockRadio), "radio")]
[JsonDerivedType(typeof(ViewBlockCheckbox), "checkbox")]
[JsonDerivedType(typeof(ViewBlockDate), "date")]
[JsonDerivedType(typeof(ViewBlockTime), "time")]
[JsonDerivedType(typeof(ViewBlockFileInput), "file_input")]
public abstract class ViewBlockUnion
{
    [JsonPropertyName("type")]
    public abstract string Type { get; }
}

public class ViewBlockHeader : ViewBlockUnion
{
    [JsonPropertyName("type")]
    public override string Type => "header";
    [JsonPropertyName("text")]
    public string Text { get; set; } = default!;
}

public class ViewBlockPlainText : ViewBlockUnion
{
    [JsonPropertyName("type")]
    public override string Type => "plain_text";
    [JsonPropertyName("text")]
    public string Text { get; set; } = default!;
}

public class ViewBlockMarkdown : ViewBlockUnion
{
    [JsonPropertyName("type")]
    public override string Type => "markdown";
    [JsonPropertyName("text")]
    public string Text { get; set; } = default!;
}

public class ViewBlockDivider : ViewBlockUnion
{
    [JsonPropertyName("type")]
    public override string Type => "divider";
}

public class ViewBlockInput : ViewBlockUnion
{
    [JsonPropertyName("type")]
    public override string Type => "input";
    [JsonPropertyName("name")]
    public string Name { get; set; } = default!;
    [JsonPropertyName("label")]
    public string Label { get; set; } = default!;
    [JsonPropertyName("placeholder")]
    public string? Placeholder { get; set; }
    [JsonPropertyName("multiline")]
    public bool? Multiline { get; set; }
    [JsonPropertyName("initial_value")]
    public string? InitialValue { get; set; }
    [JsonPropertyName("min_length")]
    public int? MinLength { get; set; }
    [JsonPropertyName("max_length")]
    public int? MaxLength { get; set; }
    [JsonPropertyName("required")]
    public bool? Required { get; set; }
    [JsonPropertyName("hint")]
    public string? Hint { get; set; }
}

public class ViewBlockSelect : ViewBlockUnion
{
    [JsonPropertyName("type")]
    public override string Type => "select";
    [JsonPropertyName("name")]
    public string Name { get; set; } = default!;
    [JsonPropertyName("label")]
    public string Label { get; set; } = default!;
    [JsonPropertyName("options")]
    public List<ViewBlockSelectOption> Options { get; set; } = default!;
    [JsonPropertyName("required")]
    public bool? Required { get; set; }
    [JsonPropertyName("hint")]
    public string? Hint { get; set; }
}

public class ViewBlockRadio : ViewBlockUnion
{
    [JsonPropertyName("type")]
    public override string Type => "radio";
    [JsonPropertyName("name")]
    public string Name { get; set; } = default!;
    [JsonPropertyName("label")]
    public string Label { get; set; } = default!;
    [JsonPropertyName("options")]
    public List<ViewBlockSelectableOption> Options { get; set; } = default!;
    [JsonPropertyName("required")]
    public bool? Required { get; set; }
    [JsonPropertyName("hint")]
    public string? Hint { get; set; }
}

public class ViewBlockCheckbox : ViewBlockUnion
{
    [JsonPropertyName("type")]
    public override string Type => "checkbox";
    [JsonPropertyName("name")]
    public string Name { get; set; } = default!;
    [JsonPropertyName("label")]
    public string Label { get; set; } = default!;
    [JsonPropertyName("options")]
    public List<ViewBlockCheckboxOption> Options { get; set; } = default!;
    [JsonPropertyName("required")]
    public bool? Required { get; set; }
    [JsonPropertyName("hint")]
    public string? Hint { get; set; }
}

public class ViewBlockDate : ViewBlockUnion
{
    [JsonPropertyName("type")]
    public override string Type => "date";
    [JsonPropertyName("name")]
    public string Name { get; set; } = default!;
    [JsonPropertyName("label")]
    public string Label { get; set; } = default!;
    [JsonPropertyName("initial_date")]
    public string? InitialDate { get; set; }
    [JsonPropertyName("required")]
    public bool? Required { get; set; }
    [JsonPropertyName("hint")]
    public string? Hint { get; set; }
}

public class ViewBlockTime : ViewBlockUnion
{
    [JsonPropertyName("type")]
    public override string Type => "time";
    [JsonPropertyName("name")]
    public string Name { get; set; } = default!;
    [JsonPropertyName("label")]
    public string Label { get; set; } = default!;
    [JsonPropertyName("initial_time")]
    public string? InitialTime { get; set; }
    [JsonPropertyName("required")]
    public bool? Required { get; set; }
    [JsonPropertyName("hint")]
    public string? Hint { get; set; }
}

public class ViewBlockFileInput : ViewBlockUnion
{
    [JsonPropertyName("type")]
    public override string Type => "file_input";
    [JsonPropertyName("name")]
    public string Name { get; set; } = default!;
    [JsonPropertyName("label")]
    public string Label { get; set; } = default!;
    [JsonPropertyName("filetypes")]
    public List<string>? Filetypes { get; set; }
    [JsonPropertyName("max_files")]
    public int? MaxFiles { get; set; }
    [JsonPropertyName("required")]
    public bool? Required { get; set; }
    [JsonPropertyName("hint")]
    public string? Hint { get; set; }
}

[JsonConverter(typeof(WebhookPayloadUnionConverter))]
public abstract class WebhookPayloadUnion
{
    [JsonPropertyName("type")]
    public abstract string Type { get; }
}

internal sealed class WebhookPayloadUnionConverter : JsonConverter<WebhookPayloadUnion>
{
    public override WebhookPayloadUnion Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        using var document = JsonDocument.ParseValue(ref reader);
        var root = document.RootElement;
        var type = root.GetProperty("type").GetString();
        var eventValue = root.TryGetProperty("event", out var eventProperty) ? eventProperty.GetString() : null;
        var raw = root.GetRawText();
        return type switch
        {
            "message" when eventValue == "link_shared" => JsonSerializer.Deserialize<LinkSharedWebhookPayload>(raw, options)!,
            "message" => JsonSerializer.Deserialize<MessageWebhookPayload>(raw, options)!,
            "reaction" => JsonSerializer.Deserialize<ReactionWebhookPayload>(raw, options)!,
            "button" => JsonSerializer.Deserialize<ButtonWebhookPayload>(raw, options)!,
            "view" => JsonSerializer.Deserialize<ViewSubmitWebhookPayload>(raw, options)!,
            "chat_member" => JsonSerializer.Deserialize<ChatMemberWebhookPayload>(raw, options)!,
            "company_member" => JsonSerializer.Deserialize<CompanyMemberWebhookPayload>(raw, options)!,
            "video_call" => JsonSerializer.Deserialize<VideoCallWebhookPayload>(raw, options)!,
            _ => throw new JsonException($"Unknown WebhookPayloadUnion type: {type}")
        };
    }

    public override void Write(Utf8JsonWriter writer, WebhookPayloadUnion value, JsonSerializerOptions options)
    {
        JsonSerializer.Serialize(writer, (object)value, value.GetType(), options);
    }
}

public class MessageWebhookPayload : WebhookPayloadUnion
{
    [JsonPropertyName("type")]
    public override string Type => "message";
    [JsonPropertyName("id")]
    public int Id { get; set; } = default!;
    [JsonPropertyName("event")]
    public WebhookEventType @Event { get; set; } = default!;
    [JsonPropertyName("entity_type")]
    public MessageEntityType EntityType { get; set; } = default!;
    [JsonPropertyName("entity_id")]
    public int EntityId { get; set; } = default!;
    [JsonPropertyName("content")]
    public string Content { get; set; } = default!;
    [JsonPropertyName("user_id")]
    public int UserId { get; set; } = default!;
    [JsonPropertyName("created_at")]
    public DateTimeOffset CreatedAt { get; set; } = default!;
    [JsonPropertyName("changed_at")]
    public DateTimeOffset? ChangedAt { get; set; }
    [JsonPropertyName("url")]
    public string Url { get; set; } = default!;
    [JsonPropertyName("chat_id")]
    public int ChatId { get; set; } = default!;
    [JsonPropertyName("parent_message_id")]
    public int? ParentMessageId { get; set; }
    [JsonPropertyName("thread")]
    public WebhookMessageThread? Thread { get; set; }
    [JsonPropertyName("source")]
    public MessageSource? Source { get; set; }
    [JsonPropertyName("application")]
    public MessageApplication? Application { get; set; }
    [JsonPropertyName("webhook_timestamp")]
    public int WebhookTimestamp { get; set; } = default!;
}

public class ReactionWebhookPayload : WebhookPayloadUnion
{
    [JsonPropertyName("type")]
    public override string Type => "reaction";
    [JsonPropertyName("event")]
    public ReactionEventType @Event { get; set; } = default!;
    [JsonPropertyName("chat_id")]
    public int? ChatId { get; set; }
    [JsonPropertyName("message_id")]
    public int MessageId { get; set; } = default!;
    [JsonPropertyName("code")]
    public string Code { get; set; } = default!;
    [JsonPropertyName("name")]
    public string Name { get; set; } = default!;
    [JsonPropertyName("user_id")]
    public int UserId { get; set; } = default!;
    [JsonPropertyName("created_at")]
    public DateTimeOffset CreatedAt { get; set; } = default!;
    [JsonPropertyName("webhook_timestamp")]
    public int WebhookTimestamp { get; set; } = default!;
}

public class ButtonWebhookPayload : WebhookPayloadUnion
{
    [JsonPropertyName("type")]
    public override string Type => "button";
    [JsonPropertyName("event")]
    public string @Event => "click";
    [JsonPropertyName("message_id")]
    public int MessageId { get; set; } = default!;
    [JsonPropertyName("trigger_id")]
    public string TriggerId { get; set; } = default!;
    [JsonPropertyName("data")]
    public string Data { get; set; } = default!;
    [JsonPropertyName("user_id")]
    public int UserId { get; set; } = default!;
    [JsonPropertyName("chat_id")]
    public int ChatId { get; set; } = default!;
    [JsonPropertyName("webhook_timestamp")]
    public int WebhookTimestamp { get; set; } = default!;
}

public class ViewSubmitWebhookPayload : WebhookPayloadUnion
{
    [JsonPropertyName("type")]
    public override string Type => "view";
    [JsonPropertyName("event")]
    public string @Event => "submit";
    [JsonPropertyName("callback_id")]
    public string? CallbackId { get; set; }
    [JsonPropertyName("private_metadata")]
    public string? PrivateMetadata { get; set; }
    [JsonPropertyName("chat_id")]
    public int? ChatId { get; set; }
    [JsonPropertyName("user_id")]
    public int UserId { get; set; } = default!;
    [JsonPropertyName("view_id")]
    public string ViewId { get; set; } = default!;
    [JsonPropertyName("submit_id")]
    public string SubmitId { get; set; } = default!;
    [JsonPropertyName("data")]
    public Dictionary<string, object> Data { get; set; } = default!;
    [JsonPropertyName("webhook_timestamp")]
    public int WebhookTimestamp { get; set; } = default!;
}

public class ChatMemberWebhookPayload : WebhookPayloadUnion
{
    [JsonPropertyName("type")]
    public override string Type => "chat_member";
    [JsonPropertyName("event")]
    public MemberEventType @Event { get; set; } = default!;
    [JsonPropertyName("chat_id")]
    public int ChatId { get; set; } = default!;
    [JsonPropertyName("thread_id")]
    public int? ThreadId { get; set; }
    [JsonPropertyName("user_ids")]
    public List<int> UserIds { get; set; } = default!;
    [JsonPropertyName("created_at")]
    public DateTimeOffset CreatedAt { get; set; } = default!;
    [JsonPropertyName("webhook_timestamp")]
    public int WebhookTimestamp { get; set; } = default!;
}

public class CompanyMemberWebhookPayload : WebhookPayloadUnion
{
    [JsonPropertyName("type")]
    public override string Type => "company_member";
    [JsonPropertyName("event")]
    public UserEventType @Event { get; set; } = default!;
    [JsonPropertyName("user_ids")]
    public List<int> UserIds { get; set; } = default!;
    [JsonPropertyName("created_at")]
    public DateTimeOffset CreatedAt { get; set; } = default!;
    [JsonPropertyName("webhook_timestamp")]
    public int WebhookTimestamp { get; set; } = default!;
}

public class LinkSharedWebhookPayload : WebhookPayloadUnion
{
    [JsonPropertyName("type")]
    public override string Type => "message";
    [JsonPropertyName("event")]
    public string @Event => "link_shared";
    [JsonPropertyName("chat_id")]
    public int ChatId { get; set; } = default!;
    [JsonPropertyName("message_id")]
    public int MessageId { get; set; } = default!;
    [JsonPropertyName("links")]
    public List<WebhookLink> Links { get; set; } = default!;
    [JsonPropertyName("user_id")]
    public int UserId { get; set; } = default!;
    [JsonPropertyName("entity_type")]
    public MessageEntityType EntityType { get; set; } = default!;
    [JsonPropertyName("entity_id")]
    public int? EntityId { get; set; }
    [JsonPropertyName("thread")]
    public WebhookMessageThread? Thread { get; set; }
    [JsonPropertyName("source")]
    public MessageSource? Source { get; set; }
    [JsonPropertyName("application")]
    public MessageApplication? Application { get; set; }
    [JsonPropertyName("created_at")]
    public DateTimeOffset CreatedAt { get; set; } = default!;
    [JsonPropertyName("webhook_timestamp")]
    public int WebhookTimestamp { get; set; } = default!;
}

public class VideoCallWebhookPayload : WebhookPayloadUnion
{
    [JsonPropertyName("type")]
    public override string Type => "video_call";
    [JsonPropertyName("event")]
    public VideoCallEventType @Event { get; set; } = default!;
    [JsonPropertyName("video_room_id")]
    public int VideoRoomId { get; set; } = default!;
    [JsonPropertyName("chat_id")]
    public int ChatId { get; set; } = default!;
    [JsonPropertyName("owner_id")]
    public int OwnerId { get; set; } = default!;
    [JsonPropertyName("thread")]
    public WebhookVideoCallThread? Thread { get; set; }
    [JsonPropertyName("started_at")]
    public DateTimeOffset? StartedAt { get; set; }
    [JsonPropertyName("finished_at")]
    public DateTimeOffset? FinishedAt { get; set; }
    [JsonPropertyName("duration")]
    public int? Duration { get; set; }
    [JsonPropertyName("members")]
    public List<WebhookVideoCallMember>? Members { get; set; }
    [JsonPropertyName("recording_id")]
    public int? RecordingId { get; set; }
    [JsonPropertyName("file_id")]
    public int? FileId { get; set; }
    [JsonPropertyName("url")]
    public string? Url { get; set; }
    [JsonPropertyName("size")]
    public long? Size { get; set; }
    [JsonPropertyName("webhook_timestamp")]
    public int WebhookTimestamp { get; set; } = default!;
}

// UnionRequiredKeys lists, for a model a union without a discriminator may hold
// or nest, the keys it cannot do without and the fields that hold a model (or a
// list of them) with required keys of its own. A required field that may hold
// null is not listed: its key may be missing. System.Text.Json fills a missing
// field with its default, so a union checks the keys before it takes a member;
// decoding a model on its own stays as lenient as System.Text.Json.
internal static class UnionRequiredKeys
{
    private static readonly Dictionary<string, (string[] Keys, (string Key, string Model)[] Nested)> Shapes = new()
    {
        ["AppAudienceUsersRule"] = (new[] { "users" }, Array.Empty<(string, string)>()),
        ["AppAudienceTagsRule"] = (new[] { "tags" }, Array.Empty<(string, string)>()),
        ["AppAudienceChatsRule"] = (new[] { "chats" }, Array.Empty<(string, string)>()),
        ["AppAudienceRolesRule"] = (new[] { "roles" }, Array.Empty<(string, string)>()),
        ["AuditDetailsUserUpdated"] = (new[] { "changed_attrs" }, Array.Empty<(string, string)>()),
        ["AuditDetailsRoleChanged"] = (new[] { "new_company_role", "previous_company_role", "initiator_id" }, Array.Empty<(string, string)>()),
        ["AuditDetailsTagName"] = (new[] { "name" }, Array.Empty<(string, string)>()),
        ["AuditDetailsInitiator"] = (new[] { "initiator_id" }, Array.Empty<(string, string)>()),
        ["AuditDetailsInviter"] = (new[] { "inviter_id" }, Array.Empty<(string, string)>()),
        ["AuditDetailsChatRenamed"] = (new[] { "old_name", "new_name" }, Array.Empty<(string, string)>()),
        ["AuditDetailsChatPermission"] = (new[] { "public_access" }, Array.Empty<(string, string)>()),
        ["AuditDetailsTagChat"] = (new[] { "chat_id", "tag_name" }, Array.Empty<(string, string)>()),
        ["AuditDetailsChatId"] = (new[] { "chat_id" }, Array.Empty<(string, string)>()),
        ["AuditDetailsMessageId"] = (new[] { "message_id" }, Array.Empty<(string, string)>()),
        ["AuditDetailsMessage"] = (new[] { "chat_id", "source" }, Array.Empty<(string, string)>()),
        ["AuditDetailsTokenScopes"] = (new[] { "scopes" }, Array.Empty<(string, string)>()),
        ["AuditDetailsKms"] = (new[] { "chat_id", "message_id", "reason" }, Array.Empty<(string, string)>()),
        ["AuditDetailsDlp"] = (new[] { "dlp_rule_id", "dlp_rule_name", "message_id", "chat_id", "user_id", "conditions_matched" }, Array.Empty<(string, string)>()),
        ["AuditDetailsSearch"] = (new[] { "search_type", "query_present", "cursor_present" }, Array.Empty<(string, string)>()),
        ["AuditDetailsBot"] = (new[] { "bot_id" }, new[] { ("scopes", "AuditDetailsTokenScopesChange") }),
        ["AuditDetailsBotScopes"] = (new[] { "bot_id", "added_scopes", "removed_scopes", "webhook_id", "previous_scopes", "new_scopes" }, Array.Empty<(string, string)>()),
        ["AuditDetailsBotWebhookSettings"] = (new[] { "bot_id", "changes" }, Array.Empty<(string, string)>()),
        ["AuditDetailsBotOAuthClient"] = (new[] { "bot_id", "client_id" }, Array.Empty<(string, string)>()),
        ["AuditDetailsOAuthAuthorizationGranted"] = (new[] { "scopes", "application_id", "authorization_grant_id" }, Array.Empty<(string, string)>()),
        ["AuditDetailsOAuthAuthorizationRevoked"] = (new[] { "client_id", "revoked_tokens_count", "application_id" }, Array.Empty<(string, string)>()),
        ["AuditDetailsDeviceAuthorizationApproved"] = (new[] { "client_id", "scopes", "device_grant_id" }, Array.Empty<(string, string)>()),
        ["AuditDetailsDeviceAuthorizationDenied"] = (new[] { "client_id", "scopes", "device_grant_id" }, Array.Empty<(string, string)>()),
        ["AuditDetailsVideoCallStarted"] = (new[] { "chat_id" }, Array.Empty<(string, string)>()),
        ["AuditDetailsVideoCallFinished"] = (new[] { "chat_id", "max_members_count" }, Array.Empty<(string, string)>()),
        ["AuditDetailsVideoCallRecording"] = (new[] { "chat_id", "recording_id", "file_id", "duration", "size" }, Array.Empty<(string, string)>()),
        ["AuditDetailsBotOAuthClientSecretRotated"] = (new[] { "bot_id", "client_id" }, Array.Empty<(string, string)>()),
        ["AuditDetailsBotOAuthClientDisabled"] = (new[] { "bot_id", "client_id", "deleted_access_tokens_count", "deleted_access_grants_count" }, Array.Empty<(string, string)>()),
        ["AuditDetailsToken"] = (new[] { "token_kind", "resource_owner_id", "scopes", "access_token_id" }, Array.Empty<(string, string)>()),
        ["AuditDetailsBotTokenUpdated"] = (new[] { "token_kind", "resource_owner_id", "current_scopes", "access_token_id", "webhook_id" }, new[] { ("scopes", "AuditDetailsTokenScopesChange") }),
        ["AuditDetailsUserLoginQr"] = (new[] { "method", "login_grant_id" }, Array.Empty<(string, string)>()),
        ["AuditDetailsLoginGrantCreated"] = (new[] { "login_grant_id" }, Array.Empty<(string, string)>()),
        ["AuditDetailsLoginGrantApproved"] = (new[] { "login_grant_id", "device" }, new[] { ("device", "AuditLoginGrantDevice") }),
        ["AuditDetailsLoginGrantDenied"] = (new[] { "login_grant_id", "device", "reason" }, new[] { ("device", "AuditLoginGrantDevice") }),
        ["AuditDetailsAppDevices"] = (new[] { "app_id" }, Array.Empty<(string, string)>()),
        ["AuditDetailsAppCall"] = (new[] { "actor_id", "initiator_id", "via", "function", "method", "target", "allowed" }, Array.Empty<(string, string)>()),
        ["AuditDetailsTokenScopesChange"] = (new[] { "previous", "new" }, Array.Empty<(string, string)>()),
        ["AuditLoginGrantDevice"] = (new[] { "name", "platform" }, Array.Empty<(string, string)>()),
    };

    // Missing names the first required key the payload of a model lacks, in the
    // model or in a model nested in it, or returns null when nothing is missing.
    public static string? Missing(string model, JsonElement value)
    {
        if (!Shapes.TryGetValue(model, out var shape)) return null;
        var isObject = value.ValueKind == JsonValueKind.Object;
        foreach (var key in shape.Keys)
        {
            if (!isObject || !value.TryGetProperty(key, out _)) return $"{model} requires \"{key}\"";
        }
        if (!isObject) return null;
        foreach (var (key, nested) in shape.Nested)
        {
            if (value.TryGetProperty(key, out var inner) && MissingIn(nested, inner) is { } missing) return missing;
        }
        return null;
    }

    // A field value: an object of the model, a list of them, or a value of another
    // kind, which the converter itself takes or refuses.
    private static string? MissingIn(string model, JsonElement value)
    {
        switch (value.ValueKind)
        {
            case JsonValueKind.Object:
                return Missing(model, value);
            case JsonValueKind.Array:
                foreach (var item in value.EnumerateArray())
                {
                    if (MissingIn(model, item) is { } missing) return missing;
                }
                return null;
            default:
                return null;
        }
    }
}

/// <summary>
/// Скоупы токена в записях до 7 октября 2026 года: массив у bot_token_created, объект с полями `previous` и `new` у bot_token_updated, если скоупы передали в запросе.
/// </summary>
[JsonConverter(typeof(AuditDetailsBotScopesValueConverter))]
public sealed class AuditDetailsBotScopesValue
{
    public List<string>? StringList { get; }
    public AuditDetailsTokenScopesChange? AuditDetailsTokenScopesChange { get; }

    public AuditDetailsBotScopesValue(List<string> value) { StringList = value; }
    public AuditDetailsBotScopesValue(AuditDetailsTokenScopesChange value) { AuditDetailsTokenScopesChange = value; }

    public static implicit operator AuditDetailsBotScopesValue(List<string> value) => new(value);
    public static implicit operator AuditDetailsBotScopesValue(AuditDetailsTokenScopesChange value) => new(value);
}

internal sealed class AuditDetailsBotScopesValueConverter : JsonConverter<AuditDetailsBotScopesValue>
{
    public override AuditDetailsBotScopesValue Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        switch (reader.TokenType)
        {
            case JsonTokenType.StartArray:
                return new AuditDetailsBotScopesValue(JsonSerializer.Deserialize<List<string>>(ref reader, options)!);
            case JsonTokenType.StartObject:
                return new AuditDetailsBotScopesValue(JsonSerializer.Deserialize<AuditDetailsTokenScopesChange>(ref reader, options)!);
            default:
                throw new JsonException($"AuditDetailsBotScopesValue takes StringList or AuditDetailsTokenScopesChange, got {reader.TokenType}");
        }
    }

    public override void Write(Utf8JsonWriter writer, AuditDetailsBotScopesValue value, JsonSerializerOptions options)
    {
        if (value.StringList != null)
        {
            JsonSerializer.Serialize(writer, value.StringList, options);
            return;
        }
        if (value.AuditDetailsTokenScopesChange != null)
        {
            JsonSerializer.Serialize(writer, value.AuditDetailsTokenScopesChange, options);
            return;
        }
        writer.WriteNullValue();
    }
}

public class AccessTokenInfo
{
    [JsonPropertyName("id")]
    public long Id { get; set; } = default!;
    [JsonPropertyName("token")]
    public string Token { get; set; } = default!;
    [JsonPropertyName("name")]
    public string? Name { get; set; }
    [JsonPropertyName("user_id")]
    public long UserId { get; set; } = default!;
    [JsonPropertyName("scopes")]
    public List<OAuthScope> Scopes { get; set; } = default!;
    [JsonPropertyName("created_at")]
    public DateTimeOffset CreatedAt { get; set; } = default!;
    [JsonPropertyName("revoked_at")]
    public DateTimeOffset? RevokedAt { get; set; }
    [JsonPropertyName("expires_in")]
    public int? ExpiresIn { get; set; }
    [JsonPropertyName("last_used_at")]
    public DateTimeOffset? LastUsedAt { get; set; }
    [JsonPropertyName("authorized_at")]
    public DateTimeOffset? AuthorizedAt { get; set; }
}

public class AddMembersRequest
{
    [JsonPropertyName("member_ids")]
    public List<int> MemberIds { get; set; } = default!;
    [JsonPropertyName("silent")]
    public bool? Silent { get; set; }
}

public class AddTagsRequest
{
    [JsonPropertyName("group_tag_ids")]
    public List<int> GroupTagIds { get; set; } = default!;
}

public class ApiError : Exception
{
    [JsonPropertyName("errors")]
    public List<ApiErrorItem> Errors { get; set; } = default!;

    /// <summary>HTTP status code of the answer, set by the client. An empty body or one that is not JSON leaves Errors empty.</summary>
    [JsonIgnore]
    public int? StatusCode { get; set; }

    public override string Message => Errors is not { Count: > 0 }
        ? StatusCode is { } status ? $"HTTP {status}" : "api error"
        : Errors.Count == 1 ? Errors[0].Message
        : $"Errors: {string.Join("; ", Errors.Select(t => t.Message))}";
}

public class ApiErrorItem
{
    [JsonPropertyName("key")]
    public string Key { get; set; } = default!;
    [JsonPropertyName("value")]
    public object? Value { get; set; }
    [JsonPropertyName("message")]
    public string Message { get; set; } = default!;
    [JsonPropertyName("code")]
    public ValidationErrorCode Code { get; set; } = default!;
    [JsonPropertyName("payload")]
    public Dictionary<string, object>? Payload { get; set; }
}

public class AppAccess
{
    [JsonPropertyName("rules")]
    public List<AppAudienceRule>? Rules { get; set; }
}

public class AppAccessRequest
{
    [JsonPropertyName("rules")]
    public List<AppAudienceRule>? Rules { get; set; }
}

public class AppAudience
{
    [JsonPropertyName("key")]
    public string Key { get; set; } = default!;
    [JsonPropertyName("name")]
    public string Name { get; set; } = default!;
    [JsonPropertyName("docs")]
    public string Docs { get; set; } = default!;
    [JsonPropertyName("rules")]
    public List<AppAudienceRule> Rules { get; set; } = default!;
}

public class AppAudienceRequest
{
    [JsonPropertyName("rules")]
    public List<AppAudienceRule> Rules { get; set; } = default!;
}

public class AppBotConnection
{
    [JsonPropertyName("name")]
    public string Name { get; set; } = default!;
    [JsonPropertyName("app_id")]
    public string AppId { get; set; } = default!;
    [JsonPropertyName("app_name")]
    public string AppName { get; set; } = default!;
    [JsonPropertyName("bot_id")]
    public long? BotId { get; set; }
    [JsonPropertyName("bot_name")]
    public string? BotName { get; set; }
    [JsonPropertyName("scopes")]
    public List<string> Scopes { get; set; } = default!;
    [JsonPropertyName("declared_scopes")]
    public List<string> DeclaredScopes { get; set; } = default!;
    [JsonPropertyName("active")]
    public bool Active { get; set; } = default!;
    [JsonPropertyName("created_at")]
    public DateTimeOffset? CreatedAt { get; set; }
    [JsonPropertyName("revoked_at")]
    public DateTimeOffset? RevokedAt { get; set; }
    [JsonPropertyName("last_used_at")]
    public DateTimeOffset? LastUsedAt { get; set; }
    [JsonPropertyName("functions")]
    public List<string> Functions { get; set; } = default!;
    [JsonPropertyName("affected")]
    public List<AppFunctionRef> Affected { get; set; } = default!;
    [JsonPropertyName("history")]
    public List<AppBotEvent> History { get; set; } = default!;
}

public class AppBotEvent
{
    [JsonPropertyName("action")]
    public AppBotAction Action { get; set; } = default!;
    [JsonPropertyName("at")]
    public long At { get; set; } = default!;
    [JsonPropertyName("scopes")]
    public List<string>? Scopes { get; set; }
    [JsonPropertyName("actor_id")]
    public long? ActorId { get; set; }
    [JsonPropertyName("actor_name")]
    public string? ActorName { get; set; }
}

public class AppBotRequest
{
    [JsonPropertyName("bot_id")]
    public long BotId { get; set; } = default!;
    [JsonPropertyName("scopes")]
    public List<string> Scopes { get; set; } = default!;
}

public class AppConnector
{
    [JsonPropertyName("name")]
    public string Name { get; set; } = default!;
    [JsonPropertyName("hosts")]
    public List<string> Hosts { get; set; } = default!;
    [JsonPropertyName("scopes")]
    public List<string> Scopes { get; set; } = default!;
    [JsonPropertyName("configured")]
    public bool Configured { get; set; } = default!;
    [JsonPropertyName("enabled")]
    public bool Enabled { get; set; } = default!;
    [JsonPropertyName("redirect_uri")]
    public string RedirectUri { get; set; } = default!;
}

public class AppConnectorRequest
{
    [JsonPropertyName("authorize_url")]
    public string AuthorizeUrl { get; set; } = default!;
    [JsonPropertyName("token_url")]
    public string TokenUrl { get; set; } = default!;
    [JsonPropertyName("client_id")]
    public string ClientId { get; set; } = default!;
    [JsonPropertyName("client_secret")]
    public string ClientSecret { get; set; } = default!;
}

public class AppConsentRequired
{
    [JsonPropertyName("hash")]
    public string Hash { get; set; } = default!;
    [JsonPropertyName("items")]
    public List<AppPermissionItem> Items { get; set; } = default!;
    [JsonPropertyName("entries")]
    public List<AppEntry> Entries { get; set; } = default!;
    [JsonPropertyName("diff")]
    public List<AppEntryDiff> Diff { get; set; } = default!;
    [JsonPropertyName("migrations")]
    public List<string> Migrations { get; set; } = default!;
    [JsonPropertyName("queue")]
    public List<AppQueueImpact> Queue { get; set; } = default!;
    [JsonPropertyName("affected")]
    public List<AppConsumerImpact> Affected { get; set; } = default!;
    [JsonPropertyName("warnings")]
    public List<string> Warnings { get; set; } = default!;
}

public class AppConsumerImpact
{
    [JsonPropertyName("app_id")]
    public string AppId { get; set; } = default!;
    [JsonPropertyName("app_name")]
    public string AppName { get; set; } = default!;
    [JsonPropertyName("fn")]
    public string Fn { get; set; } = default!;
    [JsonPropertyName("target_fn")]
    public string TargetFn { get; set; } = default!;
    [JsonPropertyName("as")]
    public AppCallSide @As { get; set; } = default!;
    [JsonPropertyName("reason")]
    public string Reason { get; set; } = default!;
    [JsonPropertyName("new_scopes")]
    public List<string> NewScopes { get; set; } = default!;
    [JsonPropertyName("new_connectors")]
    public List<string> NewConnectors { get; set; } = default!;
}

public class AppContractConnector
{
    [JsonPropertyName("app_id")]
    public string AppId { get; set; } = default!;
    [JsonPropertyName("name")]
    public string Name { get; set; } = default!;
    [JsonPropertyName("scopes")]
    public List<string> Scopes { get; set; } = default!;
}

public class AppCreateRequest
{
    [JsonPropertyName("name")]
    public string Name { get; set; } = default!;
    [JsonPropertyName("id")]
    public string? Id { get; set; }
}

public class AppDependencies
{
    [JsonPropertyName("data")]
    public List<AppDependency> Data { get; set; } = default!;
    [JsonPropertyName("versions")]
    public List<AppVersionActivity> Versions { get; set; } = default!;
}

public class AppDependency
{
    [JsonPropertyName("app_id")]
    public string AppId { get; set; } = default!;
    [JsonPropertyName("app_name")]
    public string AppName { get; set; } = default!;
    [JsonPropertyName("direction")]
    public AppDependencyDirection Direction { get; set; } = default!;
    [JsonPropertyName("fn")]
    public string Fn { get; set; } = default!;
    [JsonPropertyName("step")]
    public string? Step { get; set; }
    [JsonPropertyName("target_fn")]
    public string TargetFn { get; set; } = default!;
    [JsonPropertyName("via")]
    public AppCallSide Via { get; set; } = default!;
    [JsonPropertyName("compatible")]
    public bool Compatible { get; set; } = default!;
}

public class AppEntry
{
    [JsonPropertyName("fn")]
    public string Fn { get; set; } = default!;
    [JsonPropertyName("kind")]
    public AppEntryKind Kind { get; set; } = default!;
    [JsonPropertyName("match")]
    public AppEntryMatch? Match { get; set; }
    [JsonPropertyName("rights")]
    public AppEntryRights Rights { get; set; } = default!;
}

public class AppEntryDiff
{
    [JsonPropertyName("fn")]
    public string Fn { get; set; } = default!;
    [JsonPropertyName("status")]
    public AppEntryChange Status { get; set; } = default!;
    [JsonPropertyName("match")]
    public AppEntryMatch? Match { get; set; }
    [JsonPropertyName("added")]
    public AppEntryRights? Added { get; set; }
    [JsonPropertyName("removed")]
    public AppEntryRights? Removed { get; set; }
}

public class AppEntryMatch
{
    [JsonPropertyName("event")]
    public string @Event { get; set; } = default!;
    [JsonPropertyName("data")]
    public string? Data { get; set; }
    [JsonPropertyName("callback_id")]
    public string? CallbackId { get; set; }
    [JsonPropertyName("addressing")]
    public List<string>? Addressing { get; set; }
}

public class AppEntryRights
{
    [JsonPropertyName("callers")]
    public List<string>? Callers { get; set; }
    [JsonPropertyName("audiences")]
    public List<string>? Audiences { get; set; }
    [JsonPropertyName("read")]
    public List<string>? Read { get; set; }
    [JsonPropertyName("write")]
    public List<string>? Write { get; set; }
    [JsonPropertyName("files")]
    public List<string>? Files { get; set; }
    [JsonPropertyName("bot")]
    public List<string>? Bot { get; set; }
    [JsonPropertyName("user")]
    public List<string>? User { get; set; }
    [JsonPropertyName("fetch")]
    public List<string>? Fetch { get; set; }
    [JsonPropertyName("apps")]
    public List<string>? Apps { get; set; }
    [JsonPropertyName("bots")]
    public List<string>? Bots { get; set; }
    [JsonPropertyName("schedules")]
    public List<string>? Schedules { get; set; }
    [JsonPropertyName("reaches")]
    public List<string>? Reaches { get; set; }
}

public class AppFunction
{
    [JsonPropertyName("fn")]
    public string Fn { get; set; } = default!;
    [JsonPropertyName("kind")]
    public AppFunctionKind Kind { get; set; } = default!;
    [JsonPropertyName("docs")]
    public string? Docs { get; set; }
    [JsonPropertyName("args")]
    public Dictionary<string, object>? Args { get; set; }
    [JsonPropertyName("returns")]
    public Dictionary<string, object>? Returns { get; set; }
    [JsonPropertyName("errors")]
    public List<string>? Errors { get; set; }
    [JsonPropertyName("consent_required")]
    public bool? ConsentRequired { get; set; }
}

public class AppFunctionCallRequest
{
    [JsonPropertyName("args")]
    public Dictionary<string, object>? Args { get; set; }
    [JsonPropertyName("idempotency_key")]
    public string? IdempotencyKey { get; set; }
}

public class AppFunctionCallers
{
    [JsonPropertyName("ui")]
    public bool Ui { get; set; } = default!;
    [JsonPropertyName("api")]
    public bool Api { get; set; } = default!;
}

public class AppFunctionContract
{
    [JsonPropertyName("fn")]
    public string Fn { get; set; } = default!;
    [JsonPropertyName("kind")]
    public AppFunctionKind Kind { get; set; } = default!;
    [JsonPropertyName("docs")]
    public string Docs { get; set; } = default!;
    [JsonPropertyName("args")]
    public Dictionary<string, object>? Args { get; set; }
    [JsonPropertyName("returns")]
    public Dictionary<string, object>? Returns { get; set; }
    [JsonPropertyName("errors")]
    public List<string>? Errors { get; set; }
    [JsonPropertyName("callers")]
    public AppFunctionCallers Callers { get; set; } = default!;
    [JsonPropertyName("audiences")]
    public List<string> Audiences { get; set; } = default!;
    [JsonPropertyName("scopes")]
    public List<string>? Scopes { get; set; }
    [JsonPropertyName("connectors")]
    public List<AppContractConnector>? Connectors { get; set; }
    [JsonPropertyName("requires_user")]
    public bool? RequiresUser { get; set; }
    [JsonPropertyName("requires_direct_user")]
    public bool? RequiresDirectUser { get; set; }
}

public class AppFunctionError
{
    [JsonPropertyName("errors")]
    public List<AppFunctionErrorItem> Errors { get; set; } = default!;
}

public class AppFunctionErrorItem
{
    [JsonPropertyName("key")]
    public string Key { get; set; } = default!;
    [JsonPropertyName("value")]
    public object? Value { get; set; }
    [JsonPropertyName("message")]
    public string Message { get; set; } = default!;
    [JsonPropertyName("payload")]
    public Dictionary<string, object>? Payload { get; set; }
    [JsonPropertyName("code")]
    public string Code { get; set; } = default!;
}

public class AppFunctionRef
{
    [JsonPropertyName("app_id")]
    public string AppId { get; set; } = default!;
    [JsonPropertyName("app_name")]
    public string AppName { get; set; } = default!;
    [JsonPropertyName("fn")]
    public string Fn { get; set; } = default!;
}

public class AppLimits
{
    [JsonPropertyName("args_bytes")]
    public long ArgsBytes { get; set; } = default!;
    [JsonPropertyName("result_bytes")]
    public long ResultBytes { get; set; } = default!;
    [JsonPropertyName("fetch_request_bytes")]
    public long FetchRequestBytes { get; set; } = default!;
    [JsonPropertyName("fetch_response_bytes")]
    public long FetchResponseBytes { get; set; } = default!;
    [JsonPropertyName("call_timeout_ms")]
    public long CallTimeoutMs { get; set; } = default!;
    [JsonPropertyName("job_timeout_ms")]
    public long JobTimeoutMs { get; set; } = default!;
    [JsonPropertyName("jobs_per_app")]
    public long JobsPerApp { get; set; } = default!;
    [JsonPropertyName("job_calls")]
    public long JobCalls { get; set; } = default!;
    [JsonPropertyName("job_depth")]
    public long JobDepth { get; set; } = default!;
    [JsonPropertyName("source")]
    public Dictionary<string, AppLimitSource> Source { get; set; } = default!;
}

public class AppLogEntry
{
    [JsonPropertyName("time")]
    public DateTimeOffset Time { get; set; } = default!;
    [JsonPropertyName("kind")]
    public AppLogKind Kind { get; set; } = default!;
    [JsonPropertyName("text")]
    public string Text { get; set; } = default!;
    [JsonPropertyName("allowed")]
    public bool Allowed { get; set; } = default!;
    [JsonPropertyName("reason")]
    public string? Reason { get; set; }
    [JsonPropertyName("actor")]
    public string? Actor { get; set; }
    [JsonPropertyName("actor_name")]
    public string? ActorName { get; set; }
    [JsonPropertyName("via")]
    public string? Via { get; set; }
    [JsonPropertyName("via_name")]
    public string? ViaName { get; set; }
    [JsonPropertyName("initiator")]
    public string? Initiator { get; set; }
    [JsonPropertyName("initiator_name")]
    public string? InitiatorName { get; set; }
}

public class AppPermissionItem
{
    [JsonPropertyName("kind")]
    public AppPermissionKind Kind { get; set; } = default!;
    [JsonPropertyName("text")]
    public string Text { get; set; } = default!;
    [JsonPropertyName("scope")]
    public string? Scope { get; set; }
    [JsonPropertyName("new")]
    public bool? @New { get; set; }
    [JsonPropertyName("removed")]
    public bool? Removed { get; set; }
}

public class AppQueueImpact
{
    [JsonPropertyName("entry_fn")]
    public string? EntryFn { get; set; }
    [JsonPropertyName("fn")]
    public string Fn { get; set; } = default!;
    [JsonPropertyName("step")]
    public string? Step { get; set; }
    [JsonPropertyName("count")]
    public int Count { get; set; } = default!;
    [JsonPropertyName("reason")]
    public string Reason { get; set; } = default!;
}

public class AppRelease
{
    [JsonPropertyName("preview")]
    public bool? Preview { get; set; }
    [JsonPropertyName("version")]
    public int Version { get; set; } = default!;
    [JsonPropertyName("hash")]
    public string Hash { get; set; } = default!;
    [JsonPropertyName("approve")]
    public string? Approve { get; set; }
    [JsonPropertyName("items")]
    public List<AppPermissionItem> Items { get; set; } = default!;
    [JsonPropertyName("entries")]
    public List<AppEntry>? Entries { get; set; }
    [JsonPropertyName("diff")]
    public List<AppEntryDiff>? Diff { get; set; }
    [JsonPropertyName("migrations")]
    public List<string> Migrations { get; set; } = default!;
    [JsonPropertyName("warnings")]
    public List<string> Warnings { get; set; } = default!;
    [JsonPropertyName("queue")]
    public List<AppQueueImpact> Queue { get; set; } = default!;
    [JsonPropertyName("affected")]
    public List<AppConsumerImpact> Affected { get; set; } = default!;
}

public class AppSchedule
{
    [JsonPropertyName("id")]
    public string Id { get; set; } = default!;
    [JsonPropertyName("app_id")]
    public string AppId { get; set; } = default!;
    [JsonPropertyName("app_name")]
    public string AppName { get; set; } = default!;
    [JsonPropertyName("name")]
    public string Name { get; set; } = default!;
    [JsonPropertyName("description")]
    public string? Description { get; set; }
    [JsonPropertyName("fn")]
    public string Fn { get; set; } = default!;
    [JsonPropertyName("as")]
    public AppCallSide @As { get; set; } = default!;
    [JsonPropertyName("user_id")]
    public string? UserId { get; set; }
    [JsonPropertyName("state")]
    public AppScheduleState State { get; set; } = default!;
    [JsonPropertyName("at")]
    public long? At { get; set; }
    [JsonPropertyName("delay")]
    public long? Delay { get; set; }
    [JsonPropertyName("interval")]
    public long? Interval { get; set; }
    [JsonPropertyName("cron")]
    public string? Cron { get; set; }
    [JsonPropertyName("expires_at")]
    public long? ExpiresAt { get; set; }
    [JsonPropertyName("next_at")]
    public long? NextAt { get; set; }
    [JsonPropertyName("scheduled_at")]
    public long? ScheduledAt { get; set; }
    [JsonPropertyName("started_at")]
    public long? StartedAt { get; set; }
    [JsonPropertyName("error")]
    public string? Error { get; set; }
    [JsonPropertyName("scopes")]
    public List<string> Scopes { get; set; } = default!;
    [JsonPropertyName("run")]
    public AppScheduleCurrentRun? Run { get; set; }
    [JsonPropertyName("history")]
    public List<AppScheduleRun> History { get; set; } = default!;
}

public class AppScheduleCall
{
    [JsonPropertyName("app_id")]
    public string? AppId { get; set; }
    [JsonPropertyName("app_name")]
    public string? AppName { get; set; }
    [JsonPropertyName("fn")]
    public string Fn { get; set; } = default!;
    [JsonPropertyName("state")]
    public AppScheduleCallState State { get; set; } = default!;
}

public class AppScheduleCurrentRun
{
    [JsonPropertyName("id")]
    public string Id { get; set; } = default!;
    [JsonPropertyName("state")]
    public AppScheduleRunState State { get; set; } = default!;
    [JsonPropertyName("phase")]
    public AppScheduleRunPhase? Phase { get; set; }
    [JsonPropertyName("step")]
    public string? Step { get; set; }
    [JsonPropertyName("scheduled_at")]
    public long ScheduledAt { get; set; } = default!;
    [JsonPropertyName("started_at")]
    public long? StartedAt { get; set; }
}

public class AppScheduleRun
{
    [JsonPropertyName("id")]
    public string Id { get; set; } = default!;
    [JsonPropertyName("state")]
    public AppScheduleRunState State { get; set; } = default!;
    [JsonPropertyName("scheduled_at")]
    public long ScheduledAt { get; set; } = default!;
    [JsonPropertyName("started_at")]
    public long? StartedAt { get; set; }
    [JsonPropertyName("error")]
    public string? Error { get; set; }
    [JsonPropertyName("result")]
    public string? Result { get; set; }
    [JsonPropertyName("steps")]
    public List<AppScheduleStep> Steps { get; set; } = default!;
    [JsonPropertyName("calls")]
    public List<AppScheduleCall> Calls { get; set; } = default!;
}

public class AppScheduleStep
{
    [JsonPropertyName("id")]
    public string Id { get; set; } = default!;
    [JsonPropertyName("step")]
    public string? Step { get; set; }
    [JsonPropertyName("fn")]
    public string Fn { get; set; } = default!;
    [JsonPropertyName("type")]
    public AppScheduleStepType Type { get; set; } = default!;
    [JsonPropertyName("state")]
    public AppScheduleStepState State { get; set; } = default!;
    [JsonPropertyName("attempt")]
    public int Attempt { get; set; } = default!;
    [JsonPropertyName("scheduled_at")]
    public long? ScheduledAt { get; set; }
    [JsonPropertyName("started_at")]
    public long? StartedAt { get; set; }
    [JsonPropertyName("finished_at")]
    public long? FinishedAt { get; set; }
    [JsonPropertyName("error")]
    public string? Error { get; set; }
}

public class AppSecret
{
    [JsonPropertyName("name")]
    public string Name { get; set; } = default!;
    [JsonPropertyName("declared")]
    public bool Declared { get; set; } = default!;
    [JsonPropertyName("set")]
    public bool Set { get; set; } = default!;
}

public class AppSecretRequest
{
    [JsonPropertyName("value")]
    public string Value { get; set; } = default!;
}

public class AppSource
{
    [JsonPropertyName("version")]
    public int Version { get; set; } = default!;
    [JsonPropertyName("files")]
    public Dictionary<string, string> Files { get; set; } = default!;
}

public class AppUpdateRequest
{
    [JsonPropertyName("name")]
    public string? Name { get; set; }
    [JsonPropertyName("icon")]
    public string? Icon { get; set; }
    [JsonPropertyName("listed")]
    public bool? Listed { get; set; }
}

public class AppVersionActivity
{
    [JsonPropertyName("version")]
    public int Version { get; set; } = default!;
    [JsonPropertyName("active")]
    public int Active { get; set; } = default!;
    [JsonPropertyName("current")]
    public bool Current { get; set; } = default!;
}

public class AppVersionRequest
{
    [JsonPropertyName("code")]
    public string Code { get; set; } = default!;
    [JsonPropertyName("app")]
    public Dictionary<string, object> App { get; set; } = default!;
    [JsonPropertyName("schema")]
    public Dictionary<string, object> Schema { get; set; } = default!;
    [JsonPropertyName("static")]
    public Dictionary<string, string> @Static { get; set; } = default!;
    [JsonPropertyName("source")]
    public Dictionary<string, string>? Source { get; set; }
    [JsonPropertyName("base_version")]
    public int BaseVersion { get; set; } = default!;
    [JsonPropertyName("approve")]
    public string? Approve { get; set; }
    [JsonPropertyName("force")]
    public bool? Force { get; set; }
    [JsonPropertyName("preview")]
    public bool? Preview { get; set; }
}

public class AuditDetailsTokenNameChange
{
    [JsonPropertyName("previous")]
    public string? Previous { get; set; }
    [JsonPropertyName("new")]
    public string? @New { get; set; }
}

public class AuditDetailsTokenScopesChange
{
    [JsonPropertyName("previous")]
    public List<string> Previous { get; set; } = default!;
    [JsonPropertyName("new")]
    public List<string> @New { get; set; } = default!;
}

public class AuditEvent
{
    [JsonPropertyName("id")]
    public string Id { get; set; } = default!;
    [JsonPropertyName("created_at")]
    public DateTimeOffset CreatedAt { get; set; } = default!;
    [JsonPropertyName("event_key")]
    public AuditEventKey EventKey { get; set; } = default!;
    [JsonPropertyName("entity_id")]
    public string EntityId { get; set; } = default!;
    [JsonPropertyName("entity_type")]
    public string EntityType { get; set; } = default!;
    [JsonPropertyName("actor_id")]
    public string ActorId { get; set; } = default!;
    [JsonPropertyName("actor_type")]
    public string ActorType { get; set; } = default!;
    [JsonPropertyName("details")]
    public AuditEventDetailsUnion Details { get; set; } = default!;
    [JsonPropertyName("ip_address")]
    public string? IpAddress { get; set; }
    [JsonPropertyName("user_agent")]
    public string? UserAgent { get; set; }
}

public class AuditLoginGrantDevice
{
    [JsonPropertyName("name")]
    public string Name { get; set; } = default!;
    [JsonPropertyName("platform")]
    public AuditLoginGrantDevicePlatform Platform { get; set; } = default!;
    [JsonPropertyName("os_version")]
    public string? OsVersion { get; set; }
    [JsonPropertyName("app_version")]
    public string? AppVersion { get; set; }
}

public class AvatarData
{
    [JsonPropertyName("image_url")]
    public string ImageUrl { get; set; } = default!;
}

public class BotAccessToken
{
    [JsonPropertyName("id")]
    public long Id { get; set; } = default!;
    [JsonPropertyName("token")]
    public string Token { get; set; } = default!;
    [JsonPropertyName("name")]
    public string? Name { get; set; }
    [JsonPropertyName("user_id")]
    public long UserId { get; set; } = default!;
    [JsonPropertyName("scopes")]
    public List<string> Scopes { get; set; } = default!;
    [JsonPropertyName("created_at")]
    public DateTimeOffset CreatedAt { get; set; } = default!;
    [JsonPropertyName("revoked_at")]
    public DateTimeOffset? RevokedAt { get; set; }
    [JsonPropertyName("expires_in")]
    public int? ExpiresIn { get; set; }
    [JsonPropertyName("last_used_at")]
    public DateTimeOffset? LastUsedAt { get; set; }
    [JsonPropertyName("authorized_at")]
    public DateTimeOffset? AuthorizedAt { get; set; }
}

public class BotCreateRequestWebhook
{
    [JsonPropertyName("name")]
    public string Name { get; set; } = default!;
    [JsonPropertyName("nickname")]
    public string? Nickname { get; set; }
    [JsonPropertyName("outgoing_url")]
    public string? OutgoingUrl { get; set; }
    [JsonPropertyName("events")]
    public List<BotEventName>? Events { get; set; }
    [JsonPropertyName("trigger_on")]
    public BotTriggerOn? TriggerOn { get; set; }
    [JsonPropertyName("commands")]
    public List<string>? Commands { get; set; }
    [JsonPropertyName("scopes")]
    public List<string>? Scopes { get; set; }
    [JsonPropertyName("template")]
    public string? Template { get; set; }
    [JsonPropertyName("template_engine")]
    public BotTemplateEngine? TemplateEngine { get; set; }
    [JsonPropertyName("challenge_key")]
    public string? ChallengeKey { get; set; }
    [JsonPropertyName("link_preview_enabled")]
    public bool? LinkPreviewEnabled { get; set; }
    [JsonPropertyName("ignore_self_messages")]
    public bool? IgnoreSelfMessages { get; set; }
    [JsonPropertyName("events_history_enabled")]
    public bool? EventsHistoryEnabled { get; set; }
    [JsonPropertyName("who_can_add")]
    public BotWhoCanAdd? WhoCanAdd { get; set; }
    [JsonPropertyName("can_edit")]
    public List<BotCanEdit>? CanEdit { get; set; }
    [JsonPropertyName("single_chat")]
    public bool? SingleChat { get; set; }
    [JsonPropertyName("kind")]
    public BotWebhookKind? Kind { get; set; }
    [JsonPropertyName("unfurl_domains")]
    public List<string>? UnfurlDomains { get; set; }
}

public class BotCreateRequest
{
    [JsonPropertyName("empty")]
    public bool? Empty { get; set; }
    [JsonPropertyName("webhook")]
    public BotCreateRequestWebhook Webhook { get; set; } = default!;
    [JsonPropertyName("oauth_client")]
    public BotOAuthClientRequest? OauthClient { get; set; }
    [JsonPropertyName("promo")]
    public BotPromoRequest? Promo { get; set; }
}

public class BotCreateResponse
{
    [JsonPropertyName("id")]
    public int Id { get; set; } = default!;
    [JsonPropertyName("name")]
    public string Name { get; set; } = default!;
    [JsonPropertyName("nickname")]
    public string Nickname { get; set; } = default!;
    [JsonPropertyName("avatar_url")]
    public string? AvatarUrl { get; set; }
    [JsonPropertyName("creator_id")]
    public int? CreatorId { get; set; }
    [JsonPropertyName("created_at")]
    public DateTimeOffset CreatedAt { get; set; } = default!;
    [JsonPropertyName("authorized_users_count")]
    public int AuthorizedUsersCount { get; set; } = default!;
    [JsonPropertyName("last_used_at")]
    public DateTimeOffset? LastUsedAt { get; set; }
    [JsonPropertyName("webhook")]
    public BotWebhook Webhook { get; set; } = default!;
    [JsonPropertyName("oauth_client_enabled")]
    public bool OauthClientEnabled { get; set; } = default!;
    [JsonPropertyName("oauth_client")]
    public BotOAuthClient? OauthClient { get; set; }
    [JsonPropertyName("promo")]
    public BotPromo? Promo { get; set; }
    [JsonPropertyName("permissions")]
    public BotPermissions Permissions { get; set; } = default!;
    [JsonPropertyName("client_secret")]
    public string? ClientSecret { get; set; }
    [JsonPropertyName("access_token")]
    public string? AccessToken { get; set; }
}

public class BotOAuthClient
{
    [JsonPropertyName("client_id")]
    public string ClientId { get; set; } = default!;
    [JsonPropertyName("client_secret_preview")]
    public string ClientSecretPreview { get; set; } = default!;
    [JsonPropertyName("confidential")]
    public bool Confidential { get; set; } = default!;
    [JsonPropertyName("redirect_uris")]
    public List<string> RedirectUris { get; set; } = default!;
    [JsonPropertyName("scopes")]
    public List<string> Scopes { get; set; } = default!;
}

public class BotOAuthClientRequest
{
    [JsonPropertyName("confidential")]
    public bool? Confidential { get; set; }
    [JsonPropertyName("redirect_uris")]
    public List<string>? RedirectUris { get; set; }
    [JsonPropertyName("scopes")]
    public List<string>? Scopes { get; set; }
}

public class BotPermissions
{
    [JsonPropertyName("update_oauth_client")]
    public bool UpdateOauthClient { get; set; } = default!;
    [JsonPropertyName("recreate_token")]
    public bool RecreateToken { get; set; } = default!;
    [JsonPropertyName("destroy")]
    public bool Destroy { get; set; } = default!;
}

public class BotPromo
{
    [JsonPropertyName("description")]
    public string? Description { get; set; }
    [JsonPropertyName("published")]
    public bool Published { get; set; } = default!;
    [JsonPropertyName("promo_images")]
    public List<BotPromoImage> PromoImages { get; set; } = default!;
}

public class BotPromoImage
{
    [JsonPropertyName("key")]
    public string Key { get; set; } = default!;
    [JsonPropertyName("url")]
    public string Url { get; set; } = default!;
}

public class BotPromoRequest
{
    [JsonPropertyName("description")]
    public string? Description { get; set; }
    [JsonPropertyName("published")]
    public bool? Published { get; set; }
    [JsonPropertyName("promo_images")]
    public List<string>? PromoImages { get; set; }
}

public class BotResponse
{
    [JsonPropertyName("id")]
    public int Id { get; set; } = default!;
    [JsonPropertyName("name")]
    public string Name { get; set; } = default!;
    [JsonPropertyName("nickname")]
    public string Nickname { get; set; } = default!;
    [JsonPropertyName("avatar_url")]
    public string? AvatarUrl { get; set; }
    [JsonPropertyName("creator_id")]
    public int? CreatorId { get; set; }
    [JsonPropertyName("created_at")]
    public DateTimeOffset CreatedAt { get; set; } = default!;
    [JsonPropertyName("authorized_users_count")]
    public int AuthorizedUsersCount { get; set; } = default!;
    [JsonPropertyName("last_used_at")]
    public DateTimeOffset? LastUsedAt { get; set; }
    [JsonPropertyName("webhook")]
    public BotWebhook Webhook { get; set; } = default!;
    [JsonPropertyName("oauth_client_enabled")]
    public bool OauthClientEnabled { get; set; } = default!;
    [JsonPropertyName("oauth_client")]
    public BotOAuthClient? OauthClient { get; set; }
    [JsonPropertyName("promo")]
    public BotPromo? Promo { get; set; }
    [JsonPropertyName("permissions")]
    public BotPermissions Permissions { get; set; } = default!;
    [JsonPropertyName("client_secret")]
    public string? ClientSecret { get; set; }
}

public class BotScopeCatalog
{
    [JsonPropertyName("scopes")]
    public List<BotScopeCatalogItem> Scopes { get; set; } = default!;
    [JsonPropertyName("groups")]
    public List<BotScopeCatalogGroup> Groups { get; set; } = default!;
    [JsonPropertyName("presets")]
    public List<BotScopeCatalogPreset> Presets { get; set; } = default!;
}

public class BotScopeCatalogGroup
{
    [JsonPropertyName("id")]
    public string Id { get; set; } = default!;
    [JsonPropertyName("title")]
    public string Title { get; set; } = default!;
    [JsonPropertyName("description")]
    public string Description { get; set; } = default!;
}

public class BotScopeCatalogItem
{
    [JsonPropertyName("id")]
    public string Id { get; set; } = default!;
    [JsonPropertyName("title")]
    public string Title { get; set; } = default!;
    [JsonPropertyName("group")]
    public string Group { get; set; } = default!;
    [JsonPropertyName("preset")]
    public List<string> Preset { get; set; } = default!;
}

public class BotScopeCatalogPreset
{
    [JsonPropertyName("id")]
    public string Id { get; set; } = default!;
    [JsonPropertyName("title")]
    public string Title { get; set; } = default!;
}

public class BotSelfResponse
{
    [JsonPropertyName("id")]
    public int Id { get; set; } = default!;
    [JsonPropertyName("oauth_client")]
    public BotOAuthClient? OauthClient { get; set; }
    [JsonPropertyName("webhook")]
    public BotSelfWebhook Webhook { get; set; } = default!;
}

public class BotSelfTokenResponse
{
    [JsonPropertyName("id")]
    public int Id { get; set; } = default!;
    [JsonPropertyName("oauth_client")]
    public BotOAuthClient? OauthClient { get; set; }
    [JsonPropertyName("webhook")]
    public BotSelfWebhook Webhook { get; set; } = default!;
    [JsonPropertyName("access_token")]
    public string AccessToken { get; set; } = default!;
}

public class BotSelfWebhook
{
    [JsonPropertyName("name")]
    public string Name { get; set; } = default!;
    [JsonPropertyName("nickname")]
    public string Nickname { get; set; } = default!;
    [JsonPropertyName("outgoing_url")]
    public string? OutgoingUrl { get; set; }
    [JsonPropertyName("events")]
    public List<BotEventName> Events { get; set; } = default!;
    [JsonPropertyName("trigger_on")]
    public BotTriggerOn TriggerOn { get; set; } = default!;
    [JsonPropertyName("commands")]
    public List<string> Commands { get; set; } = default!;
    [JsonPropertyName("scopes")]
    public List<string> Scopes { get; set; } = default!;
    [JsonPropertyName("template")]
    public string? Template { get; set; }
    [JsonPropertyName("template_engine")]
    public BotTemplateEngine TemplateEngine { get; set; } = default!;
    [JsonPropertyName("challenge_key")]
    public string? ChallengeKey { get; set; }
    [JsonPropertyName("link_preview_enabled")]
    public bool LinkPreviewEnabled { get; set; } = default!;
    [JsonPropertyName("ignore_self_messages")]
    public bool IgnoreSelfMessages { get; set; } = default!;
    [JsonPropertyName("events_history_enabled")]
    public bool EventsHistoryEnabled { get; set; } = default!;
    [JsonPropertyName("single_chat")]
    public bool SingleChat { get; set; } = default!;
    [JsonPropertyName("can_edit")]
    public List<BotCanEdit> CanEdit { get; set; } = default!;
    [JsonPropertyName("who_can_add")]
    public BotWhoCanAdd WhoCanAdd { get; set; } = default!;
}

public class BotTokenCreateRequest
{
    [JsonPropertyName("name")]
    public string Name { get; set; } = default!;
    [JsonPropertyName("scopes")]
    public List<string>? Scopes { get; set; }
}

public class BotTokenUpdateRequest
{
    [JsonPropertyName("name")]
    public string? Name { get; set; }
    [JsonPropertyName("scopes")]
    public List<string>? Scopes { get; set; }
}

public class BotUpdateRequestWebhook : INullFields
{
    [JsonPropertyName("name")]
    public string? Name { get; set; }
    [JsonPropertyName("nickname")]
    public string? Nickname { get; set; }
    [JsonPropertyName("outgoing_url")]
    public string? OutgoingUrl { get; set; }
    [JsonPropertyName("events")]
    public List<BotEventName>? Events { get; set; }
    [JsonPropertyName("trigger_on")]
    public BotTriggerOn? TriggerOn { get; set; }
    [JsonPropertyName("commands")]
    public List<string>? Commands { get; set; }
    [JsonPropertyName("scopes")]
    public List<string>? Scopes { get; set; }
    [JsonPropertyName("template")]
    public string? Template { get; set; }
    [JsonPropertyName("template_engine")]
    public BotTemplateEngine? TemplateEngine { get; set; }
    [JsonPropertyName("challenge_key")]
    public string? ChallengeKey { get; set; }
    [JsonPropertyName("link_preview_enabled")]
    public bool? LinkPreviewEnabled { get; set; }
    [JsonPropertyName("ignore_self_messages")]
    public bool? IgnoreSelfMessages { get; set; }
    [JsonPropertyName("events_history_enabled")]
    public bool? EventsHistoryEnabled { get; set; }
    [JsonPropertyName("who_can_add")]
    public BotWhoCanAdd? WhoCanAdd { get; set; }
    [JsonPropertyName("can_edit")]
    public List<BotCanEdit>? CanEdit { get; set; }
    [JsonPropertyName("single_chat")]
    public bool? SingleChat { get; set; }
    [JsonPropertyName("kind")]
    public BotWebhookKind? Kind { get; set; }
    [JsonPropertyName("unfurl_domains")]
    public List<string>? UnfurlDomains { get; set; }

    /// <summary>Properties to send as null: Kind. An unset property stays out of the body.</summary>
    [JsonIgnore]
    public List<string>? NullFields { get; set; }
}

public class BotUpdateRequest : INullFields
{
    [JsonPropertyName("webhook")]
    public BotUpdateRequestWebhook? Webhook { get; set; }
    [JsonPropertyName("oauth_client")]
    public BotOAuthClientRequest? OauthClient { get; set; }
    [JsonPropertyName("promo")]
    public BotPromoRequest? Promo { get; set; }

    /// <summary>Properties to send as null: OauthClient. An unset property stays out of the body.</summary>
    [JsonIgnore]
    public List<string>? NullFields { get; set; }
}

public class BotWebhook
{
    [JsonPropertyName("name")]
    public string Name { get; set; } = default!;
    [JsonPropertyName("nickname")]
    public string Nickname { get; set; } = default!;
    [JsonPropertyName("outgoing_url")]
    public string? OutgoingUrl { get; set; }
    [JsonPropertyName("events")]
    public List<BotEventName> Events { get; set; } = default!;
    [JsonPropertyName("trigger_on")]
    public BotTriggerOn TriggerOn { get; set; } = default!;
    [JsonPropertyName("commands")]
    public List<string> Commands { get; set; } = default!;
    [JsonPropertyName("scopes")]
    public List<string> Scopes { get; set; } = default!;
    [JsonPropertyName("template")]
    public string? Template { get; set; }
    [JsonPropertyName("template_engine")]
    public BotTemplateEngine TemplateEngine { get; set; } = default!;
    [JsonPropertyName("challenge_key")]
    public string? ChallengeKey { get; set; }
    [JsonPropertyName("link_preview_enabled")]
    public bool LinkPreviewEnabled { get; set; } = default!;
    [JsonPropertyName("ignore_self_messages")]
    public bool IgnoreSelfMessages { get; set; } = default!;
    [JsonPropertyName("events_history_enabled")]
    public bool EventsHistoryEnabled { get; set; } = default!;
    [JsonPropertyName("single_chat")]
    public bool SingleChat { get; set; } = default!;
    [JsonPropertyName("can_edit")]
    public List<BotCanEdit> CanEdit { get; set; } = default!;
    [JsonPropertyName("who_can_add")]
    public BotWhoCanAdd WhoCanAdd { get; set; } = default!;
    [JsonPropertyName("kind")]
    public BotWebhookKind? Kind { get; set; }
    [JsonPropertyName("unfurl_domains")]
    public List<string> UnfurlDomains { get; set; } = default!;
    [JsonPropertyName("last_request_at")]
    public DateTimeOffset? LastRequestAt { get; set; }
    [JsonPropertyName("url")]
    public string? Url { get; set; }
    [JsonPropertyName("secret_token")]
    public string? SecretToken { get; set; }
    [JsonPropertyName("last_request_body")]
    public string? LastRequestBody { get; set; }
}

public class BotWebhookSelfUpdateRequestWebhook
{
    [JsonPropertyName("outgoing_url")]
    public string OutgoingUrl { get; set; } = default!;
}

public class BotWebhookSelfUpdateRequest
{
    [JsonPropertyName("webhook")]
    public BotWebhookSelfUpdateRequestWebhook Webhook { get; set; } = default!;
}

public class Button
{
    [JsonPropertyName("text")]
    public string Text { get; set; } = default!;
    [JsonPropertyName("url")]
    public string? Url { get; set; }
    [JsonPropertyName("data")]
    public string? Data { get; set; }
}

public class Chat
{
    [JsonPropertyName("id")]
    public int Id { get; set; } = default!;
    [JsonPropertyName("name")]
    public string Name { get; set; } = default!;
    [JsonPropertyName("created_at")]
    public DateTimeOffset CreatedAt { get; set; } = default!;
    [JsonPropertyName("owner_id")]
    public int OwnerId { get; set; } = default!;
    [JsonPropertyName("member_ids")]
    public List<int> MemberIds { get; set; } = default!;
    [JsonPropertyName("group_tag_ids")]
    public List<int> GroupTagIds { get; set; } = default!;
    [JsonPropertyName("channel")]
    public bool Channel { get; set; } = default!;
    [JsonPropertyName("archived")]
    public bool Archived { get; set; } = default!;
    [JsonPropertyName("personal")]
    public bool Personal { get; set; } = default!;
    [JsonPropertyName("public")]
    public bool @Public { get; set; } = default!;
    [JsonPropertyName("last_message_at")]
    public DateTimeOffset LastMessageAt { get; set; } = default!;
    [JsonPropertyName("meet_room_url")]
    public string MeetRoomUrl { get; set; } = default!;
    [JsonPropertyName("avatar_url")]
    public string? AvatarUrl { get; set; }
    [JsonPropertyName("read_state")]
    public ReadState? ReadState { get; set; }
}

public class ChatCreateRequestChat
{
    [JsonPropertyName("name")]
    public string Name { get; set; } = default!;
    [JsonPropertyName("member_ids")]
    public List<int>? MemberIds { get; set; }
    [JsonPropertyName("group_tag_ids")]
    public List<int>? GroupTagIds { get; set; }
    [JsonPropertyName("channel")]
    public bool? Channel { get; set; }
    [JsonPropertyName("public")]
    public bool? @Public { get; set; }
}

public class ChatCreateRequest
{
    [JsonPropertyName("chat")]
    public ChatCreateRequestChat Chat { get; set; } = default!;
}

public class ChatExport
{
    [JsonPropertyName("id")]
    public int Id { get; set; } = default!;
}

public class ChatReadPosition
{
    [JsonPropertyName("last_read_message_id")]
    public int? LastReadMessageId { get; set; }
}

public class ChatUpdateRequestChat
{
    [JsonPropertyName("name")]
    public string? Name { get; set; }
    [JsonPropertyName("public")]
    public bool? @Public { get; set; }
}

public class ChatUpdateRequest
{
    [JsonPropertyName("chat")]
    public ChatUpdateRequestChat Chat { get; set; } = default!;
}

public class Company
{
    [JsonPropertyName("id")]
    public int Id { get; set; } = default!;
    [JsonPropertyName("name")]
    public string Name { get; set; } = default!;
    [JsonPropertyName("owner_id")]
    public int OwnerId { get; set; } = default!;
    [JsonPropertyName("show_personal_data")]
    public bool ShowPersonalData { get; set; } = default!;
    [JsonPropertyName("use_global_threads")]
    public bool UseGlobalThreads { get; set; } = default!;
    [JsonPropertyName("integrations_management")]
    public CompanyManagementAccess IntegrationsManagement { get; set; } = default!;
    [JsonPropertyName("api_management")]
    public CompanyManagementAccess ApiManagement { get; set; } = default!;
    [JsonPropertyName("plan")]
    public string Plan { get; set; } = default!;
    [JsonPropertyName("export_personal_chats")]
    public bool? ExportPersonalChats { get; set; }
}

public class CompanyBotResponse
{
    [JsonPropertyName("id")]
    public int Id { get; set; } = default!;
    [JsonPropertyName("oauth_client")]
    public BotOAuthClient? OauthClient { get; set; }
    [JsonPropertyName("webhook")]
    public CompanyBotWebhook Webhook { get; set; } = default!;
}

public class CompanyBotWebhook
{
    [JsonPropertyName("name")]
    public string Name { get; set; } = default!;
    [JsonPropertyName("nickname")]
    public string Nickname { get; set; } = default!;
    [JsonPropertyName("outgoing_url")]
    public string? OutgoingUrl { get; set; }
    [JsonPropertyName("events")]
    public List<BotEventName>? Events { get; set; }
    [JsonPropertyName("trigger_on")]
    public BotTriggerOn? TriggerOn { get; set; }
    [JsonPropertyName("commands")]
    public List<string>? Commands { get; set; }
    [JsonPropertyName("scopes")]
    public List<string>? Scopes { get; set; }
    [JsonPropertyName("template")]
    public string? Template { get; set; }
    [JsonPropertyName("template_engine")]
    public BotTemplateEngine? TemplateEngine { get; set; }
    [JsonPropertyName("challenge_key")]
    public string? ChallengeKey { get; set; }
    [JsonPropertyName("link_preview_enabled")]
    public bool? LinkPreviewEnabled { get; set; }
    [JsonPropertyName("ignore_self_messages")]
    public bool? IgnoreSelfMessages { get; set; }
    [JsonPropertyName("events_history_enabled")]
    public bool? EventsHistoryEnabled { get; set; }
    [JsonPropertyName("single_chat")]
    public bool? SingleChat { get; set; }
    [JsonPropertyName("can_edit")]
    public List<BotCanEdit>? CanEdit { get; set; }
    [JsonPropertyName("who_can_add")]
    public BotWhoCanAdd? WhoCanAdd { get; set; }
}

public class CompanyUpdateRequest
{
    [JsonPropertyName("name")]
    public string? Name { get; set; }
    [JsonPropertyName("show_personal_data")]
    public bool? ShowPersonalData { get; set; }
    [JsonPropertyName("use_global_threads")]
    public bool? UseGlobalThreads { get; set; }
}

public class CustomProperty
{
    [JsonPropertyName("id")]
    public int Id { get; set; } = default!;
    [JsonPropertyName("name")]
    public string Name { get; set; } = default!;
    [JsonPropertyName("data_type")]
    public CustomPropertyDataType DataType { get; set; } = default!;
    [JsonPropertyName("value")]
    public string? Value { get; set; }
}

public class CustomPropertyDefinition
{
    [JsonPropertyName("id")]
    public int Id { get; set; } = default!;
    [JsonPropertyName("name")]
    public string Name { get; set; } = default!;
    [JsonPropertyName("data_type")]
    public CustomPropertyDataType DataType { get; set; } = default!;
}

public class Draft
{
    [JsonPropertyName("id")]
    public int Id { get; set; } = default!;
    [JsonPropertyName("entity_type")]
    public MessageEntityType? EntityType { get; set; }
    [JsonPropertyName("entity_id")]
    public int? EntityId { get; set; }
    [JsonPropertyName("chat_id")]
    public int? ChatId { get; set; }
    [JsonPropertyName("content")]
    public string Content { get; set; } = default!;
    [JsonPropertyName("parent_message_id")]
    public int? ParentMessageId { get; set; }
    [JsonPropertyName("files")]
    public List<File> Files { get; set; } = default!;
    [JsonPropertyName("voice_content")]
    public VoiceContent? VoiceContent { get; set; }
    [JsonPropertyName("schedule")]
    public DraftSchedule? Schedule { get; set; }
    [JsonPropertyName("next_send_at")]
    public DateTimeOffset? NextSendAt { get; set; }
    [JsonPropertyName("created_at")]
    public DateTimeOffset CreatedAt { get; set; } = default!;
    [JsonPropertyName("updated_at")]
    public DateTimeOffset UpdatedAt { get; set; } = default!;
}

public class DraftCreateRequestDraft : INullFields
{
    [JsonPropertyName("entity_type")]
    public MessageEntityType EntityType { get; set; } = default!;
    [JsonPropertyName("entity_id")]
    public int EntityId { get; set; } = default!;
    [JsonPropertyName("content")]
    public string? Content { get; set; }
    [JsonPropertyName("parent_message_id")]
    public int? ParentMessageId { get; set; }
    [JsonPropertyName("files")]
    public List<DraftFileRequest>? Files { get; set; }
    [JsonPropertyName("schedule")]
    public DraftScheduleRequest? Schedule { get; set; }

    /// <summary>Properties to send as null: ParentMessageId, Schedule. An unset property stays out of the body.</summary>
    [JsonIgnore]
    public List<string>? NullFields { get; set; }
}

public class DraftCreateRequest
{
    [JsonPropertyName("draft")]
    public DraftCreateRequestDraft Draft { get; set; } = default!;
}

public class DraftFileRequest
{
    [JsonPropertyName("id")]
    public int? Id { get; set; }
    [JsonPropertyName("key")]
    public string Key { get; set; } = default!;
    [JsonPropertyName("name")]
    public string Name { get; set; } = default!;
    [JsonPropertyName("file_type")]
    public FileType? FileType { get; set; }
    [JsonPropertyName("size")]
    public long? Size { get; set; }
    [JsonPropertyName("width")]
    public int? Width { get; set; }
    [JsonPropertyName("height")]
    public int? Height { get; set; }
    [JsonPropertyName("duration_ms")]
    public int? DurationMs { get; set; }
    [JsonPropertyName("waveform")]
    public string? Waveform { get; set; }
}

public class DraftRepetition
{
    [JsonPropertyName("interval")]
    public DraftRepetitionInterval Interval { get; set; } = default!;
    [JsonPropertyName("days")]
    public List<int>? Days { get; set; }
    [JsonPropertyName("nth_day")]
    public int? NthDay { get; set; }
}

public class DraftRepetitionRequest : INullFields
{
    [JsonPropertyName("interval")]
    public DraftRepetitionInterval Interval { get; set; } = default!;
    [JsonPropertyName("days")]
    public List<int>? Days { get; set; }
    [JsonPropertyName("nth_day")]
    public int? NthDay { get; set; }

    /// <summary>Properties to send as null: NthDay. An unset property stays out of the body.</summary>
    [JsonIgnore]
    public List<string>? NullFields { get; set; }
}

public class DraftSchedule
{
    [JsonPropertyName("start_date")]
    public DateTimeOffset StartDate { get; set; } = default!;
    [JsonPropertyName("end_date")]
    public DateTimeOffset? EndDate { get; set; }
    [JsonPropertyName("repetition")]
    public DraftRepetition Repetition { get; set; } = default!;
}

public class DraftScheduleRequest : INullFields
{
    [JsonPropertyName("start_date")]
    public DateTimeOffset StartDate { get; set; } = default!;
    [JsonPropertyName("end_date")]
    public DateTimeOffset? EndDate { get; set; }
    [JsonPropertyName("repetition")]
    public DraftRepetitionRequest Repetition { get; set; } = default!;

    /// <summary>Properties to send as null: EndDate. An unset property stays out of the body.</summary>
    [JsonIgnore]
    public List<string>? NullFields { get; set; }
}

public class DraftUpdateRequestDraft : INullFields
{
    [JsonPropertyName("content")]
    public string? Content { get; set; }
    [JsonPropertyName("parent_message_id")]
    public int? ParentMessageId { get; set; }
    [JsonPropertyName("files")]
    public List<DraftFileRequest>? Files { get; set; }
    [JsonPropertyName("schedule")]
    public DraftScheduleRequest? Schedule { get; set; }

    /// <summary>Properties to send as null: ParentMessageId, Schedule. An unset property stays out of the body.</summary>
    [JsonIgnore]
    public List<string>? NullFields { get; set; }
}

public class DraftUpdateRequest
{
    [JsonPropertyName("draft")]
    public DraftUpdateRequestDraft Draft { get; set; } = default!;
}

public class ExportRequest
{
    [JsonPropertyName("start_at")]
    public string StartAt { get; set; } = default!;
    [JsonPropertyName("end_at")]
    public string EndAt { get; set; } = default!;
    [JsonPropertyName("webhook_url")]
    public string? WebhookUrl { get; set; }
    [JsonPropertyName("chat_ids")]
    public List<int>? ChatIds { get; set; }
    [JsonPropertyName("skip_chats_file")]
    public bool? SkipChatsFile { get; set; }
}

public class ExportWebhookPayload
{
    [JsonPropertyName("type")]
    public string Type { get; set; } = default!;
    [JsonPropertyName("event")]
    public string @Event { get; set; } = default!;
    [JsonPropertyName("export_id")]
    public int ExportId { get; set; } = default!;
    [JsonPropertyName("created_at")]
    public DateTimeOffset CreatedAt { get; set; } = default!;
}

public class File
{
    [JsonPropertyName("id")]
    public int Id { get; set; } = default!;
    [JsonPropertyName("key")]
    public string Key { get; set; } = default!;
    [JsonPropertyName("name")]
    public string Name { get; set; } = default!;
    [JsonPropertyName("file_type")]
    public FileType FileType { get; set; } = default!;
    [JsonPropertyName("url")]
    public string Url { get; set; } = default!;
    [JsonPropertyName("width")]
    public int? Width { get; set; }
    [JsonPropertyName("height")]
    public int? Height { get; set; }
    [JsonPropertyName("duration_ms")]
    public int? DurationMs { get; set; }
}

public class FileUploadRequest
{
    [JsonPropertyName("Content-Disposition")]
    public string ContentDisposition { get; set; } = default!;
    [JsonPropertyName("acl")]
    public string? Acl { get; set; }
    [JsonPropertyName("policy")]
    public string Policy { get; set; } = default!;
    [JsonPropertyName("x-amz-credential")]
    public string XAmzCredential { get; set; } = default!;
    [JsonPropertyName("x-amz-algorithm")]
    public string XAmzAlgorithm { get; set; } = default!;
    [JsonPropertyName("x-amz-date")]
    public string XAmzDate { get; set; } = default!;
    [JsonPropertyName("x-amz-signature")]
    public string XAmzSignature { get; set; } = default!;
    [JsonPropertyName("key")]
    public string Key { get; set; } = default!;
    [JsonPropertyName("bucket")]
    public string? Bucket { get; set; }
    [JsonIgnore]
    public byte[] File { get; set; } = Array.Empty<byte>();
}

public class Forwarding
{
    [JsonPropertyName("original_message_id")]
    public int OriginalMessageId { get; set; } = default!;
    [JsonPropertyName("original_chat_id")]
    public int OriginalChatId { get; set; } = default!;
    [JsonPropertyName("author_id")]
    public int AuthorId { get; set; } = default!;
    [JsonPropertyName("original_created_at")]
    public DateTimeOffset OriginalCreatedAt { get; set; } = default!;
    [JsonPropertyName("original_thread_id")]
    public int? OriginalThreadId { get; set; }
    [JsonPropertyName("original_thread_message_id")]
    public int? OriginalThreadMessageId { get; set; }
    [JsonPropertyName("original_thread_parent_chat_id")]
    public int? OriginalThreadParentChatId { get; set; }
}

public class GroupTag
{
    [JsonPropertyName("id")]
    public int Id { get; set; } = default!;
    [JsonPropertyName("name")]
    public string Name { get; set; } = default!;
    [JsonPropertyName("users_count")]
    public int UsersCount { get; set; } = default!;
}

public class GroupTagRequestGroupTag
{
    [JsonPropertyName("name")]
    public string Name { get; set; } = default!;
}

public class GroupTagRequest
{
    [JsonPropertyName("group_tag")]
    public GroupTagRequestGroupTag GroupTag { get; set; } = default!;
}

public class ImportantMessageRequest
{
    [JsonPropertyName("message_id")]
    public int MessageId { get; set; } = default!;
}

public class InviteLink
{
    [JsonPropertyName("url")]
    public string Url { get; set; } = default!;
    [JsonPropertyName("expires_at")]
    public DateTimeOffset ExpiresAt { get; set; } = default!;
}

public class LinkPreviewImage
{
    [JsonPropertyName("key")]
    public string Key { get; set; } = default!;
    [JsonPropertyName("name")]
    public string Name { get; set; } = default!;
    [JsonPropertyName("size")]
    public int? Size { get; set; }
}

public class LinkPreview
{
    [JsonPropertyName("title")]
    public string Title { get; set; } = default!;
    [JsonPropertyName("description")]
    public string Description { get; set; } = default!;
    [JsonPropertyName("image_url")]
    public string? ImageUrl { get; set; }
    [JsonPropertyName("image")]
    public LinkPreviewImage? Image { get; set; }
}

public class LinkPreviewsRequest
{
    [JsonPropertyName("link_previews")]
    public Dictionary<string, LinkPreview> LinkPreviews { get; set; } = default!;
}

public class MarkChatUnreadRequest
{
    [JsonPropertyName("message_id")]
    public int? MessageId { get; set; }
}

public class MessageThread
{
    [JsonPropertyName("id")]
    public long Id { get; set; } = default!;
    [JsonPropertyName("chat_id")]
    public long ChatId { get; set; } = default!;
}

public class Message
{
    [JsonPropertyName("id")]
    public int Id { get; set; } = default!;
    [JsonPropertyName("entity_type")]
    public MessageEntityType EntityType { get; set; } = default!;
    [JsonPropertyName("entity_id")]
    public int EntityId { get; set; } = default!;
    [JsonPropertyName("chat_id")]
    public int ChatId { get; set; } = default!;
    [JsonPropertyName("root_chat_id")]
    public int RootChatId { get; set; } = default!;
    [JsonPropertyName("content")]
    public string Content { get; set; } = default!;
    [JsonPropertyName("user_id")]
    public int UserId { get; set; } = default!;
    [JsonPropertyName("created_at")]
    public DateTimeOffset CreatedAt { get; set; } = default!;
    [JsonPropertyName("url")]
    public string Url { get; set; } = default!;
    [JsonPropertyName("files")]
    public List<File> Files { get; set; } = default!;
    [JsonPropertyName("voice_content")]
    public VoiceContent? VoiceContent { get; set; }
    [JsonPropertyName("buttons")]
    public List<List<Button>>? Buttons { get; set; }
    [JsonPropertyName("widget")]
    public MessageWidget? Widget { get; set; }
    [JsonPropertyName("thread")]
    public MessageThread? Thread { get; set; }
    [JsonPropertyName("forwarding")]
    public Forwarding? Forwarding { get; set; }
    [JsonPropertyName("parent_message_id")]
    public int? ParentMessageId { get; set; }
    [JsonPropertyName("display_avatar_url")]
    public string? DisplayAvatarUrl { get; set; }
    [JsonPropertyName("display_name")]
    public string? DisplayName { get; set; }
    [JsonPropertyName("changed_at")]
    public DateTimeOffset? ChangedAt { get; set; }
    [JsonPropertyName("deleted_at")]
    public DateTimeOffset? DeletedAt { get; set; }
    [JsonPropertyName("important")]
    public bool Important { get; set; } = default!;
    [JsonPropertyName("source")]
    public MessageSource? Source { get; set; }
    [JsonPropertyName("application")]
    public MessageApplication? Application { get; set; }
}

public class MessageApplication
{
    [JsonPropertyName("id")]
    public int Id { get; set; } = default!;
    [JsonPropertyName("name")]
    public string Name { get; set; } = default!;
}

public class MessageCreateRequestFile
{
    [JsonPropertyName("key")]
    public string Key { get; set; } = default!;
    [JsonPropertyName("name")]
    public string Name { get; set; } = default!;
    [JsonPropertyName("file_type")]
    public FileType? FileType { get; set; }
    [JsonPropertyName("size")]
    public long? Size { get; set; }
    [JsonPropertyName("width")]
    public int? Width { get; set; }
    [JsonPropertyName("height")]
    public int? Height { get; set; }
    [JsonPropertyName("duration_ms")]
    public int? DurationMs { get; set; }
    [JsonPropertyName("waveform")]
    public string? Waveform { get; set; }
}

public class MessageCreateRequestMessage
{
    [JsonPropertyName("entity_type")]
    public MessageEntityType? EntityType { get; set; }
    [JsonPropertyName("entity_id")]
    public int EntityId { get; set; } = default!;
    [JsonPropertyName("content")]
    public string? Content { get; set; }
    [JsonPropertyName("files")]
    public List<MessageCreateRequestFile>? Files { get; set; }
    [JsonPropertyName("buttons")]
    public List<List<Button>>? Buttons { get; set; }
    [JsonPropertyName("widget")]
    public MessageWidgetRequest? Widget { get; set; }
    [JsonPropertyName("parent_message_id")]
    public int? ParentMessageId { get; set; }
    [JsonPropertyName("display_avatar_url")]
    public string? DisplayAvatarUrl { get; set; }
    [JsonPropertyName("display_name")]
    public string? DisplayName { get; set; }
    [JsonPropertyName("skip_invite_mentions")]
    public bool? SkipInviteMentions { get; set; }
}

public class MessageCreateRequest
{
    [JsonPropertyName("message")]
    public MessageCreateRequestMessage Message { get; set; } = default!;
    [JsonPropertyName("link_preview")]
    public bool? LinkPreview { get; set; }
}

public class MessageHistoryFile
{
    [JsonPropertyName("id")]
    public int? Id { get; set; }
    [JsonPropertyName("name")]
    public string? Name { get; set; }
    [JsonPropertyName("file_type")]
    public FileType? FileType { get; set; }
    [JsonPropertyName("size")]
    public long? Size { get; set; }
}

public class MessageHistoryMessage
{
    [JsonPropertyName("id")]
    public int Id { get; set; } = default!;
    [JsonPropertyName("chat_id")]
    public int ChatId { get; set; } = default!;
    [JsonPropertyName("thread_chat_id")]
    public int? ThreadChatId { get; set; }
    [JsonPropertyName("user_id")]
    public int UserId { get; set; } = default!;
    [JsonPropertyName("author_id")]
    public int? AuthorId { get; set; }
    [JsonPropertyName("created_at")]
    public DateTimeOffset CreatedAt { get; set; } = default!;
    [JsonPropertyName("deleted_at")]
    public DateTimeOffset? DeletedAt { get; set; }
}

public class MessageHistoryMeta
{
    [JsonPropertyName("history_is_partial")]
    public bool HistoryIsPartial { get; set; } = default!;
    [JsonPropertyName("truncated")]
    public bool Truncated { get; set; } = default!;
}

public class MessageHistoryResponse
{
    [JsonPropertyName("message")]
    public MessageHistoryMessage Message { get; set; } = default!;
    [JsonPropertyName("data")]
    public List<MessageHistoryState> Data { get; set; } = default!;
    [JsonPropertyName("meta")]
    public MessageHistoryMeta Meta { get; set; } = default!;
}

public class MessageHistoryState
{
    [JsonPropertyName("version_id")]
    public long? VersionId { get; set; }
    [JsonPropertyName("editor_id")]
    public int? EditorId { get; set; }
    [JsonPropertyName("changed_at")]
    public DateTimeOffset? ChangedAt { get; set; }
    [JsonPropertyName("action")]
    public MessageHistoryAction Action { get; set; } = default!;
    [JsonPropertyName("source")]
    public MessageHistorySource? Source { get; set; }
    [JsonPropertyName("dlp_masked")]
    public bool DlpMasked { get; set; } = default!;
    [JsonPropertyName("text")]
    public string? Text { get; set; }
    [JsonPropertyName("text_unavailable_reason")]
    public MessageTextUnavailableReason? TextUnavailableReason { get; set; }
    [JsonPropertyName("content")]
    public string? Content { get; set; }
    [JsonPropertyName("files")]
    public List<MessageHistoryFile> Files { get; set; } = default!;
}

public class MessageUpdateRequestFile
{
    [JsonPropertyName("key")]
    public string Key { get; set; } = default!;
    [JsonPropertyName("name")]
    public string Name { get; set; } = default!;
    [JsonPropertyName("file_type")]
    public FileType? FileType { get; set; }
    [JsonPropertyName("size")]
    public long? Size { get; set; }
    [JsonPropertyName("width")]
    public int? Width { get; set; }
    [JsonPropertyName("height")]
    public int? Height { get; set; }
    [JsonPropertyName("duration_ms")]
    public int? DurationMs { get; set; }
    [JsonPropertyName("waveform")]
    public string? Waveform { get; set; }
}

public class MessageUpdateRequestMessage : INullFields
{
    [JsonPropertyName("content")]
    public string? Content { get; set; }
    [JsonPropertyName("files")]
    public List<MessageUpdateRequestFile>? Files { get; set; }
    [JsonPropertyName("buttons")]
    public List<List<Button>>? Buttons { get; set; }
    [JsonPropertyName("widget")]
    public MessageWidgetRequest? Widget { get; set; }
    [JsonPropertyName("display_avatar_url")]
    public string? DisplayAvatarUrl { get; set; }
    [JsonPropertyName("display_name")]
    public string? DisplayName { get; set; }

    /// <summary>Properties to send as null: Widget. An unset property stays out of the body.</summary>
    [JsonIgnore]
    public List<string>? NullFields { get; set; }
}

public class MessageUpdateRequest
{
    [JsonPropertyName("message")]
    public MessageUpdateRequestMessage Message { get; set; } = default!;
}

public class MessageWidget
{
    [JsonPropertyName("app_id")]
    public string AppId { get; set; } = default!;
    [JsonPropertyName("name")]
    public string Name { get; set; } = default!;
    [JsonPropertyName("args")]
    public Dictionary<string, object> Args { get; set; } = default!;
    [JsonPropertyName("height")]
    public int Height { get; set; } = default!;
    [JsonPropertyName("path")]
    public string? Path { get; set; }
}

public class MessageWidgetRequest
{
    [JsonPropertyName("app_id")]
    public string AppId { get; set; } = default!;
    [JsonPropertyName("name")]
    public string Name { get; set; } = default!;
    [JsonPropertyName("args")]
    public Dictionary<string, object>? Args { get; set; }
    [JsonPropertyName("height")]
    public int? Height { get; set; }
    [JsonPropertyName("path")]
    public string? Path { get; set; }
}

public class OAuthError : Exception
{
    [JsonPropertyName("error")]
    public OAuthErrorCode Error { get; set; } = default!;
    [JsonPropertyName("error_description")]
    public string ErrorDescription { get; set; } = default!;

    public override string Message => string.IsNullOrEmpty(Error.Value) ? "oauth error" : Error.Value;
}

public class OAuthRevokeRequest
{
    [JsonPropertyName("token")]
    public string Token { get; set; } = default!;
    [JsonPropertyName("token_type_hint")]
    public OAuthTokenTypeHint? TokenTypeHint { get; set; }
    [JsonPropertyName("client_id")]
    public string? ClientId { get; set; }
    [JsonPropertyName("client_secret")]
    public string? ClientSecret { get; set; }
}

public class OAuthToken
{
    [JsonPropertyName("access_token")]
    public string AccessToken { get; set; } = default!;
    [JsonPropertyName("token_type")]
    public string TokenType { get; set; } = default!;
    [JsonPropertyName("refresh_token")]
    public string RefreshToken { get; set; } = default!;
    [JsonPropertyName("scope")]
    public string Scope { get; set; } = default!;
    [JsonPropertyName("created_at")]
    public long CreatedAt { get; set; } = default!;
}

public class OAuthTokenRequest
{
    [JsonPropertyName("grant_type")]
    public string GrantType { get; set; } = default!;
    [JsonPropertyName("code")]
    public string Code { get; set; } = default!;
    [JsonPropertyName("redirect_uri")]
    public string RedirectUri { get; set; } = default!;
    [JsonPropertyName("client_id")]
    public string? ClientId { get; set; }
    [JsonPropertyName("client_secret")]
    public string? ClientSecret { get; set; }
    [JsonPropertyName("code_verifier")]
    public string? CodeVerifier { get; set; }
}

public class OpenViewRequestView
{
    [JsonPropertyName("title")]
    public string Title { get; set; } = default!;
    [JsonPropertyName("close_text")]
    public string? CloseText { get; set; }
    [JsonPropertyName("submit_text")]
    public string? SubmitText { get; set; }
    [JsonPropertyName("blocks")]
    public List<ViewBlockUnion> Blocks { get; set; } = default!;
}

public class OpenViewRequest
{
    [JsonPropertyName("type")]
    public string Type { get; set; } = default!;
    [JsonPropertyName("trigger_id")]
    public string TriggerId { get; set; } = default!;
    [JsonPropertyName("private_metadata")]
    public string? PrivateMetadata { get; set; }
    [JsonPropertyName("callback_id")]
    public string? CallbackId { get; set; }
    [JsonPropertyName("view")]
    public OpenViewRequestView View { get; set; } = default!;
}

public class OpenViewResult
{
    [JsonPropertyName("success")]
    public bool Success { get; set; } = default!;
}

public class PachcaApp
{
    [JsonPropertyName("id")]
    public string Id { get; set; } = default!;
    [JsonPropertyName("name")]
    public string Name { get; set; } = default!;
    [JsonPropertyName("icon")]
    public string? Icon { get; set; }
    [JsonPropertyName("bot_id")]
    public long? BotId { get; set; }
    [JsonPropertyName("avatar_url")]
    public string? AvatarUrl { get; set; }
    [JsonPropertyName("listed")]
    public bool? Listed { get; set; }
    [JsonPropertyName("created_by_id")]
    public long? CreatedById { get; set; }
    [JsonPropertyName("version")]
    public int? Version { get; set; }
    [JsonPropertyName("hash")]
    public string? Hash { get; set; }
    [JsonPropertyName("created_at")]
    public DateTimeOffset? CreatedAt { get; set; }
}

public class PaginationMetaPaginate
{
    [JsonPropertyName("next_page")]
    public string NextPage { get; set; } = default!;
    [JsonPropertyName("prev_page")]
    public string? PrevPage { get; set; }
    [JsonPropertyName("has_next")]
    public bool? HasNext { get; set; }
    [JsonPropertyName("has_prev")]
    public bool? HasPrev { get; set; }
}

public class PaginationMeta
{
    [JsonPropertyName("paginate")]
    public PaginationMetaPaginate Paginate { get; set; } = default!;
}

public class ProfileUpdateRequestCustomProperty
{
    [JsonPropertyName("id")]
    public int Id { get; set; } = default!;
    [JsonPropertyName("value")]
    public string Value { get; set; } = default!;
}

public class ProfileUpdateRequestUser
{
    [JsonPropertyName("first_name")]
    public string? FirstName { get; set; }
    [JsonPropertyName("last_name")]
    public string? LastName { get; set; }
    [JsonPropertyName("phone_number")]
    public string? PhoneNumber { get; set; }
    [JsonPropertyName("nickname")]
    public string? Nickname { get; set; }
    [JsonPropertyName("department")]
    public string? Department { get; set; }
    [JsonPropertyName("title")]
    public string? Title { get; set; }
    [JsonPropertyName("time_zone")]
    public string? TimeZone { get; set; }
    [JsonPropertyName("custom_properties")]
    public List<ProfileUpdateRequestCustomProperty>? CustomProperties { get; set; }
}

public class ProfileUpdateRequest
{
    [JsonPropertyName("user")]
    public ProfileUpdateRequestUser User { get; set; } = default!;
}

public class Reaction
{
    [JsonPropertyName("user_id")]
    public int UserId { get; set; } = default!;
    [JsonPropertyName("created_at")]
    public DateTimeOffset CreatedAt { get; set; } = default!;
    [JsonPropertyName("code")]
    public string Code { get; set; } = default!;
    [JsonPropertyName("name")]
    public string Name { get; set; } = default!;
}

public class ReactionRequest
{
    [JsonPropertyName("code")]
    public string Code { get; set; } = default!;
    [JsonPropertyName("name")]
    public string? Name { get; set; }
}

public class ReadState
{
    [JsonPropertyName("status")]
    public ReadStateStatus Status { get; set; } = default!;
    [JsonPropertyName("last_read_message_id")]
    public long? LastReadMessageId { get; set; }
    [JsonPropertyName("last_message_id")]
    public long? LastMessageId { get; set; }
    [JsonPropertyName("unread_count")]
    public int? UnreadCount { get; set; }
    [JsonPropertyName("manually_unread")]
    public bool? ManuallyUnread { get; set; }
    [JsonPropertyName("has_unread_mention")]
    public bool? HasUnreadMention { get; set; }
    [JsonPropertyName("notifications_muted")]
    public bool? NotificationsMuted { get; set; }
}

public class SearchPaginationMetaPaginate
{
    [JsonPropertyName("next_page")]
    public string NextPage { get; set; } = default!;
    [JsonPropertyName("has_next")]
    public bool HasNext { get; set; } = default!;
}

public class SearchPaginationMeta
{
    [JsonPropertyName("total")]
    public int Total { get; set; } = default!;
    [JsonPropertyName("paginate")]
    public SearchPaginationMetaPaginate Paginate { get; set; } = default!;
}

public class StatusUpdateRequestStatus : INullFields
{
    [JsonPropertyName("emoji")]
    public string? Emoji { get; set; }
    [JsonPropertyName("title")]
    public string? Title { get; set; }
    [JsonPropertyName("expires_at")]
    public DateTimeOffset? ExpiresAt { get; set; }
    [JsonPropertyName("is_away")]
    public bool? IsAway { get; set; }
    [JsonPropertyName("away_message")]
    public string? AwayMessage { get; set; }

    /// <summary>Properties to send as null: ExpiresAt, AwayMessage. An unset property stays out of the body.</summary>
    [JsonIgnore]
    public List<string>? NullFields { get; set; }
}

public class StatusUpdateRequest
{
    [JsonPropertyName("status")]
    public StatusUpdateRequestStatus Status { get; set; } = default!;
}

public class SubmitViewResponseRequest
{
    [JsonPropertyName("submit_id")]
    public string SubmitId { get; set; } = default!;
    [JsonPropertyName("errors")]
    public Dictionary<string, string>? Errors { get; set; }
}

public class SubmitViewResponseResult
{
    [JsonPropertyName("success")]
    public bool Success { get; set; } = default!;
}

public class Task
{
    [JsonPropertyName("id")]
    public int Id { get; set; } = default!;
    [JsonPropertyName("kind")]
    public TaskKind Kind { get; set; } = default!;
    [JsonPropertyName("content")]
    public string Content { get; set; } = default!;
    [JsonPropertyName("due_at")]
    public DateTimeOffset? DueAt { get; set; }
    [JsonPropertyName("priority")]
    public int Priority { get; set; } = default!;
    [JsonPropertyName("user_id")]
    public int UserId { get; set; } = default!;
    [JsonPropertyName("chat_id")]
    public int? ChatId { get; set; }
    [JsonPropertyName("status")]
    public TaskStatus Status { get; set; } = default!;
    [JsonPropertyName("created_at")]
    public DateTimeOffset CreatedAt { get; set; } = default!;
    [JsonPropertyName("performer_ids")]
    public List<int> PerformerIds { get; set; } = default!;
    [JsonPropertyName("all_day")]
    public bool AllDay { get; set; } = default!;
    [JsonPropertyName("custom_properties")]
    public List<CustomProperty> CustomProperties { get; set; } = default!;
}

public class TaskCreateRequestCustomProperty
{
    [JsonPropertyName("id")]
    public int Id { get; set; } = default!;
    [JsonPropertyName("value")]
    public string Value { get; set; } = default!;
}

public class TaskCreateRequestTask
{
    [JsonPropertyName("kind")]
    public TaskKind? Kind { get; set; }
    [JsonPropertyName("content")]
    public string? Content { get; set; }
    [JsonPropertyName("due_at")]
    public DateTimeOffset? DueAt { get; set; }
    [JsonPropertyName("priority")]
    public int? Priority { get; set; }
    [JsonPropertyName("performer_ids")]
    public List<int>? PerformerIds { get; set; }
    [JsonPropertyName("chat_id")]
    public int? ChatId { get; set; }
    [JsonPropertyName("all_day")]
    public bool? AllDay { get; set; }
    [JsonPropertyName("custom_properties")]
    public List<TaskCreateRequestCustomProperty>? CustomProperties { get; set; }
}

public class TaskCreateRequest
{
    [JsonPropertyName("task")]
    public TaskCreateRequestTask Task { get; set; } = default!;
}

public class TaskUpdateRequestCustomProperty
{
    [JsonPropertyName("id")]
    public int Id { get; set; } = default!;
    [JsonPropertyName("value")]
    public string Value { get; set; } = default!;
}

public class TaskUpdateRequestTask
{
    [JsonPropertyName("kind")]
    public TaskKind? Kind { get; set; }
    [JsonPropertyName("content")]
    public string? Content { get; set; }
    [JsonPropertyName("due_at")]
    public DateTimeOffset? DueAt { get; set; }
    [JsonPropertyName("priority")]
    public int? Priority { get; set; }
    [JsonPropertyName("performer_ids")]
    public List<int>? PerformerIds { get; set; }
    [JsonPropertyName("status")]
    public TaskStatus? Status { get; set; }
    [JsonPropertyName("all_day")]
    public bool? AllDay { get; set; }
    [JsonPropertyName("done_at")]
    public DateTimeOffset? DoneAt { get; set; }
    [JsonPropertyName("custom_properties")]
    public List<TaskUpdateRequestCustomProperty>? CustomProperties { get; set; }
}

public class TaskUpdateRequest
{
    [JsonPropertyName("task")]
    public TaskUpdateRequestTask Task { get; set; } = default!;
}

public class Thread
{
    [JsonPropertyName("id")]
    public long Id { get; set; } = default!;
    [JsonPropertyName("chat_id")]
    public long ChatId { get; set; } = default!;
    [JsonPropertyName("message_id")]
    public long? MessageId { get; set; }
    [JsonPropertyName("message_chat_id")]
    public long? MessageChatId { get; set; }
    [JsonPropertyName("updated_at")]
    public DateTimeOffset UpdatedAt { get; set; } = default!;
    [JsonPropertyName("read_state")]
    public ReadState? ReadState { get; set; }
}

public class UpdateMemberRoleRequest
{
    [JsonPropertyName("role")]
    public ChatMemberRole Role { get; set; } = default!;
}

public class UploadParams
{
    [JsonPropertyName("Content-Disposition")]
    public string ContentDisposition { get; set; } = default!;
    [JsonPropertyName("acl")]
    public string? Acl { get; set; }
    [JsonPropertyName("policy")]
    public string Policy { get; set; } = default!;
    [JsonPropertyName("x-amz-credential")]
    public string XAmzCredential { get; set; } = default!;
    [JsonPropertyName("x-amz-algorithm")]
    public string XAmzAlgorithm { get; set; } = default!;
    [JsonPropertyName("x-amz-date")]
    public string XAmzDate { get; set; } = default!;
    [JsonPropertyName("x-amz-signature")]
    public string XAmzSignature { get; set; } = default!;
    [JsonPropertyName("key")]
    public string Key { get; set; } = default!;
    [JsonPropertyName("bucket")]
    public string? Bucket { get; set; }
    [JsonPropertyName("direct_url")]
    public string DirectUrl { get; set; } = default!;
}

public class User
{
    [JsonPropertyName("id")]
    public int Id { get; set; } = default!;
    [JsonPropertyName("first_name")]
    public string? FirstName { get; set; }
    [JsonPropertyName("last_name")]
    public string? LastName { get; set; }
    [JsonPropertyName("nickname")]
    public string Nickname { get; set; } = default!;
    [JsonPropertyName("email")]
    public string? Email { get; set; }
    [JsonPropertyName("phone_number")]
    public string? PhoneNumber { get; set; }
    [JsonPropertyName("department")]
    public string? Department { get; set; }
    [JsonPropertyName("title")]
    public string? Title { get; set; }
    [JsonPropertyName("role")]
    public UserRole Role { get; set; } = default!;
    [JsonPropertyName("suspended")]
    public bool Suspended { get; set; } = default!;
    [JsonPropertyName("invite_status")]
    public InviteStatus InviteStatus { get; set; } = default!;
    [JsonPropertyName("inviter_id")]
    public int? InviterId { get; set; }
    [JsonPropertyName("list_tags")]
    public List<string> ListTags { get; set; } = default!;
    [JsonPropertyName("custom_properties")]
    public List<CustomProperty> CustomProperties { get; set; } = default!;
    [JsonPropertyName("user_status")]
    public UserStatus? UserStatus { get; set; }
    [JsonPropertyName("bot")]
    public bool Bot { get; set; } = default!;
    [JsonPropertyName("sso")]
    public bool Sso { get; set; } = default!;
    [JsonPropertyName("created_at")]
    public DateTimeOffset CreatedAt { get; set; } = default!;
    [JsonPropertyName("last_activity_at")]
    public DateTimeOffset? LastActivityAt { get; set; }
    [JsonPropertyName("time_zone")]
    public string? TimeZone { get; set; }
    [JsonPropertyName("image_url")]
    public string? ImageUrl { get; set; }
}

public class UserCreateRequestCustomProperty
{
    [JsonPropertyName("id")]
    public int Id { get; set; } = default!;
    [JsonPropertyName("value")]
    public string Value { get; set; } = default!;
}

public class UserCreateRequestUser
{
    [JsonPropertyName("first_name")]
    public string? FirstName { get; set; }
    [JsonPropertyName("last_name")]
    public string? LastName { get; set; }
    [JsonPropertyName("email")]
    public string Email { get; set; } = default!;
    [JsonPropertyName("phone_number")]
    public string? PhoneNumber { get; set; }
    [JsonPropertyName("nickname")]
    public string? Nickname { get; set; }
    [JsonPropertyName("department")]
    public string? Department { get; set; }
    [JsonPropertyName("title")]
    public string? Title { get; set; }
    [JsonPropertyName("role")]
    public UserCreateRole? Role { get; set; }
    [JsonPropertyName("suspended")]
    public bool? Suspended { get; set; }
    [JsonPropertyName("list_tags")]
    public List<string>? ListTags { get; set; }
    [JsonPropertyName("chat_ids")]
    public List<int>? ChatIds { get; set; }
    [JsonPropertyName("custom_properties")]
    public List<UserCreateRequestCustomProperty>? CustomProperties { get; set; }
}

public class UserCreateRequest
{
    [JsonPropertyName("user")]
    public UserCreateRequestUser User { get; set; } = default!;
    [JsonPropertyName("skip_email_notify")]
    public bool? SkipEmailNotify { get; set; }
}

public class UserStatusAwayMessage
{
    [JsonPropertyName("text")]
    public string Text { get; set; } = default!;
}

public class UserStatus
{
    [JsonPropertyName("emoji")]
    public string Emoji { get; set; } = default!;
    [JsonPropertyName("title")]
    public string Title { get; set; } = default!;
    [JsonPropertyName("expires_at")]
    public DateTimeOffset? ExpiresAt { get; set; }
    [JsonPropertyName("is_away")]
    public bool IsAway { get; set; } = default!;
    [JsonPropertyName("away_message")]
    public UserStatusAwayMessage? AwayMessage { get; set; }
}

public class UserUpdateRequestCustomProperty
{
    [JsonPropertyName("id")]
    public int Id { get; set; } = default!;
    [JsonPropertyName("value")]
    public string Value { get; set; } = default!;
}

public class UserUpdateRequestUser
{
    [JsonPropertyName("first_name")]
    public string? FirstName { get; set; }
    [JsonPropertyName("last_name")]
    public string? LastName { get; set; }
    [JsonPropertyName("email")]
    public string? Email { get; set; }
    [JsonPropertyName("phone_number")]
    public string? PhoneNumber { get; set; }
    [JsonPropertyName("nickname")]
    public string? Nickname { get; set; }
    [JsonPropertyName("department")]
    public string? Department { get; set; }
    [JsonPropertyName("title")]
    public string? Title { get; set; }
    [JsonPropertyName("role")]
    public UserRoleInput? Role { get; set; }
    [JsonPropertyName("chat_ids")]
    public List<int>? ChatIds { get; set; }
    [JsonPropertyName("suspended")]
    public bool? Suspended { get; set; }
    [JsonPropertyName("list_tags")]
    public List<string>? ListTags { get; set; }
    [JsonPropertyName("custom_properties")]
    public List<UserUpdateRequestCustomProperty>? CustomProperties { get; set; }
}

public class UserUpdateRequest
{
    [JsonPropertyName("user")]
    public UserUpdateRequestUser User { get; set; } = default!;
}

public class VideoRoomLink
{
    [JsonPropertyName("id")]
    public long Id { get; set; } = default!;
    [JsonPropertyName("url")]
    public string Url { get; set; } = default!;
    [JsonPropertyName("external_guests_allowed")]
    public bool ExternalGuestsAllowed { get; set; } = default!;
}

public class VideoRoomLinkCreateRequest
{
    [JsonPropertyName("external_guests_allowed")]
    public bool? ExternalGuestsAllowed { get; set; }
}

public class ViewBlock
{
    [JsonPropertyName("type")]
    public string Type { get; set; } = default!;
    [JsonPropertyName("text")]
    public string? Text { get; set; }
    [JsonPropertyName("name")]
    public string? Name { get; set; }
    [JsonPropertyName("label")]
    public string? Label { get; set; }
    [JsonPropertyName("initial_date")]
    public DateTimeOffset? InitialDate { get; set; }
}

public class ViewBlockCheckboxOption
{
    [JsonPropertyName("text")]
    public string Text { get; set; } = default!;
    [JsonPropertyName("value")]
    public string Value { get; set; } = default!;
    [JsonPropertyName("description")]
    public string? Description { get; set; }
    [JsonPropertyName("checked")]
    public bool? @Checked { get; set; }
}

public class ViewBlockSelectOption
{
    [JsonPropertyName("text")]
    public string Text { get; set; } = default!;
    [JsonPropertyName("value")]
    public string Value { get; set; } = default!;
    [JsonPropertyName("description")]
    public string? Description { get; set; }
    [JsonPropertyName("selected")]
    public bool? Selected { get; set; }
}

public class ViewBlockSelectableOption
{
    [JsonPropertyName("text")]
    public string Text { get; set; } = default!;
    [JsonPropertyName("value")]
    public string Value { get; set; } = default!;
    [JsonPropertyName("description")]
    public string? Description { get; set; }
    [JsonPropertyName("checked")]
    public bool? @Checked { get; set; }
}

public class VoiceContent
{
    [JsonPropertyName("duration_ms")]
    public int DurationMs { get; set; } = default!;
    [JsonPropertyName("waveform")]
    public string Waveform { get; set; } = default!;
    [JsonPropertyName("transcript")]
    public string? Transcript { get; set; }
    [JsonPropertyName("transcript_status")]
    public VoiceTranscriptStatus? TranscriptStatus { get; set; }
}

public class WebhookEvent
{
    [JsonPropertyName("id")]
    public string Id { get; set; } = default!;
    [JsonPropertyName("event_type")]
    public string EventType { get; set; } = default!;
    [JsonPropertyName("payload")]
    public WebhookPayloadUnion Payload { get; set; } = default!;
    [JsonPropertyName("created_at")]
    public DateTimeOffset CreatedAt { get; set; } = default!;
}

public class WebhookEventsStream
{
    [JsonPropertyName("url")]
    public string Url { get; set; } = default!;
    [JsonPropertyName("expires_at")]
    public DateTimeOffset ExpiresAt { get; set; } = default!;
}

public class WebhookLink
{
    [JsonPropertyName("url")]
    public string Url { get; set; } = default!;
    [JsonPropertyName("domain")]
    public string Domain { get; set; } = default!;
    [JsonPropertyName("skip")]
    public bool Skip { get; set; } = default!;
}

public class WebhookMessageThread
{
    [JsonPropertyName("message_id")]
    public int? MessageId { get; set; }
    [JsonPropertyName("message_chat_id")]
    public int? MessageChatId { get; set; }
}

public class WebhookVideoCallMember
{
    [JsonPropertyName("user_id")]
    public int UserId { get; set; } = default!;
    [JsonPropertyName("joined_at")]
    public DateTimeOffset JoinedAt { get; set; } = default!;
    [JsonPropertyName("left_at")]
    public DateTimeOffset LeftAt { get; set; } = default!;
}

public class WebhookVideoCallThread
{
    [JsonPropertyName("id")]
    public int Id { get; set; } = default!;
    [JsonPropertyName("chat_id")]
    public int ChatId { get; set; } = default!;
    [JsonPropertyName("message_id")]
    public int? MessageId { get; set; }
    [JsonPropertyName("message_chat_id")]
    public int? MessageChatId { get; set; }
}

public class UpdateBotAvatarRequest
{
    [JsonIgnore]
    public byte[] Image { get; set; } = Array.Empty<byte>();
}

public class CreateChatResponseMeta
{
    [JsonPropertyName("not_found_member_ids")]
    public List<int> NotFoundMemberIds { get; set; } = default!;
    [JsonPropertyName("not_found_group_tag_ids")]
    public List<int> NotFoundGroupTagIds { get; set; } = default!;
}

public class UpdateChatAvatarRequest
{
    [JsonIgnore]
    public byte[] Image { get; set; } = Array.Empty<byte>();
}

public class UpdateProfileAvatarRequest
{
    [JsonIgnore]
    public byte[] Image { get; set; } = Array.Empty<byte>();
}

public class UpdateUserAvatarRequest
{
    [JsonIgnore]
    public byte[] Image { get; set; } = Array.Empty<byte>();
}

public class ListAppFunctionsResponse
{
    [JsonPropertyName("data")]
    public List<AppFunction> Data { get; set; } = new();
}

public class SearchAppFunctionsResponse
{
    [JsonPropertyName("data")]
    public List<AppFunction> Data { get; set; } = new();
}

public class ListAppsResponse
{
    [JsonPropertyName("data")]
    public List<PachcaApp> Data { get; set; } = new();
}

public class SearchAppsResponse
{
    [JsonPropertyName("data")]
    public List<PachcaApp> Data { get; set; } = new();
}

public class ListAppAudiencesResponse
{
    [JsonPropertyName("data")]
    public List<AppAudience> Data { get; set; } = new();
}

public class UpdateAppAudienceResponse
{
    [JsonPropertyName("data")]
    public List<AppAudience> Data { get; set; } = new();
}

public class ListAppBotsResponse
{
    [JsonPropertyName("data")]
    public List<AppBotConnection> Data { get; set; } = new();
}

public class ListAppConnectorsResponse
{
    [JsonPropertyName("data")]
    public List<AppConnector> Data { get; set; } = new();
}

public class ListAppFunctionContractsResponse
{
    [JsonPropertyName("data")]
    public List<AppFunctionContract> Data { get; set; } = new();
}

public class GetAppDependenciesResponse
{
    [JsonPropertyName("data")]
    public List<AppDependency> Data { get; set; } = new();
}

public class ListAppLogsResponse
{
    [JsonPropertyName("data")]
    public List<AppLogEntry> Data { get; set; } = new();
}

public class ListAppSchedulesResponse
{
    [JsonPropertyName("data")]
    public List<AppSchedule> Data { get; set; } = new();
}

public class ListAppSecretsResponse
{
    [JsonPropertyName("data")]
    public List<AppSecret> Data { get; set; } = new();
}

public class GetAuditEventsResponse
{
    [JsonPropertyName("data")]
    public List<AuditEvent> Data { get; set; } = new();
    [JsonPropertyName("meta")]
    public PaginationMeta Meta { get; set; } = default!;
}

public class ListBotsResponse
{
    [JsonPropertyName("data")]
    public List<BotResponse> Data { get; set; } = new();
    [JsonPropertyName("meta")]
    public PaginationMeta Meta { get; set; } = default!;
}

public class ListBotTokensResponse
{
    [JsonPropertyName("data")]
    public List<BotAccessToken> Data { get; set; } = new();
    [JsonPropertyName("meta")]
    public PaginationMeta Meta { get; set; } = default!;
}

public class CreateChatResponse
{
    [JsonPropertyName("data")]
    public Chat Data { get; set; } = default!;
    [JsonPropertyName("meta")]
    public CreateChatResponseMeta Meta { get; set; } = default!;
}

public class ListChatsResponse
{
    [JsonPropertyName("data")]
    public List<Chat> Data { get; set; } = new();
    [JsonPropertyName("meta")]
    public PaginationMeta Meta { get; set; } = default!;
}

public class ListMembersResponse
{
    [JsonPropertyName("data")]
    public List<User> Data { get; set; } = new();
    [JsonPropertyName("meta")]
    public PaginationMeta Meta { get; set; } = default!;
}

public class ListPinnedMessagesResponse
{
    [JsonPropertyName("data")]
    public List<Message> Data { get; set; } = new();
    [JsonPropertyName("meta")]
    public PaginationMeta Meta { get; set; } = default!;
}

public class ListCompanyBotsResponse
{
    [JsonPropertyName("data")]
    public List<CompanyBotResponse> Data { get; set; } = new();
    [JsonPropertyName("meta")]
    public PaginationMeta Meta { get; set; } = default!;
}

public class ListCompanyChatsResponse
{
    [JsonPropertyName("data")]
    public List<Chat> Data { get; set; } = new();
    [JsonPropertyName("meta")]
    public PaginationMeta Meta { get; set; } = default!;
}

public class GetMessageHistoryResponse
{
    [JsonPropertyName("data")]
    public List<MessageHistoryState> Data { get; set; } = new();
}

public class ListPropertiesResponse
{
    [JsonPropertyName("data")]
    public List<CustomPropertyDefinition> Data { get; set; } = new();
}

public class ListDraftsResponse
{
    [JsonPropertyName("data")]
    public List<Draft> Data { get; set; } = new();
    [JsonPropertyName("meta")]
    public PaginationMeta Meta { get; set; } = default!;
}

public class ListTagsResponse
{
    [JsonPropertyName("data")]
    public List<GroupTag> Data { get; set; } = new();
    [JsonPropertyName("meta")]
    public PaginationMeta Meta { get; set; } = default!;
}

public class GetTagUsersResponse
{
    [JsonPropertyName("data")]
    public List<User> Data { get; set; } = new();
    [JsonPropertyName("meta")]
    public PaginationMeta Meta { get; set; } = default!;
}

public class ListImportantMessagesResponse
{
    [JsonPropertyName("data")]
    public List<Message> Data { get; set; } = new();
    [JsonPropertyName("meta")]
    public PaginationMeta Meta { get; set; } = default!;
}

public class ListChatMessagesResponse
{
    [JsonPropertyName("data")]
    public List<Message> Data { get; set; } = new();
    [JsonPropertyName("meta")]
    public PaginationMeta Meta { get; set; } = default!;
}

public class ListReactionsResponse
{
    [JsonPropertyName("data")]
    public List<Reaction> Data { get; set; } = new();
    [JsonPropertyName("meta")]
    public PaginationMeta Meta { get; set; } = default!;
}

public class ListReadMembersResponse
{
    [JsonPropertyName("data")]
    public List<int> Data { get; set; } = new();
    [JsonPropertyName("meta")]
    public PaginationMeta Meta { get; set; } = default!;
}

public class SearchChatsResponse
{
    [JsonPropertyName("data")]
    public List<Chat> Data { get; set; } = new();
    [JsonPropertyName("meta")]
    public SearchPaginationMeta Meta { get; set; } = default!;
}

public class SearchMessagesResponse
{
    [JsonPropertyName("data")]
    public List<Message> Data { get; set; } = new();
    [JsonPropertyName("meta")]
    public SearchPaginationMeta Meta { get; set; } = default!;
}

public class SearchUsersResponse
{
    [JsonPropertyName("data")]
    public List<User> Data { get; set; } = new();
    [JsonPropertyName("meta")]
    public SearchPaginationMeta Meta { get; set; } = default!;
}

public class ListTasksResponse
{
    [JsonPropertyName("data")]
    public List<Task> Data { get; set; } = new();
    [JsonPropertyName("meta")]
    public PaginationMeta Meta { get; set; } = default!;
}

public class ListThreadsResponse
{
    [JsonPropertyName("data")]
    public List<Thread> Data { get; set; } = new();
    [JsonPropertyName("meta")]
    public PaginationMeta Meta { get; set; } = default!;
}

public class ListUsersResponse
{
    [JsonPropertyName("data")]
    public List<User> Data { get; set; } = new();
    [JsonPropertyName("meta")]
    public PaginationMeta Meta { get; set; } = default!;
}

public class GetWebhookEventsResponse
{
    [JsonPropertyName("data")]
    public List<WebhookEvent> Data { get; set; } = new();
    [JsonPropertyName("meta")]
    public PaginationMeta Meta { get; set; } = default!;
}

public class PachcaAppDataWrapper
{
    [JsonPropertyName("data")]
    public PachcaApp Data { get; set; } = default!;
}

public class AppAccessDataWrapper
{
    [JsonPropertyName("data")]
    public AppAccess Data { get; set; } = default!;
}

public class AppLimitsDataWrapper
{
    [JsonPropertyName("data")]
    public AppLimits Data { get; set; } = default!;
}

public class AppSourceDataWrapper
{
    [JsonPropertyName("data")]
    public AppSource Data { get; set; } = default!;
}

public class AppReleaseDataWrapper
{
    [JsonPropertyName("data")]
    public AppRelease Data { get; set; } = default!;
}

public class BotResponseDataWrapper
{
    [JsonPropertyName("data")]
    public BotResponse Data { get; set; } = default!;
}

public class WebhookEventsStreamDataWrapper
{
    [JsonPropertyName("data")]
    public WebhookEventsStream Data { get; set; } = default!;
}

public class BotSelfTokenResponseDataWrapper
{
    [JsonPropertyName("data")]
    public BotSelfTokenResponse Data { get; set; } = default!;
}

public class BotCreateResponseDataWrapper
{
    [JsonPropertyName("data")]
    public BotCreateResponse Data { get; set; } = default!;
}

public class BotAccessTokenDataWrapper
{
    [JsonPropertyName("data")]
    public BotAccessToken Data { get; set; } = default!;
}

public class BotSelfResponseDataWrapper
{
    [JsonPropertyName("data")]
    public BotSelfResponse Data { get; set; } = default!;
}

public class AvatarDataDataWrapper
{
    [JsonPropertyName("data")]
    public AvatarData Data { get; set; } = default!;
}

public class ChatDataWrapper
{
    [JsonPropertyName("data")]
    public Chat Data { get; set; } = default!;
}

public class ChatExportDataWrapper
{
    [JsonPropertyName("data")]
    public ChatExport Data { get; set; } = default!;
}

public class VideoRoomLinkDataWrapper
{
    [JsonPropertyName("data")]
    public VideoRoomLink Data { get; set; } = default!;
}

public class ChatReadPositionDataWrapper
{
    [JsonPropertyName("data")]
    public ChatReadPosition Data { get; set; } = default!;
}

public class MessageDataWrapper
{
    [JsonPropertyName("data")]
    public Message Data { get; set; } = default!;
}

public class CompanyDataWrapper
{
    [JsonPropertyName("data")]
    public Company Data { get; set; } = default!;
}

public class InviteLinkDataWrapper
{
    [JsonPropertyName("data")]
    public InviteLink Data { get; set; } = default!;
}

public class DraftDataWrapper
{
    [JsonPropertyName("data")]
    public Draft Data { get; set; } = default!;
}

public class GroupTagDataWrapper
{
    [JsonPropertyName("data")]
    public GroupTag Data { get; set; } = default!;
}

public class ThreadDataWrapper
{
    [JsonPropertyName("data")]
    public Thread Data { get; set; } = default!;
}

public class AccessTokenInfoDataWrapper
{
    [JsonPropertyName("data")]
    public AccessTokenInfo Data { get; set; } = default!;
}

public class UserDataWrapper
{
    [JsonPropertyName("data")]
    public User Data { get; set; } = default!;
}

public class UserStatusDataWrapper
{
    [JsonPropertyName("data")]
    public UserStatus Data { get; set; } = default!;
}

public class TaskDataWrapper
{
    [JsonPropertyName("data")]
    public Task Data { get; set; } = default!;
}
