import { fetchArgs, operation, outcome, stepArgs, nextArgs } from "./outcomes.js";
import { http, type FetchRequest } from "./http.js";
import type { FieldsDef } from "./values.js";
import type { PachcaDecl } from "./rights.js";
import table from "./generated/ops.json" with { type: "json" };
import { appsByName, appsOf, jobTargetOf, type AppsTransport, type BuiltAppsDecl } from "./apps.js";
import { PachcaError, type PachcaDownload, type PachcaFileInput, type PachcaFileMethods } from "./pachca.js";

/** Строка таблицы методов (`@pachca/generator --lang apps`). */
interface PachcaOpRow {
  method: string;
  path: string;
  scope: string;
  binary?: boolean;
  botOnly?: boolean;
  bodyRecords?: string[];
  resultRecords?: string[];
  queryArrays?: string[];
  multipart?: string[];
}

const ops: Readonly<Record<string, PachcaOpRow>> = table;

/** Файл в поле формы: uuid файла приложения (его открывает платформа) или байты с именем. */
export type TransportFile = { field: string; uuid: string } | { field: string; name: string; contentType?: string; data: unknown };

/** Запрос к API Пачки, как его отправляет платформа: путь от корня API, query и тело в именах API. */
export interface TransportCall {
  method: string;
  path: string;
  query?: Record<string, string | string[]>;
  body?: unknown;
  file?: TransportFile;
}

/** Ответ Пачки: JSON или текст в `data`, файл потоком в `download`. Отказ платформы транспорт бросает сам. */
export interface TransportReply {
  status: number;
  data?: unknown;
  retryAfter?: number;
  download?: PachcaDownload;
}

/** Одна сторона `ctx.pachca` от платформы: запрос с токеном этой стороны и файловые методы платформы. */
export interface PachcaTransport {
  uploadFile(file: PachcaFileInput): Promise<import("./pachca.js").PachcaUploadedFile>;
  saveFile(args: Parameters<PachcaFileMethods["saveFile"]>[0]): Promise<import("./pachca.js").PachcaSavedFile>;
  request(call: TransportCall): Promise<TransportReply>;
}

const toCamel = (k: string) => k.replace(/_([a-z0-9])/g, (_, c: string) => c.toUpperCase());
const toSnake = (k: string) => k.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);

function convert(value: unknown, key: (k: string) => string, toApi: boolean, records: readonly string[] | undefined, path = ""): unknown {
  if (Array.isArray(value)) return value.map((v) => convert(v, key, toApi, records, path));
  if (value === null || typeof value !== "object") return value;
  const record = records ? records.includes(path) : false;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value)) {
    const next = record ? k : key(k);
    const seg = record ? "*" : toApi ? next : k;
    out[next] = convert(v, key, toApi, records, path ? `${path}.${seg}` : seg);
  }
  return out;
}

function errorOf(status: number, body: unknown, retryAfter?: number): PachcaError {
  const b = (body ?? {}) as { errors?: { code?: unknown; message?: unknown }[]; error?: unknown; error_description?: unknown };
  const first = Array.isArray(b.errors) ? b.errors[0] : undefined;
  const code = first?.code ?? b.error ?? `http_${status}`;
  const message = first?.message ?? b.error_description ?? `Пачка ответила ${status}`;
  return new PachcaError(status, String(code), String(message), body, retryAfter);
}

const refusal = (code: string, message: string) => Object.assign(new Error(message), { code: "platform_" + code });

type Args = { path?: Record<string, unknown>; query?: Record<string, unknown>; body?: Record<string, unknown> };

function fileOf(row: PachcaOpRow, name: string, body: Record<string, unknown> | undefined, files: "read" | "write" | undefined): { body?: Record<string, unknown>; file?: TransportFile } {
  for (const f of row.multipart ?? []) {
    const v = body?.[toCamel(f)];
    if (v === undefined || v === null) continue;
    const { [toCamel(f)]: _, ...rest } = body!;
    if (typeof v === "string") {
      if (!files) throw refusal("undeclared", `${name}: файлов приложения нет в объявлении функции, добавьте files: "read"`);
      return { body: rest, file: { field: f, uuid: v } };
    }
    const input = v as Exclude<PachcaFileInput, string>;
    if (typeof v !== "object" || input.data === undefined || typeof input.name !== "string") {
      throw new Error(`${name}: body.${toCamel(f)} это uuid файла приложения или { data, name, contentType? }`);
    }
    return { body: rest, file: { field: f, name: input.name, contentType: input.contentType, data: input.data } };
  }
  return { body };
}

