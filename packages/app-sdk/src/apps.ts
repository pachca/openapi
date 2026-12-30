import { operation } from "./outcomes.js";
// Функции других приложений: ссылки из apps.ts, вызов через ctx.apps и отказ вызова.

import type { AppContracts } from "./server.js";
import { make, type FieldsDef, type JsonSchema, type Validator } from "./values.js";

/** Настройки вызова функции другого приложения. */
export interface AppCallOptions {
  /**
   * Ключ повтора: второй вызов с тем же ключом и теми же аргументами за 10 минут вернёт первый ответ, а функция второй раз не
   * запустится. Ключ с другими аргументами это отказ `platform_idempotency_conflict`.
   */
  readonly idempotencyKey?: string;
}

/**
 * Отказ вызова функции другого приложения (`ctx.apps`): `code` и `message` от вызванной функции или от платформы. `platform_timeout` и
 * `platform_app_unavailable` значат, что исход неизвестен: функция могла выполниться. `platform_unavailable` значит, что она не запускалась. При
 * `platform_consent_required` требуется согласие сотрудника в исходном приложении.
 *
 * Передайте отказ дальше без изменений или верните собственный код и текст через `err`.
 */
export class AppCallError extends Error {
  // Приложение, SDK и платформа собираются в разные бандлы, `instanceof` между ними не работает
  /** Служебный признак отказа другого приложения. */
  readonly isAppCallError = true;
  readonly code: string;
  readonly status: number;
  /** Имя привязки: экспорт из `apps.ts` без суффикса App. */
  readonly app: string;
  /** Функция другого приложения: `"модуль.функция"`. */
  readonly fn: string;
  /** Ссылка, которая открывает вызванное приложение в Пачке. `null`, если вызов до него не дошёл. */
  readonly appUrl: string | null;

  constructor(message: string, options: { code: string; status: number; app: string; fn: string; appUrl?: string | null }) {
    super(message);
    this.name = "AppCallError";
    this.code = options.code;
    this.status = options.status;
    this.app = options.app;
    this.fn = options.fn;
    this.appUrl = options.appUrl ?? null;
  }
}

// Ключи-символы: у модулей приложения могут быть любые имена, в том числе id и name. Реестр символов общий, потому что apps.ts
// и сборка собираются в разные бандлы.
/** Приложение, которое описывает ссылка из `apps.ts`. */
export const appHandle: unique symbol = Symbol.for("pachca.app");
/** Функция, на которую указывает ссылка `metabaseApp.sales.byRegion`. */
export const appFunction: unique symbol = Symbol.for("pachca.app.function");

/** Функция в контракте другого приложения. */
interface ContractFunction {
  readonly kind: string;
  readonly args: FieldsDef;
  readonly returns: Validator<any, false>;
  readonly needsUser?: true;
}

/**
 * Ссылка на функцию другого приложения: `metabaseApp.sales.byRegion`. Перечисляется в `apps: { user: [...], bot: [...] }`, а вызывают
 * её через `ctx.apps(metabaseApp).user.sales.byRegion(...)`. Описания `args` и `returns` годятся своим функциям:
 * `args: metabaseApp.sales.byRegion.args`. У `job` в `returns` итог задания.
 */
export interface AppFunction<Id extends string = string, N extends string = string, K extends string = string, A extends FieldsDef = FieldsDef, R = unknown, U extends boolean = boolean, Errors extends string = string> {
  readonly [appFunction]: { readonly app: Id; readonly fn: N; readonly kind: K; readonly needsUser: U; readonly errors: Errors };
  readonly args: A;
  readonly returns: Validator<R, false>;
}

type ModulesOf<Id extends string, C> = {
  readonly [M in keyof C]: {
    readonly [F in keyof C[M]]: C[M][F] extends { readonly kind: infer K extends string; readonly args: infer A extends FieldsDef; readonly returns: Validator<infer R, false> }
      ? AppFunction<Id, `${M & string}.${F & string}`, K, A, R, C[M][F] extends { readonly needsUser: true } ? true : false, C[M][F] extends { readonly errors: infer E extends string } ? E : never>
      : never;
  };
};
/** Приложение из `apps.ts`: его открытые функции `metabaseApp.<модуль>.<функция>`. */
export type OtherApp<Id extends string> = { readonly [appHandle]: Id } & ModulesOf<Id, Id extends keyof AppContracts ? AppContracts[Id] : {}>;
/** Из id, который зависит от режима, остаётся тот, чей контракт загрузил `check` этого режима. Id неизвестного типа может быть любым из них. */
type KnownId<Id extends string> = string extends Id ? keyof AppContracts & string : [Extract<Id, keyof AppContracts>] extends [never] ? Id : Extract<Id, keyof AppContracts>;

