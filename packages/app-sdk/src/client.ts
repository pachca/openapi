import table from "./generated/ops.json" with { type: "json" };
import { PachcaError, type PachcaDownload, type PachcaFileInput, type PachcaFileMethods } from "./pachca.js";

/** Строка таблицы методов (`@pachca/generator --lang apps`). */
interface PachcaOpRow {
  method: string;
  path: string;
  scope: string;
  binary?: boolean;
  botOnly?: boolean;
  roles?: string[];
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

/** Права из манифеста сборки. Остальные поля манифеста любые: без них манифест без `pachca` не подошёл бы под этот тип. */
interface Granted {
  pachca?: { bot?: readonly string[]; user?: readonly string[]; events?: readonly string[] };
  [field: string]: any;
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

function fileOf(row: PachcaOpRow, name: string, body: Record<string, unknown> | undefined): { body?: Record<string, unknown>; file?: TransportFile } {
  for (const f of row.multipart ?? []) {
    const v = body?.[toCamel(f)];
    if (v === undefined || v === null) continue;
    const { [toCamel(f)]: _, ...rest } = body!;
    if (typeof v === "string") return { body: rest, file: { field: f, uuid: v } };
    const input = v as Exclude<PachcaFileInput, string>;
    if (typeof v !== "object" || input.data === undefined || typeof input.name !== "string") {
      throw new Error(`${name}: body.${toCamel(f)} это uuid файла приложения или { data, name, contentType? }`);
    }
    return { body: rest, file: { field: f, name: input.name, contentType: input.contentType, data: input.data } };
  }
  return { body };
}

async function call(t: PachcaTransport, row: PachcaOpRow, name: string, args: Args = {}): Promise<unknown> {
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
  const { body: input, file } = fileOf(row, name, args.body);
  const body = input === undefined ? undefined : convert(input, toSnake, true, row.bodyRecords);
  const r = await t.request({ method: row.method, path, ...(query ? { query } : {}), ...(body === undefined ? {} : { body }), ...(file ? { file } : {}) });
  if (r.status >= 400) throw errorOf(r.status, r.data);
  if (row.binary) return r.download;
  if (r.data === "" || r.data == null) return undefined;
  return convert(r.data, toCamel, false, row.resultRecords);
}

/**
 * Клиент одной стороны по таблице методов. До запроса проверяет то, что знает сборка: скоуп в манифесте, метод только
 * для бота и роль пользователя. Окончательно права проверяет Пачка по токену.
 */
export function pachcaClient(t: PachcaTransport, side: "bot" | "user", manifest: Granted, role?: string): Record<string, unknown> {
  const own = manifest.pachca?.[side] ?? [];
  const granted = (scope: string) => own.includes(scope) || (side === "user" && scope === "profile:read" && own.length > 0);
  const sections: Record<string, Record<string, unknown>> = {};
  for (const [name, row] of Object.entries(ops)) {
    const [section, method] = name.split(".") as [string, string];
    const label = `ctx.pachca.${side}.${name}`;
    (sections[section] ??= {})[method] = async (args?: Args) => {
      if (side === "user" && row.botOnly) throw refusal("bot_only", `${label}: метод доступен только боту, вызывайте ctx.pachca.bot.${name}`);
      if (!granted(row.scope)) throw refusal("scope_missing", `${label}: добавьте "${row.scope}" в manifest.pachca.${side}`);
      if (side === "user" && row.roles && role && !row.roles.includes(role)) {
        throw refusal("role_forbidden", `${label}: метод доступен ролям ${row.roles.join(", ")}, а у пользователя роль ${role}`);
      }
      return call(t, row, label, args).catch((e: unknown) => {
        if (e instanceof PachcaError && e.code === "insufficient_scope") {
          e.message = `${label}: у токена нет скоупа "${row.scope}". Он нужен в manifest.pachca.${side}, права токену выдаёт загрузка версии`;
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
  return { ...sections, uploadFile: viaPlatform(t.uploadFile), saveFile: viaPlatform(t.saveFile) };
}

type Ctx = { pachca?: { bot: PachcaTransport; user: PachcaTransport }; actor?: { role?: string } | null };
type Def = { handler(ctx: Ctx, args: unknown): unknown };

/** Функция сборки с `ctx.pachca` из клиента SDK поверх транспорта платформы. Сторона собирается при первом обращении. */
export function withPachca<D extends Def>(def: D, manifest: Granted): D {
  const handler = (ctx: Ctx, args: unknown) => {
    const raw = ctx.pachca;
    if (!raw) return def.handler(ctx, args);
    const sides: Record<string, unknown> = {};
    const pachca = {
      get bot() {
        return (sides.bot ??= pachcaClient(raw.bot, "bot", manifest));
      },
      get user() {
        return (sides.user ??= pachcaClient(raw.user, "user", manifest, ctx.actor?.role));
      },
    };
    return def.handler({ ...ctx, pachca } as Ctx, args);
  };
  return { ...def, handler };
}
