import type { Result, ResultAsync, AppFailure } from "./result.js";
import type { http, FetchRequest } from "./http.js";
export { ok, err, Result, ResultAsync, safeTry, type AppFailure } from "./result.js";
export { http, type FetchRequest } from "./http.js";
import type { EventActor, EventMatch, IsDirect, PachcaEvents } from "./events.js";
import type { WebhookSignature } from "./webhooks.js";
import type { WidgetResult } from "./widgets.js";
import type { AppCallOptions, AppFunction, appFunction, appHandle } from "./apps.js";
import type { PachcaClientOf, SideFilesOf } from "./pachca.js";
import type {
  Audiences, BackgroundFetchEntry, CallTarget, Callers, ConnectedBot, DbDecl, FetchEntry, FetchInit, FetchResponse, FetchUrl, FilesDecl, HostOf, PachcaDecl, PachcaScope, Role, ScheduleDecl,
} from "./rights.js";
import { makeObject, v, type AnyValidator, type FieldsDef, type FileId, type Flatten, type Id, type Infer, type ObjectValidator, type PatchOf, type TypeOf, type Validator } from "./values.js";

export type {
  Addressing, ButtonClickEvent, EventMatch, MessageNewEvent, PachcaEventApplication, PachcaEvents, PachcaEventType, ViewSubmitEvent,
} from "./events.js";
export type * from "./widgets.js";
export { objectSchema, v, type FieldsDef, type FileId, type Id, type Infer, type JsonSchema, type ObjectValidator, type Validator } from "./values.js";
export type { CustomWebhookSignature, KnownWebhookSignature, WebhookService, WebhookSignature, WebhookTimestamp } from "./webhooks.js";
export { app, AppCallError, type AppCallOptions, type AppFunction, type OtherApp } from "./apps.js";
export {
  bot, type ConnectedBot, type ScheduleDecl, audience, connection, connector, type AppsDecl, type Audience, type Audiences, type CallTarget, type Callers, type Connection, type ConnectionInput,
  type ConnectionPlace, type Connector, type ConnectorInput, type DbDecl, type Declarations, type FetchEntry, type FetchBody, type FetchInit, type FetchResponse, type FetchUrl, type FilesDecl,
  type PachcaDecl, type Role, type ScopeOf,
} from "./rights.js";
export {
  PachcaError,
  type PachcaClient,
  type PachcaDownload,
  type PachcaFileInput,
  type PachcaFileMethods,
  type PachcaOp,
  type PachcaSavedFile,
  type PachcaUploadedFile,
} from "./pachca.js";

/** Контракты приложений из `apps.ts` по id: их записывает `npx pachca-app check` в `_generated/apps.ts`. */
export interface AppContracts {}

/**
 * Подсказки полей с действующими лимитами платформы: их пишет в `_generated/server.ts` команда `npx pachca-app check`. `T` это тип
 * самого поля.
 */
export interface LimitHints<T> {}
/** Те же поля без чисел, пока `_generated` нет. */
interface PlainHints<T> {
  args: {
    /** Вход функции: из этих полей выводятся типы `args` обработчика. */
    args: T;
  };
  returns: {
    /** Итог функции. */
    returns: T;
  };
  handler: { handler: T };
  jobHandler: { handler: T };
  delay: JobDelay;
  fetch: {
    /** Запрос к хосту из `fetch` функции. */
    readonly fetch: T;
  };
}
// Поле объявлено в одном месте целиком: у поля, собранного из двух объявлений, редактор показывает подсказку не всегда.
type Hinted<K extends keyof PlainHints<unknown>, T = never> = K extends keyof LimitHints<T> ? LimitHints<T>[K] : PlainHints<T>[K];

export type IndexMap = Record<string, readonly string[]>;

export interface Table<F extends FieldsDef = FieldsDef, I extends IndexMap = IndexMap> {
  readonly _fields: F;
  readonly _indexes: I;
  /** Индекс по полям, в порядке из списка: по нему запрос берёт строки, если задать равенства по началу списка. */
  index<const N extends string, const K extends readonly (keyof Infer<F> & string)[]>(
    name: N,
    fields: K
  ): Table<F, I & { [P in N]: K }>;
}

export function defineTable<const F extends FieldsDef>(fields: F): Table<F, {}> {
  const make = (indexes: IndexMap): Table<F, any> => ({
    _fields: fields,
    _indexes: indexes,
    index: (name, cols) => make({ ...indexes, [name]: cols }),
  });
  return make({});
}

export type Tables = Record<string, Table<any, any>>;
export interface Schema<T extends Tables = Tables> {
  readonly tables: T;
}

/**
 * Запуски заданий. Таблицу ведёт платформа, поэтому состояние задания читается живым запросом:
 * `ctx.db.query("_scheduled").withIndex("by_state", q => q.eq("state", "pending"))`. Записать в неё напрямую нельзя.
 * `state`: pending до начала, running до конца всего задания (и пока оно ждёт отложенный шаг или вложенное задание), затем
 * success, failed или canceled. `phase` до конца задания: waiting ждёт своего срока, срока отложенного шага или вложенное
 * задание, ready ждёт места в очереди, running обработчик работает. `step` текущий шаг, у входа поля нет. `runAt`, `startedAt` и
 * `finishedAt` в миллисекундах. `as` это исполнитель, `user` сотрудник или `bot` бот приложения. `initiatorId` это id сотрудника,
 * который запустил задание, и у задания от бота тоже, у вебхука и расписания из кода поля нет.
 * `result` это JSON возвращённого значения (`JSON.parse`) после `success`, `error` и `errorCode` это текст и код отказа после
 * `failed`.
 */
const scheduledTable = defineTable({
  fn: v.string(),
  args: v.string(),
  as: v.string(),
  initiatorId: v.optional(v.string()),
  scheduleId: v.optional(v.string()),
  runAt: v.number(),
  startedAt: v.optional(v.number()),
  state: v.string(),
  step: v.optional(v.string()),
  phase: v.optional(v.string()),
  result: v.optional(v.string()),
  error: v.optional(v.string()),
  errorCode: v.optional(v.string()),
  finishedAt: v.optional(v.number()),
}).index("by_state", ["state", "runAt"]).index("by_schedule", ["scheduleId", "runAt"]);

export const defineSchema = <T extends Tables>(tables: T): Schema<T & { _scheduled: typeof scheduledTable }> => {
  for (const [name, table] of Object.entries(tables)) {
    if (name.startsWith("_")) throw new Error(`таблица ${name}: имена на «_» зарезервированы платформой`);
    // Псевдонимы rowid: SQLite не создаёт столбец с таким именем, и загрузка версии отклоняется
    const reserved = Object.keys(table._fields).find((f) => /^(rowid|oid|_rowid_)$/i.test(f));
    if (reserved) throw new Error(`${name}.${reserved}: имя поля зарезервировано в SQLite, переименуйте его`);
  }
  return { tables: { ...tables, _scheduled: scheduledTable } };
};

type TableName<S extends Schema> = keyof S["tables"] & string;
type FieldsOf<S extends Schema, N extends TableName<S>> = S["tables"][N]["_fields"];
type IndexesOf<S extends Schema, N extends TableName<S>> = S["tables"][N]["_indexes"];

export type Doc<S extends Schema, N extends TableName<S>> = Flatten<
  { _id: Id<N>; _creationTime: number } & Infer<FieldsOf<S, N>>
>;

/** Поля документа таблицы `N`: поля из схемы и системные `_id`, `_creationTime`. */
export type DocFields<S extends Schema, N extends TableName<S>> = FieldsOf<S, N> & {
  readonly _id: Validator<Id<N>, false>;
  readonly _creationTime: Validator<number, false>;
};

/**
 * Документ таблицы как значение `v`: поля таблицы и системные `_id`, `_creationTime`. Для
 * `returns` и аргументов, которые возвращают и принимают документы целиком: `returns: v.array(doc(schema, "tasks"))`.
 * Документ с добавочными полями собирают из `.fields`: `v.object({ ...doc(schema, "tasks").fields, ownerName: v.string() })`.
 */
export function doc<S extends Schema, N extends TableName<S>>(schema: S, table: N): ObjectValidator<DocFields<S, N>> {
  const t = schema.tables[table];
  if (!t) throw new Error(`doc: таблицы ${table} нет в схеме`);
  return makeObject({ _id: v.id(table), _creationTime: v.number(), ...t._fields } as DocFields<S, N>);
}


/**
 * Равенства по началу списка полей индекса, по порядку: `q.eq("a", x).eq("b", y)` для индекса `["a", "b"]`.
 * Значение не может быть `undefined`. Если поле необязательное, проверьте его значение до запроса.
 */
