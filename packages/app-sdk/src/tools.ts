import type { FieldsDef, Infer, JsonSchema } from "./server.js";
import { objectSchema } from "./server.js";
import { valueProblems } from "./values.js";

/** Описание метода API Пачки (`@pachca/app-sdk/tools/pachca`) или функции другого приложения (`_generated/app-tools`) для модели. */
export interface ToolSource<Args = unknown> {
  /** Метод `раздел.метод` или функция `модуль.функция`. */
  readonly method: string;
  readonly description: string;
  /** Вызов что-то меняет: если исход неизвестен, модель его не повторит. */
  readonly changes: boolean;
  readonly schema: JsonSchema;
  readonly _args?: Args;
}

type Less = [never, 0, 1, 2];
/** Пути полей: `query`, `query.status`, `body.message.content`. */
type PathOf<T, Depth extends number = 3> = [Depth] extends [0] ? never : T extends readonly unknown[] ? never : T extends object
  ? { [K in keyof T & string as string extends K ? never : K]-?: K | `${K}.${PathOf<NonNullable<T[K]>, Less[Depth]>}` } extends infer Paths ? Paths[keyof Paths] & string : never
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
export interface SourceTool<Args, P extends string> {
  /** Поля, которые заполняет модель: `["query.status"]`. Остальные она не видит, их ставит `run`. */
  readonly only: readonly P[];
  /** Своё описание вместо описания метода. */
  readonly description?: string;
  /** Вызов метода. Доступны только методы, которые объявила функция. Вернувшееся значение прочитает модель, отдавайте из него нужное. */
  readonly run: (args: Only<Args, P>) => unknown;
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

/** Схема, в которой остались только поля с этими путями. */
function pick(whole: JsonSchema, paths: readonly string[], method: string): JsonSchema {
  const variants = (whole as { anyOf?: readonly JsonSchema[] }).anyOf ?? [whole]; // объект, вместо которого бывает null
  const schema = variants.find((s) => (s as { type?: unknown }).type === "object") ?? whole;
  const all = fields(schema);
  const unknown = paths.map((p) => p.split(".")[0]!).find((k) => !Object.hasOwn(all, k));
  if (unknown !== undefined) throw new Error(`${method}: поля ${unknown} из only нет в аргументах`);
  const inner = (k: string) => paths.filter((p) => p.startsWith(`${k}.`)).map((p) => p.slice(k.length + 1));
  const properties = Object.fromEntries(
    Object.entries(all).flatMap(([k, s]) => (paths.includes(k) ? [[k, s]] : inner(k).length ? [[k, pick(s, inner(k), method)]] : []))
  );
  return { ...schema, properties, required: required(schema).filter((k) => Object.hasOwn(properties, k)) } as JsonSchema;
}

/**
 * Инструмент для модели. Из метода Пачки или функции другого приложения берутся описание и аргументы, свой описывают целиком:
 *
 *     defineTool(listTasks, {
 *       only: ["query.status"],
 *       run: ({ query }) => ctx.pachca.user.tasks.listTasks({ query: { ...query, performerIds: [me] } }),
 *     })
 *     defineTool({ description: "Заявки сотрудника", args: { status: v.string() }, run: ({ status }) => ctx.runQuery(…) })
 *
 * Прав инструмент не добавляет: `run` вызывает `ctx` функции, а там есть только то, что она объявила.
 */
export function defineTool<Args, const P extends PathOf<Args>>(source: ToolSource<Args>, tool: SourceTool<Args, P>): Tool;
export function defineTool<const F extends FieldsDef>(tool: OwnTool<F>): Tool;
export function defineTool(first: ToolSource | OwnTool<FieldsDef>, tool?: SourceTool<any, string>): Tool {
  if (tool) {
    const source = first as ToolSource;
    return { description: tool.description ?? source.description, schema: pick(source.schema, tool.only, source.method), changes: source.changes, run: tool.run };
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
/** Отказы другого приложения, после которых неизвестно, выполнилась ли функция. */
const UNKNOWN: ReadonlySet<unknown> = new Set(["timeout", "app_unavailable", "function_error", "invalid_result"]);

/** Конец ответа, конец одного инструмента, неизвестный исход или отказ, который модель может исправить. */
function kindOf(e: Refusal): "end" | "closed" | "unknown" | "refused" {
  const status = Number(e?.status);
  if (e?.isAppCallError === true) return UNKNOWN.has(e.code) ? "unknown" : status === 401 || status === 403 ? "closed" : "refused";
  if (ENDED.has(e?.code) || (e?.name === "PachcaError" && status === 401)) return "end";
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
    const json = JSON.stringify(value);
    return json.length <= maxResult ? value : { cut: `Показано начало, всего знаков: ${json.length}`, start: json.slice(0, maxResult) };
  };

  const act = async (name: string, tool: Tool, schema: JsonSchema, input: unknown) => {
    if (stop.signal.aborted) return end(stop.signal.reason);
    if (++calls > maxCalls) return refusal("Больше инструменты вызывать нельзя. Ответь тем, что уже узнал");
    if (closed.has(name)) return refusal(closed.get(name)!);
    const args = input ?? {};
    const problems = valueProblems(schema, args);
    if (problems.length) return refusal(`Аргументы не подходят. ${problems.join("; ")}`);
    try {
      if (before && !(await before(name))) return end("stopped");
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
