import type { FieldsDef, Infer, JsonSchema } from "./server.js";
import { objectSchema } from "./server.js";
import { valueProblems } from "./values.js";

/** Описание метода API Пачки (`@pachca/app-sdk/tools/pachca`) или функции другого приложения (`_generated/app-tools`) для модели. */
export interface ToolSource<Args = unknown, Result = unknown> {
  /** Метод `раздел.метод` или функция `модуль.функция`. */
  readonly method: string;
  readonly description: string;
  /** Вызов что-то меняет: если исход неизвестен, модель его не повторит. */
  readonly changes: boolean;
  readonly schema: JsonSchema;
  /** Что возвращает вызов. `null`, если ответ пустой. */
  readonly returns: JsonSchema;
  readonly _args?: Args;
  readonly _returns?: Result;
}

type Less = [never, 0, 1, 2];
/** Пути полей: `query`, `query.status`, `body.message.content`. */
type PathOf<T, Depth extends number = 3> = [Depth] extends [0] ? never : T extends readonly unknown[] ? never : T extends object
  ? { [K in keyof T & string as string extends K ? never : K]-?: K | `${K}.${PathOf<NonNullable<T[K]>, Less[Depth]>}` } extends infer Paths ? Paths[keyof Paths] & string : never
  : never;
/** Пути полей результата. Массив в пути не пишут: `data.content` это `content` каждого элемента `data`. */
type ResultPath<T, Depth extends number = 3> = [Depth] extends [0] ? never : T extends readonly (infer Item)[] ? ResultPath<Item, Depth> : T extends object
  ? { [K in keyof T & string as string extends K ? never : K]-?: K | `${K}.${ResultPath<NonNullable<T[K]>, Less[Depth]>}` } extends infer Paths ? Paths[keyof Paths] & string : never
  : never;
type Head<P extends string> = P extends `${infer H}.${string}` ? H : P;
type Tail<P extends string, K extends string> = P extends `${K}.${infer Rest}` ? Rest : never;
/** Аргументы, в которых остались только поля с этими путями. */
type Only<T, P extends string> = T extends object
  ? { [K in keyof T as K extends Head<P> ? K : never]: K extends P ? T[K] : Only<NonNullable<T[K]>, Tail<P, K & string>> }
  : T;

/** Инструмент: описание для модели и код, который его выполняет. */
export interface Tool {
  readonly description: string;
  readonly schema: JsonSchema;
  readonly changes: boolean;
  readonly run: (args: never) => unknown;
}

/** Инструмент из метода Пачки или функции другого приложения. */
export interface SourceTool<Args, P extends string, Result = unknown, R extends string = never> {
  /** Поля, которые заполняет модель: `["query.status"]`. Остальные она не видит, их ставит `run`. */
  readonly only: readonly P[];
  /** Своё описание вместо описания метода. */
  readonly description?: string;
  /**
   * Поля результата, которые прочитает модель: `["data.content"]`. Их пояснения добавятся к описанию инструмента, остальные поля до
   * модели не дойдут. Тогда `run` возвращает ответ метода целиком. Без `result` модель читает всё, что вернёт `run`.
   */
  readonly result?: readonly R[];
  /** Вызов метода. Доступны только методы, которые объявила функция. */
  readonly run: (args: Only<Args, P>) => [R] extends [never] ? unknown : Result | Promise<Result>;
}

/** Свой инструмент: запрос или мутация приложения. */
export interface OwnTool<F extends FieldsDef> {
  /** Что делает инструмент и когда его брать, для модели. */
  readonly description: string;
  /** Аргументы на языке `v`, поясняет их `.describe("…")`. */
  readonly args: F;
  /** `true`, если инструмент сам меняет что-то вне базы приложения. Мутации отмечать не нужно: сорвавшаяся ничего не записала. */
  readonly changes?: boolean;
  readonly run: (args: Infer<F>) => unknown;
}

const fields = (schema: JsonSchema) => (schema as { properties?: Record<string, JsonSchema> }).properties ?? {};
const required = (schema: JsonSchema) => (schema as { required?: readonly string[] }).required ?? [];
/** Объекты схемы: они бывают в массиве и рядом с `null`. */
const objects = (schema: JsonSchema): JsonSchema[] => {
  const { anyOf, items, properties } = schema as { anyOf?: readonly JsonSchema[]; items?: JsonSchema; properties?: unknown };
  return anyOf ? anyOf.flatMap(objects) : items ? objects(items) : properties ? [schema] : [];
};
/** Продолжения путей, которые начинаются с этого поля. */
const under = (paths: readonly string[], field: string) => paths.filter((p) => p.startsWith(`${field}.`)).map((p) => p.slice(field.length + 1));