export interface IndexRange<D, K extends readonly string[]> {
  eq<F extends K[0] & keyof D>(
    field: F,
    value: Exclude<D[F], undefined>
  ): IndexRange<D, K extends readonly [unknown, ...infer R extends readonly string[]] ? R : K>;
}
export interface OrderedQuery<D> {
  order(direction: "asc" | "desc"): OrderedQuery<D>;
  collect(): ResultAsync<D[], never>;
  take(n: number): ResultAsync<D[], never>;
  first(): ResultAsync<D | null, never>;
}
export interface QueryBuilder<D, I extends IndexMap> extends OrderedQuery<D> {
  withIndex<N extends keyof I & string>(
    name: N,
    range?: (q: IndexRange<D, I[N]>) => IndexRange<D, any>
  ): OrderedQuery<D>;
}

// Функция вида `(x: T) => void` делает тип контравариантным по `T`: поэтому `ctx` с правами шире подходит хелперу с правами уже.
/** Метки прав в типах `ctx`, в значении их нет: `ctx` с правами шире подходит хелперу с правами уже, а наоборот не компилируется. */
declare const tablesRight: unique symbol;
declare const writesRight: unique symbol;


/** Чтение таблиц `T` (по умолчанию всех): в функции это таблицы из её `db`. */
export interface DbReader<S extends Schema, T extends TableName<S> = TableName<S>> {
  readonly [tablesRight]?: (table: T) => void;
  query<N extends T>(table: N): QueryBuilder<Doc<S, N>, IndexesOf<S, N>>;
  get<N extends T>(table: N, id: Id<N>): ResultAsync<Doc<S, N> | null, never>;
}
/** Чтение таблиц `T` и запись в таблицы `W` из `db.write`. */
export interface DbWriter<S extends Schema, T extends TableName<S> = TableName<S>, W extends TableName<S> = T> extends DbReader<S, T> {
  readonly [writesRight]?: (table: W) => void;
  insert<N extends W>(table: N, doc: Infer<FieldsOf<S, N>>, options?: WriteOptions): Operation<Id<N>>;
  /** Меняет названные поля. Необязательное поле очищает только `null`: `undefined` и пропущенное поле оставляют прежнее значение. */
  patch<N extends W>(table: N, id: Id<N>, fields: PatchOf<FieldsOf<S, N>>, options?: WriteOptions): Operation<null>;
  delete<N extends W>(table: N, id: Id<N>, options?: WriteOptions): Operation<null>;
}

/**
 * Через что сотрудник вызвал функцию внешнего API (`/api` на хосте приложения), по данным Пачки о его токене. Для
 * информации и привязки действий в интерфейсе, не для доступа: доступ проверяет платформа по `callers` и `audiences`.
 * - `cli`: CLI Пачки;
 * - `agent`: ИИ-агент, OAuth-клиент с документом на домене `domain` (домен проверен, имя из документа);
 * - `app`: другое приложение Пачки `id`;
 * - `oauth`: OAuth-приложение `id` с названием `name`;
 * - `token`: личный токен без OAuth.
 */
export type Via =
  | { readonly kind: "cli" }
  | { readonly kind: "agent"; readonly domain: string; readonly name: string }
  | { readonly kind: "app"; readonly id: string }
  | { readonly kind: "oauth"; readonly id: string; readonly name: string }
  | { readonly kind: "token" };

/**
 * Сотрудник, от имени которого работает функция: вызвал её с экрана или через внешний API, запустил задание, нажал кнопку,
 * отправил форму или обратился к боту в чате. У вебхуков, фоновых событий и заданий бота сотрудника нет: `ctx.actor` там `null`.
 */
export interface Actor {
  /** id сотрудника в Пачке. */
  readonly id: string;
  /** Роль в компании: `owner`, `admin`, `user`, `multi_guest` или `guest`. */
  readonly role: Role;
  /**
   * Аудитории приложения, в которые сотрудник входит сейчас (имена экспортов `audience`): чтобы интерфейс прятал недоступное.
   * Доступ к функции всё равно проверяет платформа по `audiences` её объявления.
   */
  readonly audiences: readonly string[];
  /** Через что вызвана функция внешнего API, `null` у вызова с экрана приложения. */
  readonly via: Via | null;
}


type Operation<T> = ResultAsync<T, AppFailure>;
type Returned<T> = Result<T, AppFailure> | PromiseLike<Result<T, AppFailure>> | ResultAsync<T, AppFailure>;
type ValueOf<T> = T extends { readonly value: infer V } ? V extends void ? null : V : never;

/** По умолчанию отказ записи отменяет всю транзакцию. */
export interface WriteOptions {
  readonly rollback?: boolean;
}

export const FUNCTION_KINDS = ["query", "mutation", "action", "webhook", "pachcaEvent", "job", "widget"] as const;
export type FunctionKind = (typeof FUNCTION_KINDS)[number];

interface Def<K extends FunctionKind, A, R> {
  readonly kind: K;
  /** Описание аргументов и результата: платформа проверяет по нему вызов и ответ, `A` и `R` выведены из него. */
  readonly args: FieldsDef;
  readonly returns?: AnyValidator;
  readonly _value: R;
  readonly handler: (ctx: never, args: A) => Returned<R>;
}
export type QueryDef<A = any, R = any> = Def<"query", A, R>;
export type MutationDef<A = any, R = any> = Def<"mutation", A, R>;
export type ActionDef<A = any, R = any> = Def<"action", A, R>;
/** Обработчик входящего вебхука внешнего сервиса (`webhook`). Клиенту и другим функциям недоступен. */
export interface WebhookDef<B = string> extends Def<"webhook", WebhookRequest<B>, unknown> {
  /** Описание тела (`body`): платформа разбирает JSON и проверяет его до запуска обработчика. */
  readonly body?: AnyValidator;
  /** Синхронная проверка адреса при подключении сервиса. */
  readonly verify?: (req: WebhookVerifyRequest) => Result<WebhookVerifyReply | null, AppFailure>;
  /** Ответ сервису на принятый запрос. */
  readonly reply?: WebhookReply;
}
/** Обработчик события Пачки (`pachcaEvent`). Клиенту и другим функциям недоступен. */
export interface PachcaEventDef<M extends EventMatch = EventMatch> extends Def<"pachcaEvent", PachcaEvents[M["event"]], unknown> {
  readonly match: M;
}
/** Обработчик задания: `action` работает с внешними сервисами, `mutation` это транзакция в базе приложения. */
export type HandlerType = "action" | "mutation";
/** Задание (`job`): долгая работа со статусом и результатом. `A` и `R` это аргументы входа и итог всего задания. */
export interface JobDef<A = any, R = any> extends Def<"job", A, R> {
  readonly type: HandlerType;
}

/** Виджет в сообщении: блоки для того, кто смотрит (`widget`). */
export type WidgetDef<A = any> = Def<"widget", A, WidgetResult>;

/** Где в запросе лежит идентификатор события сервиса: заголовок или путь в JSON-теле. */
export type WebhookId = { header: string; json?: undefined } | { json: string; header?: undefined };

/** Проверка вебхука: подпись, список адресов (адреса и сети CIDR) или оба. Хотя бы одно обязательно. */
export type WebhookAuth = (
  | { signature: WebhookSignature; allow?: readonly string[] }
  | { signature?: undefined; allow: readonly [string, ...string[]] }
) & {
  /**
   * Где идентификатор события сервиса: `{ header: "X-Event-Id" }` или `{ json: "data.event.id" }` (путь по ключам тела,
   * строка или число). Повтор с тем же идентификатором отбрасывается сутки; без `id` по хэшу тела, и два одинаковых законных
   * события (одинаковая оплата) склеиваются. Заголовок подписан, только если `{id}` входит в `signed`, иначе его подменит
   * тот, кто перехватил запрос; id в теле подписан всегда. У сервисов из `signature.from` SDK задаёт `id` сам, если знает его.
   */
  id?: WebhookId;
};

/** Запрос внешнего сервиса, уже проверенный платформой (подпись, список адресов, повтор). */
export interface WebhookRequest<B = string> {
  readonly method: string;
  /** Заголовки в нижнем регистре. `cookie`, `authorization` и `x-token` платформа не передаёт. */
  readonly headers: Readonly<Record<string, string>>;
  readonly query: Readonly<Record<string, string>>;
  /** Тело как строка (до 32 КБ). Если в `webhook` задано `body`, то уже разобранный и проверенный объект. */
  readonly body: B;
}

