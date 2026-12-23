/** Настройки вызова функции другого приложения. */
export interface AppCallOptions {
  /**
   * Ключ повтора: второй вызов с тем же ключом и теми же аргументами за 10 минут вернёт первый ответ, а функция второй раз не
   * запустится. Ключ с другими аргументами это отказ `idempotency_conflict`.
   */
  readonly idempotencyKey?: string;
}

/**
 * Отказ вызова функции другого приложения (`ctx.apps`): `code` и `message` от вызванной функции или от платформы. `timeout` и
 * `app_unavailable` значат, что исход неизвестен: функция могла выполниться. `unavailable` значит, что она не запускалась. При
 * `consent_required` сотрудник ещё не дал согласие тому приложению: покажите ему ссылку `appUrl`.
 *
 * Непойманная ошибка это сбой вашей функции (`function_error`), её код до экрана не доходит. Ожидаемые коды ловите и бросайте
 * свой `AppError`.
 */
export class AppCallError extends Error {
  // Приложение, SDK и платформа собираются в разные бандлы, `instanceof` между ними не работает
  /** Служебный признак отказа другого приложения. */
  readonly isAppCallError = true;
  readonly code: string;
  readonly status: number;
  /** Имя привязки: файл `apps/<имя>.json`. */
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

/**
 * Вызов от платформы: имя привязки, сторона, функция, аргументы, ключ повтора. Возвращает значение функции, а отказ другого
 * приложения бросает ошибкой с `isAppCallError: true`, `code`, `status`, `message` и `appUrl`.
 */
export type AppsTransport = (app: string, side: "user" | "bot", fn: string, args: unknown, options: AppCallOptions) => Promise<unknown>;

type Sides = { readonly user?: readonly string[]; readonly bot?: readonly string[] };

/** Объект, у которого есть любое имя: необъявленная функция даёт понятный отказ, а не `TypeError`. */
const named = (get: (key: string) => unknown): unknown =>
  new Proxy({}, { get: (_, key) => (typeof key === "string" && key !== "then" ? get(key) : undefined) });

/** `ctx.apps` функции `name` по её объявлению `apps`. `undeclared` строит отказ на то, чего в объявлении нет. */
export function appsOf(
  name: string,
  declared: Readonly<Record<string, Sides>>,
  call: AppsTransport | undefined,
  undeclared: (fn: string, what: string, fix: string) => Error
): (app: unknown) => unknown {
  return (value) => {
    const app = String((value as { name?: unknown } | null | undefined)?.name ?? "");
    const sides = Object.hasOwn(declared, app) ? declared[app]! : undefined;
    if (!sides) throw undeclared(name, `приложения ${app || "без имени"}`, `apps: { ${JSON.stringify(app)}: { … } }`);
    const side = (as: "user" | "bot") =>
      named((module) =>
        named((method) => async (args?: unknown, options?: AppCallOptions) => {
          const fn = `${module}.${method}`;
          if (!sides[as]?.includes(fn)) throw undeclared(name, `функции ${fn} приложения ${app}`, `apps: { ${JSON.stringify(app)}: { ${as}: ["${fn}"] } }`);
          if (!call) {
            throw new AppCallError(`${name}: вызвать ${fn} приложения ${app} не получилось, платформа этого ещё не умеет`, { code: "unavailable", status: 503, app, fn });
          }
          const key = options?.idempotencyKey;
          try {
            return await call(app, as, fn, args ?? {}, key === undefined ? {} : { idempotencyKey: String(key) });
          } catch (e) {
            const r = e as { isAppCallError?: unknown; code?: unknown; status?: unknown; message?: unknown; appUrl?: unknown } | null;
            if (r?.isAppCallError !== true) throw e;
            throw new AppCallError(String(r.message ?? ""), {
              code: String(r.code), status: Number(r.status), app, fn, appUrl: typeof r.appUrl === "string" ? r.appUrl : null,
            });
          }
        })
      );
    return { user: side("user"), bot: side("bot") };
  };
}
