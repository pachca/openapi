import type { PachcaEvents, PachcaEventType } from "./events.js";

export type * from "./events.js";
export type * from "./widgets.js";


import type { WebhookSignature } from "./webhooks.js";
import type { WidgetResult } from "./widgets.js";
import type { AppCallOptions } from "./apps.js";
import type { PachcaClientOf, SideFilesOf } from "./pachca.js";
import type {
  ScheduleDecl, ConnectedBot, AppsDecl, Audiences, BackgroundFetchEntry, Callers, DbDecl, FetchEntry, FetchInit, FetchResponse, FetchUrl, FilesDecl, HostOf, PachcaDecl, Role, ScopeOf,
} from "./rights.js";
export type { CustomWebhookSignature, KnownWebhookSignature, WebhookService, WebhookSignature, WebhookTimestamp } from "./webhooks.js";
export { AppCallError, type AppCallOptions } from "./apps.js";
export {
  bot, type ConnectedBot, type ScheduleDecl, audience, connection, connector, type AppsDecl, type Audience, type Audiences, type Callers, type Connection, type ConnectionInput, type ConnectionPlace,
  type Connector, type ConnectorInput, type DbDecl, type Declarations, type FetchEntry, type FetchInit, type FetchResponse, type FetchUrl, type FilesDecl, type PachcaDecl,
  type Role, type ScopeOf,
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


/** Фрагмент JSON Schema (подмножество). Описание это данные: проверяет их платформа, кода проверки в сборке нет. */
export type JsonSchema =
  | { readonly type: "string" | "number" | "boolean" | "integer" | "null" | "array" | "object"; readonly [key: string]: unknown }
  | { readonly anyOf: readonly JsonSchema[]; readonly [key: string]: unknown };

/** Описание значения. `T` виден только типам, `optional` говорит, что поле можно не передавать. */
export interface Validator<T = unknown, O extends boolean = boolean> {
  readonly schema: JsonSchema;
  readonly optional: O;
  readonly _type?: T;
  /** Описание значения: попадает в схему (`description`), отчёт о приложении и внешний API. */
  describe(text: string): Validator<T, O>;
}
type AnyValidator = Validator<any, boolean>;

/** Объект из описаний: аргументы функции и поля документа. */
export type FieldsDef = { readonly [key: string]: AnyValidator };

/** Описание объекта: `fields` его поля, чтобы собрать из них другой объект: `v.object({ ...doc(schema, "tasks").fields, ownerName: v.string() })`. */
export interface ObjectValidator<F extends FieldsDef> extends Validator<Infer<F>, false> {
  readonly fields: F;
  describe(text: string): ObjectValidator<F>;
}

const make = <T, O extends boolean>(schema: JsonSchema, optional: O): Validator<T, O> => ({
  schema,
  optional,
  describe: (text: string) => make<T, O>({ ...schema, description: text }, optional),
});

const makeObject = <F extends FieldsDef>(fields: F, schema: JsonSchema = objectSchema(fields)): ObjectValidator<F> => ({
  schema,
  optional: false,
  fields,
  describe: (text: string) => makeObject(fields, { ...schema, description: text }),
});

/** Объект из описаний как JSON Schema: поля без `v.optional` обязательны, лишних полей быть не может. */
export const objectSchema = (fields: FieldsDef): JsonSchema => ({
  type: "object",
  properties: Object.fromEntries(Object.entries(fields).map(([k, f]) => [k, f.schema])),
  required: Object.entries(fields).filter(([, f]) => !f.optional).map(([k]) => k),
  additionalProperties: false,
});

/** Типы значений. Объекты, массивы, `null` и варианты годятся для аргументов и результатов функций, но не для полей таблиц. */
export const v = {
  string: () => make<string, false>({ type: "string" }, false),
  number: () => make<number, false>({ type: "number" }, false),
  boolean: () => make<boolean, false>({ type: "boolean" }, false),
  /**
   * Загруженный файл (внутри строка uuid). В таблице поле принимает только файл этого приложения, загруженный и
   * подтверждённый этим же пользователем (`ctx.actor`). Показать: `ctx.files.url(id)`, загрузить: `pachca.files.upload(via, file)`.
   */
  file: () => make<FileId, false>({ type: "string", format: "uuid", "x-file": true }, false),
  /** Ссылка на документ таблицы. Что документ существует, не проверяется: для этого `v.ref`. */
  id: <N extends string>(table: N) => make<Id<N>, false>({ type: "integer", minimum: 1, "x-table": table }, false),
  /**
   * Проверяемая ссылка на документ таблицы (тип как у `v.id`). В поле таблицы `insert` и `patch` отклоняются кодом
   * `ref_missing` (422), если документа нет, а `delete` документа, на который ссылаются, кодом `ref_in_use` (409).
   * Загрузка версии проверяет существующие ссылки, как остальные данные. В аргументах и результатах это `v.id`.
   */
  ref: <N extends string>(table: N) => make<Id<N>, false>({ type: "integer", minimum: 1, "x-table": table, "x-ref": true }, false),
  /** `null`: например, результат функции, которая ничего не нашла, `v.union(doc(schema, "tasks"), v.null())`. */
  null: () => make<null, false>({ type: "null" }, false),
  /** Объект с заданными полями, лишних полей быть не может. Поля описания доступны как `.fields`. */
  object: <const F extends FieldsDef>(fields: F): ObjectValidator<F> => makeObject(fields),
  /** Массив значений одного типа. */
  array: <T>(items: Validator<T, false>) => make<T[], false>({ type: "array", items: items.schema }, false),
  /** Значение подходит под одно из описаний: `v.union(v.string(), v.null())`. */
  union: <const M extends readonly [Validator<any, false>, Validator<any, false>, ...Validator<any, false>[]]>(...members: M) =>
    make<TypeOf<M[number]>, false>({ anyOf: members.map((m) => m.schema) }, false),
  /** Поле можно не передавать. В `patch` значение `null` очищает поле. */
  optional: <T>(inner: Validator<T, false>) => make<T, true>(inner.schema, true),
};

type TypeOf<V> = V extends Validator<infer T, any> ? T : never;
type OptionalKeys<F extends FieldsDef> = { [K in keyof F]: F[K]["optional"] extends true ? K : never }[keyof F];
type Flatten<T> = { [K in keyof T]: T[K] } & {};

/** Поля для `patch`: любые из документа, необязательные можно очистить значением `null`. */
type PatchOf<F extends FieldsDef> = Flatten<
  { [K in Exclude<keyof F, OptionalKeys<F>>]?: TypeOf<F[K]> } & { [K in OptionalKeys<F>]?: TypeOf<F[K]> | null }
>;

/** Значение объекта по его описанию. */
export type Infer<F extends FieldsDef> = Flatten<
  { [K in Exclude<keyof F, OptionalKeys<F>>]: TypeOf<F[K]> } & { [K in OptionalKeys<F>]?: TypeOf<F[K]> }
>;

/** Идентификатор файла приложения (uuid сессии загрузки). */
export type FileId = string & { readonly __file: true };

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
 * Задания планировщика (`ctx.scheduler`). Таблицу ведёт платформа, поэтому состояние задания читается живым запросом:
 * `ctx.db.query("_scheduled").withIndex("by_state", q => q.eq("state", "pending"))`. Записать в неё напрямую нельзя.
 * `state`: pending, running, success, failed, canceled. `runAt` и `finishedAt` в миллисекундах.
 * Для заданий, которые вызвало действие или `job`: `result` это JSON возвращённого значения (`JSON.parse`) после `success`,
 * `error` и `errorCode` это текст и код отказа после `failed`.
 */
const scheduledTable = defineTable({
  fn: v.string(),
  args: v.string(),
  actor: v.string(),
  scheduleId: v.optional(v.string()),
  runAt: v.number(),
  state: v.string(),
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

export type Id<N extends string> = number & { readonly __table: N };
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
  collect(): Promise<D[]>;
  take(n: number): Promise<D[]>;
  first(): Promise<D | null>;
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
  get<N extends T>(table: N, id: Id<N>): Promise<Doc<S, N> | null>;
}
/** Чтение таблиц `T` и запись в таблицы `W` из `db.write`. */
export interface DbWriter<S extends Schema, T extends TableName<S> = TableName<S>, W extends TableName<S> = T> extends DbReader<S, T> {
  readonly [writesRight]?: (table: W) => void;
  insert<N extends W>(table: N, doc: Infer<FieldsOf<S, N>>): Promise<Id<N>>;
  /** Меняет названные поля. Необязательное поле очищает только `null`: `undefined` и пропущенное поле оставляют прежнее значение. */
  patch<N extends W>(table: N, id: Id<N>, fields: PatchOf<FieldsOf<S, N>>): Promise<void>;
  delete<N extends W>(table: N, id: Id<N>): Promise<void>;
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

/** Сотрудник, который вызвал функцию со своего экрана или через внешний API. У заданий, вебхуков и событий Пачки сотрудника нет: `ctx.actor` там `null`. */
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


/** Ожидаемый отказ функции (не найдено, уже занято, нельзя): клиент получает код 4xx с `code` и `message`, а в журнале
 *  приложения это не «Internal Server Error». Любая другая брошенная ошибка остаётся 500. Мутация откатывается в обоих случаях. */
export class AppError extends Error {
  // Признак для платформы: приложение и SDK собираются в разные бандлы, `instanceof` между ними не работает.
  /** Служебный признак ошибки приложения. */
  readonly isAppError = true;
  readonly code: string;
  readonly status: number;

  constructor(message: string, options: { code?: string; status?: number } = {}) {
    super(message);
    this.name = "AppError";
    this.code = options.code ?? "app_error";
    this.status = options.status !== undefined && options.status >= 400 && options.status < 500 ? options.status : 400;
  }
}


export const FUNCTION_KINDS = ["query", "mutation", "action", "webhook", "pachcaEvent", "job", "widget"] as const;
export type FunctionKind = (typeof FUNCTION_KINDS)[number];

interface Def<K extends FunctionKind, A, R> {
  readonly kind: K;
  /** Описание аргументов и результата: платформа проверяет по нему вызов и ответ, `A` и `R` выведены из него. */
  readonly args: FieldsDef;
  readonly returns?: AnyValidator;
  readonly handler: (ctx: never, args: A) => R | Promise<R>;
}
export type QueryDef<A = any, R = any> = Def<"query", A, R>;
export type MutationDef<A = any, R = any> = Def<"mutation", A, R>;
export type ActionDef<A = any, R = any> = Def<"action", A, R>;
/** Обработчик входящего вебхука внешнего сервиса (`webhook`). Клиенту и другим функциям недоступен. */
export interface WebhookDef<B = string> extends Def<"webhook", WebhookRequest<B>, unknown> {
  /** Описание тела (`body`): платформа разбирает JSON и проверяет его до запуска обработчика. */
  readonly body?: AnyValidator;
  /** Синхронная проверка адреса при подключении сервиса. */
  readonly verify?: (req: WebhookVerifyRequest) => WebhookVerifyReply | void;
  /** Ответ сервису на принятый запрос. */
  readonly reply?: WebhookReply;
}
/** Обработчик события Пачки (`pachcaEvent`). Клиенту и другим функциям недоступен. */
export interface PachcaEventDef<E extends PachcaEventType = PachcaEventType> extends Def<"pachcaEvent", PachcaEvents[E], unknown> {
  readonly event: E;
}
/** Внешний вызов со статусом (письмо, платёж): клиент его запускает, платформа ставит в планировщик и выполняет как действие. */
export type JobDef<A = any, R = any> = Def<"job", A, R>;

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

/** Ровно одно правило времени. Интервалы и абсолютные моменты в миллисекундах, cron в UTC. */
export type ScheduleTime =
  | { delay: number; at?: never; interval?: never; cron?: never; expiresAt?: number }
  | { at: number; delay?: never; interval?: never; cron?: never; expiresAt?: number }
  | { interval: number; at?: never; delay?: never; cron?: never; expiresAt?: never }
  | { cron: string; at?: never; delay?: never; interval?: never; expiresAt?: never };

export interface ScheduleInfo {
  readonly id: string;
  readonly name: string;
  readonly handler: string;
  readonly as: "user" | "bot";
  readonly state: string;
  readonly scheduledAt: number;
  readonly startedAt?: number;
  readonly expiresAt?: number;
  readonly interval?: number;
  readonly cron?: string;
  readonly error?: string;
}

type Target<N extends string, A, Side extends "user" | "bot"> = ScheduleTime & {
  name: string;
  as: Side;
  handler: (FunctionRef<"job", A, unknown, N> | (FunctionRef<"mutation", A, unknown, N> & { readonly _internal: true })) &
    (Side extends "bot" ? { readonly _needsUser?: false } : {});
  args: NoInfer<A>;
  idempotencyKey?: string;
};
type Create<D, A> = Target<ListOf<D, "user">, A, "user"> | Target<ListOf<D, "bot">, A, "bot">;

/** Расписание из исходников работает только от бота. */
export function cron<A>(input: Target<string, A, "bot"> & ({cron: string} | {interval: number})) {
  return { ...input, handler: input.handler._name, kind: "cron" as const };
}

declare const transition: unique symbol;
/** Метка перехода к следующей части задания. */
export type JobContinuation = { readonly [transition]: true };
declare const scheduleRights: unique symbol;
export type Scheduler<D = ScheduleDecl> = {
  readonly [scheduleRights]: { readonly [K in keyof ScheduleDecl]: { [Name in ListOf<D, K>]: true } };
  create<A>(input: Create<D, A>): Promise<string>;
  update<A>(id: string, input: Create<D, A>): Promise<boolean>;
  list(): Promise<readonly ScheduleInfo[]>;
  pause(id: string): Promise<boolean>;
  resume(id: string): Promise<boolean>;
  cancel(id: string): Promise<boolean>;
} & (Present<ListOf<D, "continue">> extends true ? {
  continue<A>(input: {
    handler: FunctionRef<"job", A, unknown, ListOf<D, "continue">>;
    args: NoInfer<A>;
    delay?: number;
  }): JobContinuation;
} : {});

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
  url(id: FileId | string, options?: { download?: boolean }): Promise<string>;
  /** Описание загруженного файла этого приложения; `null`, если нет такого или загрузка не подтверждена. */
  metadata(id: FileId | string): Promise<FileMetadata | null>;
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
  generateUploadUrl(input: { filename: string; size: number; contentType: string; checksum?: string; temporary?: boolean }): Promise<UploadSession>;
  /** Удаляет файл: место в квоте освобождается сразу. Откат мутации возвращает файл. */
  delete(id: FileId | string): Promise<void>;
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
  /** Сотрудник, который вызвал функцию. У заданий, вебхуков и событий Пачки его нет. */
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

/** Ссылки на запросы и мутации берутся только из calls. */
export type CallsCtx<C extends string, Run extends "schedule" | "all", D = {}> = {
  readonly scheduler: Scheduler<D>;
} & (Run extends "all"
  ? Present<C> extends false
    ? {}
    : {
        /** Действие не пишет в базу напрямую: оно вызывает мутации. */
        runQuery<A, R>(ref: FunctionRef<"query", A, R, C>, args: A): Promise<R>;
        runMutation<A, R>(ref: FunctionRef<"mutation", A, R, C>, args: A): Promise<R>;
      }
  : {});

/** `ctx.fetch` по `fetch`: только `https://` на объявленные хосты, в том числе хосты коннекторов. Ключ подключения и токен сотрудника платформа добавит сама. */
export type FetchCtx<F> =
  Present<HostOf<F>> extends false ? {} : { readonly fetch: (url: FetchUrl<HostOf<F>>, init?: FetchInit) => Promise<FetchResponse> };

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

/** Вызов функции из `apps.ts`: аргументы и то, что он возвращает (у `job` номер задания). */
type AppCall<F> = F extends { readonly args: infer A; readonly returns: infer R } ? (args: A, options?: AppCallOptions) => Promise<R> : never;
type ModuleOf<N extends string> = N extends `${infer M}.${string}` ? M : never;
type AppModules<Fns, N extends string> = {
  readonly [M in ModuleOf<N>]: { readonly [F in N as F extends `${M}.${infer Name}` ? Name : never]: F extends keyof Fns ? AppCall<Fns[F]> : never };
};
type AppSides<Fns, D> = (Present<ListOf<D, "user">> extends true ? { readonly user: AppModules<Fns, ListOf<D, "user">> } : {}) &
  (Present<ListOf<D, "bot">> extends true ? { readonly bot: AppModules<Fns, ListOf<D, "bot">> } : {});
type UnionToIntersection<U> = (U extends unknown ? (x: U) => void : never) extends (x: infer I) => void ? I : never;
/** В apps.ts экспортируйте const metabaseApp = app({ id: "lzvwvexo2ccq" }). */
export function app<const Id extends string>({ id }: { id: Id }) {
  return { kind: "app" as const, id };
}

// Символьный ключ связывает экспорт с его методами и не попадает в строковый список разрешений.
declare const binding: unique symbol;
export type AppBinding<Ref> = { readonly [binding]: Ref };
type OtherApp<N extends string, Apps> = N extends keyof Apps
  ? Apps[N] extends AppBinding<infer Ref> ? Ref : { readonly kind: "app"; readonly name: N }
  : never;

/**
 * `ctx.apps(приложение)` по `apps`: функции другого приложения, `user` от имени сотрудника, `bot` от бота приложения. Само
 * приложение это переменная из `apps.ts`: `await ctx.apps(metabaseApp).user.reports.sql({ question })`. У `job` вызов
 * возвращает номер задания. Отказ это `AppCallError`.
 */
// Пересечение сигнатур по именам: `ctx` с лишними приложениями подходит хелперу, которому нужно одно
export type AppsCtx<Apps, D> =
  Present<keyof D & string> extends false
    ? {}
    : { readonly apps: UnionToIntersection<{ [N in keyof D & string]: (app: OtherApp<N, Apps>) => AppSides<N extends keyof Apps ? Apps[N] : {}, D[N]> }[keyof D & string]> };

/** Какие `apps` можно объявить: только привязки и функции из контрактов `apps.ts`. */
export type AppsDeclOf<Apps, Side extends "user" | "bot" = "user" | "bot"> = {
  readonly [N in keyof Apps]?: {
    readonly user?: "user" extends Side ? readonly (keyof Apps[N] & string)[] : never;
    readonly bot?: readonly { [F in keyof Apps[N] & string]: Apps[N][F] extends { readonly needsUser: true } ? never : F }[keyof Apps[N] & string][];
  };
};

/** Объявления, которые сужают `ctx`. */
export interface CtxDecl {
  readonly db?: DbDecl;
  readonly files?: FilesDecl;
  readonly pachca?: PachcaDecl;
  readonly apps?: AppsDecl;
  readonly fetch?: readonly FetchEntry[];
  readonly calls?: readonly string[];
  readonly scheduler?: ScheduleDecl;
}

/**
 * `ctx` хелпера: только то, что он объявил. Функция, у которой это есть, передаёт свой `ctx` как есть, а вызов из функции
 * без этих прав не компилируется: `function load(ctx: Ctx<{ pachca: { user: ["messages:read"] } }>)`.
 */
export type HelperCtx<S extends Schema, Api, D extends CtxDecl, Apps = {}> = BaseCtx &
  DbCtx<S, D["db"]> &
  FilesCtx<D["files"]> &
  (D extends { calls: readonly (infer N extends string)[] } ? Omit<CallsCtx<N, "all">, "scheduler"> : {}) &
  (D extends { scheduler: infer Sch } ? { readonly scheduler: Scheduler<Sch> } : {}) &
  FetchCtx<D["fetch"] extends readonly (infer E)[] ? E : never> &
  PachcaCtx<Api, D["pachca"], "pick", D["files"]> &
  AppsCtx<Apps, D["apps"]>;

/** Что умеет вид функции: какие объявления он принимает. */
interface Caps {
  db: "none" | "read" | "write";
  run: "none" | "schedule" | "all";
  pachca: "none" | "bot" | "both";
  apps: "none" | "bot" | "both";
  net: boolean;
  public: boolean;
  background: boolean;
}
type QueryCaps<Pub extends boolean> = { db: "read"; run: "none"; pachca: "none"; apps: "none"; net: false; public: Pub; background: false };
type MutationCaps<Pub extends boolean> = { db: "write"; run: "schedule"; pachca: "none"; apps: "none"; net: false; public: Pub; background: false };
type ActionCaps = { db: "none"; run: "all"; pachca: "both"; apps: "both"; net: true; public: true; background: false };
type WidgetCaps = { db: "none"; run: "all"; pachca: "both"; apps: "none"; net: true; public: false; background: false };
type BackgroundCaps<Pub extends boolean> = { db: "none"; run: "all"; pachca: "bot"; apps: "bot"; net: true; public: Pub; background: true };

/** Скоупы для объявления: методы API Пачки и файловые методы платформы (`uploadFile`, `saveFile`). */
type Scope<Api> = (ScopeOf<Api> & string) | "uploads:write" | "files:read";
/** Какие `files` принимает вид: запрос только читает. */
type FilesOf<K extends Caps> = K["db"] extends "read" ? "read" : FilesDecl;

/** Какие записи `fetch` принимает вид: коннектору нужен сотрудник, в фоне его нет. */
type FetchOf<K extends Caps> = K["background"] extends true ? BackgroundFetchEntry : FetchEntry;

/** Приложение без контракта `apps.ts` не компилируется. */
type UnknownApps<Apps, Ap> = { readonly [N in Exclude<keyof Ap, keyof Apps>]: never };

/** Поля объявления, которые принимает вид функции. Чужое поле (например, `pachca` у запроса) не компилируется. */
type DeclInput<S extends Schema, Api, K extends Caps, Db, Fl, P, F, C, Apps, Ap> = {
  /** Что делает функция, одной-двумя фразами: из этого строится отчёт о приложении и описание во внешнем API. */
  docs: string;
} & (K["public"] extends true
  ? {
      /** Кто вызывает: `ui` экран приложения, `api` внешний API с токеном пользователя. Хотя бы один. */
      callers?: Callers;
      /** Кому открыта: тем, кто видит приложение и входит хотя бы в одну аудиторию. Без `audiences` всем, кто видит приложение. */
      audiences?: Audiences;
    }
  : {}) &
  (K["db"] extends "write"
    ? { db?: Db & { read?: readonly TableName<S>[]; write?: readonly Exclude<TableName<S>, `_${string}`>[] } }
    : K["db"] extends "read"
      ? { db?: Db & { read?: readonly TableName<S>[]; write?: never } }
      : {}) &
  { files?: Fl } &
  (K["pachca"] extends "both"
    ? { pachca?: P & { as?: Readonly<Record<string, readonly Scope<Api>[]>>; bot?: readonly Scope<Api>[]; user?: readonly Scope<Api>[] } }
    : K["pachca"] extends "bot"
      ? { pachca?: P & { as?: Readonly<Record<string, readonly Scope<Api>[]>>; bot?: readonly Scope<Api>[]; user?: never } }
      : {}) &
  (K["apps"] extends "both" ? { apps?: Ap & AppsDeclOf<Apps> & UnknownApps<Apps, Ap> } : K["apps"] extends "bot" ? { apps?: Ap & AppsDeclOf<Apps, "bot"> & UnknownApps<Apps, Ap> } : {}) &
  (K["net"] extends true ? { fetch?: F } : {}) &
  (K["run"] extends "all" ? { calls?: readonly C[] } : {});

/** `ctx` функции вида `K` с объявлениями. */
export type FnCtx<S extends Schema, Api, K extends Caps, Db, Fl, P, F, C extends string, Apps = {}, Ap = {}, Sch = {}> = BaseCtx<K["background"] extends true ? null : Actor | null> &
  DbCtx<S, Db> &
  FilesCtx<Fl> &
  (K["run"] extends "none" ? {} : CallsCtx<C, K["run"] extends "all" ? "all" : "schedule", Sch>) &
  FetchCtx<F extends readonly (infer E)[] ? E : never> &
  PachcaCtx<Api, P, "stub", Fl> &
  AppsCtx<Apps, Ap>;

type IsAnyOrUnknown<T> = 0 extends 1 & T ? true : unknown extends T ? true : false;
/** Без `returns` функция не открыта внешнему API: `callers.api` требует `returns`. */
type WithoutReturns<K extends Caps> = (K["public"] extends true ? { callers?: { readonly api?: false } } : {}) & { returns?: undefined };
// При `any` и `unknown` у вызова строителя появляется `this` с этим требованием, вызов его не даёт. Проверка в `this` и
// `R = never` по умолчанию, потому что первый проход вывода типов не видит обработчик с параметрами: проверка в самом
// объявлении увидела бы `unknown` и сломала бы вывод `ctx`. Ключ латиницей: tsc печатает не-ASCII в типах как `\uXXXX`.
// Текст ключа ищет `check` и добавляет пояснение по-русски с файлом и строкой (`RETURNS_REQUIRED` в build).
/** Обработчик без `returns` возвращает известный тип: при `any` и `unknown` вызов строителя не компилируется, нужен `returns`. */
type KnownResult<R> = IsAnyOrUnknown<R> extends true ? { "returns is required: the handler returns any or unknown, see npx pachca-app check": never } : unknown;
/**
 * Строитель функции. Если `returns` задан, обработчик обязан вернуть именно этот тип. Обязателен он у функций, открытых
 * внешнему API (`callers: { api: true }`: схема ответа это контракт для внешних клиентов), и у тех, чей обработчик
 * возвращает `any` или `unknown`; остальным тип результата даёт TypeScript.
 */
type Assignment<K extends FunctionKind, N extends string> =
  K extends "job" ? { user?: never; bot?: readonly N[]; continue?: readonly N[] }
  : K extends "action" | "mutation" ? { user?: readonly N[]; bot?: readonly N[]; continue?: never }
  : K extends "query" ? never : { user?: never; bot?: readonly N[]; continue?: never };
type ScheduleInput<K extends FunctionKind, N extends string, Sch> = { scheduler?: Sch & Assignment<K, N> };
type JobContext<K extends FunctionKind> = K extends "job" ? { readonly job: { readonly scheduledAt: number; readonly startedAt: number } } : {};
type Visibility<K extends FunctionKind, V> = K extends "action" ? { callers: Callers } : { callers?: V; audiences?: V extends Callers ? Audiences : never };
type NeedsUser<P, Ap, F> = Present<ListOf<P, "user"> | { [N in keyof Ap]: ListOf<Ap[N], "user"> }[keyof Ap]> extends true
  ? true : F extends readonly (infer E)[] ? (Extract<E, { kind: "connector" }> extends never ? false : true) : false;
type DeclaredDef<K extends FunctionKind, A, R, V, P, Ap, F> = Def<K, A, Exclude<R, JobContinuation>> &
  (K extends "action" ? { callers: Callers } : V extends Callers ? { callers: V } : {}) & { readonly _needsUser: NeedsUser<P, Ap, F> };
interface Builder<S extends Schema, Api, Names extends string, Apps, K extends Caps, Kind extends FunctionKind> {
  <A extends FieldsDef, R, const Db = {}, const Fl extends FilesOf<K> = never, const P = {}, const F extends readonly FetchOf<K>[] = [], const C extends Names = never, const Ap = {}, const Sch = {}, const V extends Callers | undefined = undefined>(
    def: DeclInput<S, Api, K, Db, Fl, P, F, C, Apps, Ap> & ScheduleInput<Kind, Names, Sch> & Visibility<Kind, V> & {
      args: A;
      returns: Validator<R, boolean>;
      handler: (ctx: FnCtx<S, Api, K, Db, Fl, P, F, C, Apps, Ap, Sch> & JobContext<Kind>, args: Infer<A>) => NoInfer<R> | (Kind extends "job" ? JobContinuation : never) | Promise<NoInfer<R> | (Kind extends "job" ? JobContinuation : never)>;
    }
  ): DeclaredDef<Kind, Infer<A>, R, V, P, Ap, F>;
  <A extends FieldsDef, R = never, const Db = {}, const Fl extends FilesOf<K> = never, const P = {}, const F extends readonly FetchOf<K>[] = [], const C extends Names = never, const Ap = {}, const Sch = {}, const V extends Callers | undefined = undefined>(
    this: KnownResult<R>,
    def: DeclInput<S, Api, K, Db, Fl, P, F, C, Apps, Ap> & ScheduleInput<Kind, Names, Sch> & Visibility<Kind, V> & {
      args: A;
      handler: (ctx: FnCtx<S, Api, K, Db, Fl, P, F, C, Apps, Ap, Sch> & JobContext<Kind>, args: Infer<A>) => R | Promise<R>;
    } & WithoutReturns<K>
  ): DeclaredDef<Kind, Infer<A>, Awaited<R>, V, P, Ap, F>;
}

/**
 * Обработчик вебхука `/_hooks/<имя экспорта>` на хосте приложения. Запрос проверяется подписью (`signature`: сервис из списка,
 * `{ from: "gitlab", secret }`, или своя схема `from: "custom"`; ключ это секрет приложения, `secret set`) и/или списком адресов (`allow`): нужна хотя бы одна проверка, если
 * заданы обе, запрос должен пройти обе. Выполняется как действие без пользователя: `ctx.actor` пуст, в Пачку пишет бот.
 * Платформа принимает запрос сразу, а обработчик ставит в очередь: событие приходит не больше одного раза для одного
 * идентификатора (`id`, без него по хэшу тела), упавший обработчик не повторяется. `body` описывает JSON-тело на языке `v`:
 * платформа проверяет его и при ошибке отвечает 400, а `req.body` приходит объектом (лишние поля допускаются). `verify`
 * отвечает сервису на проверку адреса при подключении (`url_verification` у Slack, `hub.challenge` у Meta): без базы и
 * сети, две секунды; вернул `undefined`, значит запрос обычный. `reply` задаёт ответ на принятый запрос и повтор: статус
 * 200, 201, 202 или 204, тип и тело до 1 КБ; без него 200 и `{"ok":true}`.
 */
interface WebhookBuilder<S extends Schema, Api, Names extends string, Apps> {
  <B extends AnyValidator, const P = {}, const F extends readonly BackgroundFetchEntry[] = [], const C extends Names = never, const Fl extends FilesDecl = never, const Ap = {}, const Sch = {}>(
    def: DeclInput<S, Api, BackgroundCaps<false>, {}, Fl, P, F, C, Apps, Ap> & ScheduleInput<"webhook", Names, Sch> &
      WebhookAuth & {
        body: B;
        verify?: (req: WebhookVerifyRequest) => WebhookVerifyReply | void;
        reply?: WebhookReply;
        handler: (ctx: FnCtx<S, Api, BackgroundCaps<false>, {}, Fl, P, F, C, Apps, Ap, Sch>, req: WebhookRequest<TypeOf<B>>) => unknown | Promise<unknown>;
      }
  ): WebhookDef<TypeOf<B>>;
  <const P = {}, const F extends readonly BackgroundFetchEntry[] = [], const C extends Names = never, const Fl extends FilesDecl = never, const Ap = {}, const Sch = {}>(
    def: DeclInput<S, Api, BackgroundCaps<false>, {}, Fl, P, F, C, Apps, Ap> & ScheduleInput<"webhook", Names, Sch> &
      WebhookAuth & {
        body?: undefined;
        verify?: (req: WebhookVerifyRequest) => WebhookVerifyReply | void;
        reply?: WebhookReply;
        handler: (ctx: FnCtx<S, Api, BackgroundCaps<false>, {}, Fl, P, F, C, Apps, Ap, Sch>, req: WebhookRequest) => unknown | Promise<unknown>;
      }
  ): WebhookDef;
}

/**
 * Обработчик события Пачки, на каждый тип одна функция. Событие типизировано по схеме Пачки. Выполняется как действие без
 * пользователя: пишите в базу через `ctx.runMutation`, отвечайте в чат через `ctx.pachca.bot`. Платформа проверяет
 * подлинность события и отбрасывает повторную доставку, упавший обработчик не повторяется. События от бота самого
 * приложения не приходят.
 */
interface PachcaEventBuilder<S extends Schema, Api, Names extends string, Apps> {
  <E extends PachcaEventType, const P = {}, const F extends readonly BackgroundFetchEntry[] = [], const C extends Names = never, const Fl extends FilesDecl = never, const Ap = {}, const Sch = {}>(
    event: E,
    def: DeclInput<S, Api, BackgroundCaps<false>, {}, Fl, P, F, C, Apps, Ap> & ScheduleInput<"webhook", Names, Sch> & {
      /** Запускать только на события, автор которых входит хотя бы в одну аудиторию. Без `audiences` на события всех. */
      audiences?: Audiences;
      handler: (ctx: FnCtx<S, Api, BackgroundCaps<false>, {}, Fl, P, F, C, Apps, Ap, Sch>, event: PachcaEvents[E]) => unknown | Promise<unknown>;
    }
  ): PachcaEventDef<E>;
}

/**
 * Виджет в сообщении чата: функция возвращает блоки (`WidgetResult`), рисует их Пачка. Сообщение с виджетом отправляет кто
 * угодно через поле `widget` API Пачки, там же задают высоту и экран, который открывает нажатие. Функция выполняется от имени того, кто смотрит (`ctx.actor`): она сама решает, что ему
 * показать, и сама проверяет право видеть запись из аргументов. Запускается при каждом просмотре чата, поэтому запись и внешние
 * запросы с последствиями держите в кнопках. Кнопка вызывает открытые функции из `calls`. По возможностям виджет это действие,
 * `callers` и `returns` у него нет.
 */
interface WidgetBuilder<S extends Schema, Api, Names extends string> {
  <A extends FieldsDef, const Fl extends FilesDecl = never, const P = {}, const F extends readonly FetchEntry[] = [], const C extends Names = never>(
    def: DeclInput<S, Api, WidgetCaps, {}, Fl, P, F, C, {}, {}> & {
      /** Кому открыт: тем, кто видит приложение и входит хотя бы в одну аудиторию. Остальные видят заглушку. */
      audiences?: Audiences;
      args: A;
      /** `ctx.actor` это тот, кто смотрит: у виджета он есть всегда. */
      handler: (ctx: FnCtx<S, Api, WidgetCaps, {}, Fl, P, F, C> & { readonly actor: Actor }, args: Infer<A>) => WidgetResult | Promise<WidgetResult>;
    }
  ): WidgetDef<Infer<A>>;
}

/** Строители функций с типами приложения. В коде приложения их импортируют из `_generated/server`: `import { query } from "../_generated/server"`. */
export function createFunctions<S extends Schema, Api = {}, Names extends string = string, Apps = {}>() {
  const build = (kind: FunctionKind) => (def: { handler: (ctx: any, args: any) => unknown }) => ({ kind, ...def });
  return {
    query: build("query") as unknown as Builder<S, Api, Names, Apps, QueryCaps<true>, "query">,
    mutation: build("mutation") as unknown as Builder<S, Api, Names, Apps, MutationCaps<true>, "mutation">,
    action: build("action") as unknown as Builder<S, Api, Names, Apps, ActionCaps, "action">,
    /** Работа с ID и результатом. Исполнителя определяет источник запуска. */
    job: build("job") as unknown as Builder<S, Api, Names, Apps, ActionCaps, "job">,
    widget: build("widget") as unknown as WidgetBuilder<S, Api, Names>,
    webhook: ((def: { handler: (ctx: any, req: any) => unknown }) => ({ kind: "webhook", args: {}, ...def })) as unknown as WebhookBuilder<S, Api, Names, Apps>,
    pachcaEvent: (<E extends PachcaEventType>(event: E, def: { handler: (ctx: any, event: any) => unknown }) =>
      ({ kind: "pachcaEvent", args: {}, event, ...def })) as unknown as PachcaEventBuilder<S, Api, Names, Apps>,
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
  D extends QueryDef<infer A, infer R> ? FunctionRef<"query", A, R, N>
  : D extends MutationDef<infer A, infer R> ? FunctionRef<"mutation", A, R, N>
  : D extends ActionDef<infer A, infer R> ? FunctionRef<"action", A, R, N>
  : D extends JobDef<infer A, infer R> ? FunctionRef<"job", A, R, N>
  : D extends WidgetDef<infer A> ? FunctionRef<"widget", A, WidgetResult, N>
  : never;

type Permissions<D> = D extends { readonly _needsUser: infer U } ? { readonly _needsUser: U } : {};
type RefOf<D, N extends string> = D extends { callers: Callers } | WidgetDef ? Reference<D, N> & Permissions<D> : never;
type InternalRefOf<D, N extends string> = D extends { callers: Callers } | WidgetDef ? never : Reference<D, N> & Permissions<D> & { readonly _internal: true };

/** `api.<модуль>.<функция>` для открытых функций модулей `server/*.ts`. */
export type ApiFromModules<M> = {
  [Mod in keyof M & string]: {
    [Fn in keyof M[Mod] & string as RefOf<M[Mod][Fn], `${Mod}.${Fn}`> extends never ? never : Fn]: RefOf<M[Mod][Fn], `${Mod}.${Fn}`>;
  };
};

/** `internal.<модуль>.<функция>` для внутренних функций: их зовут `ctx.runQuery`, `ctx.runMutation` и `ctx.scheduler`. */
export type InternalFromModules<M> = {
  [Mod in keyof M & string]: {
    [Fn in keyof M[Mod] & string as InternalRefOf<M[Mod][Fn], `${Mod}.${Fn}`> extends never ? never : Fn]: InternalRefOf<M[Mod][Fn], `${Mod}.${Fn}`>;
  };
};

// Только ключи, поэтому без циклов в типах.
/** Имена `модуль.функция` всех экспортов модулей: из них `calls`. */
export type FunctionNames<M> = { [Mod in keyof M & string]: `${Mod}.${keyof M[Mod] & string}` }[keyof M & string];