/**
 * Ответ сервису на принятый запрос и на его повтор: статус, тип и тело. Без `reply` платформа отвечает 200 и `{"ok":true}`.
 * Отказы (подпись, адрес, тело, частота) остаются ответами платформы. Ответ статичный: обработчик выполняется позже, его
 * результат сервис не получает. Тело до 1 КБ; объект уходит как JSON, строка как текст, если `type` не задан.
 */
export type WebhookReply =
  | { readonly status: 204; readonly type?: undefined; readonly body?: undefined }
  | {
      readonly status?: 200 | 201 | 202;
      /** `text` (text/plain), `json` (application/json) или `xml` (application/xml). Без `type` строка это `text`, объект `json`. */
      readonly type?: "text" | "json" | "xml";
      readonly body?: string | { readonly [key: string]: unknown } | readonly unknown[];
    };

/** Запрос, по которому `verify` решает, проверочный ли он. Тело как строка. */
export interface WebhookVerifyRequest {
  readonly method: string;
  readonly headers: Readonly<Record<string, string>>;
  readonly query: Readonly<Record<string, string>>;
  readonly body: string;
}
/** Ответ сервису на проверочный запрос: платформа отдаёт его сразу, обработчик не запускается и повтор не запоминается. */
export interface WebhookVerifyReply {
  readonly status?: number;
  /** Строка отдаётся текстом, всё остальное как JSON. */
  readonly body: string | object;
}

/** Имя функции за ссылкой `internal.reports.save` или строкой. */
type NameOf<E> = E extends { readonly _name: infer N extends string } ? N : E extends string ? E : never;
type ItemsOf<D, K extends string> = D extends { readonly [P in K]: readonly (infer E)[] } ? E : never;

/**
 * Ровно одно поле времени. `delay` и `interval` в миллисекундах, `at` момент в миллисекундах от начала эпохи, `cron` пять
 * полей в UTC. `expiresAt` у разового запуска: не начался до этого момента, значит уже не начнётся.
 */
export type ScheduleTime =
  | { delay: number; at?: never; interval?: never; cron?: never; expiresAt?: number }
  | { at: number; delay?: never; interval?: never; cron?: never; expiresAt?: number }
  | { interval: number; at?: never; delay?: never; cron?: never; expiresAt?: never }
  | { cron: string; at?: never; delay?: never; interval?: never; expiresAt?: never };

/** Расписание из `ctx.schedules.list()` и его последний запуск, без аргументов и результатов. Времена в миллисекундах. */
export interface ScheduleInfo {
  readonly id: string;
  readonly name: string;
  /** Задание, которое запускает расписание: `"модуль.функция"`. */
  readonly handler: string;
  readonly as: "user" | "bot";
  /** Сотрудник, чьё действие создало расписание, как `ctx.actor.id`. `null` у расписания из кода, вебхука и цепочки без сотрудника. */
  readonly initiatorId: string | null;
  /**
   * `active` ждёт срока, `paused` приостановлено, `consent_required` ждёт согласия сотрудника на права задания, `done` разовое
   * расписание отработало, `canceled` отменено.
   */
  readonly state: "active" | "paused" | "consent_required" | "done" | "canceled";
  readonly at?: number;
  readonly delay?: number;
  readonly interval?: number;
  readonly cron?: string;
  readonly expiresAt?: number;
  /** Следующий срок. */
  readonly nextAt?: number;
  readonly run?: {
    readonly id: number;
    readonly state: "pending" | "running" | "success" | "failed" | "canceled";
    /** Чем занят незаконченный запуск: `waiting` ждёт срока или вложенное задание, `ready` ждёт места в очереди, `running` работает. */
    readonly phase: "running" | "ready" | "waiting" | null;
    /** Текущий шаг, `null` у входа. */
    readonly step: string | null;
    readonly scheduledAt: number;
    readonly startedAt?: number;
  };
  readonly error?: string;
}
/** Расписание из `ctx.schedules.get(id)`: ещё и аргументы, с которыми оно запускает задание. */
export interface ScheduleDetails<A = unknown> extends ScheduleInfo {
  readonly args: A;
}

/** Задание, которое запускает расписание: ссылка или имя из `schedules`. Задание с правами сотрудника боту не поручить. */
type ScheduleHandler<A, N extends string, Side extends "user" | "bot"> =
  | (FunctionRef<"job", A, unknown, N> & (Side extends "bot" ? { readonly _needsUser?: false } : {}))
  | N;
type ScheduleTarget<N extends string, A, Side extends "user" | "bot"> = ScheduleTime & {
  /** Название расписания: его видят сотрудник и администратор. */
  name: string;
  /** От чьего имени работает задание: сотрудник, который сейчас вызвал функцию, или бот приложения. */
  as: Side;
  handler: ScheduleHandler<A, N, Side>;
  args: NoInfer<A>;
  /** Повтор с тем же ключом вернёт id уже созданного расписания. */
  idempotencyKey?: string;
};
type ScheduleInput<User, Bot, A> = ScheduleTarget<NameOf<User>, A, "user"> | ScheduleTarget<NameOf<Bot>, A, "bot">;

/** Расписание, которое поставляется с кодом. Экспорт модуля `server/`, работает от бота приложения. */
export function cron<A>(input: {
  /** Название расписания: его видят администраторы. */
  name: string;
  as: "bot";
  handler: ScheduleHandler<A, string, "bot">;
  args: NoInfer<A>;
} & ({ /** Пять полей в UTC: минута, час, день месяца, месяц, день недели. */ cron: string; interval?: never } | { /** Период в миллисекундах. */ interval: number; cron?: never })) {
  return { ...input, handler: typeof input.handler === "string" ? input.handler : input.handler._name, kind: "cron" as const };
}

declare const scheduleRights: unique symbol;
type Granted<E> = { readonly [N in NameOf<E>]: true };
interface SchedulesList {
  /** Личные расписания сотрудника, от имени которого работает функция. Без сотрудника расписания бота приложения. */
  list(): Operation<readonly ScheduleInfo[]>;
  /**
   * Расписание из тех же, что в `list`, с аргументами. `null`, если его нет или оно чужое.
   * Ссылка на задание задаёт тип `args`. Если расписание запускает другое задание или сохранённые аргументы не подходят под
   * его `args`, вызов возвращает `err` с кодом `platform_incompatible`.
   */
  get<A>(id: string, handler: FunctionRef<"job", A, unknown>): Operation<ScheduleDetails<A> | null>;
  /**
   * Расписание из тех же, что в `list`, с аргументами. `null`, если его нет или оно чужое. Без ссылки на задание тип `args`
   * неизвестен.
   */
  get(id: string): Operation<ScheduleDetails | null>;
}
/**
 * Меняет расписания того, от чьего имени работает функция: сотрудника или, если его нет, бота. На чужое ответ `false`, как на
 * расписание, которого нет. Расписание бота для сотрудника чужое, даже если он сам его создал: выключатель и срок такой работы
 * храните в базе, а задание пусть сверяет их перед отправкой.
 */
interface SchedulesStop {
  /** Останавливает будущие запуски и снимает ожидающий. Начатый запуск завершится сам. `false`, если расписания нет или оно чужое. */
  pause(id: string): Operation<boolean>;
  /** Отменяет расписание окончательно, вместе с текущим запуском. `false`, если расписания нет или оно чужое. */
  cancel(id: string): Operation<boolean>;
}
interface SchedulesManage<User, Bot> extends SchedulesStop {
  readonly [scheduleRights]: { readonly user: Granted<User>; readonly bot: Granted<Bot> };
  /** Создаёт расписание и возвращает его id. Запустить сразу: `delay: 0`. */
  create<A>(input: ScheduleInput<User, Bot, A>, options?: WriteOptions): Operation<string>;
  /** Меняет расписание: id, исполнитель и ключ повтора остаются. `false`, если расписания нет или оно чужое. */
  update<A>(id: string, input: ScheduleInput<User, Bot, A>): Operation<boolean>;
  /** Возобновляет со следующего срока, пропущенное не повторяется. Разовое, чей срок прошёл на паузе, закончится без запуска. */
  resume(id: string): Operation<boolean>;
}
/**
 * Что функция делает с расписаниями: `read` только читает (запрос и виджет), `stop` приостанавливает и отменяет (задание),
 * `manage` ещё создаёт, меняет и возобновляет.
 */
type SchedulesMode = "read" | "stop" | "manage";
/** `ctx.schedules` по `schedules`: чтение расписаний объявляют отдельно, `schedules: { list: true }`. */
export type SchedulesCtx<Sch, Mode extends SchedulesMode> =
  (Mode extends "manage" ? { readonly schedules: SchedulesManage<ItemsOf<Sch, "user">, ItemsOf<Sch, "bot">> } : Mode extends "stop" ? { readonly schedules: SchedulesStop } : {}) &
  (Sch extends { readonly list: true } ? { readonly schedules: SchedulesList } : {});

