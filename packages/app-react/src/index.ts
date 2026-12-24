import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type {
  FunctionError,
  FunctionRef,
  JobId,
  JobState,
  JobStatus,
  OptimisticStore,
  Pachca,
} from "@pachca/app-sdk";
import type { PaginationOptions, PaginationResult, WidgetAction, WidgetResult } from "@pachca/app-sdk/server";
import { jobsApi } from "@pachca/app-sdk/api";

export type { FunctionError, FunctionRef, JobId, JobState, JobStatus, OptimisticStore };
export { FileImage, useFileSrc, type FileImageProps, type FileSrc } from "./files.js";

const client = (): Pachca => {
  const p = (globalThis as { pachca?: Pachca }).pachca;
  if (!p) throw new Error("window.pachca нет: приложение открывается только в Пачке (npx pachca-app ship) или в npx pachca-app preview");
  return p;
};

/** Ошибка вызова функции: `code` из `AppError` сервера, `connection_lost`, `version_changed` и другие. */
export function isFunctionError(e: unknown): e is FunctionError {
  const p = (globalThis as { pachca?: Pachca }).pachca;
  return p ? e instanceof p.FunctionError : false;
}

type AnyRef<K extends "query" | "mutation" | "action" | "job"> = FunctionRef<K, any, any>;
type ArgsOf<F> = F extends FunctionRef<any, infer A, any> ? A : never;
type ResultOf<F> = F extends FunctionRef<any, any, infer R> ? R : never;
/** Аргументы можно опустить, если все поля необязательны (например `{}`). */
type OptionalArgs<A> = {} extends A ? [args?: A] : [args: A];

const keyOf = (name: string, args: unknown) => `${name}\u0000${JSON.stringify(args)}`;

/**
 * Живое значение запроса: `undefined`, пока грузится, дальше каждое изменение данных на сервере. Ошибка запроса
 * бросается при рендере и ловится ближайшим Error Boundary. `"skip"` вместо аргументов не подписывается (значение `undefined`).
 *
 *   const notes = useQuery(api.notes.list);
 *   const task = useQuery(api.tasks.get, id ? { id } : "skip");
 */
