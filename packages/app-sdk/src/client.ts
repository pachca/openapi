import table from "./generated/ops.json" with { type: "json" };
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
  download?: PachcaDownload;
}

/** Одна сторона `ctx.pachca` от платформы: запрос с токеном этой стороны и файловые методы платформы. */
export interface PachcaTransport extends PachcaFileMethods {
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

function errorOf(status: number, body: unknown): PachcaError {
  const b = (body ?? {}) as { errors?: { code?: unknown; message?: unknown }[]; error?: unknown; error_description?: unknown };
  const first = Array.isArray(b.errors) ? b.errors[0] : undefined;
  const code = first?.code ?? b.error ?? `http_${status}`;
  const message = first?.message ?? b.error_description ?? `Пачка ответила ${status}`;
  return new PachcaError(status, String(code), String(message), body);
}

const refusal = (code: string, message: string) => Object.assign(new Error(message), { code });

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
  if (r.status >= 400) throw errorOf(r.status, r.data);
  if (row.binary) return r.download;
  if (r.data === "" || r.data == null) return undefined;
  return convert(r.data, toCamel, false, row.resultRecords);
}

/** Сторона `ctx.pachca`, как её называет платформа: бот приложения, сотрудник или подключённый бот по имени из `bot()`. */
export type TransportSide = "bot" | "user" | `bot:${string}`;

/**
 * Клиент одной стороны по таблице методов. До запроса проверяет то, что знает сборка: скоуп в объявлении функции и метод только
 * для бота. Роль пользователя и окончательно права проверяет Пачка по токену. `app` это id приложения для команд в тексте отказа:
 * без него команда ушла бы в рабочее приложение и из копии.
 */
export function pachcaClient(t: PachcaTransport, side: TransportSide, scopes: readonly string[], files?: "read" | "write", app?: string): Record<string, unknown> {
  const connected = side.startsWith("bot:") ? side.slice("bot:".length) : undefined;
  // Как сторону пишут в коде и в объявлении функции
  const at = connected === undefined ? `ctx.pachca.${side}` : `ctx.pachca.as(${connected})`;
  const decl = connected === undefined ? `pachca.${side}` : `pachca.as.${connected}`;
  const granted = (scope: string) => scopes.includes(scope) || (side === "user" && scope === "profile:read" && scopes.length > 0);
  const sections: Record<string, Record<string, unknown>> = {};
  for (const [name, row] of Object.entries(ops)) {
    const [section, method] = name.split(".") as [string, string];
    const label = `${at}.${name}`;
    (sections[section] ??= {})[method] = async (args?: Args) => {
      if (side === "user" && row.botOnly) throw refusal("bot_only", `${label}: метод доступен только боту, вызывайте ctx.pachca.bot.${name}`);
      if (!granted(row.scope)) throw refusal("scope_missing", `${label}: добавьте "${row.scope}" в ${decl} объявления функции`);
      return call(t, row, label, args, files).catch((e: unknown) => {
        if (e instanceof PachcaError && e.code === "insufficient_scope") {
          e.message =
            connected === undefined
              ? `${label}: у токена нет скоупа "${row.scope}". Он нужен в ${decl} объявления функции, права токену выдаёт загрузка версии`
              : `${label}: у подключённого бота ${connected} нет скоупа "${row.scope}". Подключите бота заново: npx pachca-app bot connect ${connected} --bot <id>${app ? ` --app ${app}` : ""}`;
        }
        throw e;
      });
    };
  }
  const viaPlatform =
    <A, R>(fn: (a: A) => Promise<R>) =>
    (a: A) =>
      fn(a).catch((e: unknown) => {
        const r = e as { name?: unknown; status?: unknown; body?: unknown };
        throw r?.name === "PachcaError" && typeof r.status === "number" ? errorOf(r.status, r.body) : e;
      });
  const scoped =
    <A, R>(method: string, scope: string, fn: (a: A) => Promise<R>) =>
    (a: A) =>
      granted(scope) ? fn(a) : Promise.reject(refusal("scope_missing", `${at}.${method}: добавьте "${scope}" в ${decl} объявления функции`));
  // Файл приложения: uuid в uploadFile читает его, saveFile пишет новый. Без files в объявлении отказ, как у ctx.files
  const upload = viaPlatform(t.uploadFile);
  const save = viaPlatform(t.saveFile);
  return {
    ...sections,
    uploadFile: scoped("uploadFile", "uploads:write", (file: PachcaFileInput) =>
      typeof file === "string" && !files ? Promise.reject(undeclared(`${at}.uploadFile`, "файлов приложения", 'files: "read"')) : upload(file)
    ),
    saveFile: scoped("saveFile", "files:read", (a: Parameters<PachcaTransport["saveFile"]>[0]) =>
      files !== "write" ? Promise.reject(undeclared(`${at}.saveFile`, "записи файлов приложения", 'files: "write"')) : save(a)
    ),
  };
}

/** Объявления функции, по которым строится её `ctx`. */
interface Declared {
  kind?: string;
  db?: { read?: readonly string[]; write?: readonly string[] };
  files?: "read" | "write";
  pachca?: { bot?: readonly string[]; user?: readonly string[]; as?: Readonly<Record<string, readonly string[]>> };
  fetch?: readonly (string | { host: string } | { hosts: readonly string[] })[];
  calls?: readonly string[];
}
type Ref = { _name?: unknown };
type RawCtx = Record<string, any> & {
  pachca?: { bot: PachcaTransport; user: PachcaTransport; as?: (name: string) => PachcaTransport };
  actor?: unknown;
};
type Def = Declared & { kind: string; handler(ctx: RawCtx, args: unknown): unknown };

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