declare const jobNext: unique symbol;
declare const jobCall: unique symbol;
/** Переход к шагу задания. Он происходит, когда обработчик вернул его: `return ctx.job.next("save", args)`. */
export interface JobNext {
  readonly [jobNext]: true;
}
/**
 * Вложенное задание, `R` его итог. Оно запускается, когда обработчик вернул его сам или в поле аргументов `ctx.job.next`: шаг
 * получит в этом поле готовый результат.
 */
export interface JobCall<R> {
  readonly [jobCall]: R;
}
/** Что возвращает обработчик задания: итог, переход к шагу или вложенное задание с таким же итогом. */
export type JobOutcome<R> = Result<R, AppFailure> | JobNext | JobCall<R>;
/** Аргументы шага: значения или вложенное задание на месте одного из полей. */
type NextArgs<A> = { [K in keyof A]: A[K] | (Extract<A[K], { isOk(): boolean }> extends never ? never : JobCall<ValueOf<A[K]>>) };
export interface JobDelay {
  /** Не раньше чем через столько миллисекунд, по умолчанию 0. Ожидание входит в общий срок задания. */
  readonly delay?: number;
}

declare const appJob: unique symbol;
/** Задание другого приложения. Вызвать его напрямую нельзя, это цель для `ctx.job.call` в своём `job`. */
export interface AppJob<A, R> {
  readonly [appJob]: { readonly args: A; readonly result: R };
}

/** Текущий запуск задания. Времена в миллисекундах. */
export interface JobInfo {
  /** Номер запуска, как `_id` в таблице `_scheduled`. */
  readonly id: number;
  /** Расписание, которое породило запуск. */
  readonly scheduleId: string;
  /** Имя шага, `null` у входа. */
  readonly step: string | null;
  /** Номер перехода: при возврате в тот же шаг он новый, при повторе попытки прежний. */
  readonly stepId: string;
  /** Номер попытки, с 1. */
  readonly attempt: number;
  /** Плановое время запуска. */
  readonly scheduledAt: number;
  /** Когда запуск начался на самом деле. */
  readonly startedAt: number;
  /** Крайний срок всего запуска вместе с шагами и вложенными заданиями. */
  readonly deadline: number;
}

/** `ctx.job`: текущий запуск, переход к шагам `Steps` и вызов вложенных заданий из `calls` и `apps`. */
export interface JobCtx<Steps, Calls extends string, Hosts extends string = never> extends JobInfo {
  /** Переход к шагу этого задания: `return ctx.job.next("save", args)`. Без `return` ничего не происходит. */
  next<N extends keyof Steps & string>(step: N, args: Steps[N] extends FieldsDef ? NextArgs<Infer<Steps[N]>> : never, options?: Hinted<"delay">): JobNext;
  /**
   * Вложенное задание: `return ctx.job.call(internal.reports.collect, args)` или одно поле в аргументах `ctx.job.next`. Цель это
   * ссылка из `calls` или `ctx.apps(crmApp).user.sales.collect` из `apps`.
   */
  call(target: [Hosts] extends [never] ? never : typeof http.fetch, request: FetchRequest, options?: Hinted<"delay">): JobCall<FetchResponse>;
  call(target: import("./pachca.js").PachcaFileMethods["saveFile"], args: Parameters<typeof target>[0], options?: Hinted<"delay">): JobCall<import("./pachca.js").PachcaSavedFile>;
  call(target: import("./pachca.js").PachcaFileMethods["uploadFile"], uuid: string, options?: Hinted<"delay">): JobCall<import("./pachca.js").PachcaUploadedFile>;
  call<A, R>(job: FunctionRef<"job", A, R, Calls> | AppJob<A, R>, args: NoInfer<A>, options?: Hinted<"delay">): JobCall<R>;
}

/**
 * Сессия загрузки файла: её возвращает `ctx.files.generateUploadUrl`, а функция загрузки отдаёт как есть. Поля сессии
 * читают `pachca.files.upload` и `pachca.download`.
 */
export interface UploadSession {
  readonly uploadUuid: FileId;
  // PUT multipart на origin приложения (часть `file`), токен запуска в `Authorization`.
  readonly uploadUrl: string;
  // Порядок, в котором клиент пробует способы; следующий пробуется, если предыдущий не удался.
  readonly strategy: readonly ("presigned_upload" | "upload_url")[];
  readonly presignedUpload?: {
    // Подписаны Content-Type, Content-Length и If-None-Match: * (объект пишется один раз, повтор получает 412).
    readonly url: string;
    readonly method: "PUT";
    // Заголовки PUT, передаются как есть.
    readonly headers: Readonly<Record<string, string>>;
    readonly expiresAt: string;
    // `POST` сюда подтверждает загрузку.
    readonly completeUrl: string;
  };
  /** Только у временного файла (`temporary: true`): адрес скачивания, как `ctx.files.url(id, { download: true })`. */
  readonly downloadUrl?: string;
}

/** Что известно о загруженном файле. */
export interface FileMetadata {
  readonly uuid: FileId;
  readonly name: string;
  readonly size: number;
  /** Тип без параметров, как заявлен при создании сессии. */
  readonly contentType: string;
  /** id пользователя, который загрузил файл. */
  readonly owner: string;
  readonly createdAt: number;
}

/** Файлы приложения: чтение. */
export interface FilesReader {
  /**
   * Подписанный короткоживущий адрес файла на origin приложения (`/_files/<uuid>?sig=…&exp=…`, живёт 10–20 минут): его можно
   * положить в `<img src>`. Картинки отдаются как есть, остальное как `attachment`. Одно окно времени даёт один и тот же адрес.
   * `{ download: true }` даёт адрес для `pachca.download`: по нему и картинки отдаются как `attachment`.
   */
  url(id: FileId | string, options?: { download?: boolean }): Operation<string>;
  /** Описание загруженного файла этого приложения; `null`, если нет такого или загрузка не подтверждена. */
  metadata(id: FileId | string): Operation<FileMetadata | null>;
}

/** Файлы приложения: запись. Размер файла и квота компании ограничены платформой. */
export interface FilesWriter extends FilesReader {
  // С `checksum` в сессии остаётся только способ `upload_url`.
  /**
   * Открывает сессию загрузки для пользователя `ctx.actor` (без пользователя отказ). Размер и тип заявляются сразу и
   * проверяются при загрузке: `size` не больше лимита файла (413), имя без перевода строки и разделителей пути, `contentType` вида
   * `type/subtype`, `checksum` это SHA-256 в hex. Из мутации сессия входит в её транзакцию.
   * `temporary: true` открывает временный файл для `pachca.download(via, blob)`: он живёт час, занимает квоту, в `v.file()`
   * не записывается. Вызывается из функции загрузки, которую экран передаёт в `pachca.files.upload` и `pachca.download`.
   */
  generateUploadUrl(input: { filename: string; size: number; contentType: string; checksum?: string; temporary?: boolean }): Operation<UploadSession>;
  /** Удаляет файл: место в квоте освобождается сразу. Откат мутации возвращает файл. */
  delete(id: FileId | string): Operation<null>;
}

/**
 * Приложение, в котором выполняется код. Одна сборка работает в любом приложении (например, в тестовом и в рабочем), поэтому id
 * и ссылку не пишите в код, берите отсюда.
 */
export interface AppInfo {
  /** id приложения в Пачке: 12 символов `[0-9a-z]`. */
  readonly id: string;
  /** Ссылка, которая открывает приложение в Пачке (`https://app.pachca.com/app/<id>`), например для кнопки в сообщении бота. */
  readonly url: string;
}

/** То, что есть у каждой функции. */
export interface BaseCtx<Actor_ = Actor | null> {
  /** Сотрудник, от имени которого работает функция. У вебхуков, фоновых событий и заданий бота его нет. */
  readonly actor: Actor_;
  readonly app: AppInfo;
}

type ListOf<D, K extends string> = D extends { readonly [P in K]: readonly (infer E extends string)[] } ? E : never;
type Present<T> = [T] extends [never] ? false : true;

/** `ctx.db` по `db`: чтение таблиц из `read` и `write`, запись в таблицы из `write`. Без `db` его нет. */
export type DbCtx<S extends Schema, Db> =
  Present<ListOf<Db, "write">> extends true
    ? { readonly db: DbWriter<S, (ListOf<Db, "read"> | ListOf<Db, "write">) & TableName<S>, ListOf<Db, "write"> & TableName<S>> }
    : Present<ListOf<Db, "read">> extends true
      ? { readonly db: DbReader<S, ListOf<Db, "read"> & TableName<S>> }
      : {};