async function call(t: PachcaTransport, row: PachcaOpRow, name: string, args: Args = {}, files?: "read" | "write"): Promise<unknown> {
  const path = row.path.replace(/\{(\w+)\}/g, (_, p: string) => {
    const v = args.path?.[toCamel(p)];
    if (v === undefined || v === null) throw new Error(`${name}: нет path.${toCamel(p)}`);
    return encodeURIComponent(String(v));
  });
  let query: Record<string, string | string[]> | undefined;
  for (const [k, v] of Object.entries(args.query ?? {})) {
    if (v === undefined || v === null) continue;
    const snake = toSnake(k);
    query ??= {};
    if (Array.isArray(v)) query[row.queryArrays?.includes(snake) ? `${snake}[]` : snake] = v.map(String);
    else query[snake] = String(v);
  }
  const { body: input, file } = fileOf(row, name, args.body, files);
  const body = input === undefined ? undefined : convert(input, toSnake, true, row.bodyRecords);
  const r = await t.request({ method: row.method, path, ...(query ? { query } : {}), ...(body === undefined ? {} : { body }), ...(file ? { file } : {}) });
  if (r.status >= 400) throw errorOf(r.status, r.data, r.retryAfter);
  if (row.binary) return r.download;
  if (r.data === "" || r.data == null) return undefined;
  return convert(r.data, toCamel, false, row.resultRecords);
}

/**
 * Клиент одной стороны по таблице методов. До запроса проверяет то, что знает сборка: скоуп в объявлении функции и метод только
 * для бота. Роль пользователя и окончательно права проверяет Пачка по токену.
 */
export function pachcaClient(t: PachcaTransport, side: "bot" | "user", scopes: readonly string[], files?: "read" | "write"): Record<string, unknown> {
  const granted = (scope: string) => scopes.includes(scope) || (side === "user" && scope === "profile:read" && scopes.length > 0);
  const sections: Record<string, Record<string, unknown>> = {};
  for (const [name, row] of Object.entries(ops)) {
    const [section, method] = name.split(".") as [string, string];
    const label = `ctx.pachca.${side}.${name}`;
    const invoke = async (args?: Args) => {
      if (side === "user" && row.botOnly) throw refusal("bot_only", `${label}: метод доступен только боту, вызывайте ctx.pachca.bot.${name}`);
      if (!granted(row.scope)) throw refusal("scope_missing", `${label}: добавьте "${row.scope}" в pachca.${side} объявления функции`);
      return call(t, row, label, args, files).catch((e: unknown) => {
        if (e instanceof PachcaError && e.code === "insufficient_scope") {
          e.message = `${label}: у токена нет скоупа "${row.scope}". Он нужен в pachca.${side} объявления функции, права токену выдаёт загрузка версии`;
        }
        throw e;
      });
    };
    (sections[section] ??= {})[method] = (args?: Args) => operation(invoke(args), "pachca");
  }
  const viaPlatform =
    <A, R>(fn: (a: A) => Promise<R>) =>
    (a: A) =>
      fn(a).catch((e: unknown) => {
        const r = e as { name?: unknown; status?: unknown; body?: unknown; retryAfter?: number };
        throw r?.name === "PachcaError" && typeof r.status === "number" ? errorOf(r.status, r.body, r.retryAfter) : e;
      });
  const scoped =
    <A, R>(method: string, scope: string, fn: (a: A) => Promise<R>) =>
    (a: A) =>
      granted(scope) ? operation(fn(a), "pachca") : operation(Promise.reject(refusal("scope_missing", `ctx.pachca.${side}.${method}: добавьте "${scope}" в pachca.${side} объявления функции`)));
  // Файл приложения: uuid в uploadFile читает его, saveFile пишет новый. Без files в объявлении отказ, как у ctx.files
  const upload = viaPlatform(t.uploadFile);
  const save = viaPlatform(t.saveFile);
  return {
    ...sections,
    uploadFile: scoped("uploadFile", "uploads:write", (file: PachcaFileInput) =>
      typeof file === "string" && !files ? Promise.reject(undeclared(`ctx.pachca.${side}.uploadFile`, "файлов приложения", 'files: "read"')) : upload(file)
    ),
    saveFile: scoped("saveFile", "files:read", (a: Parameters<PachcaTransport["saveFile"]>[0]) =>
      files !== "write" ? Promise.reject(undeclared(`ctx.pachca.${side}.saveFile`, "записи файлов приложения", 'files: "write"')) : save(a)
    ),
  };
}