const hostsOf = (fetch: Declared["fetch"]) => (fetch ?? []).flatMap((f) => (typeof f === "string" ? [f] : "hosts" in f ? f.hosts : [f.host]));

const QUERY_KINDS = new Set(["query", "internalQuery"]);
/** Виды, которые вызывают запросы и мутации напрямую (`ctx.runQuery`, `ctx.runMutation`): мутация только ставит в очередь. */
const RUN_KINDS = new Set(["action", "internalAction", "job", "webhook", "pachcaEvent", "widget"]);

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
    ctx.db = {
      query: (t: unknown) => db.query(r(t)),
      get: (t: unknown, id: unknown) => db.get(r(t), id),
      ...(write.size && db.insert
        ? {
            insert: (t: unknown, doc: unknown) => db.insert(w(t), doc),
            patch: (t: unknown, id: unknown, f: unknown) => db.patch(w(t), id, f),
            delete: (t: unknown, id: unknown) => db.delete(w(t), id),
          }
        : {}),
    };
  }
  if (raw.files && def.files) {
    const f = raw.files;
    ctx.files = {
      url: (id: unknown, o: unknown) => f.url(id, o),
      metadata: (id: unknown) => f.metadata(id),
      ...(def.files === "write" && f.generateUploadUrl
        ? { generateUploadUrl: (i: unknown) => f.generateUploadUrl(i), delete: (id: unknown) => f.delete(id) }
        : {}),
    };
  }
  const calls = new Set(def.calls ?? []);
  // Имя читается один раз, платформе уходит новая ссылка с ним: геттер не подменит имя после проверки
  const named = (ref: unknown) => {
    const n = String((ref as Ref)?._name ?? "");
    if (!calls.has(n)) throw undeclared(name, `функции ${n || "без имени"}`, `calls: ["${n}"]`);
    return Object.freeze({ _name: n });
  };
  // Планировщик платформа даёт мутациям и действиям: постановка и отмена только заданий функций из calls (чью функцию
  // отменяет id, видно только платформе, она и отказывает)
  if (raw.scheduler && !QUERY_KINDS.has(def.kind ?? "")) {
    const s = raw.scheduler;
    ctx.scheduler = {
      runAfter: (ms: number, ref: unknown, a: unknown) => s.runAfter(ms, named(ref), a),
      runAt: (at: number, ref: unknown, a: unknown) => s.runAt(at, named(ref), a),
      cancel: (id: unknown) => {
        if (!calls.size) throw undeclared(name, "отмены задания", "в calls функцию задания");
        return s.cancel(id);
      },
    };
  }
  if (calls.size && RUN_KINDS.has(def.kind ?? "")) {
    if (raw.runQuery) ctx.runQuery = (ref: unknown, a: unknown) => raw.runQuery(named(ref), a);
    if (raw.runMutation) ctx.runMutation = (ref: unknown, a: unknown) => raw.runMutation(named(ref), a);
  }
  const hosts = new Set(hostsOf(def.fetch));
  if (raw.fetch && hosts.size) {
    ctx.fetch = (url: unknown, init?: unknown) => {
      const u = String(url);
      const host = fetchHost(u);
      if (host === null) throw refusal("bad_url", `${name}: ctx.fetch ходит только по https://<хост>/…, адрес ${u}`);
      if (!hosts.has(host)) throw undeclared(name, `хоста ${host}`, `fetch: ["${host}"]`);
      return raw.fetch(u, init);
    };
  }
  if (raw.pachca) {
    const p = raw.pachca;
    const sides: Record<string, unknown> = {};
    const pachca: Record<string, unknown> = {};
    const bot = def.pachca?.bot ?? [];
    const user = def.pachca?.user ?? [];
    if (bot.length) Object.defineProperty(pachca, "bot", { enumerable: true, get: () => (sides.bot ??= pachcaClient(p.bot, "bot", bot, def.files)) });
    if (user.length)
      Object.defineProperty(pachca, "user", { enumerable: true, get: () => (sides.user ??= pachcaClient(p.user, "user", user, def.files)) });
    const as = new Map(Object.entries(def.pachca?.as ?? {}).filter(([, scopes]) => scopes.length));
    if (as.size) {
      const clients = new Map<string, Record<string, unknown>>();
      pachca.as = (connected: unknown) => {
        // Имя читается один раз, как у ссылок на функции: платформе уходит то же, что проверено
        const n = String((connected as { name?: unknown } | null | undefined)?.name ?? "");
        const scopes = as.get(n);
        if (!scopes) throw undeclared(name, `подключённого бота ${n || "без имени"}`, `pachca: { as: { ${/^[a-z]\w*$/.test(n) ? n : JSON.stringify(n)}: ["…"] } }`);
        if (typeof p.as !== "function") throw new Error(`${name}: платформа пока не выполняет вызовы от подключённых ботов (ctx.pachca.as)`);
        const client = clients.get(n) ?? pachcaClient(p.as(n), `bot:${n}`, scopes, def.files, (raw.app as { id?: string } | undefined)?.id);
        clients.set(n, client);
        return client;
      };
    }
    if (bot.length || user.length || as.size) ctx.pachca = pachca;
  }
  return ctx;
}

/** Функция `name` с обработчиком, который получает `ctx` по объявлениям (`declaredCtx`). */
export function withDeclarations<D extends Def>(name: string, def: D): D {
  return { ...def, handler: (ctx: RawCtx, args: unknown) => def.handler(declaredCtx(name, def, ctx) as RawCtx, args) };
}