/** `ctx.files` по `files`. */
export type FilesCtx<F> = Present<F> extends false ? {} : [F] extends ["write"] ? { readonly files: FilesWriter } : [F] extends ["read"] ? { readonly files: FilesReader } : {};

/** Имена из `calls`, которые вызывают `ctx.runQuery` и `ctx.runMutation`: задания зовут через `ctx.job.call`. */
type RunNames<C> = C extends FunctionRef<"job", any, any> ? never : NameOf<C>;
/** `ctx.runQuery` и `ctx.runMutation` по `calls`. */
export type CallsCtx<C> = Present<RunNames<C>> extends false
  ? {}
  : {
      runQuery<A, R>(ref: FunctionRef<"query", A, R, RunNames<C>>, args: A): Operation<R>;
      /** Действие не пишет в базу напрямую: оно вызывает мутации. */
      runMutation<A, R>(ref: FunctionRef<"mutation", A, R, RunNames<C>>, args: A): Operation<R>;
    };

/** `ctx.fetch` по `fetch`: только `https://` на объявленные хосты, в том числе хосты коннекторов. Ключ подключения и токен сотрудника платформа добавит сама. */
export type FetchCtx<F> =
  Present<HostOf<F>> extends false ? {} : Hinted<"fetch", (url: FetchUrl<HostOf<F>>, init?: FetchInit) => Operation<FetchResponse>>;

/**
 * `ctx.pachca` по `pachca`: `bot` от бота приложения, `user` от имени пользователя (после его согласия). Методы и типы из
 * открытой спецификации, поля в camelCase, аргументы как в API (`{ path, query, body }`), ответ целиком (`{ data }`, у
 * списков `{ data, meta }`). Метод без скоупа в объявлении не компилируется. Ошибка Пачки это `PachcaError`.
 * `stub`: метод без скоупа остаётся заглушкой с подсказкой, `pick`: его нет (для хелперов, `Ctx<…>`).
 */
export type PachcaCtx<Api, P, Mode extends "stub" | "pick" = "stub", Fl = never> =
  Present<ListOf<P, "bot"> | ListOf<P, "user"> | AsNames<P>> extends false
    ? {}
    : {
        readonly pachca: AsClient<Api, P, Mode, Fl> & (Present<ListOf<P, "bot">> extends true ? { readonly bot: Side<Api, ListOf<P, "bot">, "bot", Mode, Fl> } : {}) &
          (Present<ListOf<P, "user">> extends true ? { readonly user: Side<Api, ListOf<P, "user"> | "profile:read", "user", Mode, Fl> } : {});
      };
type AsNames<P> = P extends { readonly as: infer B } ? keyof B & string : never;
type AsClient<Api, P, Mode extends "stub" | "pick", Fl> =
  P extends { readonly as: infer B } ? {
    as<N extends keyof B & string>(bot: ConnectedBot<N>): Side<Api, ListOf<B, N>, "bot", Mode, Fl>
  } : {};
type Side<Api, Sc extends string, S extends "bot" | "user", Mode extends "stub" | "pick", Fl> = PachcaClientOf<Api, Sc, S, Mode, Fl> & SideFilesOf<Sc, S, Mode, Fl>;

type AppIdOf<E> = E extends AppFunction ? E[typeof appFunction]["app"] : never;
/** Функции приложения `Id` из списка по имени `модуль.функция`. */
type AppFunctionsOf<E, Id extends string> = { readonly [F in E as F extends AppFunction<Id> ? F[typeof appFunction]["fn"] : never]: F };
/**
 * Как вызывается функция другого приложения. Задание внутри своего `job` это цель `ctx.job.call`, и от имени сотрудника оно
 * запускается только так. От бота вне `job` вызов запускает его и возвращает номер.
 */
type AppOperation<T, E extends string> = ResultAsync<T, AppFailure<E | (string & {})>>;
type AppCall<E, Side extends "user" | "bot", InJob> =
  E extends AppFunction<string, string, infer K, infer A, infer R, boolean, infer Codes>
    ? K extends "job"
      ? InJob extends true ? AppJob<Infer<A>, R> : Side extends "user" ? AppJob<Infer<A>, R> : (args: Infer<A>, options?: AppCallOptions) => AppOperation<number, Codes>
      : (args: Infer<A>, options?: AppCallOptions) => AppOperation<R, Codes>
    : never;
type ModuleOf<N> = N extends `${infer M}.${string}` ? M : never;
type AppModules<Fns, Side extends "user" | "bot", InJob> = {
  readonly [M in ModuleOf<keyof Fns>]: { readonly [N in keyof Fns as N extends `${M}.${infer F}` ? F : never]: AppCall<Fns[N], Side, InJob> };
};
type AppSide<E, Id extends string, Side extends "user" | "bot", InJob> =
  Present<keyof AppFunctionsOf<E, Id>> extends true ? { readonly [S in Side]: AppModules<AppFunctionsOf<E, Id>, Side, InJob> } : {};
type UnionToIntersection<U> = (U extends unknown ? (x: U) => void : never) extends (x: infer I) => void ? I : never;

/**
 * `ctx.apps(приложение)` по `apps`: функции другого приложения, `user` от имени сотрудника, `bot` от бота приложения. Само
 * приложение это переменная из `apps.ts`: `await ctx.apps(metabaseApp).user.reports.sql({ question })`. Отказ это `AppCallError`.
 */
// Пересечение сигнатур по приложениям: `ctx` с лишними приложениями подходит хелперу, которому нужно одно
export type AppsCtx<Ap, InJob = false> =
  Present<AppIdOf<ItemsOf<Ap, "user"> | ItemsOf<Ap, "bot">>> extends false
    ? {}
    : {
        readonly apps: UnionToIntersection<{
          [Id in AppIdOf<ItemsOf<Ap, "user"> | ItemsOf<Ap, "bot">>]: (app: { readonly [appHandle]: Id }) => AppSide<ItemsOf<Ap, "user">, Id, "user", InJob> & AppSide<ItemsOf<Ap, "bot">, Id, "bot", InJob>;
        }[AppIdOf<ItemsOf<Ap, "user"> | ItemsOf<Ap, "bot">>]>;
      };

/** Объявления, которые сужают `ctx`. */
export interface CtxDecl<Names extends string = string> {
  readonly db?: DbDecl;
  readonly files?: FilesDecl;
  readonly pachca?: PachcaDecl;
  readonly apps?: { readonly user?: readonly AppFunction[]; readonly bot?: readonly AppFunction[] };
  readonly fetch?: readonly FetchEntry[];
  readonly calls?: readonly CallTarget<"query" | "mutation", Names>[];
  readonly schedules?: ScheduleDecl<CallTarget<"job", Names>>;
}

/**
 * `ctx` хелпера: только то, что он объявил. Функция, у которой это есть, передаёт свой `ctx` как есть, а вызов из функции
 * без этих прав не компилируется: `function load(ctx: Ctx<{ pachca: { user: ["messages:read"] } }>)`. Ссылки в `calls`,
 * `schedules` и `apps` пишут через `typeof`: `Ctx<{ calls: [typeof internal.notes.get] }>`.
 */
export type HelperCtx<S extends Schema, Api, D extends CtxDecl> = BaseCtx &
  DbCtx<S, D["db"]> &
  FilesCtx<D["files"]> &
  CallsCtx<ItemsOf<D, "calls">> &
  (D extends { schedules: infer Sch } ? SchedulesCtx<Sch, Present<ItemsOf<Sch, "user"> | ItemsOf<Sch, "bot">> extends true ? "manage" : Sch extends { list: true } ? "read" : "stop"> : {}) &
  FetchCtx<D["fetch"] extends readonly (infer E)[] ? E : never> &
  PachcaCtx<Api, D["pachca"], "pick", D["files"]> &
  AppsCtx<D["apps"]>;

/** Что умеет вид функции: какие объявления он принимает и что получает в `ctx`. */
interface Caps {
  db: "none" | "read" | "write";
  /** Какие функции приложения бывают в `calls`. */
  calls: FunctionKind;
  pachca: boolean;
  apps: boolean;
  net: boolean;
  schedules: SchedulesMode;
  public: boolean;
  actor: Actor | null;
}
interface QueryCaps { db: "read"; calls: never; pachca: false; apps: false; net: false; schedules: "read"; public: true; actor: Actor | null }
interface MutationCaps { db: "write"; calls: never; pachca: false; apps: false; net: false; schedules: "manage"; public: true; actor: Actor | null }
interface ActionCaps { db: "none"; calls: "query" | "mutation"; pachca: true; apps: true; net: true; schedules: "manage"; public: true; actor: Actor | null }
interface WidgetCaps { db: "none"; calls: "query" | "mutation" | "action" | "job"; pachca: true; apps: false; net: true; schedules: "read"; public: false; actor: Actor }
/** Вебхук и событие Пачки. Что из этого требует сотрудника, запрещает `BackgroundOnly`. */
interface EventCaps { db: "none"; calls: "query" | "mutation"; pachca: true; apps: true; net: true; schedules: "manage"; public: false; actor: Actor | null }
/** Вход и шаг задания. Что из этого не бывает у его типа, запрещает `ByType`. */
interface JobCaps { db: "write"; calls: "query" | "mutation" | "job"; pachca: true; apps: true; net: true; schedules: "stop"; public: true; actor: Actor | null }

