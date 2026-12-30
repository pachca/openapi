// Подменный window.pachca для `npx pachca-app preview`: ответы функций из preview.ts вместо платформы. Правила вызовов
// повторяют клиент Пачки (sdk.js платформы: connection.ts, files.ts): ключ подписки, первое значение, оптимистичные слои,
// коды отказов, проверка адреса скачивания. Изменение протокола в contract/ меняет и этот файл.
// createStandIn без DOM (его проверяют тесты в Node), install подключает его к странице.
import { ResultAsync } from "../result.js";
import type {
  ConnectionStatus,
  DownloadOptions,
  DownloadStatus,
  FileId,
  FunctionRef,
  OptimisticStore,
  Pachca,
  UploadOptions,
} from "../index.js";
import { widgetDateError } from "./widget-date.js";
import type { Actor as FnActor } from "../server.js";
import type { JobStatus } from "../jobs.js";
import type { Actor, Preview } from "./index.js";
import { parseControls } from "./host-controls.js";

export type Kind = "query" | "mutation" | "action" | "job" | "widget";
/** Вид каждой функции приложения, которую зовёт клиент: `{ "vacations.add": "mutation", … }`. */
export type Kinds = Readonly<Record<string, Kind>>;
/** Аудитории функций, у которых есть `audiences`: `{ "polls.results": ["admins"] }`. Функции без поля открыты всем. */
export type Audiences = Readonly<Record<string, readonly string[]>>;

/** Сотрудник с этими аудиториями не входит ни в одну аудиторию функции: платформа отказывает ему `platform_not_in_audience`. */
export const outsideAudience = (fn: readonly string[] | undefined, actor: readonly string[]): boolean =>
  !!fn?.length && !fn.some((a) => actor.includes(a));

/** Событие просмотра: отчёт `--shots` и строки в терминале `preview`. */
export type PreviewEvent =
  /** Запрос без примера в preview.ts: экран показывает «Нет примера…». */
  | { readonly kind: "missing"; readonly name: string; readonly args: unknown }
  /** Функция-пример бросила ошибку. */
  | { readonly kind: "sample"; readonly name: string; readonly message: string }
  /** Вызов, который Пачка отклонила бы: нет такой функции или вызвана не тем методом. */
  | { readonly kind: "refused"; readonly name: string; readonly code: "unknown_function" | "method_not_allowed" }
  /** Вызов функции, в аудитории которой нет сотрудника снимка: отказ platform_not_in_audience, как в Пачке. Это не ошибка, а вид снимка. */
  | { readonly kind: "audience"; readonly name: string; readonly audiences: readonly string[]; readonly actor: readonly string[] }
  /** Нарушение CSP: ресурс с хоста не из browser.ts, inline-код. */
  | { readonly kind: "csp"; readonly directive: string; readonly blocked: string }
  /** Мутация, действие или задание без примера: ответ null (у задания success с result null). */
  | { readonly kind: "unanswered"; readonly name: string; readonly fn: "mutation" | "action" | "job" }
  /** optimisticUpdate бросил ошибку: слой пропущен, как в Пачке. */
  | { readonly kind: "optimistic"; readonly name: string; readonly message: string }
  /** Ссылка на чужой адрес: в Пачке её открыло бы окно Пачки. */
  | { readonly kind: "link"; readonly href: string }
  /** Новое окно (window.open, target=_blank на свой адрес): во фрейме Пачки оно не откроется. */
  | { readonly kind: "popup"; readonly href: string }
  /** pachca.download: адрес файла приложения или имя Blob, который скачал бы сотрудник. */
  | { readonly kind: "download"; readonly url?: string; readonly filename?: string }
  /** Ошибка на странице (только в режиме serve: в снимках их собирает браузер). */
  | { readonly kind: "error"; readonly message: string; readonly stack?: string };

export interface StandInEnv {
  /** Имя снимка: его `data` и `actor` поверх общих. */
  shot?: string;
  onEvent?: (event: PreviewEvent) => void;
  /** Сохранить скачанное (режим serve). Без него скачивание только записывается событием. */
  save?: (target: string | Blob, filename: string | undefined) => void;
  /** Адрес страницы: от него проверяется адрес скачивания. */
  href?: () => string;
  /** Аудитории функций: вызов функции вне аудиторий сотрудника снимка отклоняется `platform_not_in_audience`. */
  audiences?: Audiences;
}

export interface StandIn {
  readonly pachca: Pachca;
  /** События по порядку, без повторов. */
  readonly events: PreviewEvent[];
  /** Снимок, ответы которого действуют, если он есть в preview.ts. */
  readonly shot: string | undefined;
  /** Записать событие страницы (ссылка, CSP, окно). `key` убирает повторы. */
  emit(event: PreviewEvent, key?: string): void;
  /** Резолвится, когда нет ни таймера доставки, ни ответа в пути. Вызовы, которые держит `pending`, не считаются. */
  idle(): Promise<void>;
  /** Сколько запросов, вызовов и заданий пример держит в загрузке нарочно (`pending`): такая загрузка и занятая кнопка и есть снимок. */
  held(): number;
}