/** Объявления обработчика, по которым строится его `ctx`: функции именами, чужие функции по имени привязки. */
export interface DeclaredRights {
  type?: string;
  db?: { read?: readonly string[]; write?: readonly string[] };
  files?: "read" | "write";
  pachca?: PachcaDecl;
  schedules?: { list?: boolean; user?: readonly string[]; bot?: readonly string[] };
  apps?: BuiltAppsDecl;
  fetch?: readonly (string | { host: string } | { hosts: readonly string[] })[];
  calls?: readonly string[];
}
/** Обработчик: вид функции, шаги её задания (у `job`) и объявления. */
interface Declared extends DeclaredRights {
  kind?: string;
  steps?: readonly string[];
}
type RawCtx = Record<string, any> & {
  pachca?: { as?(name: string): PachcaTransport; bot: PachcaTransport; user: PachcaTransport };
  apps?: AppsTransport;
  actor?: unknown;
};
/** Обработчик записан методом: точка входа сборки передаёт функции, у которых `ctx` каждого вида свой. */
interface WithHandler {
  args?: FieldsDef;
  verify?(req: never): unknown;
  handler(ctx: RawCtx, args: unknown): unknown;
}
/** Объявления, как их написал автор: в `calls`, `schedules` и `apps` ссылки. */
type Written = Omit<DeclaredRights, "calls" | "schedules" | "apps"> & WithHandler & {
  calls?: readonly unknown[];
  schedules?: { list?: boolean; user?: readonly unknown[]; bot?: readonly unknown[] };
  apps?: { user?: readonly unknown[]; bot?: readonly unknown[] };
};
type Def = Written & { kind: string; steps?: Readonly<Record<string, Written>> };

/** Имя за ссылкой `internal.reports.save` или само имя строкой. */
const refName = (ref: unknown): string => (typeof ref === "string" ? ref : String((ref as { _name?: unknown } | null | undefined)?._name ?? ""));

/** Отказ обёртки: функция обратилась к тому, чего нет в её объявлении. Типы такой код не пропускают, это для `as any` и JS. */
const undeclared = (fn: string, what: string, fix: string) =>
  refusal("undeclared", `${fn}: ${what} нет в объявлении функции, добавьте ${fix}`);

/**
 * Хост адреса `ctx.fetch`, как его понимают типы (`FetchUrl`): всё между `https://` и первым `/` или концом строки, без
 * приведения регистра. `null`, если адрес не `https://` или в хосте `@` или обратная косая черта (адрес с пользователем).
 */
function fetchHost(url: string): string | null {
  if (!url.startsWith("https://")) return null;
  const rest = url.slice("https://".length);
  const slash = rest.indexOf("/");
  const host = slash < 0 ? rest : rest.slice(0, slash);
  return /[@\\]/.test(host) ? null : host;
}

const hostsOf = (fetch: DeclaredRights["fetch"]) => (fetch ?? []).flatMap((f) => (typeof f === "string" ? [f] : "hosts" in f ? f.hosts : [f.host]));

/** Виды, которые вызывают запросы и мутации напрямую (`ctx.runQuery`, `ctx.runMutation`). */
const RUN_KINDS = new Set(["action", "job", "webhook", "pachcaEvent", "widget"]);
/** Виды, которые вызывают функции других приложений (`ctx.apps`): как `RUN_KINDS`, кроме виджета. */
const APPS_KINDS = new Set(["action", "job", "webhook", "pachcaEvent"]);
/** Виды, которые создают, меняют и возобновляют расписания. Задание только приостанавливает и отменяет, запрос и виджет читают. */
const SCHEDULE_KINDS = new Set(["mutation", "action", "webhook", "pachcaEvent"]);