/** Какие `files` принимает вид: запрос только читает. */
type FilesOf<K extends Caps> = K["db"] extends "read" ? "read" : FilesDecl;

type DbInput<S extends Schema> = { readonly read?: readonly TableName<S>[]; readonly write?: readonly Exclude<TableName<S>, `_${string}`>[] };
type PachcaInput<Api> = { readonly as?: Readonly<Record<string, readonly PachcaScope<Api>[]>>; readonly bot?: readonly PachcaScope<Api>[]; readonly user?: readonly PachcaScope<Api>[] };
/** Функция, которой нужны права сотрудника, от бота не вызывается. */
type AppsInput = { readonly user?: readonly AppFunction[]; readonly bot?: readonly (AppFunction & { readonly [appFunction]: { readonly needsUser: false } })[] };
type SchedulesInput<Mode extends SchedulesMode, Names extends string> = Mode extends "manage"
  ? ScheduleDecl<CallTarget<"job", Names>>
  : { readonly list?: true; readonly user?: never; readonly bot?: never };

/** Неизвестное поле внутри `db`, `pachca`, `apps` и `schedules`: его тип выводится вместе с объявлением, поэтому запрет явный. */
type Only<T, K extends string> = { readonly [P in Exclude<keyof T, K>]?: never };

/** Поля объявления, которые принимает вид функции. Чужое поле (например, `pachca` у запроса) не компилируется. */
type DeclInput<S extends Schema, Api, K extends Caps, Db, Fl, P, F, C, Ap, Sch, Names extends string> = {
  /** Что делает функция, одной-двумя фразами: из этого строится отчёт о приложении и описание во внешнем API. */
  docs: string;
  files?: Fl;
  /** Чтение расписаний (`list`) и задания, которые функция запускает по времени от сотрудника (`user`) и от бота (`bot`). */
  schedules?: Sch & SchedulesInput<K["schedules"], Names> & Only<Sch, "list" | "user" | "bot">;
} & (K["db"] extends "write"
    ? { db?: Db & DbInput<S> & Only<Db, "read" | "write"> }
    : K["db"] extends "read"
      ? { db?: Db & { readonly read?: readonly TableName<S>[]; readonly write?: never } & Only<Db, "read" | "write"> }
      : {}) &
  (K["pachca"] extends true ? { pachca?: P & PachcaInput<Api> & Only<P, "as" | "bot" | "user"> } : {}) &
  /** Функции других приложений: ссылки из `apps.ts`. */
  (K["apps"] extends true ? { apps?: Ap & AppsInput & Only<Ap, "user" | "bot"> } : {}) &
  (K["net"] extends true ? { fetch?: F } : {}) &
  (Present<K["calls"]> extends true ? { /** Функции своего приложения: ссылки `internal.…`, `api.…` или имена. */ calls?: readonly C[] } : {});

/** `ctx` функции вида `K` с объявлениями. */
export type FnCtx<S extends Schema, Api, K extends Caps, Db, Fl, P, F, C, Ap, Sch, InJob = false> = BaseCtx<K["actor"]> &
  DbCtx<S, Db> &
  FilesCtx<Fl> &
  CallsCtx<C> &
  SchedulesCtx<Sch, K["schedules"]> &
  FetchCtx<F extends readonly (infer E)[] ? E : never> &
  PachcaCtx<Api, P, "stub", Fl> &
  AppsCtx<Ap, InJob>;

type IsAnyOrUnknown<T> = 0 extends 1 & T ? true : unknown extends T ? true : false;
/** Без `returns` функция не открыта внешнему API: `callers.api` требует `returns`. */
type WithoutReturns = { callers?: { readonly api?: false }; returns?: undefined };
// При `any`, `unknown` и не `Result` у вызова строителя появляется `this` с этим требованием, вызов его не даёт. Проверка в
// `this` и `R = never` по умолчанию, потому что первый проход вывода типов не видит обработчик с параметрами: проверка в самом
// объявлении увидела бы `unknown` и сломала бы вывод `ctx`. Ключ латиницей: tsc печатает не-ASCII в типах как `\uXXXX`.
// По ключу про `returns` `check` добавляет пояснение по-русски (`RETURNS_REQUIRED` в build), не `Result` он находит сам.
/** Обработчик без `returns` возвращает `Result` известного типа: при `any` и `unknown` вызов строителя не компилируется, нужен `returns`. */
type KnownResult<R> = IsAnyOrUnknown<ResultOf<R>> extends true ? { "returns is required: the handler returns any or unknown, see npx pachca-app check": never }
  : [R] extends [JobOutcome<unknown>] ? unknown : { "the handler must return ok(value) or err({ code, message })": never };

/** Кто вызывает открытую функцию. Без `callers` функция внутренняя, действию он обязателен. */
type Visibility<K extends FunctionKind, V> = (K extends "action" ? { callers: Callers } : { /** Кто вызывает: `ui` экран приложения, `api` внешний API с токеном пользователя. Без поля функция внутренняя. */ callers?: V }) & {
  /** Кому открыта: тем, кто видит приложение и входит хотя бы в одну аудиторию. Без `audiences` всем, кто видит приложение. */
  audiences?: K extends "action" ? Audiences : V extends Callers ? Audiences : never;
};
type NeedsUser<P, Ap, F> = Present<ListOf<P, "user"> | ItemsOf<Ap, "user">> extends true
  ? true : F extends readonly (infer E)[] ? (Extract<E, { kind: "connector" }> extends never ? false : true) : false;
type DeclaredDef<D, K extends FunctionKind, V, U> = D & (K extends "action" ? { callers: Callers } : V extends Callers ? { callers: V } : {}) & { readonly _needsUser: U };

/**
 * Строитель функции. Если `returns` задан, обработчик обязан вернуть именно этот тип. Обязателен он у функций, открытых
 * внешнему API (`callers: { api: true }`: схема ответа это контракт для внешних клиентов), и у тех, чей обработчик
 * возвращает `any` или `unknown`; остальным тип результата даёт TypeScript.
 */
interface Builder<S extends Schema, Api, Names extends string, K extends Caps, Kind extends "query" | "mutation" | "action"> {
  <A extends FieldsDef, R, const Db = {}, const Fl extends FilesOf<K> = never, const P = {}, const F extends readonly FetchEntry[] = [], const C extends CallTarget<K["calls"], Names> = never, const Ap = {}, const Sch = {}, const V extends Callers | undefined = undefined>(
    def: DeclInput<S, Api, K, Db, Fl, P, F, C, Ap, Sch, Names> & Visibility<Kind, V> & Hinted<"args", A> & Hinted<"returns", Validator<R, boolean>> &
      Hinted<"handler", (ctx: FnCtx<S, Api, K, Db, Fl, P, F, C, Ap, Sch>, args: Infer<A>) => Returned<NoInfer<R>>>
  ): DeclaredDef<Def<Kind, Infer<A>, R>, Kind, V, NeedsUser<P, Ap, F>>;
  <A extends FieldsDef, R = never, const Db = {}, const Fl extends FilesOf<K> = never, const P = {}, const F extends readonly FetchEntry[] = [], const C extends CallTarget<K["calls"], Names> = never, const Ap = {}, const Sch = {}, const V extends Callers | undefined = undefined>(
    this: KnownResult<Awaited<R>>,
    def: DeclInput<S, Api, K, Db, Fl, P, F, C, Ap, Sch, Names> & Visibility<Kind, V> & Hinted<"args", A> &
      Hinted<"handler", (ctx: FnCtx<S, Api, K, Db, Fl, P, F, C, Ap, Sch>, args: Infer<A>) => R> & WithoutReturns
  ): DeclaredDef<Def<Kind, Infer<A>, ValueOf<Awaited<R>>>, Kind, V, NeedsUser<P, Ap, F>>;
}