export function useQuery<F extends AnyRef<"query">>(
  ref: F,
  ...rest: {} extends ArgsOf<F> ? [args?: ArgsOf<F> | "skip"] : [args: ArgsOf<F> | "skip"]
): ResultOf<F> | undefined {
  const args = rest[0] ?? {};
  const skip = args === "skip";
  const key = skip ? null : keyOf(ref._name, args);
  const [state, setState] = useState<{ key: string | null; value?: unknown; error?: FunctionError }>({ key: null });
  useEffect(() => {
    if (key === null) return;
    return client().subscribe(ref, args as ArgsOf<F>, (value) => setState({ key, value }), {
      onError: (error) => setState({ key, error }),
    });
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  if (key === null || state.key !== key) return undefined;
  if (state.error) throw state.error;
  return state.value as ResultOf<F>;
}

type PagedRef = FunctionRef<"query", { paginationOpts: PaginationOptions }, PaginationResult<any>>;
type PageItem<F> = ResultOf<F> extends PaginationResult<infer T> ? T : never;

export interface PaginatedQueryView<T> {
  /** Строки всех загруженных страниц подряд, `undefined`, пока грузится первая. */
  readonly results: T[] | undefined;
  /** Есть ли строки после показанных (и пока они грузятся): для `hasMore` у `List`, `Table` и `LoadMore`. */
  readonly hasMore: boolean;
  /**
   * Загружает следующую страницу: для `onLoadMore` у `List`, `Table` и `LoadMore`. Размер по умолчанию `initialNumItems`. Промис
   * завершается вместе с появлением строк, а при отказе отклоняется, и показанные строки остаются.
   */
  loadMore(numItems?: number): Promise<void>;
}

type PagesView = { readonly results?: unknown[]; readonly hasMore: boolean; readonly error?: FunctionError };
type PagePart = {
  readonly opts: PaginationOptions;
  page?: PaginationResult<unknown>;
  error?: FunctionError;
  /** Страница разрослась, и пришло только её начало, до этого места. Пока её не заменят две, на экране прежняя. */
  cut?: string;
  close: () => void;
};
/** Набор страниц, который сменит показанный: в нём объединены две страницы на границе `merged` или есть следующая (`more`). */
type PagesTurn = { readonly parts: PagePart[]; readonly merged?: string; readonly more?: boolean };

const LOADING: PagesView = { hasMore: false };
/**
 * Живых запросов на экране не больше 64, и другим хукам они тоже нужны: сверх этого числа страниц соседние читает один запрос.
 * Пока набор страниц меняется, открыты ещё два, вместе не больше 16. Больше бывает, только когда соседние страницы вместе за раз
 * не прочитать: в них больше 256 КБ документов, считая те, что функция прочитала и отбросила.
 */
const MAX_PAGES = 14;

/**
 * Страницы одного списка, каждая своим живым запросом. У последней открыт конец, у остальных он закреплён: документы в них
 * появляются и пропадают, а соседние страницы от этого не сдвигаются. Новый набор страниц сменяет показанный, только когда
 * пришёл весь.
 */
function openPages(ref: PagedRef, args: unknown, numItems: number, onChange: (view: PagesView) => void) {
  let shown: PagePart[] = [];
  let next: PagesTurn | undefined;
  let asked: { readonly count: number; readonly promise: Promise<void>; resolve: () => void; reject: (e: unknown) => void } | undefined;
  const apart = new Set<string>(); // границы страниц, которые вместе в один ответ не помещаются
  let opening = false; // subscribe отдаёт уже известное значение сразу, до того как набор страниц собран
  let closed = false;
  const all = () => [...new Set([...shown, ...(next?.parts ?? [])])];

  const start = (opts: PaginationOptions): PagePart => {
    const part: PagePart = { opts, close: () => {} };
    const set = (page?: PaginationResult<unknown>, error?: FunctionError) => {
      part.cut = page && opts.endCursor !== undefined && page.continueCursor !== opts.endCursor ? page.continueCursor : undefined;
      if (part.cut === undefined) part.page = page;
      part.error = error;
      settle();
    };
    part.close = client().subscribe(ref, { ...(args as object), paginationOpts: opts }, (page) => set(page), { onError: (error) => set(undefined, error) });
    return part;
  };
  const open = (plan: PaginationOptions[]) => {
    const have = all().filter((p) => !p.error);
    opening = true;
    const parts = plan.map((opts) => have.find((p) => JSON.stringify(p.opts) === JSON.stringify(opts)) ?? start(opts));
    opening = false;
    return parts;
  };
  const show = (parts: PagePart[], then?: PagesTurn) => {
    const old = all();
    shown = parts;
    next = then;
    const left = all();
    for (const p of old) if (!left.includes(p)) p.close();
  };
  const answer = (error?: FunctionError) => {
    if (error) asked?.reject(error);
    else asked?.resolve();
    asked = undefined;
  };
  const restart = () => {
    show(open([{ numItems, cursor: null }]));
    answer();
  };

  /** Набор, в котором разросшуюся страницу читают две: до места, где она оборвалась, и дальше до её конца. */
  const split = (parts: PagePart[]) =>
    parts.flatMap(({ opts, cut }): PaginationOptions[] => (cut === undefined ? [opts] : [{ ...opts, endCursor: cut }, { ...opts, cursor: cut }]));
  /** Какую страницу объединить со следующей: самые короткие соседи, так страницы остаются примерно равными. -1: некого. */
  const shortest = () => {
    const rows = shown.map((p) => p.page?.page.length ?? 0);
    let at = -1;
    for (let i = 0; i < rows.length - 2; i++) {
      if (!apart.has(shown[i + 1]!.opts.cursor!) && (at < 0 || rows[i]! + rows[i + 1]! < rows[at]! + rows[at + 1]!)) at = i;
    }
    return at;
  };
  /** Начинает следующую перемену набора, по одной за раз. false: менять нечего. */
  const change = (): boolean => {
    const plan = shown.map((p) => p.opts);
    const at = plan.length > MAX_PAGES ? shortest() : -1;
    const end = shown.at(-1)?.page?.continueCursor;
    if (at >= 0) {
      const [first, second] = plan.slice(at, at + 2) as [PaginationOptions, PaginationOptions];
      plan.splice(at, 2, { ...first, endCursor: second.endCursor });
      next = { parts: open(plan), merged: second.cursor! };
    } else if (shown.some((p) => p.cut !== undefined)) {
      next = { parts: open(split(shown)) };
    } else if (asked && end !== undefined) {
      next = { parts: open([...plan.slice(0, -1), { ...plan.at(-1)!, endCursor: end }, { numItems: asked.count, cursor: end }]), more: true };
    } else return false;
    return true;
  };

  const settle = (): void => {
    if (closed || opening) return;
    // Условия запроса зависят не только от аргументов, например от отдела сотрудника, и сменились: это уже другой список
    if (all().some((p) => p.error?.code === "bad_cursor" && (p.opts.cursor !== null || p.opts.endCursor !== undefined))) restart();
    if (next) {
      const { parts, merged, more } = next;
      const fresh = parts.filter((p) => !shown.includes(p));
      const error = fresh.find((p) => p.error)?.error;
      const cut = fresh.some((p) => p.cut !== undefined);
      if (merged !== undefined && (error || cut)) {
        apart.add(merged);
        show(shown);
      } else if (error) {
        show(shown);
        if (more) answer(error);
        // Разделить страницу не вышло: это отказ живого обновления, его увидит экран
        else for (const p of shown.filter((p) => p.cut !== undefined)) [p.error, p.cut] = [error, undefined];
      } else if (cut) {
        show(shown, { ...next, parts: open(split(parts)) });
        return settle();
      } else if (parts.every((p) => p.page)) {
        show(parts);
        if (more) answer();
      }
    }
    if (!next && change()) return settle();
    onChange(view());
  };
  const view = (): PagesView => {
    const error = shown.find((p) => p.error)?.error;
    if (error) return { ...LOADING, error };
    if (!shown.every((p) => p.page)) return LOADING;
    // Строка перешла на соседнюю страницу, а прежняя обновится чуть позже: дважды её не показываем
    const ids = new Set<unknown>();
    const results = shown.flatMap((p) => p.page!.page).filter((row) => {
      const id = (row as { _id?: unknown } | null)?._id;
      return id === undefined || (!ids.has(id) && ids.add(id));
    });
    return { results, hasMore: asked !== undefined || !shown.at(-1)!.page!.isDone };
  };

  restart();
  settle();
  return {
    loadMore(count: number): Promise<void> {
      if (asked) return asked.promise;
      const { results, hasMore } = view();
      if (closed || !results || !hasMore) return Promise.resolve();
      let resolve = () => {};
      let reject: (e: unknown) => void = () => {};
      const promise = new Promise<void>((ok, no) => ((resolve = ok), (reject = no)));
      asked = { count, promise, resolve, reject };
      settle();
      return promise;
    },
    close() {
      closed = true;
      show([]);
      answer();
    },
  };
}

/**
 * Длинный список страницами: первая загружается сразу, следующие по `loadMore`. Все показанные строки живые, а запись на сервере
 * пересчитывает только ту страницу, в которую попала. Запрос принимает `paginationOpts: paginationOptsValidator` и возвращает
 * `ctx.db.query(…).paginate(args.paginationOpts)`, на экране `paginationOpts` не передают. С новыми аргументами список начинается
 * заново. Ошибка запроса бросается при рендере, как у `useQuery`, `"skip"` вместо аргументов не подписывается.
 * `withOptimisticUpdate` такой список не меняет: новая строка появляется с ответом сервера.
 *
 *   const tasks = usePaginatedQuery(api.tasks.page, { project }, { initialNumItems: 20 });
 *   <List hasMore={tasks.hasMore} onLoadMore={tasks.loadMore}>{tasks.results?.map((task) => …)}</List>
 */
export function usePaginatedQuery<F extends PagedRef>(
  ref: F,
  args: Omit<ArgsOf<F>, "paginationOpts"> | "skip",
  options: {
    /** Сколько строк на первой странице, а если у `loadMore` нет своего числа, то и на следующих. */
    readonly initialNumItems: number;
  }
): PaginatedQueryView<PageItem<F>> {
  const { initialNumItems } = options;
  const key = args === "skip" ? null : keyOf(ref._name, args);
  const [state, setState] = useState<{ key: string | null; view: PagesView }>({ key: null, view: LOADING });
  const pages = useRef<ReturnType<typeof openPages> | null>(null);
  useEffect(() => {
    if (key === null) return;
    const list = openPages(ref, args, initialNumItems, (view) => setState({ key, view }));
    pages.current = list;
    return () => {
      pages.current = null;
      list.close();
    };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const loadMore = useCallback((numItems = initialNumItems) => pages.current?.loadMore(numItems) ?? Promise.resolve(), [initialNumItems]);
  const { results, hasMore, error } = key !== null && state.key === key ? state.view : LOADING;
  if (error) throw error;
  return { results: results as PageItem<F>[] | undefined, hasMore, loadMore };
}

/** Функция мутации; `withOptimisticUpdate` даёт её же с оптимистичным обновлением живых запросов. */
export interface ReactMutation<F extends AnyRef<"mutation">> {
  (...args: OptionalArgs<ArgsOf<F>>): Promise<ResultOf<F>>;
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
 * Мутация. Выполняется ровно один раз, даже если связь оборвалась, и по порядку вызовов. Промис отклоняется
 * `FunctionError` с `code` из `AppError`, если сервер отказал.
 *
 *   const add = useMutation(api.notes.add).withOptimisticUpdate((store, { text }) => { … });
 *   await add({ text });
 */
export function useMutation<F extends AnyRef<"mutation">>(ref: F): ReactMutation<F> {
  return useMemo(() => makeMutation(ref), [ref._name]); // eslint-disable-line react-hooks/exhaustive-deps
}

/**
 * Действие: внешний вызов, повтор которого безвреден (поиск, чтение). Выполняется не больше одного раза, при обрыве связи
 * промис отклоняется с кодом `connection_lost`. То, что нельзя повторять (письмо, платёж), делайте `job` и `useJob`.
 */
export function useAction<F extends AnyRef<"action">>(ref: F): (...args: OptionalArgs<ArgsOf<F>>) => Promise<ResultOf<F>> {
  return useCallback(
    (args?: ArgsOf<F>) => client().action(ref, (args ?? {}) as ArgsOf<F>),
    [ref._name] // eslint-disable-line react-hooks/exhaustive-deps
  ) as (...args: OptionalArgs<ArgsOf<F>>) => Promise<ResultOf<F>>;
}

export interface WidgetView {
  /** Блоки виджета: `undefined`, пока грузятся. После `press` и `refresh` прежние остаются, пока не придут новые. */
  readonly data: WidgetResult | undefined;
  /** Почему виджета нет. Отказ повторного запроса прежние блоки не убирает. */
  readonly error: Error | undefined;
  /** Вызывает `action` кнопки или голосования и запрашивает виджет заново. `picked` добавляет выбор в аргументы. Отказ функции отклоняет промис. */
  press(action: WidgetAction, picked?: { readonly value: unknown }): Promise<void>;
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
      const data = await client().action(ref, args);
      if (last.current === n) setState({ key, data });
    } catch (e) {
      const error = e instanceof Error ? e : new Error(String(e));
      if (last.current === n) setState((s) => (s.key === key && s.data ? s : { key, error }));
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
      await client().action(fn, { ...action.args, ...picked });
      await refresh();
    },
    [refresh]
  );
  const current = state.key === key ? state : { key };
  return { data: current.data, error: current.error, press, refresh };
}

/** Ошибка задания или его запуска: код и текст `AppError` обработчика, иначе `job_failed`, а если запуск не дошёл до платформы, `start_failed`. */
export type JobError = { readonly code: string; readonly message: string };

export interface JobStatusView<R> {
  /** Состояние: `starting` пока платформа принимает запуск, дальше как в `_scheduled`. `undefined` до запуска. */
  readonly state: JobState | "starting" | undefined;
  /** Результат после `success` (то, что вернул обработчик). */
  readonly result: R | undefined;
  /** Ошибка после `failed` или отказа запуска (неверные аргументы, `AppError` при постановке). */
  readonly error: JobError | undefined;
  /** Задание ещё не закончилось: `starting`, `pending` или `running`. */
  readonly isRunning: boolean;
}

export interface ReactJob<F extends AnyRef<"job">> extends JobStatusView<ResultOf<F>> {
  /** Номер задания, запущенного этим хуком или подхваченного из `localStorage` после перезагрузки. */
  readonly id: JobId<ResultOf<F>> | undefined;
  /**
   * Запускает задание и следит за ним. Платформа выполнит его не больше одного раза; запуск, как мутация, не теряется при
   * обрыве связи. Промис не отклоняется: отказ запуска попадает в `error`, номер задания приходит в промисе и в `id`.
   */
  start(...args: OptionalArgs<ArgsOf<F>>): Promise<JobId<ResultOf<F>> | undefined>;
  /** Отменяет задание, которое ещё не началось (`pending`). `true`, если отменено. Начавшееся доработает до конца. */
  cancel(): Promise<boolean>;
  /** Забывает задание: хук снова готов к запуску. Само задание это не отменяет. */
  reset(): void;
}

const NO_STATUS: JobStatusView<never> = { state: undefined, result: undefined, error: undefined, isRunning: false };

function view<R>(status: JobStatus<R> | null | undefined, error?: JobError): JobStatusView<R> {
  if (error) return { state: "failed", result: undefined, error, isRunning: false };
  if (!status) return NO_STATUS;
  const running = status.state === "pending" || status.state === "running";
  return {
    state: status.state,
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
 * несуществующее дают `state: undefined`.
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
  type Run = { n: number; key: string | null; id?: JobId<R>; restored?: boolean; starting?: boolean; error?: JobError };
  const restore = (n: number): Run => {
    const id = stored.get(key) as JobId<R> | undefined;
    return id == null ? { n, key } : { n, key, id, restored: true };
  };
  const [state, setRun] = useState<Run>(() => restore(0));
  const counter = useRef(0);
  const run = state.key === key ? state : restore(++counter.current);
  if (run !== state) setRun(run);
  const live = useJobLive<R>(run.id);

  useEffect(() => {
    if (!run.restored || !live.missing) return;
    stored.set(key, undefined);
    setRun((r) => (r.n === run.n ? { n: ++counter.current, key } : r));
  }, [run.restored, run.n, live.missing, key]);

  const start = useCallback(async (args?: ArgsOf<F>) => {
    const n = ++counter.current;
    stored.set(key, undefined);
    setRun({ n, key, starting: true });
    try {
      const id = (await client().mutation(ref, (args ?? {}) as ArgsOf<F>)) as JobId<R>;
      if (counter.current === n) {
        stored.set(key, id);
        setRun({ n, key, id });
      }
      return id;
    } catch (e) {
      const error = isFunctionError(e) ? { code: e.code, message: e.message } : { code: "start_failed", message: String((e as Error)?.message ?? e) };
      if (counter.current === n) setRun({ n, key, error });
      return undefined;
    }
  }, [ref._name, key]); // eslint-disable-line react-hooks/exhaustive-deps

  const cancel = useCallback(async () => (run.id == null ? false : client().mutation(jobsApi.cancel, { id: run.id })), [run.id]);
  const reset = useCallback(() => {
    stored.set(key, undefined);
    setRun({ n: ++counter.current, key });
  }, [key]);

  const status: JobStatusView<R> = run.starting
    ? { state: "starting", result: undefined, error: undefined, isRunning: true }
    : run.error
      ? view<R>(null, run.error)
      : run.id != null && live.view.state === undefined && !live.missing
        ? { state: "pending", result: undefined, error: undefined, isRunning: true }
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
 */
export function useConnector(name: string): ConnectorView {
  const [state, setState] = useState<{ name: string; status: ConnectorView["status"]; url: string | null; error: Error | null }>({
    name,
    status: "loading",
    url: null,
    error: null,
  });
  const current = state.name === name ? state : { name, status: "loading" as const, url: null, error: null };
  const live = useRef(true);
  const latest = useRef(name);
  latest.current = name;

  const patch = useCallback(
    (forName: string, next: Partial<Omit<typeof state, "name">>) => {
      if (!live.current || latest.current !== forName) return;
      setState((s) => ({ ...(s.name === forName ? s : { name: forName, status: "loading" as const, url: null, error: null }), ...next }));
    },
    []
  );

  const refresh = useCallback(async () => {
    const forName = name;
    try {
      const s = await client().connectors.status(forName);
      patch(forName, s.connected ? { status: "connected", url: null, error: null } : { status: s.configured ? "disconnected" : "unconfigured", error: null });
    } catch (e) {
      patch(forName, { status: "error", error: e as Error });
    }
  }, [name, patch]);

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
    const forName = name;
    try {
      patch(forName, { url: await client().connectors.start(forName), error: null });
    } catch (e) {
      patch(forName, { error: e as Error });
    }
  }, [name, patch]);

  const disconnect = useCallback(async () => {
    const forName = name;
    try {
      await client().connectors.disconnect(forName);
      patch(forName, { status: "disconnected", url: null, error: null });
    } catch (e) {
      patch(forName, { error: e as Error });
    }
  }, [name, patch]);

  return useMemo(
    () => ({ status: current.status, url: current.url, error: current.error, prepare, disconnect, refresh }),
    [current.status, current.url, current.error, prepare, disconnect, refresh]
  );
}