/** `ctx.schedules`: правила создают только для заданий из `schedules`, читают с `schedules: { list: true }`. */
function schedulesOf(name: string, def: Declared, s: Record<string, (...args: any[]) => unknown>): Record<string, unknown> {
  type Input = { handler?: unknown; as?: unknown };
  // Имя читается один раз и уходит платформе строкой: геттер не подменит его после проверки
  const checked = (input: Input) => {
    const copy = { ...input };
    const handler = refName(copy.handler);
    if ((copy.as !== "user" && copy.as !== "bot") || !def.schedules?.[copy.as]?.includes(handler)) {
      throw undeclared(name, `задания ${handler || "без имени"} от ${copy.as === "bot" ? "бота" : "сотрудника"}`, `schedules: { ${copy.as === "bot" ? "bot" : "user"}: [internal.${handler}] }`);
    }
    return { ...copy, handler };
  };
  const read = <A extends unknown[]>(run: (...args: A) => unknown) => (...args: A) => {
    if (!def.schedules?.list) throw undeclared(name, "чтения расписаний", "schedules: { list: true }");
    return operation(run(...args));
  };
  const manage = SCHEDULE_KINDS.has(def.kind ?? "");
  return {
    list: read(() => s.list!()),
    get: read((id: string, handler?: unknown) => s.get!(id, handler === undefined ? undefined : refName(handler))),
    ...(manage || def.kind === "job" ? { pause: (id: string) => operation(s.pause!(id)), cancel: (id: string) => operation(s.cancel!(id)) } : {}),
    ...(manage
      ? { create: (input: Input, options?: unknown) => operation(s.create!(checked(input), options)),
          update: (id: string, input: Input) => operation(s.update!(id, checked(input))),
          resume: (id: string) => operation(s.resume!(id)) }
      : {}),
  };
}

interface FileTarget {
  service: "pachca";
  fn: "pachca.uploadFile" | "pachca.saveFile";
  side: "bot" | "user" | "as";
  bot?: string;
}

const transitions = new WeakSet<object>();
function transition(description: object) {
  if (typeof description === "object" && description !== null) transitions.add(description);
  return description;
}

const JOB_FIELDS = ["id", "scheduleId", "step", "stepId", "attempt", "scheduledAt", "startedAt", "deadline"] as const;

/**
 * `ctx.job`: поля запуска и описания следующей работы. Описания создаёт и проверяет платформа, здесь только имена: шаг из
 * `steps`, своё задание из `calls`, чужое из `apps`.
 */
function jobOf(name: string, def: Declared, job: Record<string, any>, files: WeakMap<object, FileTarget>): Record<string, unknown> {
  const delay = (options: { delay?: unknown } | undefined) => ({ delay: options?.delay ?? 0 });
  const target = (ref: unknown) => {
    const other = jobTargetOf(ref);
    if (other) return other;
    const fn = refName(ref);
    if (!def.calls?.includes(fn)) throw undeclared(name, `задания ${fn || "без имени"}`, `calls: [internal.${fn || "…"}] или функцию другого приложения в apps`);
    return Object.freeze({ fn });
  };
  return Object.freeze({
    ...Object.fromEntries(JOB_FIELDS.map((k) => [k, job[k]])),
    next: (step: unknown, args: unknown, options?: { delay?: unknown }) => {
      const to = String(step);
      if (!def.steps?.includes(to)) throw refusal("invalid_transition", `${name}: шага ${to} у этого задания нет, есть ${def.steps?.join(", ") || "только вход"}`);
      return transition(job.next(to, nextArgs(args), delay(options)));
    },
    call: (ref: unknown, args: unknown, options?: { delay?: unknown }) => {
      if (ref === http.fetch) {
        const input = fetchArgs(args as FetchRequest);
        const host = fetchHost(input.url);
        if (!host || def.type !== "action" || !hostsOf(def.fetch).includes(host)) throw undeclared(name, "хоста для http.fetch", "fetch у шага action");
        return transition(job.call({ service: "http", fn: "http.fetch" }, input, delay(options)));
      }
      const file = typeof ref === "function" && files.get(ref);
      if (file) {
        if (file.fn === "pachca.uploadFile" && typeof args !== "string") throw new Error("Отложенный uploadFile принимает только uuid файла приложения");
        return transition(job.call(file, file.fn === "pachca.uploadFile" ? { uuid: args } : args, delay(options)));
      }
      return transition(job.call(target(ref), args, delay(options)));
    },
  });
}

