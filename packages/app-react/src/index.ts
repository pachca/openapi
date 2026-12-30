import { use, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { ok, err, ResultAsync, type Result } from "@pachca/app-sdk";
import type {
  FunctionError,
  FunctionRef,
  JobId,
  JobPhase,
  JobState,
  JobStatus,
  OptimisticStore,
  Pachca,
} from "@pachca/app-sdk";
import type { WidgetAction, WidgetResult } from "@pachca/app-sdk/server";
import { jobsApi } from "@pachca/app-sdk/api";

export type { FunctionError, FunctionRef, JobId, JobPhase, JobState, JobStatus, OptimisticStore };
export { FileImage, useFileSrc, type FileImageProps, type FileSrc } from "./files.js";

const client = (): Pachca => {
  const p = (globalThis as { pachca?: Pachca }).pachca;
  if (!p) throw new Error("window.pachca нет: приложение открывается только в Пачке (npx pachca-app ship) или в npx pachca-app preview");
  return p;
};

/** Отказ вызова функции с кодом приложения или платформы. */
export function isFunctionError(e: unknown): e is FunctionError {
  const p = (globalThis as { pachca?: Pachca }).pachca;
  return p?.FunctionError ? e instanceof p.FunctionError : false;
}

type AnyRef<K extends "query" | "mutation" | "action" | "job"> = FunctionRef<K, any, any>;
type ArgsOf<F> = F extends FunctionRef<any, infer A, any> ? A : never;
type ResultOf<F> = F extends FunctionRef<any, any, infer R> ? R : never;
/** Аргументы можно опустить, если все поля необязательны (например `{}`). */
type OptionalArgs<A> = {} extends A ? [args?: A] : [args: A];

const keyOf = (name: string, args: unknown) => `${name}\u0000${JSON.stringify(args)}`;

type QueryResult<F> = Result<ResultOf<F>, FunctionError>;

/** Подписка на результат запроса. До первого ответа и при `"skip"` возвращает `undefined`. */
export function useQuery<F extends AnyRef<"query">>(
  ref: F,
  ...rest: {} extends ArgsOf<F> ? [args?: ArgsOf<F> | "skip"] : [args: ArgsOf<F> | "skip"]
): QueryResult<F> | undefined {
  const args = rest[0] ?? {};
  const key = args === "skip" ? null : keyOf(ref._name, args);
  const [state, setState] = useState<{ key: string; result: QueryResult<F> }>();
  useEffect(() => {
    if (key === null) return;
    return client().subscribe(ref, args as ArgsOf<F>, (value) => setState({ key, result: ok(value) }), {
      onError: (error) => setState({ key, result: err(error) }),
    });
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return state?.key === key ? state.result : undefined;
}

// До первого commit эффекты ещё не работают. Первый ответ нужен повторному рендеру Suspense,
// а не открытая подписка, которую некому снять, если экран так и не смонтируется.
const firstReads = new WeakMap<Pachca, Map<string, Promise<Result<unknown, FunctionError>>>>();

/** Живой запрос с загрузкой в ближайшем Suspense. Ожидаемый отказ приходит как `err`. */
export function useSuspenseQuery<F extends AnyRef<"query">>(ref: F, ...rest: OptionalArgs<ArgsOf<F>>): QueryResult<F> {
  const args = (rest[0] ?? {}) as ArgsOf<F>;
  const live = useQuery(ref, args);
  const p = client();
  const key = keyOf(ref._name, args);
  const first = useMemo(() => {
    let cache = firstReads.get(p);
    if (!cache) firstReads.set(p, cache = new Map());
    let pending = cache.get(key);
    if (!pending) {
      pending = Promise.resolve(p.query(ref, args));
      cache.set(key, pending);
      // Если рендер отменён, cleanup эффекта не случится. Ограничиваем и число зависших запросов.
      if (cache.size > 100) cache.delete(cache.keys().next().value!);
      const forget = () => {
        if (cache.get(key) === pending) cache.delete(key);
      };
      void pending.then(() => setTimeout(forget, 30000), forget);
    }
    return pending;
  }, [p, key]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const cache = firstReads.get(p);
    if (cache?.get(key) === first) cache.delete(key);
  }, [p, key, first]);
  const initial = use(first) as QueryResult<F>;
  return live ?? initial;
}

/** Функция мутации; `withOptimisticUpdate` даёт её же с оптимистичным обновлением живых запросов. */
export interface ReactMutation<F extends AnyRef<"mutation">> {
  (...args: OptionalArgs<ArgsOf<F>>): ResultAsync<ResultOf<F>, FunctionError>;
  /**
   * Та же мутация, но сразу показывает ожидаемый результат: `update` меняет живые запросы через `store.setQuery`.
   * Ожидаемое значение держится, пока сервер не подтвердит запись, потом его сменяет настоящее, а при отказе оно просто пропадает.
   */
  withOptimisticUpdate(update: (store: OptimisticStore, args: ArgsOf<F>) => void): ReactMutation<F>;
}

function makeMutation<F extends AnyRef<"mutation">>(ref: F, update?: (store: OptimisticStore, args: ArgsOf<F>) => void): ReactMutation<F> {
  const run = ((args?: ArgsOf<F>) =>
    client().mutation(ref, (args ?? {}) as ArgsOf<F>, { optimisticUpdate: update })) as unknown as ReactMutation<F>;
  run.withOptimisticUpdate = (u) => makeMutation(ref, u);
  return run;
}

/**
 * Мутация. Выполняется ровно один раз, даже если связь оборвалась, и по порядку вызовов. Отказ приходит как `err`.
 *
 *   const add = useMutation(api.notes.add).withOptimisticUpdate((store, { text }) => { … });
 *   await add({ text });
 */
export function useMutation<F extends AnyRef<"mutation">>(ref: F): ReactMutation<F> {
  return useMemo(() => makeMutation(ref), [ref._name]); // eslint-disable-line react-hooks/exhaustive-deps
}

/**
 * Действие: внешний вызов, повтор которого безвреден (поиск, чтение). Выполняется не больше одного раза, при обрыве связи
 * возвращает отказ `platform_connection_lost`. То, что нельзя повторять (письмо, платёж), делайте `job` и `useJob`.
 */
export function useAction<F extends AnyRef<"action">>(ref: F): (...args: OptionalArgs<ArgsOf<F>>) => ResultAsync<ResultOf<F>, FunctionError> {
  return useCallback(
    (args?: ArgsOf<F>) => client().action(ref, (args ?? {}) as ArgsOf<F>),
    [ref._name] // eslint-disable-line react-hooks/exhaustive-deps
  ) as (...args: OptionalArgs<ArgsOf<F>>) => ResultAsync<ResultOf<F>, FunctionError>;
}

export interface WidgetView {
  /** Блоки виджета: `undefined`, пока грузятся. После `press` и `refresh` прежние остаются, пока не придут новые. */
  readonly data: WidgetResult | undefined;
  /** При отказе, в том числе после повторного запроса, вместо прежних блоков приходит ошибка. */
  readonly error: Error | undefined;
  /** Вызывает `action` кнопки или голосования и запрашивает виджет заново. `picked` добавляет выбор в аргументы. При отказе возвращает `err`. */
  press(action: WidgetAction, picked?: { readonly value: unknown }): Promise<Result<null, FunctionError>>;
  /** Запрашивает виджет заново. */
  refresh(): Promise<void>;
}

/**
 * Виджет (`widget` на сервере) на экране приложения. Сам он не обновляется, как и в чате: после своих мутаций вызовите
 * `refresh`. Готовый вид даёт `<Widget />` из `@pachca/app-react/ui`.
 */
export function useWidget<A>(ref: FunctionRef<"widget", A, WidgetResult>, args: A): WidgetView {
  const key = keyOf(ref._name, args);
  const [state, setState] = useState<{ key: string; data?: WidgetResult; error?: Error }>({ key });
  const last = useRef(0);
  const refresh = useCallback(async () => {
    const n = ++last.current;
    try {
      const response = await client().action(ref, args);
      if (response.isErr()) {
        if (last.current === n) setState({ key, error: response.error });
      } else if (last.current === n) setState({ key, data: response.value });
    } catch (e) {
      const error = e instanceof Error ? e : new Error(String(e));
      if (last.current === n) setState({ key, error });
    }
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    void refresh();
    return () => void last.current++;
  }, [refresh]);
  const press = useCallback(
    async (action: WidgetAction, picked?: { readonly value: unknown }) => {
      // В ответе платформы fn это имя функции, в preview.ts может быть ссылка. Вид функции отсюда не виден, поэтому вызов
      // уходит действием: при обрыве связи он не повторится. fromWidget говорит просмотру не сверять вид.
      const _name = typeof action.fn === "string" ? action.fn : action.fn._name;
      const fn = { _name, fromWidget: true } as unknown as FunctionRef<"action", unknown, unknown>;
      const result = await client().action(fn, { ...action.args, ...picked });
      if (result.isErr()) return err(result.error);
      await refresh();
      return ok();
    },
    [refresh]
  );
  const current = state.key === key ? state : { key };
  return { data: current.data, error: current.error, press, refresh };
}

/** Ошибка принятого задания или чтения его статуса. */
export type JobError = { readonly code: string; readonly message: string };

export interface JobStatusView<R> {
  /** Состояние: `starting` пока платформа принимает запуск, `missing` для недоступного или удалённого запуска. `undefined` до запуска. */
  readonly state: JobState | "starting" | "missing" | undefined;
  /** Имя шага из `steps`, на котором сейчас задание. `undefined` у входа, до запуска и после конца. */
  readonly step: string | undefined;
  /** Чем занято незаконченное задание: `waiting` ждёт срока или вложенное задание, `ready` ждёт места в очереди, `running` работает. */
  readonly phase: JobPhase | undefined;
  /** Результат после `success` (то, что вернул обработчик). */
  readonly result: R | undefined;
  /** Ошибка после `failed`. Отказ при постановке возвращает сам `start`. */
  readonly error: JobError | undefined;
  /** Задание ещё не закончилось: `starting`, `pending` или `running`. */
  readonly isRunning: boolean;
}

export interface ReactJob<F extends AnyRef<"job">> extends JobStatusView<ResultOf<F>> {
  /** Номер задания, запущенного этим хуком или подхваченного из `localStorage` после перезагрузки. */
  readonly id: JobId<ResultOf<F>> | undefined;
  /**
   * Запускает задание и следит за ним. Платформа выполнит его не больше одного раза; запуск, как мутация, не теряется при
   * обрыве связи. При успехе возвращает номер задания в `ok`, при отказе в постановке возвращает `err`.
   */
  start(...args: OptionalArgs<ArgsOf<F>>): ResultAsync<JobId<ResultOf<F>>, FunctionError>;
  /**
   * Отменяет задание, пока оно не закончилось: следующий шаг уже не начнётся, а то, что шаг успел сделать, остаётся. `true`,
   * если отменено.
   */
  cancel(): ResultAsync<boolean, FunctionError>;
  /** Забывает задание: хук снова готов к запуску. Само задание это не отменяет. */
  reset(): void;
}

const NO_STATUS: JobStatusView<never> = { state: undefined, step: undefined, phase: undefined, result: undefined, error: undefined, isRunning: false };

function view<R>(status: JobStatus<R> | null | undefined, error?: JobError): JobStatusView<R> {
  if (error) return { ...NO_STATUS, state: "failed", error };
  if (status === null) return { ...NO_STATUS, state: "missing" };
  if (!status) return NO_STATUS;
  const running = status.state === "pending" || status.state === "running";
  return {
    state: status.state,
    step: status.step ?? undefined,
    phase: status.phase ?? undefined,
    result: status.state === "success" ? (status.result as R) : undefined,
    error: status.error ?? undefined,
    isRunning: running,
  };
}

function useJobLive<R>(id: JobId<R> | undefined | null) {
  const [state, setState] = useState<{ id?: number; status?: JobStatus<R> | null; error?: JobError }>({});
  useEffect(() => {
    if (id == null) return;
    return client().subscribe(jobsApi.get, { id }, (status) => setState({ id, status: status as JobStatus<R> | null }), {
      onError: (e) => setState({ id, error: { code: e.code, message: e.message } }),
    });
  }, [id]);
  const current = id != null && state.id === id;
  return {
    view: current ? view(state.status, state.error) : (NO_STATUS as JobStatusView<R>),
    missing: current && !state.error && state.status === null,
  };
}

/**
 * Живой статус задания по номеру, например сохранённому в базе или `localStorage`. Видно только своё задание: чужое и
 * несуществующее дают `state: "missing"`.
 */
export function useJobStatus<R = unknown>(id: JobId<R> | undefined | null): JobStatusView<R> {
  return useJobLive(id).view;
}

export interface UseJobOptions {
  /**
   * Под каким именем хук помнит номер задания в `localStorage` приложения, чтобы после перезагрузки фрейма (новая версия,
   * закрытое окно) снова показать его статус и результат. По умолчанию имя функции. Свой ключ нужен, когда одно задание
   * запускают несколько мест сразу (например, по строке таблицы: `key: "send:" + row._id`). `null` ничего не хранит.
   */
  readonly key?: string | null;
}

const STORE_PREFIX = "pachca:job:";
const stored = {
  get(key: string | null): number | undefined {
    if (key === null) return undefined;
    try {
      const n = Number(globalThis.localStorage?.getItem(STORE_PREFIX + key));
      return Number.isInteger(n) && n > 0 ? n : undefined;
    } catch {
      return undefined;
    }
  },
  set(key: string | null, id: number | undefined) {
    if (key === null) return;
    try {
      if (id == null) globalThis.localStorage?.removeItem(STORE_PREFIX + key);
      else globalThis.localStorage?.setItem(STORE_PREFIX + key, String(id));
    } catch {
    }
  },
};

/**
 * Задание (`job` на сервере): внешний вызов, который что-то меняет и который нельзя повторять (письмо, платёж, запись в CRM).
 * Номер последнего запуска хук хранит в `localStorage` и после перезагрузки фрейма подхватывает задание: статус и результат
 * остаются видны, пока не вызван `reset` или новый `start`.
 *
 *   const send = useJob(api.mail.send);
 *   <Button busy={send.isRunning} onClick={() => send.start({ to, text })}>Отправить</Button>
 *   {send.state === "success" && <Banner tone="green">Отправлено</Banner>}
 *   {send.error && <Banner tone="red">{send.error.message}</Banner>}
 */
export function useJob<F extends AnyRef<"job">>(ref: F, options?: UseJobOptions): ReactJob<F> {
  type R = ResultOf<F>;
  const key = options?.key === undefined ? ref._name : options.key;
  type Run = { n: number; key: string | null; id?: JobId<R>; starting?: boolean };
  const restore = (n: number): Run => {
    const id = stored.get(key) as JobId<R> | undefined;
    return id == null ? { n, key } : { n, key, id };
  };
  const [state, setRun] = useState<Run>(() => restore(0));
  const counter = useRef(0);
  const run = state.key === key ? state : restore(++counter.current);
  if (run !== state) setRun(run);
  const live = useJobLive<R>(run.id);

  useEffect(() => {
    if (live.missing) stored.set(key, undefined);
  }, [live.missing, key]);

  const start = useCallback((args?: ArgsOf<F>) => {
    const n = ++counter.current;
    stored.set(key, undefined);
    setRun({ n, key, starting: true });
    const accepted = client().mutation(ref, (args ?? {}) as ArgsOf<F>) as ResultAsync<JobId<R>, FunctionError>;
    return accepted.map((id) => {
      if (counter.current === n) {
        stored.set(key, id);
        setRun({ n, key, id });
      }
      return id;
    }).mapErr((error) => {
      if (counter.current === n) setRun({ n, key });
      return error;
    });
  }, [ref._name, key]); // eslint-disable-line react-hooks/exhaustive-deps

  const cancel = useCallback(() => run.id == null
    ? ResultAsync.fromSafePromise<boolean, FunctionError>(Promise.resolve(false))
    : client().mutation(jobsApi.cancel, { id: run.id }), [run.id]);
  const reset = useCallback(() => {
    stored.set(key, undefined);
    setRun({ n: ++counter.current, key });
  }, [key]);

  const status: JobStatusView<R> = run.starting
    ? { ...NO_STATUS, state: "starting", isRunning: true }
    : run.id != null && live.view.state === undefined
      ? { ...NO_STATUS, state: "pending", isRunning: true }
      : live.view;
  return { ...status, id: run.id, start: start as ReactJob<F>["start"], cancel, reset };
}

export type Theme = "light" | "dark";

export interface PachcaEnv {
  /** Тема окна Пачки, меняется на лету. Та же тема стоит в `<html data-pachca-theme>` для своей вёрстки. */
  readonly theme: Theme;
}

const readTheme = (): Theme => {
  const t = typeof document === "undefined" ? null : document.documentElement.getAttribute("data-pachca-theme");
  if (t === "dark" || t === "light") return t;
  return typeof matchMedia === "function" && matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
};

const subscribeTheme = (onChange: () => void) => {
  if (typeof MutationObserver === "undefined") return () => {};
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-pachca-theme"] });
  return () => observer.disconnect();
};

/**
 * Окружение Пачки: тема окна (`light` или `dark`), она меняется без перезагрузки. Для оформления хватает CSS
 * `:root[data-pachca-theme="dark"]`, хук нужен, когда тема влияет на код (графики, canvas). Пользователь приложения есть
 * только на сервере (`ctx.actor`).
 */
export function usePachca(): PachcaEnv {
  const theme = useSyncExternalStore(subscribeTheme, readTheme, () => "light" as Theme);
  return useMemo(() => ({ theme }), [theme]);
}

export interface ConnectorView {
  /** Приложение-владелец внешнего подключения. null для собственного коннектора. */
  readonly ownerAppId: string | null;
  /**
   * `loading`: состояние ещё читается. `unconfigured`: администратор не настроил коннектор, войти нельзя. `disconnected`:
   * сотрудник не вошёл. `connected`: вошёл, права покрывают объявленные в `connector()`. `error`: платформа не ответила (`error`).
   */
  readonly status: "loading" | "unconfigured" | "disconnected" | "connected" | "error";
  /** Адрес страницы входа после `prepare()`: показывайте его кнопкой-ссылкой `<Button href={url}>`, окно открывает клик человека. */
  readonly url: string | null;
  /** Последняя ошибка платформы, у `status: "error"` и у неудавшегося `prepare` или `disconnect`. */
  readonly error: Error | null;
  /** Готовит адрес входа в `url`. Пока адрес показан, состояние перечитывается само, в том числе когда сотрудник вернулся на вкладку. */
  prepare(): Promise<void>;
  /** Снимает вход сотрудника. */
  disconnect(): Promise<void>;
  /** Перечитывает состояние сразу. */
  refresh(): Promise<void>;
}

const POLL_MS = 2000;

/**
 * Вход сотрудника во внешний сервис по OAuth, его объявляет `connector()` в `server/`. Токен остаётся у платформы и сам попадает в `ctx.fetch` сервера
 * приложения, фронт его не видит.
 *
 *   import { Button } from "@pachca/app-react/ui";
 *
 *   const sentry = useConnector("sentry");
 *   if (sentry.status === "disconnected") return sentry.url
 *     ? <Button href={sentry.url}>Открыть Sentry и разрешить доступ</Button>
 *     : <Button onClick={sentry.prepare}>Войти в Sentry</Button>;
 *
 * Для вызова Code Review из Дашборда передайте id Code Review. Вход и опрос относятся к нему.
 * Укажите владельца в ссылке и предложите повторить действие после входа. Отключить доступ может только владелец.
 *
 *   const github = useConnector("github", "codereview01");
 *   if (github.status === "disconnected") return github.url
 *     ? <Button href={github.url}>Войти в GitHub для Code Review ({github.ownerAppId})</Button>
 *     : <Button onClick={github.prepare}>Подключить GitHub к Code Review</Button>;
 */
export function useConnector<Owner extends string | undefined = undefined>(
  name: string, ownerAppId?: Owner
): Owner extends string ? Omit<ConnectorView, "disconnect"> : ConnectorView;
export function useConnector(name: string): ConnectorView;
export function useConnector(name: string, ownerAppId?: string): Omit<ConnectorView, "disconnect"> {
  const key = useMemo(() => ({ name, ownerAppId }), [name, ownerAppId]);
  const [state, setState] = useState<{ key: typeof key; status: ConnectorView["status"]; url: string | null; error: Error | null }>({
    key,
    status: "loading",
    url: null,
    error: null,
  });
  const current = state.key === key ? state : { key, status: "loading" as const, url: null, error: null };
  const live = useRef(true);
  const latest = useRef(key);
  latest.current = key;

  const patch = useCallback(
    (forKey: typeof key, next: Partial<Omit<typeof state, "key">>) => {
      if (!live.current || latest.current !== forKey) return;
      setState((s) => ({ ...(s.key === forKey ? s : { key: forKey, status: "loading" as const, url: null, error: null }), ...next }));
    },
    []
  );

  const refresh = useCallback(async () => {
    try {
      const s = await client().connectors.status(name, ownerAppId);
      patch(key, s.connected ? { status: "connected", url: null, error: null } : { status: s.configured ? "disconnected" : "unconfigured", error: null });
    } catch (e) {
      patch(key, { status: "error", error: e as Error });
    }
  }, [name, ownerAppId, key, patch]);

  useEffect(() => {
    live.current = true;
    void refresh();
    return () => {
      live.current = false;
    };
  }, [refresh]);

  const waiting = current.url !== null && current.status !== "connected";
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => void refresh(), POLL_MS);
    const onVisible = () => {
      if (typeof document === "undefined" || document.visibilityState === "visible") void refresh();
    };
    if (typeof document !== "undefined") document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(timer);
      if (typeof document !== "undefined") document.removeEventListener("visibilitychange", onVisible);
    };
  }, [waiting, refresh]);

  const prepare = useCallback(async () => {
    try {
      patch(key, { url: await client().connectors.start(name, ownerAppId), error: null });
    } catch (e) {
      patch(key, { error: e as Error });
    }
  }, [name, ownerAppId, key, patch]);

  const disconnect = useCallback(async () => {
    if (ownerAppId !== undefined || latest.current !== key || !live.current) return;
    try {
      await client().connectors.disconnect(name);
      patch(key, { status: "disconnected", url: null, error: null });
    } catch (e) {
      patch(key, { error: e as Error });
    }
  }, [name, ownerAppId, key, patch]);

  return useMemo(
    () => ({
      ownerAppId: ownerAppId ?? null,
      status: current.status, url: current.url, error: current.error, prepare, refresh,
      ...(ownerAppId === undefined ? { disconnect } : {}),
    }),
    [ownerAppId, current.status, current.url, current.error, prepare, disconnect, refresh]
  );
}