/** Цель `ctx.job.call` в `apps`: транзакция вызывает чужое приложение только так. */
type AppJobsInput = { readonly user?: readonly AppFunction<string, string, "job">[]; readonly bot?: readonly AppFunction<string, string, "job">[] };
/** Что бывает у обработчика задания по его типу: `mutation` это транзакция без внешних действий, `action` не работает с базой напрямую. */
type ByType<T, Names extends string> = T extends "mutation"
  ? { pachca?: never; fetch?: never; apps?: AppJobsInput; calls?: readonly CallTarget<"job", Names>[]; schedules?: never }
  : T extends "action" ? { db?: never } : {};
/** Поля входа, которых нет у шага: шаг приватный, а итог у задания один. */
type StepOnly = { callers?: never; audiences?: never; returns?: never; steps?: never };
type Field<T, K> = K extends keyof T ? T[K] : {};
type Outcome<R> = JobOutcome<R> | PromiseLike<JobOutcome<R>> | ResultAsync<R, AppFailure>;

/** Обработчик задания: вход или шаг. */
type JobHandler<S extends Schema, Api, A extends FieldsDef, R, Db, Fl, P, F, C, Ap, Sch, SA> =
  (ctx: FnCtx<S, Api, JobCaps, Db, Fl, P, F, C, Ap, Sch, true> & { readonly job: JobCtx<SA, NameOf<C>, HostOf<ItemOf<F>>> }, args: Infer<A>) => Outcome<R>;

// Каждое поле шага это свой параметр по именам шагов: так `ctx` шага выводится из его собственных объявлений.
/** Шаги задания: у каждого свои `docs`, `type`, `args`, права и обработчик. */
type StepsInput<S extends Schema, Api, Names extends string, R, SA extends Record<string, FieldsDef>, ST extends Record<string, HandlerType>, SDb, SFl, SP, SF, SC, SAp, SSch> = {
  [K in keyof SA]: StepOnly & {
    /** Что делает шаг. */
    docs: string;
    /** Вход этого шага: его передаёт `ctx.job.next`. */
    args: SA[K];
    handler: JobHandler<S, Api, SA[K], NoInfer<R>, Field<SDb, K>, Field<SFl, K>, Field<SP, K>, Field<SF, K>, ItemOf<Field<SC, K>>, Field<SAp, K>, Field<SSch, K>, SA>;
  };
} & { [K in keyof ST]: { type: ST[K] } & ByType<ST[K], Names> } & { [K in keyof SDb]: { db?: SDb[K] & DbInput<S> & Only<SDb[K], "read" | "write"> } } & { [K in keyof SFl]: { files?: SFl[K] & FilesDecl } } & {
  [K in keyof SP]: { pachca?: SP[K] & PachcaInput<Api> & Only<SP[K], "as" | "bot" | "user"> };
} & { [K in keyof SF]: { fetch?: SF[K] & readonly FetchEntry[] } } & { [K in keyof SC]: { calls?: SC[K] & readonly CallTarget<JobCaps["calls"], Names>[] } } & {
  [K in keyof SAp]: { apps?: SAp[K] & AppsInput & Only<SAp[K], "user" | "bot"> };
} & { [K in keyof SSch]: { schedules?: SSch[K] & SchedulesInput<"stop", Names> & Only<SSch[K], "list"> } };
type ItemOf<L> = L extends readonly (infer E)[] ? E : never;

type StepsNeedUser<SP, SF, SAp> = { [K in keyof SP | keyof SF | keyof SAp]: NeedsUser<Field<SP, K>, Field<SAp, K>, Field<SF, K>> }[keyof SP | keyof SF | keyof SAp];
type JobDeclared<A extends FieldsDef, R, V, P, Ap, F, Steps = never> = DeclaredDef<JobDef<Infer<A>, R>, "job", V, true extends NeedsUser<P, Ap, F> | Steps ? true : false>;
type ResultOf<R> = R extends JobCall<infer X> ? X : ValueOf<R>;

/**
 * Задание: долгая работа со статусом и результатом. Вызов с экрана или через внешний API ставит его в очередь и возвращает
 * номер. `type: "action"` работает с внешними сервисами, `type: "mutation"` это транзакция в базе приложения. Частям с разным
 * типом или правами задают `steps`: обработчик возвращает итог, переход `ctx.job.next(...)` или вложенное задание
 * `ctx.job.call(...)`. `returns` это итог всего задания, при `steps` он обязателен.
 */
interface JobBuilder<S extends Schema, Api, Names extends string> {
  <A extends FieldsDef, R, const T extends HandlerType, const Db = {}, const Fl extends FilesDecl = never, const P = {}, const F extends readonly FetchEntry[] = [], const C extends CallTarget<JobCaps["calls"], Names> = never, const Ap = {}, const Sch = {}, const V extends Callers | undefined = undefined,
    const SA extends Record<string, FieldsDef> = {}, const ST extends Record<string, HandlerType> = {}, const SDb = {}, const SFl = {}, const SP = {}, const SF = {}, const SC = {}, const SAp = {}, const SSch = {}>(
    def: DeclInput<S, Api, JobCaps, Db, Fl, P, F, C, Ap, Sch, Names> & ByType<T, Names> & Visibility<"job", V> & Hinted<"args", A> & Hinted<"returns", Validator<R, boolean>> &
      Hinted<"jobHandler", JobHandler<S, Api, A, NoInfer<R>, Db, Fl, P, F, C, Ap, Sch, SA>> & {
      type: T;
      steps?: StepsInput<S, Api, Names, R, SA, ST, SDb, SFl, SP, SF, SC, SAp, SSch>;
    }
  ): JobDeclared<A, R, V, P, Ap, F, StepsNeedUser<SP, SF, SAp>>;
  <A extends FieldsDef, const T extends HandlerType, R = never, const Db = {}, const Fl extends FilesDecl = never, const P = {}, const F extends readonly FetchEntry[] = [], const C extends CallTarget<JobCaps["calls"], Names> = never, const Ap = {}, const Sch = {}, const V extends Callers | undefined = undefined>(
    this: KnownResult<Awaited<R>>,
    def: DeclInput<S, Api, JobCaps, Db, Fl, P, F, C, Ap, Sch, Names> & ByType<T, Names> & Visibility<"job", V> & Hinted<"args", A> &
      Hinted<"jobHandler", (ctx: FnCtx<S, Api, JobCaps, Db, Fl, P, F, C, Ap, Sch, true> & { readonly job: JobCtx<{}, NameOf<C>, HostOf<ItemOf<F>>> }, args: Infer<A>) => R | PromiseLike<R>> & {
      type: T;
      steps?: undefined;
    } & WithoutReturns
  ): JobDeclared<A, ResultOf<Awaited<R>>, V, P, Ap, F>;
}

/** Что требует сотрудника, в вебхуке и фоновом событии не объявить. */
interface BackgroundOnly {
  pachca?: { readonly user?: never };
  apps?: { readonly user?: never };
  fetch?: readonly BackgroundFetchEntry[];
  schedules?: { readonly user?: never };
}

/**
 * Обработчик вебхука `/_hooks/<имя экспорта>` на хосте приложения. Запрос проверяется подписью (`signature`: сервис из списка,
 * `{ from: "gitlab", secret }`, или своя схема `from: "custom"`; ключ это секрет приложения, `secret set`) и/или списком адресов (`allow`): нужна хотя бы одна проверка, если
 * заданы обе, запрос должен пройти обе. Выполняется как действие без пользователя: `ctx.actor` пуст, в Пачку пишет бот.
 * Платформа принимает запрос сразу, а обработчик ставит в очередь: событие приходит не больше одного раза для одного
 * идентификатора (`id`, без него по хэшу тела), упавший обработчик не повторяется. `body` описывает JSON-тело на языке `v`:
 * платформа проверяет его и при ошибке отвечает 400, а `req.body` приходит объектом (лишние поля допускаются). `verify`
 * отвечает сервису на проверку адреса при подключении (`url_verification` у Slack, `hub.challenge` у Meta): без базы и
 * сети, две секунды; вернул `ok()`, значит запрос обычный. `reply` задаёт ответ на принятый запрос и повтор: статус
 * 200, 201, 202 или 204, тип и тело до 1 КБ; без него 200 и `{"ok":true}`.
 */