/** Схема, в которой остались только поля с этими путями. */
function pick(whole: JsonSchema, paths: readonly string[], method: string): JsonSchema {
  const schema = objects(whole)[0] ?? whole;
  const all = fields(schema);
  const unknown = paths.map((p) => p.split(".")[0]!).find((k) => !Object.hasOwn(all, k));
  if (unknown !== undefined) throw new Error(`${method}: поля ${unknown} из only нет в аргументах`);
  const properties = Object.fromEntries(
    Object.entries(all).flatMap(([k, s]) => (paths.includes(k) ? [[k, s]] : under(paths, k).length ? [[k, pick(s, under(paths, k), method)]] : []))
  );
  return { ...schema, properties, required: required(schema).filter((k) => Object.hasOwn(properties, k)) } as JsonSchema;
}

/** Поле результата с пояснением: `data.content (Описание)`. */
function explain(source: ToolSource, path: string): string {
  const last = path.split(".").reduce<JsonSchema[]>((at, key) => at.flatMap(objects).flatMap((o) => (Object.hasOwn(fields(o), key) ? [fields(o)[key]!] : [])), [source.returns])[0];
  if (!last) throw new Error(`${source.method}: поля ${path} из result нет в ответе`);
  const { description } = last as { description?: string };
  return description ? `${path} (${description})` : path;
}

/** Значение, в котором остались только поля с этими путями. */
function take(value: unknown, paths: readonly string[]): unknown {
  if (Array.isArray(value)) return value.map((item) => take(item, paths));
  if (typeof value !== "object" || value === null) return value;
  return Object.fromEntries(
    Object.entries(value).flatMap(([k, inner]) => (paths.includes(k) ? [[k, inner]] : under(paths, k).length ? [[k, take(inner, under(paths, k))]] : []))
  );
}

/**
 * Инструмент для модели. Из метода Пачки или функции другого приложения берутся описание и аргументы, свой описывают целиком:
 *
 *     defineTool(listTasks, {
 *       only: ["query.status"],
 *       result: ["data.content", "data.dueAt"],
 *       run: ({ query }) => ctx.pachca.user.tasks.listTasks({ query: { ...query, performerIds: [me] } }),
 *     })
 *     defineTool({ description: "Заявки сотрудника", args: { status: v.string() }, run: ({ status }) => ctx.runQuery(…) })
 *
 * Прав инструмент не добавляет: `run` вызывает `ctx` функции, а там есть только то, что она объявила.
 */
export function defineTool<Args, Result, const P extends PathOf<Args>, const R extends ResultPath<Result> = never>(source: ToolSource<Args, Result>, tool: SourceTool<Args, P, Result, R>): Tool;
export function defineTool<const F extends FieldsDef>(tool: OwnTool<F>): Tool;
export function defineTool(first: ToolSource | OwnTool<FieldsDef>, tool?: SourceTool<any, string, unknown, string>): Tool {
  if (tool) {
    const source = first as ToolSource;
    const { only, result, run, description = source.description } = tool;
    const { method, changes } = source;
    const schema = pick(source.schema, only, method);
    if (!result) return { description, schema, changes, run };
    const returned = `Возвращает: ${result.map((path) => explain(source, path)).join("; ")}`;
    return { description: `${description}\n\n${returned}`, schema, changes, run: async (args) => take(await run(args), result) };
  }
  const own = first as OwnTool<FieldsDef>;
  return { description: own.description, schema: objectSchema(own.args), changes: own.changes === true, run: own.run as Tool["run"] };
}

/** Инструмент в том виде, в каком его принимают библиотеки: имя, описание, JSON Schema аргументов и выполнение. */
export interface ReadyTool {
  readonly name: string;
  readonly description: string;
  readonly inputSchema: { readonly [key: string]: unknown };
  readonly execute: (input: unknown) => Promise<unknown>;
}

/** Пределы и остановка ответа, в котором работают инструменты. */
export interface ModelToolsOptions {
  /** Останавливает весь ответ. Тот же сигнал отдают библиотеке: после остановки новое действие не начнётся. */
  readonly stop: AbortController;
  /** Спрашивают перед каждым действием: `false` останавливает ответ. Здесь проверяют, что его не остановил сотрудник. */
  readonly before?: (tool: string) => boolean | Promise<boolean>;
  /** Отказ инструмента: модель получит короткий текст, а здесь видна вся ошибка, например `appUrl` у `AppCallError`. */
  readonly onError?: (error: unknown, tool: string) => void;
  /** Сколько раз модель может вызвать инструменты за ответ. По умолчанию 20. */
  readonly maxCalls?: number;
  /** Сколько знаков результата прочитает модель. По умолчанию 20 000. */
  readonly maxResult?: number;
}

type Refusal = { code?: unknown; status?: unknown; name?: unknown; isAppCallError?: unknown } | null | undefined;

/** Отказы, после которых запуску больше ничего нельзя: сотрудник остановил его, отозвал согласие или потерял доступ. */
const ENDED: ReadonlySet<unknown> = new Set(["stopped", "consent_required", "access_changed"]);
/** Отказы, которые модель не исправит: сотрудник не вошёл в сервис или у функции нет этого права. */
const CLOSED: ReadonlySet<unknown> = new Set(["connector_consent_required", "connector_user_required", "no_user", "undeclared", "bad_url", "scope_missing", "bot_only"]);
/** Отказы другого приложения, после которых неизвестно, выполнилась ли функция. `conflict`: действие могло что-то сделать до отката. */
const UNKNOWN: ReadonlySet<unknown> = new Set(["timeout", "app_unavailable", "function_error", "invalid_result", "conflict"]);