/**
 * `ctx` функции по её объявлениям: только объявленные части, таблицы, функции из `calls`, хосты и скоупы. Обращение
 * к необъявленному бросает понятную ошибку в месте обращения.
 */
export function declaredCtx(name: string, def: Declared, raw: RawCtx): Record<string, unknown> {
  const ctx: Record<string, unknown> = { actor: raw.actor ?? null, app: raw.app };
  const read = new Set([...(def.db?.read ?? []), ...(def.db?.write ?? [])]);
  const write = new Set(def.db?.write ?? []);
  if (raw.db && read.size) {
    const db = raw.db;
    const r = (t: unknown) => {
      const n = String(t);
      if (!read.has(n)) throw undeclared(name, `таблицы ${n}`, `db: { read: ["${n}"] }`);
      return n;
    };
    const w = (t: unknown) => {
      const n = String(t);
      if (!write.has(n)) throw undeclared(name, `записи в таблицу ${n}`, `db: { write: ["${n}"] }`);
      return n;
    };
    const query = (q: any): Record<string, unknown> => ({
      ...(q.withIndex ? { withIndex: (...args: unknown[]) => query(q.withIndex(...args)) } : {}),
      order: (order: string) => query(q.order(order)),
      collect: () => operation(q.collect()),
      take: (n: number) => operation(q.take(n)),
      first: () => operation(q.first()),
    });
    ctx.db = {
      query: (t: unknown) => query(db.query(r(t))),
      get: (t: unknown, id: unknown) => operation(db.get(r(t), id)),
      ...(write.size && db.insert
        ? {
            insert: (t: unknown, doc: unknown, options?: unknown) => operation(db.insert(w(t), doc, options)),
            patch: (t: unknown, id: unknown, f: unknown, options?: unknown) => operation(db.patch(w(t), id, f, options)),
            delete: (t: unknown, id: unknown, options?: unknown) => operation(db.delete(w(t), id, options)),
          }
        : {}),
    };
  }
  if (raw.files && def.files) {
    const f = raw.files;
    ctx.files = {
      url: (id: unknown, o: unknown) => operation(f.url(id, o)),
      metadata: (id: unknown) => operation(f.metadata(id)),
      ...(def.files === "write" && f.generateUploadUrl
        ? { generateUploadUrl: (i: unknown) => operation(f.generateUploadUrl(i)), delete: (id: unknown) => operation(f.delete(id)) }
        : {}),
    };
  }
  if (raw.schedules) {
    const schedules = schedulesOf(name, def, raw.schedules);
    if (def.schedules?.list || schedules.cancel) ctx.schedules = schedules;
  }
  const files = new WeakMap<object, FileTarget>();
  if (def.kind === "job" && raw.job) ctx.job = jobOf(name, def, raw.job, files);
  const calls = new Set(def.calls ?? []);
  // Имя читается один раз, платформе уходит новая ссылка с ним: геттер не подменит имя после проверки
  const named = (ref: unknown) => {
    const n = refName(ref);
    if (!calls.has(n)) throw undeclared(name, `функции ${n || "без имени"}`, `calls: [internal.${n || "…"}]`);
    return Object.freeze({ _name: n });
  };
  if (calls.size && RUN_KINDS.has(def.kind ?? "") && def.type !== "mutation") {
    if (raw.runQuery) ctx.runQuery = (ref: unknown, a: unknown) => operation(raw.runQuery(named(ref), a), "function");
    if (raw.runMutation) ctx.runMutation = (ref: unknown, a: unknown) => operation(raw.runMutation(named(ref), a), "function");
  }
  const hosts = new Set(hostsOf(def.fetch));
  if (raw.fetch && hosts.size) {
    ctx.fetch = (url: unknown, init?: { signal?: AbortSignal }) => {
      const u = String(url);
      const host = fetchHost(u);
      if (host === null) throw refusal("bad_url", `${name}: ctx.fetch ходит только по https://<хост>/…, адрес ${u}`);
      if (!hosts.has(host)) throw undeclared(name, `хоста ${host}`, `fetch: ["${host}"]`);
      return operation(raw.fetch(u, init));
    };
  }
  if (raw.pachca) {
    const p = raw.pachca;
    const client = (transport: PachcaTransport, side: "bot" | "user", scopes: readonly string[], bot?: string) => {
      const c = pachcaClient(transport, side, scopes, def.files);
      const actor = bot ? { side: "as" as const, bot } : { side };
      if (def.files === "write" && scopes.includes("files:read")) files.set(c.saveFile as object, { ...actor, service: "pachca", fn: "pachca.saveFile" });
      if (def.files && scopes.includes("uploads:write")) files.set(c.uploadFile as object, { ...actor, service: "pachca", fn: "pachca.uploadFile" });
      return c;
    };
    const sides: Record<string, unknown> = {};
    const pachca: Record<string, unknown> = {};
    const bot = def.pachca?.bot ?? [];
    const user = def.pachca?.user ?? [];
    if (bot.length) Object.defineProperty(pachca, "bot", { enumerable: true, get: () => (sides.bot ??= client(p.bot, "bot", bot)) });
    if (user.length)
      Object.defineProperty(pachca, "user", { enumerable: true, get: () => (sides.user ??= client(p.user, "user", user)) });
    if (def.pachca?.as) pachca.as = (ref: { name: string }) => {
      const key = ref.name;
      const rights = def.pachca?.as?.[key];
      if (!Array.isArray(rights) || !p.as) throw undeclared(name, `бота ${key}`, `pachca.as.${key}`);
      return client(p.as(key), "bot", rights, key);
    };
    if (bot.length || user.length || def.pachca?.as) ctx.pachca = pachca;
  }
  // Платформа без вызовов между приложениями функции не даёт: ctx.apps есть и там, отказывает сам вызов
  if (def.apps && Object.keys(def.apps).length && APPS_KINDS.has(def.kind ?? ""))
    ctx.apps = appsOf(name, def.apps, raw.apps, { inJob: def.kind === "job", undeclared, forbidden: (message) => refusal("undeclared", message) });
  return ctx;
}