interface WebhookBuilder<S extends Schema, Api, Names extends string> {
  <B extends AnyValidator, const P = {}, const F extends readonly BackgroundFetchEntry[] = [], const C extends CallTarget<EventCaps["calls"], Names> = never, const Fl extends FilesDecl = never, const Ap = {}, const Sch = {}>(
    def: DeclInput<S, Api, EventCaps, {}, Fl, P, F, C, Ap, Sch, Names> & BackgroundOnly &
      WebhookAuth & {
        body: B;
        verify?: (req: WebhookVerifyRequest) => Result<WebhookVerifyReply | null, AppFailure>;
        reply?: WebhookReply;
        handler: (ctx: FnCtx<S, Api, EventCaps, {}, Fl, P, F, C, Ap, Sch> & { readonly actor: null }, req: WebhookRequest<TypeOf<B>>) => Returned<unknown>;
      }
  ): WebhookDef<TypeOf<B>>;
  <const P = {}, const F extends readonly BackgroundFetchEntry[] = [], const C extends CallTarget<EventCaps["calls"], Names> = never, const Fl extends FilesDecl = never, const Ap = {}, const Sch = {}>(
    def: DeclInput<S, Api, EventCaps, {}, Fl, P, F, C, Ap, Sch, Names> & BackgroundOnly &
      WebhookAuth & {
        body?: undefined;
        verify?: (req: WebhookVerifyRequest) => Result<WebhookVerifyReply | null, AppFailure>;
        reply?: WebhookReply;
        handler: (ctx: FnCtx<S, Api, EventCaps, {}, Fl, P, F, C, Ap, Sch> & { readonly actor: null }, req: WebhookRequest) => Returned<unknown>;
      }
  ): WebhookDef;
}

/**
 * Обработчик события Пачки. `match` говорит, какие события он получает: условия обработчиков одного приложения не пересекаются.
 * Выполняется как действие: пишите в базу через `ctx.runMutation`, отвечайте в чат через `ctx.pachca.bot`. Нажатие кнопки,
 * отправка формы и сообщение боту (`addressing` без `none`) это прямое обращение сотрудника: он в `ctx.actor`, и обработчику
 * доступны его права, если он дал на них согласие. У остальных сообщений сотрудника нет, работает только бот. Платформа
 * проверяет подлинность события и отбрасывает повторную доставку, упавший обработчик не повторяется. События от бота самого
 * приложения не приходят.
 */
interface PachcaEventBuilder<S extends Schema, Api, Names extends string> {
  <const M extends EventMatch, const P = {}, const F extends readonly FetchEntry[] = [], const C extends CallTarget<EventCaps["calls"], Names> = never, const Fl extends FilesDecl = never, const Ap = {}, const Sch = {}>(
    def: DeclInput<S, Api, EventCaps, {}, Fl, P, F, C, Ap, Sch, Names> & (IsDirect<M> extends true ? {} : BackgroundOnly) & {
      /** Какие события получает обработчик: `{ event: "button.click", data: "join" }`. */
      match: M;
      /** Запускать только на события, автор которых входит хотя бы в одну аудиторию. Без `audiences` на события всех, кто видит приложение. */
      audiences?: Audiences;
      handler: (ctx: FnCtx<S, Api, EventCaps, {}, Fl, P, F, C, Ap, Sch> & { readonly actor: EventActor<M, Actor> }, event: PachcaEvents[M["event"]]) => Returned<unknown>;
    }
  ): PachcaEventDef<M>;
}

/**
 * Виджет в сообщении чата: функция возвращает блоки (`WidgetResult`), рисует их Пачка. Сообщение с виджетом отправляет кто
 * угодно через поле `widget` API Пачки, там же задают высоту и экран, который открывает нажатие. Функция выполняется от имени того, кто смотрит (`ctx.actor`): она сама решает, что ему
 * показать, и сама проверяет право видеть запись из аргументов. Запускается при каждом просмотре чата, поэтому запись и внешние
 * запросы с последствиями держите в кнопках. Кнопка вызывает открытые функции из `calls`. По возможностям виджет это действие,
 * `callers` и `returns` у него нет.
 */
interface WidgetBuilder<S extends Schema, Api, Names extends string> {
  <A extends FieldsDef, const Fl extends FilesDecl = never, const P = {}, const F extends readonly FetchEntry[] = [], const C extends CallTarget<WidgetCaps["calls"], Names> = never, const Sch = {}>(
    def: DeclInput<S, Api, WidgetCaps, {}, Fl, P, F, C, {}, Sch, Names> & {
      /** Кому открыт: тем, кто видит приложение и входит хотя бы в одну аудиторию. Остальные видят заглушку. */
      audiences?: Audiences;
      args: A;
      /** `ctx.actor` это тот, кто смотрит: у виджета он есть всегда. */
      handler: (ctx: FnCtx<S, Api, WidgetCaps, {}, Fl, P, F, C, {}, Sch>, args: Infer<A>) => Returned<WidgetResult>;
    }
  ): WidgetDef<Infer<A>>;
}

/** Строители функций с типами приложения. В коде приложения их импортируют из `_generated/server`: `import { query } from "../_generated/server"`. */
export function createFunctions<S extends Schema, Api = {}, Names extends string = string>() {
  const build = (kind: FunctionKind) => (def: { handler: (ctx: any, args: any) => unknown }) => ({ kind, ...def });
  /** Аргументы вебхука и события даёт платформа. */
  const buildEvent = (kind: "webhook" | "pachcaEvent") => (def: { handler: (ctx: any, input: any) => unknown }) => ({ kind, args: {}, ...def });
  return {
    query: build("query") as unknown as Builder<S, Api, Names, QueryCaps, "query">,
    mutation: build("mutation") as unknown as Builder<S, Api, Names, MutationCaps, "mutation">,
    action: build("action") as unknown as Builder<S, Api, Names, ActionCaps, "action">,
    job: build("job") as unknown as JobBuilder<S, Api, Names>,
    widget: build("widget") as unknown as WidgetBuilder<S, Api, Names>,
    webhook: buildEvent("webhook") as unknown as WebhookBuilder<S, Api, Names>,
    pachcaEvent: buildEvent("pachcaEvent") as unknown as PachcaEventBuilder<S, Api, Names>,
  };
}

/** Ссылка на функцию: вид, аргументы, результат и имя `модуль.функция`. */
export interface FunctionRef<K extends FunctionKind, A, R, N extends string = string> {
  readonly _kind: K;
  readonly _args: A;
  readonly _return: R;
  readonly _name: N;
}

type Reference<D, N extends string> =
  D extends WidgetDef<infer A> ? FunctionRef<"widget", A, WidgetResult, N>
  : D extends QueryDef<infer A, infer R> ? FunctionRef<"query", A, R, N>
  : D extends MutationDef<infer A, infer R> ? FunctionRef<"mutation", A, R, N>
  : D extends ActionDef<infer A, infer R> ? FunctionRef<"action", A, R, N>
  : D extends JobDef<infer A, infer R> ? FunctionRef<"job", A, R, N>
  : never;

type Permissions<D> = D extends { readonly _needsUser: infer U } ? { readonly _needsUser: U } : {};
// Подсказки латиницей: tsc печатает не-ASCII в типах как `\uXXXX`.
type NotFunction = { readonly "this export is not a function of the app that can be called": never };
type NotPublic = { readonly "this function has no callers, use internal from _generated/api": never };
type NotInternal = { readonly "this function has callers, use api from _generated/api": never };
type IsPublic<D> = D extends { callers: Callers } | WidgetDef ? true : false;
type ApiRef<D, N extends string> = [Reference<D, N>] extends [never] ? NotFunction : IsPublic<D> extends true ? Reference<D, N> & Permissions<D> : NotPublic;
type InternalRef<D, N extends string> = [Reference<D, N>] extends [never] ? NotFunction : IsPublic<D> extends true ? NotInternal : Reference<D, N> & Permissions<D>;

// Без отбора ключей по типу экспорта: тогда тип одной ссылки не требует типов всего модуля, и функция может ссылаться в
// объявлении на соседку из своего файла. Экспорт, который так не вызвать, получает тип с подсказкой.
/** `api.<модуль>.<функция>` для открытых функций модулей `server/*.ts`. */
export type ApiFromModules<M> = {
  readonly [Mod in keyof M]: { readonly [Fn in keyof M[Mod]]: ApiRef<M[Mod][Fn], `${Mod & string}.${Fn & string}`> };
};

/** `internal.<модуль>.<функция>` для внутренних функций: их перечисляют в `calls` и `schedules` и вызывают из своих функций. */
export type InternalFromModules<M> = {
  readonly [Mod in keyof M]: { readonly [Fn in keyof M[Mod]]: InternalRef<M[Mod][Fn], `${Mod & string}.${Fn & string}`> };
};

// Только ключи, поэтому без циклов в типах.
/** Имена `модуль.функция` всех экспортов модулей: ими тоже можно назвать функцию в `calls` и `schedules`. */
export type FunctionNames<M> = { [Mod in keyof M & string]: `${Mod}.${keyof M[Mod] & string}` }[keyof M & string];