type AnyPreview = Preview<any>;
type Data = Readonly<Record<string, unknown>> | undefined;

const PENDING_KEY = Symbol.for("pachca.preview.pending");
const FAILURE_KEY = Symbol.for("pachca.preview.failure");
const UNFINISHED_KEY = Symbol.for("pachca.preview.unfinished");
const isPending = (v: unknown) => typeof v === "object" && v !== null && (v as Record<symbol, unknown>)[PENDING_KEY] === true;
type Progress = Pick<JobStatus, "state" | "step" | "phase">;
const progressOf = (v: unknown) => (typeof v === "object" && v !== null ? (v as Record<symbol, Progress | undefined>)[UNFINISHED_KEY] : undefined);
type FailureShape = { code: string; message: string; status: number };
const isFailure = (v: unknown): v is FailureShape =>
  typeof v === "object" && v !== null && (v as Record<symbol, unknown>)[FAILURE_KEY] === true;
const isThenable = (v: unknown): v is PromiseLike<unknown> =>
  typeof v === "object" && v !== null && typeof (v as { then?: unknown }).then === "function";
const messageOf = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Ошибка вызова функции: те же поля и имя, что у FunctionError клиента Пачки. */
export class FunctionError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}
Object.defineProperty(FunctionError.prototype, "name", { value: "FunctionError" });
Object.freeze(FunctionError.prototype);
Object.freeze(FunctionError);

/** Ошибка загрузки файла, как у клиента Пачки: `code` aborted, network, timeout, http, invalid_session, unauthorized. */
export class UploadError extends Error {
  readonly code: string;
  readonly status: number;
  constructor(code: string, message: string, status = 0) {
    super(message);
    this.code = code;
    this.status = status;
  }
}
Object.defineProperty(UploadError.prototype, "name", { value: "UploadError" });
Object.freeze(UploadError.prototype);
Object.freeze(UploadError);

/** Встроенные функции платформы и их вид (contract/refs.json). */
const BUILTINS: Kinds = {
  "_jobs.get": "query",
  "_jobs.cancel": "mutation",
};