/** Приложение, как его видят SDK и сборка. `name` ставит сборка по имени экспорта в `apps.ts`. */
export interface AppHandle {
  readonly id: string;
  name?: string;
}
interface FunctionHandle {
  readonly app: AppHandle;
  readonly fn: string;
  readonly kind: string | undefined;
}

/** Контракт функции, с которым собрано приложение: вид и JSON Schema аргументов и результата. */
export interface RegisteredFunction {
  readonly kind: string;
  readonly args: JsonSchema;
  readonly returns: JsonSchema;
}
const contracts = new Map<string, Readonly<Record<string, RegisteredFunction>>>();

/** Контракты приложений из `apps.ts` по id. Их даёт сборка до того, как выполнятся модули `server/`. */
export function registerContracts(byId: Readonly<Record<string, Readonly<Record<string, RegisteredFunction>>>>): void {
  for (const [id, functions] of Object.entries(byId)) contracts.set(id, functions);
}

/** Объект, у которого есть любое имя: необъявленная функция даёт понятный отказ, а не `TypeError`. */
const named = (get: (key: string) => unknown, own: Readonly<Record<symbol, unknown>> = {}): unknown =>
  new Proxy({}, { get: (_, key) => (typeof key === "symbol" ? own[key] : key === "then" ? undefined : get(key)) });

/** Ссылка на таблицу чужого приложения в своей схеме ничего не значит, остаётся число. */
function foreign(schema: unknown): JsonSchema {
  const { "x-table": _table, "x-ref": _ref, ...rest } = schema as Record<string, unknown>;
  return {
    ...rest,
    ...(rest.properties ? { properties: Object.fromEntries(Object.entries(rest.properties as object).map(([k, s]) => [k, foreign(s)])) } : {}),
    ...(rest.items ? { items: foreign(rest.items) } : {}),
    ...(Array.isArray(rest.anyOf) ? { anyOf: rest.anyOf.map(foreign) } : {}),
  } as JsonSchema;
}

function functionRef(app: AppHandle, fn: string): unknown {
  const contract = () => {
    const f = contracts.get(app.id)?.[fn];
    if (!f) throw new Error(`apps.ts: в контракте приложения ${app.name ?? app.id} нет функции ${fn}, обновите контракт командой npx pachca-app check`);
    return f;
  };
  return Object.freeze({
    [appFunction]: Object.freeze({ app, fn, get kind() { return contracts.get(app.id)?.[fn]?.kind; } }),
    get args() {
      const { properties, required } = contract().args as { properties?: Record<string, unknown>; required?: readonly string[] };
      return Object.fromEntries(Object.entries(properties ?? {}).map(([k, s]) => [k, make(foreign(s), !required?.includes(k))]));
    },
    get returns() {
      return make(foreign(contract().returns), false);
    },
  });
}

/**
 * Приложение, функции которого вызывает ваше. В `apps.ts`: `export const metabaseApp = app({ id: "lzvwvexo2ccq" })`. Id может
 * зависеть от режима: `import.meta.env.MODE` или `VITE_*`.
 */
export function app<const Id extends string>({ id }: { id: Id }): OtherApp<KnownId<Id>> {
  const handle: AppHandle = { id };
  const refs = new Map<string, unknown>();
  const ref = (fn: string) => {
    if (!refs.has(fn)) refs.set(fn, functionRef(handle, fn));
    return refs.get(fn);
  };
  return named((module) => named((method) => ref(`${module}.${method}`)), { [appHandle]: handle }) as OtherApp<KnownId<Id>>;
}

/** Приложение за ссылкой из `apps.ts` или `undefined`, если это не она. */
export const handleOf = (value: unknown): AppHandle | undefined =>
  typeof value === "object" && value !== null ? (value as { [appHandle]?: AppHandle })[appHandle] : undefined;

/** Имена привязок: `metabaseApp` из `apps.ts` получает имя `metabase`. `ids` это id, с которыми загружены контракты. */
export function bindApps(bindings: Readonly<Record<string, unknown>>, ids: Readonly<Record<string, string>>): void {
  for (const [name, id] of Object.entries(ids)) {
    const handle = handleOf(bindings[`${name}App`]);
    if (handle?.id !== id) throw new Error(`apps.ts: изменился id ${name}App во время сборки`);
    handle.name = name;
  }
}

/** Функции одного приложения по стороне вызова. */
export type AppSides = { readonly user?: readonly string[]; readonly bot?: readonly string[] };
/** `apps` в `app.json`: функции по имени привязки. */
export type BuiltAppsDecl = Readonly<Record<string, AppSides>>;