/** Объявления обработчика `name` именами вместо ссылок. */
function declaredRights(name: string, { calls, schedules, apps, ...rest }: Written): DeclaredRights & WithHandler {
  return {
    ...rest,
    ...(calls ? { calls: calls.map(refName) } : {}),
    ...(schedules ? { schedules: { ...schedules, user: schedules.user?.map(refName), bot: schedules.bot?.map(refName) } } : {}),
    ...(apps ? { apps: appsByName(name, apps) } : {}),
  };
}

/**
 * Функция `name` с обработчиком, который получает `ctx` по объявлениям (`declaredCtx`), и объявлениями именами. У задания то же
 * для каждого шага.
 */
export function withDeclarations(name: string, { steps, ...def }: Def) {
  const names = Object.keys(steps ?? {});
  const wrap = (handlerName: string, { handler, ...written }: Written) => {
    const rights = declaredRights(handlerName, { ...written, handler });
    const declared = { ...rights, kind: def.kind, steps: names };
    return { ...rights, handler: async (ctx: RawCtx, args: unknown) => {
      const input = handlerName === name ? args : stepArgs(written.args, args);
      const result = await handler(declaredCtx(handlerName, declared, ctx) as RawCtx, input);
      return result && typeof result === "object" && transitions.has(result) ? result : outcome(result);
    } };
  };
  return { ...def, ...wrap(name, def), ...(def.verify ? { verify: (req: never) => outcome(def.verify!(req)) } : {}), ...(steps ? { steps: Object.fromEntries(names.map((step) => [step, wrap(`${name}, шаг ${step}`, steps[step]!)])) } : {}) };
}

export { bindApps, registerContracts } from "./apps.js";