/** Конец ответа, конец одного инструмента, неизвестный исход или отказ, который модель может исправить. */
function kindOf(e: Refusal): "end" | "closed" | "unknown" | "refused" {
  const status = Number(e?.status);
  if (e?.isAppCallError === true) return UNKNOWN.has(e.code) ? "unknown" : status === 401 || status === 403 ? "closed" : "refused";
  if (ENDED.has(e?.code) || (e?.name === "PachcaError" && status === 401)) return "end";
  if (CLOSED.has(e?.code)) return "closed";
  return status >= 400 && status < 500 ? "refused" : "unknown"; // отказы Пачки, своих функций и базы
}

/** Схема без служебных полей: сервисы моделей принимают не всякое слово. */
function forModel(schema: unknown): unknown {
  if (Array.isArray(schema)) return schema.map(forModel);
  if (typeof schema !== "object" || schema === null) return schema;
  return Object.fromEntries(Object.entries(schema).flatMap(([k, s]) => (k.startsWith("x-") ? [] : [[k, forModel(s)]])));
}

const NAME = /^[a-zA-Z0-9_-]{1,64}$/;
const refusal = (error: string) => ({ error });

/**
 * Инструменты одного ответа для библиотеки с циклом модели. Действия идут по одному. Перед каждым проверяется, что ответ не
 * остановлен, аргументы сверяются с описанием, а отказ модель получает текстом `{ error }`. Действие, после которого неизвестно,
 * выполнилось ли оно, второй раз не запускается.
 */
export function modelTools(options: ModelToolsOptions, tools: { readonly [name: string]: Tool }): ReadyTool[] {
  const { stop, before, onError, maxCalls = 20, maxResult = 20_000 } = options;
  const closed = new Map<string, string>();
  let calls = 0;
  let queue: Promise<unknown> = Promise.resolve();

  const end = (reason: unknown): never => {
    if (!stop.signal.aborted) stop.abort(reason);
    throw stop.signal.reason;
  };

  const failed = (name: string, tool: Tool, e: unknown) => {
    const kind = kindOf(e as Refusal);
    if (kind === "end") return end(e);
    onError?.(e, name);
    if (kind === "refused") return refusal(String((e as Error).message));
    if (kind === "unknown" && !tool.changes) return refusal("Не получилось. Можно попробовать ещё раз");
    const why = kind === "closed" ? String((e as Error).message) : "Неизвестно, выполнилось ли действие. Не повторяй его и скажи об этом";
    closed.set(name, why);
    return refusal(why);
  };

  const readable = (value: unknown) => {
    if (value === undefined) return "Готово";
    const text = typeof value === "string" ? value : JSON.stringify(value);
    if (text.length <= maxResult) return value;
    const start = text.slice(0, maxResult).replace(/[\ud800-\udbff]$/, ""); // половину эмодзи сервис модели не примет
    return { cut: `Показано начало, всего знаков: ${text.length}`, start };
  };

  /** Можно ли начинать. Ошибка самой проверки инструмент не закрывает: действия ещё не было. */
  const allowed = async (name: string) => {
    try {
      return !before || (await before(name)) || end("stopped");
    } catch (e) {
      if (stop.signal.aborted) throw e;
      if (kindOf(e as Refusal) === "end") return end(e);
      onError?.(e, name);
      return false;
    }
  };

  const act = async (name: string, tool: Tool, schema: JsonSchema, input: unknown) => {
    if (stop.signal.aborted) return end(stop.signal.reason);
    if (++calls > maxCalls) return refusal("Больше инструменты вызывать нельзя. Ответь тем, что уже узнал");
    if (closed.has(name)) return refusal(closed.get(name)!);
    const args = input ?? {};
    const problems = valueProblems(schema, args);
    if (problems.length) return refusal(`Аргументы не подходят. ${problems.join("; ")}`);
    if (!(await allowed(name))) return refusal("Действие не началось. Можно попробовать ещё раз");
    if (stop.signal.aborted) return end(stop.signal.reason); // остановили, пока шла проверка
    try {
      return readable(await tool.run(args as never));
    } catch (e) {
      if (stop.signal.aborted) throw e;
      return failed(name, tool, e);
    }
  };

  return Object.entries(tools).map(([name, tool]) => {
    if (!NAME.test(name)) throw new Error(`инструмент ${name}: имя это латиница, цифры, _ и -, до 64 знаков`);
    const schema = forModel(tool.schema) as JsonSchema;
    const execute = (input: unknown) => {
      const turn = queue.then(() => act(name, tool, schema, input));
      queue = turn.catch(() => {});
      return turn;
    };
    return { name, description: tool.description, inputSchema: schema, execute };
  });
}