const DEFAULT_ACTOR: FnActor = { id: "1", role: "admin", audiences: [], via: null };
const FILE_PATH = /^\/_files\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Имя снимка по адресу: "/" → index, "/notes/1" → notes-1. */
export function pathSlug(path: string): string {
  const slug = (path.split(/[?#]/)[0] ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+/, "")
    .slice(0, 41)
    .replace(/-+$/, "");
  return slug || "index";
}

/** Имя снимка из preview.ts: заданное или по адресу. */
export const shotName = (shot: { readonly name?: string; readonly path: string }) => shot.name ?? pathSlug(shot.path);

/** Имя виджета из preview.ts: заданное или по функции, card.poll → card-poll. */
export const widgetName = (widget: { readonly name?: string; readonly fn: { readonly _name: string } }) => widget.name ?? pathSlug(widget.fn._name);

const keyOf = (name: string, args: unknown) => `${name}\u0000${JSON.stringify(args ?? {})}`;

/** Копия через JSON, как ответ по сети: пример и экран не делят объекты. `undefined` остаётся собой. */
function clone<T>(v: T): T {
  const text = JSON.stringify(v);
  return text === undefined ? (undefined as T) : (JSON.parse(text) as T);
}

type Outcome =
  | { readonly t: "value"; readonly v: unknown }
  | { readonly t: "pending"; readonly at?: Progress }
  | { readonly t: "fail"; readonly e: FunctionError }
  | { readonly t: "promise"; readonly p: PromiseLike<unknown> };

type Listener = { onData: (value: any) => void; onError?: (error: FunctionError) => void; shown?: string; failed?: string };
type Sub = {
  key: string;
  name: string;
  args: unknown;
  listeners: Set<Listener>;
  state: "wait" | "value" | "pending" | "error";
  value?: unknown;
  error?: FunctionError;
  /** Что видят подписчики: значение с оптимистичными слоями. */
  shown?: { json: string; value: unknown };
  first?: Timer;
};
type Layer = { name: string; apply: (store: OptimisticStore) => void };
type Job = {
  status: JobStatus;
  /** Ответ примера `pending`, `queued` или `running(…)`: задание не закончится, пока его не отменят. */
  held?: boolean;
};
type Timer = { cancel(): void };

const NONE = Symbol("none");

export function createStandIn(preview: AnyPreview | undefined, kinds: Kinds, env: StandInEnv = {}): StandIn {
  const shot = env.shot
    ? (preview?.shots?.find((s) => shotName(s) === env.shot) ?? preview?.widgets?.find((w: Parameters<typeof widgetName>[0]) => widgetName(w) === env.shot))
    : undefined;
  const given: Actor | undefined = shot?.actor ?? preview?.actor;
  const actor: FnActor = given ? { ...given, audiences: given.audiences ?? [], via: given.via ?? null } : DEFAULT_ACTOR;
  const events: PreviewEvent[] = [];
  const seen = new Set<string>();
  const emit = (event: PreviewEvent, key?: string) => {
    if (key !== undefined) {
      if (seen.has(key)) return;
      seen.add(key);
    }
    events.push(event);
    env.onEvent?.(event);
  };

  // ---- ожидание: таймеры доставки и ответы-промисы
  let inflight = 0;
  let waiters: (() => void)[] = [];
  const done = () => {
    if (--inflight > 0) return;
    const ready = waiters;
    waiters = [];
    for (const r of ready) r();
  };
  const later = (fn: () => void): Timer => {
    inflight++;
    let over = false;
    const t = setTimeout(() => {
      over = true;
      try {
        fn();
      } finally {
        done();
      }
    }, 0);
    return {
      cancel() {
        if (over) return;
        over = true;
        clearTimeout(t);
        done();
      },
    };
  };
  const track = <T>(p: PromiseLike<T>): Promise<T> => {
    inflight++;
    return Promise.resolve(p).finally(done);
  };

  // ---- ответы
  const kindOf = (name: string): Kind | undefined => BUILTINS[name] ?? (Object.hasOwn(kinds, name) ? kinds[name] : undefined);
  const answerOf = (name: string): unknown => {
    const dot = name.indexOf(".");
    const mod = name.slice(0, dot);
    const fn = name.slice(dot + 1);
    for (const data of [shot?.data as Data, preview?.data as Data]) {
      const m = data?.[mod];
      if (typeof m === "object" && m !== null && Object.hasOwn(m, fn)) return (m as Record<string, unknown>)[fn];
    }
    return NONE;
  };
  const thrown = (name: string, e: unknown): FunctionError => {
    const message = messageOf(e);
    emit({ kind: "sample", name, message }, `sample\0${name}\0${message}`);
    return new FunctionError(500, "platform_function_error", message);
  };
  const settle = (name: string, v: unknown): Outcome => {
    if (isPending(v)) return { t: "pending" };
    const at = progressOf(v);
    if (at) return { t: "pending", at };
    if (isFailure(v)) return { t: "fail", e: new FunctionError(v.status, v.code, v.message) };
    if (isThenable(v)) return { t: "promise", p: v };
    try {
      if (kindOf(name) === "widget") {
        // JSON превратит Date в строку, а платформа проверяет исходный ответ функции.
        const problem = widgetDateError(v);
        if (problem) return { t: "fail", e: thrown(name, new Error(problem)) };
      }
      return { t: "value", v: clone(v ?? null) };
    } catch (e) {
      return { t: "fail", e: thrown(name, new Error(`ответ не переводится в JSON: ${messageOf(e)}`)) };
    }
  };
  const run = (name: string, answer: unknown, args: unknown): Outcome => {
    if (typeof answer !== "function") return settle(name, answer);
    try {
      return settle(name, (answer as (a: unknown, c: { actor: FnActor }) => unknown)(clone(args ?? {}), { actor }));
    } catch (e) {
      return { t: "fail", e: thrown(name, e) };
    }
  };
  const refusal = (name: string, allowed: readonly Kind[]): FunctionError | undefined => {
    const kind = kindOf(name);
    if (!kind) {
      emit({ kind: "refused", name, code: "unknown_function" }, `refused\0${name}`);
      return new FunctionError(404, "platform_unknown_function", `Функции ${name} нет в приложении`);
    }
    if (allowed.includes(kind)) return closed(name);
    emit({ kind: "refused", name, code: "method_not_allowed" }, `refused\0${name}`);
    return new FunctionError(405, "platform_method_not_allowed", `${name} это ${kind}: так её не вызвать`);
  };
  /** Отказ платформы сотруднику вне аудиторий функции (contract/errors.json, function.platform_not_in_audience). */
  const closed = (name: string): FunctionError | undefined => {
    const own = env.audiences && Object.hasOwn(env.audiences, name) ? env.audiences[name] : undefined;
    if (!outsideAudience(own, actor.audiences)) return undefined;
    emit({ kind: "audience", name, audiences: [...own!], actor: [...actor.audiences] }, `audience\0${name}`);
    return new FunctionError(403, "platform_not_in_audience", `функция ${name} доступна только своим аудиториям`);
  };
  const unanswered = (name: string, fn: "mutation" | "action" | "job") => emit({ kind: "unanswered", name, fn }, `unanswered\0${name}`);

  // ---- задания
  const jobs = new Map<number, Job>();
  let nextJob = 1;
  const jobStatus = (args: unknown) => jobs.get(Number((args as { id?: unknown } | undefined)?.id))?.status ?? null;
  const moveJob = (job: Job, to: Partial<JobStatus>) => void (job.status = { ...job.status, ...to });
  const endJob = (job: Job, to: Partial<JobStatus>) => moveJob(job, { step: null, phase: null, finishedAt: Date.now(), ...to });
  const jobError = (e: FunctionError) => ({ code: e.code === "platform_function_error" ? "platform_job_failed" : e.code, message: e.message });
  const finishJob = (job: Job, o: Outcome) => {
    if (job.status.state === "canceled") return;
    if (o.t === "pending") {
      job.held = true;
      if (o.at) moveJob(job, { ...o.at, ...(o.at.state === "pending" ? { startedAt: null } : {}) });
    } else if (o.t === "value") endJob(job, { state: "success", result: o.v ?? null });
    else if (o.t === "fail") endJob(job, { state: "failed", error: jobError(o.e) });
  };
  const startJob = (name: string, args: unknown): number => {
    const id = nextJob++;
    const job: Job = { status: { state: "running", step: null, phase: "running", result: null, error: null, runAt: Date.now(), startedAt: Date.now(), finishedAt: null } };
    jobs.set(id, job);
    const answer = answerOf(name);
    if (answer === NONE) {
      unanswered(name, "job");
      finishJob(job, { t: "value", v: null });
      return id;
    }
    const o = run(name, answer, args);
    if (o.t === "promise") {
      void track(o.p).then(
        (v) => finishJob(job, settle(name, v)),
        (e: unknown) => finishJob(job, { t: "fail", e: thrown(name, e) })
      ).then(refresh);
    } else finishJob(job, o);
    return id;
  };
  const cancelJob = (args: unknown) => {
    const job = jobs.get(Number((args as { id?: unknown } | undefined)?.id));
    if (!job || (job.status.state !== "pending" && job.status.state !== "running")) return false;
    endJob(job, { state: "canceled" });
    return true;
  };

  // ---- подписки
  const subs = new Map<string, Sub>();
  let layers: Layer[] = [];

  const evaluate = (name: string, args: unknown): Outcome => {
    if (name === "_jobs.get") return { t: "value", v: clone(jobStatus(args)) };
    const answer = answerOf(name);
    if (answer === NONE) {
      emit({ kind: "missing", name, args: clone(args ?? {}) }, keyOf(`missing\0${name}`, args));
      return { t: "fail", e: new FunctionError(400, "preview_missing", `Нет примера для ${name} в preview.ts`) };
    }
    const o = run(name, answer, args);
    if (o.t === "promise") {
      return { t: "fail", e: thrown(name, new Error("ответ запроса не может быть промисом: верните значение или функцию, которая его возвращает")) };
    }
    return o.t === "value" && o.v === undefined ? { t: "value", v: null } : o;
  };

  const compute = (sub: Sub) => {
    const o = evaluate(sub.name, sub.args);
    if (o.t === "value") Object.assign(sub, { state: "value", value: o.v, error: undefined });
    else if (o.t === "fail") Object.assign(sub, { state: "error", error: o.e });
    else Object.assign(sub, { state: "pending", error: undefined });
  };

  /** Значение для экрана: ответ примера, поверх него оптимистичные слои в порядке вызовов. */
  const render = () => {
    const view = new Map<string, unknown>();
    const store: OptimisticStore = {
      getQuery: (ref, args) => {
        const key = keyOf(ref._name, args);
        const sub = subs.get(key);
        return (view.has(key) ? view.get(key) : sub?.state === "value" ? clone(sub.value) : undefined) as never;
      },
      setQuery: (ref, args, value) => {
        const key = keyOf(ref._name, args);
        if (subs.has(key)) view.set(key, value);
      },
    };
    for (const layer of layers) {
      try {
        layer.apply(store);
      } catch (e) {
        const message = `optimisticUpdate у ${layer.name} бросил ошибку, слой пропущен: ${messageOf(e)}`;
        emit({ kind: "optimistic", name: layer.name, message }, `optimistic\0${message}`);
      }
    }
    for (const sub of subs.values()) {
      if (sub.state === "error" && sub.error) {
        const err = sub.error;
        const id = `${err.status}\0${err.code}\0${err.message}`;
        sub.shown = undefined;
        for (const l of [...sub.listeners]) {
          if (l.failed === id) continue;
          l.failed = id;
          l.shown = undefined;
          l.onError?.(err);
        }
        continue;
      }
      if (sub.state !== "value") continue;
      const value = view.has(sub.key) ? view.get(sub.key) : sub.value;
      const json = JSON.stringify(value) ?? "undefined";
      if (sub.shown?.json !== json) sub.shown = { json, value: view.has(sub.key) ? value : clone(value) };
      for (const l of [...sub.listeners]) {
        if (l.shown === json) continue;
        l.shown = json;
        l.failed = undefined;
        l.onData(sub.shown.value);
      }
    }
  };

  /** После любой функции-примера: живые запросы считаются заново, экран получает только изменённое. */
  const recompute = () => {
    for (const sub of subs.values()) if (sub.state !== "wait") compute(sub);
  };
  const refresh = () => {
    recompute();
    render();
  };

  const subscribe = (
    ref: FunctionRef<"query", unknown, unknown>,
    args: unknown,
    onData: (value: unknown) => void,
    handlers: { onError?: (e: FunctionError) => void; onStatus?: (s: ConnectionStatus) => void } = {}
  ): (() => void) => {
    const name = ref._name;
    handlers.onStatus?.("live");
    const refused = refusal(name, ["query"]);
    if (refused) {
      const t = later(() => handlers.onError?.(refused));
      return () => t.cancel();
    }
    const key = keyOf(name, args);
    let sub = subs.get(key);
    if (!sub) {
      const created: Sub = { key, name, args: clone(args ?? {}), listeners: new Set(), state: "wait" };
      created.first = later(() => {
        created.first = undefined;
        compute(created);
        render();
      });
      subs.set(key, created);
      sub = created;
    }
    const listener: Listener = { onData, onError: handlers.onError };
    sub.listeners.add(listener);
    if (sub.shown) {
      // тот же запрос уже живой: значение есть сразу
      listener.shown = sub.shown.json;
      onData(sub.shown.value);
    } else if (sub.state === "error") {
      // ошибка этого запроса уже есть: новый подписчик получает её следом, как первое значение
      later(render);
    }
    const current = sub;
    return () => {
      current.listeners.delete(listener);
      if (current.listeners.size > 0 || subs.get(key) !== current) return;
      current.first?.cancel();
      subs.delete(key);
    };
  };

  /** Мутации и действия, которым пример ответил `pending`: их кнопка занята навсегда, и это снимок, а не недогруженный экран. */
  let heldCalls = 0;
  /** Ответ вызова: значение, отказ, без конца (`pending`) или позже (промис). Слой снимается после пересчёта. */
  const answerCall = (name: string, o: Outcome, layer: Layer | undefined, resolve: (v: unknown) => void, reject: (e: unknown) => void) => {
    const drop = () => {
      if (layer) layers = layers.filter((l) => l !== layer);
    };
    if (o.t === "pending") {
      heldCalls++;
      return;
    }
    if (o.t === "promise") {
      void track(o.p).then(
        (v) => answerCall(name, settle(name, v), layer, resolve, reject),
        (e: unknown) => answerCall(name, { t: "fail", e: thrown(name, e) }, layer, resolve, reject)
      );
      return;
    }
    recompute();
    drop();
    render();
    if (o.t === "value") resolve(o.v);
    else reject(o.e);
  };

  const call = (method: "mutation" | "action", ref: FunctionRef<Kind, unknown, unknown>, args: unknown, optimistic?: (s: OptimisticStore, a: unknown) => void) =>
    new Promise<unknown>((resolve, reject) => {
      const name = ref._name;
      const refused = refusal(name, method === "mutation" ? ["mutation", "job"] : (ref as { fromWidget?: true }).fromWidget === true ? ["mutation", "action", "job"] : ["action", "widget"]);
      let layer: Layer | undefined;
      if (optimistic) {
        layer = { name, apply: (store) => optimistic(store, args) };
        layers.push(layer);
        render();
      }
      const drop = () => {
        if (layer) layers = layers.filter((l) => l !== layer);
        render();
      };
      later(() => {
        if (refused) {
          drop();
          return reject(refused);
        }
        const kind = kindOf(name);
        if (kind === "job") {
          const id = startJob(name, args);
          layers = layers.filter((l) => l !== layer);
          refresh();
          return resolve(id);
        }
        if (name === "_jobs.cancel") {
          const ok = cancelJob(args);
          layers = layers.filter((l) => l !== layer);
          refresh();
          return resolve(ok);
        }
        const answer = answerOf(name);
        if (answer === NONE && kind === "widget") {
          drop();
          emit({ kind: "missing", name, args: clone(args ?? {}) }, keyOf(`missing\0${name}`, args));
          return reject(new FunctionError(400, "preview_missing", `Нет примера для ${name} в preview.ts`));
        }
        if (answer === NONE) {
          // Как будто платформа согласилась: оптимистичный слой держится до перезагрузки
          unanswered(name, method === "mutation" ? "mutation" : "action");
          return resolve(null);
        }
        answerCall(name, run(name, answer, args), layer, resolve, reject);
      });
    });

  // ---- файлы
  let nextUpload = 1;
  const blobs = new Map<string, Blob>();
  const newUuid = () => `00000000-0000-4000-8000-${String(nextUpload++).padStart(12, "0")}`;
  const aborted = () => new UploadError("aborted", "загрузка отменена");
  const isRef = (x: unknown): x is FunctionRef<Kind, unknown, unknown> =>
    typeof x === "object" && x !== null && typeof (x as { _name?: unknown })._name === "string";
  // Сессию открывает функция загрузки приложения, как на платформе: её отказ доходит экрану FunctionError
  const noFunction = (what: string) =>
    new FunctionError(0, "platform_unknown_function", `${what}: первым аргументом нужна функция загрузки, например api.files.upload`);
  const openSession = async (via: unknown, request: object, what: string) => {
    if (!isRef(via)) throw noFunction(what);
    await call(kindOf(via._name) === "mutation" ? "mutation" : "action", via, request);
  };

  async function upload(via: unknown, file: File, options: UploadOptions = {}): Promise<FileId> {
    if (!isRef(via)) throw noFunction("pachca.files.upload");
    if (options.signal?.aborted) throw aborted();
    const request = { filename: file.name, size: file.size, contentType: file.type || "application/octet-stream" };
    await openSession(via, request, "pachca.files.upload");
    if (options.signal?.aborted) throw aborted();
    options.onProgress?.(100);
    const uuid = newUuid();
    blobs.set(uuid, file);
    return uuid as FileId;
  }

  // Адрес скачивания: подписанный /_files/<uuid>?…&dl=1 на своём origin, как проверяет клиент Пачки
  const downloadTarget = (url: string): string => {
    const base = env.href?.() ?? "http://127.0.0.1/";
    let u: URL | null = null;
    try {
      u = new URL(url, base);
    } catch {
      u = null;
    }
    if (!u || u.origin !== new URL(base).origin || !FILE_PATH.test(u.pathname) || u.searchParams.get("dl") !== "1" || !u.searchParams.get("sig")) {
      throw new FunctionError(0, "platform_bad_url", "pachca.download: нужен адрес ctx.files.url(id, { download: true }) или (функция загрузки, Blob, { filename })");
    }
    return u.href;
  };

  async function download(file: unknown, blob?: Blob, options?: DownloadOptions): Promise<DownloadStatus> {
    if (typeof file === "string") {
      const href = downloadTarget(file);
      await new Promise<void>((r) => later(r));
      env.save?.(href, undefined);
      emit({ kind: "download", url: href });
      return "downloaded";
    }
    if (!isRef(file) || !(blob instanceof Blob)) {
      throw new FunctionError(0, "platform_bad_url", "pachca.download: нужен адрес ctx.files.url(id, { download: true }) или (функция загрузки, Blob, { filename })");
    }
    const name = options?.filename;
    if (typeof name !== "string" || name === "") throw new FunctionError(0, "platform_bad_filename", "pachca.download: для Blob нужно имя файла, { filename }");
    if (options?.signal?.aborted) throw aborted();
    await openSession(file, { filename: name, size: blob.size, contentType: blob.type || "application/octet-stream" }, "pachca.download");
    if (options?.signal?.aborted) throw aborted();
    options?.onProgress?.(100);
    env.save?.(blob, name);
    emit({ kind: "download", filename: name });
    return "downloaded";
  }

  // Вход во внешние сервисы в просмотре не настоящий: сервис «настроен», сотрудник не вошёл, ссылка ведёт в никуда.
  const connectors = Object.freeze({
    status: async () => ({ connected: false, configured: true }),
    start: async () => "https://connector.preview.invalid/authorize",
    disconnect: async () => undefined,
    ConnectorError: class ConnectorError extends Error {
      constructor(readonly code: string, message: string, readonly status = 0) {
        super(message);
        this.name = "ConnectorError";
      }
    },
  });

  const result = <T>(promise: Promise<T>) => ResultAsync.fromPromise(promise, (e) => {
    if (e instanceof FunctionError || e instanceof UploadError) return e;
    throw e;
  });
  const pachca = Object.freeze({
    query: (ref: FunctionRef<"query", unknown, unknown>, args: unknown) =>
      result(new Promise<unknown>((resolve, reject) => {
        const refused = refusal(ref._name, ["query"]);
        later(() => {
          if (refused) return reject(refused);
          const o = evaluate(ref._name, args);
          if (o.t === "value") resolve(o.v);
          else if (o.t === "fail") reject(o.e);
        });
      })),
    mutation: (ref: FunctionRef<Kind, unknown, unknown>, args: unknown, options: { optimisticUpdate?: (s: OptimisticStore, a: unknown) => void } = {}) =>
      result(call("mutation", ref, args, options.optimisticUpdate)),
    action: (ref: FunctionRef<"action", unknown, unknown>, args: unknown) => result(call("action", ref, args)),
    subscribe,
    files: Object.freeze({ upload: (...args: Parameters<typeof upload>) => result(upload(...args)), UploadError }),
    download,
    FunctionError,
    connectors,
  }) as unknown as Pachca;

  return {
    pachca,
    events,
    shot: shot ? env.shot : undefined,
    emit,
    idle: () => (inflight === 0 ? Promise.resolve() : new Promise<void>((r) => waiters.push(r))),
    held: () => {
      let n = heldCalls;
      for (const sub of subs.values()) if (sub.state === "pending") n++;
      for (const job of jobs.values()) if (job.held && job.status.finishedAt === null) n++;
      return n;
    },
  };
}

// ---- страница

export interface InstallOptions {
  /** Хосты browser.ts: их разрешает CSP страницы, как в Пачке. */
  browserHosts?: readonly string[];
  /** Аудитории функций из их объявлений: вызов вне аудиторий сотрудника снимка отклоняется, как в Пачке. */
  audiences?: Audiences;
  /** `serve`: экраны в браузере автора (события в терминал, ссылки и скачивание работают). `shots`: снимки. По умолчанию из data-mode тега скрипта. */
  mode?: "serve" | "shots";
}

/** Что видит снимок: имя снимка, события, время последней правки DOM (`performance.now()`), ожидание вызовов. */
export interface PreviewHook {
  readonly shot: string | undefined;
  readonly events: PreviewEvent[];
  lastMutation: number;
  /** Приложение уже правило DOM: без этого тишина значит «код ещё не выполнился», а не «экран готов». */
  mutated: boolean;
  idle(): Promise<void>;
  /** Сколько запросов, вызовов и заданий пример держит в загрузке нарочно (`pending`): такая загрузка и занятая кнопка и есть снимок. */
  held(): number;
}

const COOKIE = "pachca-preview-shot";
const BANNER = "pachca preview: функции не выполняются, ответы из preview.ts";

function readCookie(doc: Document, name: string): string | undefined {
  for (const part of doc.cookie.split(/;\s*/)) {
    const eq = part.indexOf("=");
    if (eq > 0 && part.slice(0, eq) === name) {
      try {
        return decodeURIComponent(part.slice(eq + 1)) || undefined;
      } catch {
        return undefined;
      }
    }
  }
  return undefined;
}

/**
 * Тема как в Пачке: `?theme=light|dark` (её же сервер ставит на `<html>`), иначе тема системы, и она меняется вместе с системой.
 * Атрибут `data-pachca-theme` есть всегда, и `<meta name="color-scheme">` с той же темой.
 */
export function setupTheme(win: Window): void {
  const doc = win.document;
  const html = doc.documentElement;
  const apply = (theme: "light" | "dark") => {
    html.setAttribute("data-pachca-theme", theme);
    let meta = doc.querySelector('meta[name="color-scheme"]');
    if (!meta) {
      meta = doc.createElement("meta");
      meta.setAttribute("name", "color-scheme");
      (doc.head ?? html).append(meta);
    }
    meta.setAttribute("content", theme);
  };
  const asked = new URLSearchParams(win.location.search).get("theme");
  if (asked === "light" || asked === "dark") return apply(asked);
  const media = typeof win.matchMedia === "function" ? win.matchMedia("(prefers-color-scheme: dark)") : undefined;
  apply(media?.matches ? "dark" : "light");
  media?.addEventListener?.("change", (e) => apply(e.matches ? "dark" : "light"));
}

/**
 * Кнопка Пачки в углу, как на компьютере: `?controls=сверху,справа,ширина,высота` (его передаёт Пачка) ставит переменные
 * `--pachca-controls-*` и атрибут `data-pachca-controls` на `<html>` и рисует саму кнопку поверх угла: капсулу с квадратной
 * иконкой приложения и стрелкой вниз. Иконки приложения в просмотре нет, на её месте серый квадрат. Нажатия кнопка
 * пропускает насквозь, диктор её не читает: на снимке видно, что приложение под ней, а проверка вёрстки называет кнопки
 * приложения в этом углу.
 */
export function setupControls(win: Window): void {
  const c = parseControls(new URLSearchParams(win.location.search).get("controls"));
  if (!c) return;
  const doc = win.document;
  const html = doc.documentElement;
  for (const [k, v] of Object.entries(c)) html.style.setProperty(`--pachca-controls-${k}`, `${v}px`);
  html.setAttribute("data-pachca-controls", "");
  const draw = () => {
    if (!doc.body || doc.querySelector("[data-pachca-preview-controls]")) return;
    const dark = html.getAttribute("data-pachca-theme") === "dark";
    const box = doc.createElement("div");
    box.setAttribute("data-pachca-preview-controls", "");
    box.setAttribute("aria-hidden", "true");
    // Капсула как в Пачке: рамка, фон кнопки, тень в светлой теме, слева иконка 20 со скруглением 5, справа серая стрелка 20
    box.style.cssText =
      `position:fixed;top:${c.top}px;right:${c.right}px;width:${c.width}px;height:${c.height}px;z-index:2147483647;` +
      "display:flex;align-items:center;gap:4px;padding:0 4px 0 10px;box-sizing:border-box;border-radius:999px;pointer-events:none;" +
      (dark
        ? "background:oklch(90% 0.01 240 / 8%);border:1px solid oklch(34% 0.0077 240);color:oklch(75% 0.01 240);"
        : "background:#fff;border:1px solid oklch(91.92% 0.006 274.97);color:oklch(56.38% 0.011 274.97);box-shadow:0 3px 6px rgb(0 0 0 / 3%);");
    const icon = `<span style="width:20px;height:20px;flex:none;border-radius:5px;background:${dark ? "oklch(39.32% 0.015 240)" : "oklch(87.31% 0.0042 274.97)"}"></span>`;
    const chevron =
      '<svg width="20" height="20" viewBox="0 0 20 20" style="flex:none" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 4 3 4-3"/></svg>';
    box.innerHTML = icon + chevron;
    doc.body.append(box);
  };
  if (doc.body) draw();
  else doc.addEventListener("DOMContentLoaded", draw, { once: true });
}

/** Подключает подменный window.pachca к странице. Вызывает /_pachca/sdk.js до кода приложения. */
export function install(preview: AnyPreview | undefined, kinds: Kinds, options: InstallOptions = {}): StandIn {
  const win = window;
  const doc = document;
  const script = doc.currentScript as HTMLScriptElement | null;
  const mode = options.mode ?? (script?.dataset.mode === "serve" ? "serve" : "shots");
  const serve = mode === "serve";
  const open = win.open.bind(win);

  // В serve события уходят в терминал pachca-app пачками
  let queue: PreviewEvent[] = [];
  let flushTimer: ReturnType<typeof setTimeout> | undefined;
  const flush = () => {
    flushTimer = undefined;
    while (queue.length) {
      const body = JSON.stringify({ events: queue.splice(0, 10) });
      try {
        navigator.sendBeacon?.("/_pachca/events", body);
      } catch {
        // терминал не услышит, страница работает дальше
      }
    }
  };
  const short = (text: string) => (text.length > 2000 ? `${text.slice(0, 2000)}…` : text);
  const send = (event: PreviewEvent) => {
    if (!serve) return;
    queue.push(JSON.parse(JSON.stringify(event, (_, v: unknown) => (typeof v === "string" ? short(v) : v))) as PreviewEvent);
    flushTimer ??= setTimeout(flush, 200);
  };

  const save = (target: string | Blob, filename: string | undefined) => {
    const a = doc.createElement("a");
    const href = typeof target === "string" ? target : URL.createObjectURL(target);
    a.href = href;
    a.download = filename ?? "";
    a.rel = "noopener";
    doc.body.append(a);
    a.click();
    a.remove();
    if (typeof target !== "string") setTimeout(() => URL.revokeObjectURL(href), 60_000);
  };

  const stand = createStandIn(preview, kinds, {
    // У каждого сервера просмотра своё имя cookie с портом: сервер только http, пустой порт значит 80
    // Страница виджета называет себя сама: на стенде их несколько сразу, и общая cookie спутала бы ответы
    shot: script?.dataset.shot ?? readCookie(doc, `${COOKIE}-${win.location.port || "80"}`),
    onEvent: send,
    save: serve ? save : undefined,
    href: () => win.location.href,
    audiences: options.audiences,
  });
  void options.browserHosts;

  Object.defineProperty(globalThis, "pachca", { value: stand.pachca, writable: false, configurable: false, enumerable: true });
  setupTheme(win);
  setupControls(win);

  // Ссылки: чужой адрес в Пачке открывает окно Пачки, своё новое окно во фрейме не откроется
  win.addEventListener(
    "click",
    (e) => {
      if (!e.isTrusted || e.defaultPrevented) return;
      const path = typeof e.composedPath === "function" ? e.composedPath() : [];
      const target = (path.length ? path : [e.target]).find(
        (n): n is Element => n instanceof Element && (n.localName === "a" || n.localName === "area")
      );
      if (!target) return;
      // У <a> внутри SVG href и target не строки: адрес из атрибута, в том числе xlink:href
      const raw = target.getAttribute("href") ?? target.getAttributeNS("http://www.w3.org/1999/xlink", "href");
      if (!raw) return;
      let url: URL;
      try {
        url = new URL(raw, target.baseURI);
      } catch {
        return;
      }
      if (url.protocol !== "http:" && url.protocol !== "https:") return;
      if (url.origin !== win.location.origin) {
        e.preventDefault();
        if (serve) open(url.href, "_blank", "noopener,noreferrer");
        stand.emit({ kind: "link", href: url.href }, `link\0${url.href}`);
      } else if ((target.getAttribute("target") ?? "").toLowerCase() === "_blank") {
        e.preventDefault();
        stand.emit({ kind: "popup", href: url.href }, `popup\0${url.href}`);
      }
    },
    true
  );
  win.open = ((url?: string | URL) => {
    const href = url === undefined ? "" : String(url);
    stand.emit({ kind: "popup", href }, `popup\0${href}`);
    return null;
  }) as typeof win.open;

  doc.addEventListener("securitypolicyviolation", (e) => {
    const directive = e.effectiveDirective || e.violatedDirective;
    const blocked = e.blockedURI || "inline";
    stand.emit({ kind: "csp", directive, blocked }, `csp\0${directive}\0${blocked}`);
  });

  if (serve) {
    win.addEventListener("error", (e) => send({ kind: "error", message: e.message || String(e.error), stack: (e.error as Error | undefined)?.stack }));
    win.addEventListener("unhandledrejection", (e) =>
      send({ kind: "error", message: `промис отклонён без обработки: ${messageOf(e.reason)}`, stack: (e.reason as Error | undefined)?.stack })
    );
    win.addEventListener("pagehide", flush);
  }

  const hook: PreviewHook = { shot: stand.shot, events: stand.events, lastMutation: performance.now(), mutated: false, idle: () => stand.idle(), held: () => stand.held() };
  // Экран начал рисоваться, когда меняется <body>. Ссылки на модули в <head> и тему на <html> ставят сборка и заглушка,
  // а <div id="root"> в <body> вставляет разбор HTML: заглушка ставится до <html> и видит его. Код модулей приложения
  // выполняется после разбора (readyState interactive), поэтому правки до этого не считаются
  let parsed = doc.readyState !== "loading";
  const observer = new MutationObserver((records) => {
    hook.lastMutation = performance.now();
    if (parsed && !hook.mutated && records.some((r) => !!doc.body && doc.body.contains(r.target))) hook.mutated = true;
  });
  observer.observe(doc, { subtree: true, childList: true, attributes: true, characterData: true });
  if (!parsed)
    doc.addEventListener("readystatechange", () => {
      if (parsed || doc.readyState === "loading") return;
      observer.takeRecords();
      parsed = true;
    });
  Object.defineProperty(win, "__pachcaPreview", { value: hook, enumerable: false, writable: false, configurable: false });

  console.info(BANNER);
  return stand;
}