/** `apps: { user: [metabaseApp.sales.byRegion] }` по имени привязки: `{ metabase: { user: ["sales.byRegion"] } }`. */
export function appsByName(fn: string, declared: { readonly user?: readonly unknown[]; readonly bot?: readonly unknown[] }): BuiltAppsDecl {
  const out: Record<string, { user?: string[]; bot?: string[] }> = {};
  for (const side of ["user", "bot"] as const) {
    for (const value of declared[side] ?? []) {
      const target = (value as { [appFunction]?: FunctionHandle } | null | undefined)?.[appFunction];
      if (!target) throw new Error(`${fn}: apps.${side}: перечисляйте ссылки из apps.ts, например metabaseApp.sales.byRegion`);
      const { name, id } = target.app;
      if (name === undefined) throw new Error(`${fn}: apps.${side}: приложение ${id} не экспортировано из apps.ts`);
      ((out[name] ??= {})[side] ??= []).push(target.fn);
    }
  }
  return out;
}

/**
 * Вызов от платформы: имя привязки, сторона, функция, аргументы, ключ повтора. Возвращает значение функции, а отказ другого
 * приложения бросает ошибкой с `isAppCallError: true`, `code`, `status`, `message` и `appUrl`.
 */
export type AppsTransport = (app: string, side: "user" | "bot", fn: string, args: unknown, options: AppCallOptions) => Promise<unknown>;

/** Задание другого приложения как цель `ctx.job.call`. */
export interface AppJobTarget {
  readonly app: string;
  readonly side: "user" | "bot";
  readonly fn: string;
}
const jobTargets = new WeakMap<object, AppJobTarget>();
/** Цель, если это `ctx.apps(app).user.<модуль>.<задание>`. */
export const jobTargetOf = (value: unknown): AppJobTarget | undefined => (typeof value === "function" ? jobTargets.get(value) : undefined);

interface AppsOptions {
  /** Функция это `job`: чужие задания там доступны только через `ctx.job.call`. */
  readonly inJob: boolean;
  /** Отказ на то, чего в объявлении нет. */
  readonly undeclared: (fn: string, what: string, fix: string) => Error;
  /** Отказ на вызов, который объявлен, но так не делается. */
  readonly forbidden: (message: string) => Error;
}

/** `ctx.apps` функции `name` по её объявлению `apps`. */
export function appsOf(name: string, declared: BuiltAppsDecl, call: AppsTransport | undefined, { inJob, undeclared, forbidden }: AppsOptions): (app: unknown) => unknown {
  return (value) => {
    const handle = handleOf(value);
    const app = handle?.name ?? "";
    const sides = Object.hasOwn(declared, app) ? declared[app]! : undefined;
    if (!sides) throw undeclared(name, `приложения ${app || "без имени"}`, "его функции в apps: { user: [...] } или { bot: [...] }");
    const method = (side: "user" | "bot", fn: string) => {
      const isJob = contracts.get(handle!.id)?.[fn]?.kind === "job";
      const send = async (args?: unknown, options?: AppCallOptions) => {
        if (!sides[side]?.includes(fn)) throw undeclared(name, `функции ${fn} приложения ${app}`, `apps: { ${side}: [${app}App.${fn}] }`);
        if (isJob && (inJob || side === "user")) {
          throw forbidden(`${name}: ${fn} приложения ${app} это job, ${inJob ? "верните" : "от имени сотрудника его вызывают из своего job:"} return ctx.job.call(ctx.apps(${app}App).${side}.${fn}, args)`);
        }
        if (!call) {
          throw new AppCallError(`${name}: вызвать ${fn} приложения ${app} не получилось, платформа этого ещё не умеет`, { code: "platform_unavailable", status: 503, app, fn });
        }
        const key = options?.idempotencyKey;
        try {
          return await call(app, side, fn, args ?? {}, key === undefined ? {} : { idempotencyKey: String(key) });
        } catch (e) {
          const r = e as { isAppCallError?: unknown; code?: unknown; status?: unknown; message?: unknown; appUrl?: unknown } | null;
          if (r?.isAppCallError !== true) throw e;
          // Объект системного отказа отмечен в рантайме. Сохраняем его при передаче ошибки вызывающему.
          if (String(r.code).startsWith("platform_")) throw Object.assign(r, { app, fn });
          throw new AppCallError(String(r.message ?? ""), {
            code: String(r.code), status: Number(r.status), app, fn, appUrl: typeof r.appUrl === "string" ? r.appUrl : null,
          });
        }
      };
      const invoke = (args?: unknown, options?: AppCallOptions) => operation(send(args, options), "function");
      if (inJob && isJob && sides[side]?.includes(fn)) jobTargets.set(invoke, Object.freeze({ app, side, fn }));
      return invoke;
    };
    const side = (as: "user" | "bot") => named((module) => named((fn) => method(as, `${module}.${fn}`)));
    return { user: side("user"), bot: side("bot") };
  };
}
