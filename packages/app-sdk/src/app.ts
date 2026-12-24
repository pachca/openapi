import { isIP } from "node:net";

import { cronProblem, EVERY_MAX, isTimezone, runsPerHour } from "./cron.js";
import { deviceProblems } from "./device.js";
import { browserHostProblems, isClosedPachcaHost, isPachcaHost, PACHCA_HOST_HINT } from "./hosts.js";
import { deniedContractScopes, scopeProblems } from "./scopes.js";
import type { ConnectionInput } from "./rights.js";
import { FUNCTION_KINDS, type JsonSchema } from "./server.js";
import { valueProblems } from "./values.js";
import { signatureProblems, type BuiltSignature, type BuiltWebhookId } from "./webhooks.js";

// `app.json` сборки и правила, по которым платформа принимает версию. Всё в нём выведено из кода: функции и их
// объявления, аудитории, подключения и коннекторы это экспорты модулей server/, хосты фронта это defineBrowser в browser.ts, другие
// приложения это файлы apps/*.json.

/** Подключение: ключ (`secret`) и его место, прокси. Ключ записи это хост. */
export type BuiltConnection = { headers?: ConnectionInput["headers"]; secret?: string; header?: string; prefix?: string; query?: string; path?: string; proxy?: string };
/** Коннектор: хосты, куда платформа добавляет токен сотрудника, и права у сервиса. Ключ записи это `name` из `connector()`. */
export type BuiltConnector = { hosts: readonly string[]; scopes?: readonly string[] };
export type BuiltWebhook = { signature?: BuiltSignature; allow?: readonly string[]; id?: BuiltWebhookId; verify?: boolean; body?: unknown; reply?: { status?: number; type?: string; body?: string } };

/** Аудитория: название и описание для админа. Ключ записи это имя экспорта `audience`. Состав задают владелец и администраторы: `pachca apps update-audience`. */
export type BuiltAudience = { name?: string; docs?: string };

/** Расписание из кода (`cron`): функция, аргументы и время, `every` в минутах. Ключ записи это имя экспорта. */
export type BuiltSchedule = {
  docs?: string;
  run?: string;
  args?: unknown;
  cron?: string;
  timezone?: string;
  every?: number;
  /** Только `"last"`: `"skip"` это значение по умолчанию. */
  missed?: string;
  /** Появляется на паузе: сборка проверочной копии. */
  paused?: boolean;
  /** Исполнитель, у расписания из кода всегда `"bot"`. */
  as?: string;
};

/** Функции, которые функция ставит в очередь: от бота и от имени сотрудника (личное расписание, `create({ as: "user" })`). */
export type BuiltQueue = { bot: readonly string[]; user: readonly string[] };

/** Функция в `app.json`: вид, схемы и объявления как в коде, хосты `fetch` строками. */
export interface BuiltFunction {
  kind: string;
  docs?: string;
  callers?: { ui?: boolean; api?: boolean };
  /** Имена аудиторий, которым открыта функция (или событие, по автору). */
  audiences?: readonly string[];
  db?: { read?: readonly string[]; write?: readonly string[] };
  files?: string;
  pachca?: { bot?: readonly string[]; user?: readonly string[] };
  /** Функции других приложений по имени привязки: `user` от имени сотрудника, `bot` от бота. */
  apps?: Readonly<Record<string, { user?: readonly string[]; bot?: readonly string[] }>>;
  fetch?: readonly string[];
  calls?: readonly string[];
  /** Срок выполнения в секундах у `job` и `internalAction`, без поля 30. */
  timeout?: number;
  /** Есть у функций с `calls`. Его кладёт сборка: в `calls` не видно, от чьего имени задание. */
  queue?: BuiltQueue;
  event?: string;
  webhook?: BuiltWebhook;
  /** JSON Schema аргументов (`args`). У вебхуков и событий её нет. */
  args?: unknown;
  /** JSON Schema результата (`returns`). */
  returns?: unknown;
}
export type BuiltFunctions = Readonly<Record<string, BuiltFunction>>;

/** Другое приложение, функции которого вызывает это: id и схемы используемых функций из `apps/<имя>.json`. Ключ записи это имя привязки. */
export interface BuiltOtherApp {
  id: string;
  functions: Readonly<Record<string, { kind: string; args?: unknown; returns?: unknown; scopes?: readonly string[] }>>;
}

/** `app.json` без версий протокола и SDK: всё, что сборка узнала о приложении из кода. Схема базы в `schema.json`. */
export interface BuiltApp {
  /** Нужна ли база: есть таблицы, вебхуки, события Пачки или расписания. */
  db?: boolean;
  audiences?: Readonly<Record<string, BuiltAudience>>;
  connections?: Readonly<Record<string, BuiltConnection>>;
  /** Вход сотрудников во внешние сервисы: хосты и права по имени коннектора. */
  connectors?: Readonly<Record<string, BuiltConnector>>;
  /** Расписания из кода по имени экспорта. */
  schedules?: Readonly<Record<string, BuiltSchedule>>;
  /** Хосты фронта из `defineBrowser`. */
  browser?: readonly string[];
  /** Камера и микрофон из `defineDevice`. */
  device?: readonly string[];
  /** Другие приложения, функции которых вызывает это. */
  apps?: Readonly<Record<string, BuiltOtherApp>>;
  functions: BuiltFunctions;
}

const WEBHOOK_NAME = /^[a-z][A-Za-z0-9_]{0,63}$/;
/** Имя экспорта, которое становится именем аудитории или расписания. */
const EXPORT_NAME = /^[A-Za-z][A-Za-z0-9_]{0,63}$/;
const AUDIENCES_MAX = 10;
const AUDIENCE_TITLE_MAX = 64;
const HOST = /^[a-z0-9]([a-z0-9.-]*[a-z0-9])?(:\d{1,5})?$/;
const CONNECTOR_NAME = /^[a-z][a-z0-9-]{0,31}$/;
const CONNECTOR_SCOPE = /^[A-Za-z0-9:._/-]{1,100}$/;
const CONNECTORS_MAX = 5;
const CONNECTOR_HOSTS_MAX = 5;
const CONNECTOR_SCOPES_MAX = 30;
/** Имя привязки к другому приложению: файл `apps/<имя>.json` и переменная в `_generated/apps.ts`. */
export const APP_NAME = /^[a-z][a-z0-9_]{0,31}$/;
export const APP_NAME_HINT = "имя это строчные латинские буквы, цифры и _, с буквы, до 32 символов";
export const APP_ID = /^[0-9a-z]{12}$/;
const APPS_MAX = 5;
const APP_FUNCTIONS_MAX = 20;
const SECRET_NAME = /^[A-Z][A-Z0-9_]{0,63}$/;
const HEADER_NAME = /^[A-Za-z0-9-]{1,64}$/;
const QUERY_NAME = /^[A-Za-z0-9_.\-[\]]{1,64}$/;
const PREFIX = /^[\x20-\x7e]{0,32}$/;
const SECRET_PATH = /^(\/[A-Za-z0-9._~-]+)*\/[A-Za-z0-9._~-]*\{key\}[A-Za-z0-9._~-]*(\/[A-Za-z0-9._~-]+)*$/;
const JSON_PATH = /^[A-Za-z_][A-Za-z0-9_]{0,63}(\.[A-Za-z0-9_]{1,64}){0,7}$/;
const PUBLIC_PATH = /^\/[A-Za-z0-9._~/-]*(\/\*)?$/;
/** Заголовки, которые ставит сама платформа: ключ в них не поместить. */
const RESERVED_HEADERS = new Set(["host", "content-length", "connection", "transfer-encoding", "x-token"]);

const SECRET_NAME_HINT = "заглавная латиница, цифры и _, с буквы, до 64 символов";
const secretPath = (p: string) => p.length <= 64 && SECRET_PATH.test(p) && !p.split("/").some((s) => s === "." || s === "..");

function prefixBits(entry: string): number | null {
  const [addr = "", bits, extra] = entry.trim().split("/");
  const family = isIP(addr);
  if (!family || extra !== undefined) return null;
  const max = family === 4 ? 32 : 128;
  if (bits === undefined) return max;
  if (!/^\d{1,3}$/.test(bits) || Number(bits) > max) return null;
  return Number(bits);
}

const KINDS: ReadonlySet<string> = new Set(FUNCTION_KINDS);
const PUBLIC = new Set(["query", "mutation", "action", "job"]);
const QUERY = new Set(["query", "internalQuery"]);
const MUTATION = new Set(["mutation", "internalMutation"]);
/** Запускает внешнее событие, а не сотрудник: прав сотрудника у них не бывает. */
const EVENTS = new Set(["webhook", "pachcaEvent"]);
/** Виды, которые вызывают функции других приложений. */
const APPS = new Set(["action", "internalAction", "job", ...EVENTS]);
const INTERNAL = new Set(["internalQuery", "internalMutation", "internalAction"]);
const WITH_TIMEOUT = new Set(["job", "internalAction"]);
const TIMEOUT_MAX = 600;
/** Что функция вида может вызывать через `calls`: запросы и мутации напрямую, остальное только планировщиком. */
const CALLABLE: Record<string, ReadonlySet<string>> = {
  mutation: new Set(["mutation", "internalMutation", "action", "internalAction", "job"]),
  action: new Set(["query", "internalQuery", "mutation", "internalMutation", "action", "internalAction", "job"]),
};
const callable = (kind: string) => (QUERY.has(kind) ? new Set<string>() : MUTATION.has(kind) ? CALLABLE.mutation! : CALLABLE.action!);
/** Что запускается по расписанию: то же, что ставит в очередь `ctx.scheduler`. */
const SCHEDULED = CALLABLE.mutation!;
const SCHEDULES_MAX = 20;
/** Запусков в час у всех расписаний из кода вместе. */
const SCHEDULE_RUNS_MAX = 600;
/** Аргументы расписания в байтах UTF-8, как у задания. */
const SCHEDULE_ARGS_MAX = 64 * 1024;
const DOCS_MAX = 500;
const REPLY_STATUS: ReadonlySet<number> = new Set([200, 201, 202, 204]);
const REPLY_TYPES: ReadonlySet<string> = new Set(["text", "json", "xml"]);
/** Тело ответа вебхука в байтах UTF-8. */
const REPLY_BODY_MAX = 1024;
/** Внешних хостов у приложения: fetch функций, подключения и коннекторы вместе. */
const EXTERNAL_HOSTS_MAX = 20;
/** Секретов у приложения: ключи подключений, адрес прокси и секреты подписи вебхуков вместе. */
const SECRETS_MAX = 20;

/** Подключение: место ключа, прокси. */
function connectionProblems(host: string, c: BuiltConnection): string[] {
  const out: string[] = [];
  const at = `подключение ${host}`;
  if (!HOST.test(host)) out.push(`${at}: нужен точный хост, можно с портом, без схемы, пути и маски`);
  else if (isClosedPachcaHost(host)) out.push(`${at}: ${PACHCA_HOST_HINT}`);
  const places = [c.header, c.query, c.path].filter(Boolean).length;
  if (c.secret !== undefined) {
    if (!SECRET_NAME.test(c.secret)) out.push(`${at}: secret это имя секрета: ${SECRET_NAME_HINT}`);
    if (places !== 1) out.push(`${at}: нужно ровно одно место ключа: header (заголовок), query (параметр адреса) или path (начало пути)`);
  } else if (places) out.push(`${at}: место ключа без secret: добавьте имя секрета`);
  if (!c.header && c.prefix) out.push(`${at}: prefix бывает только у header`);
  const headers = new Set<string>();
  const names = new Set([c.secret, c.proxy]);
  function checkHeader(header: string, prefix?: string) {
    const key = header.toLowerCase();
    if (!HEADER_NAME.test(header) || RESERVED_HEADERS.has(key)) out.push(`${at}: header «${header}» не подходит для ключа`);
    if (!PREFIX.test(prefix ?? "")) out.push(`${at}: prefix это до 32 печатных символов ASCII`);
    if (headers.has(key)) out.push(`${at}: заголовок ${header} указан дважды`);
    headers.add(key);
  }
  if (c.header) checkHeader(c.header, c.prefix);
  for (const h of c.headers ?? []) {
    checkHeader(h.header ?? "", h.prefix);
    if (!SECRET_NAME.test(h.secret ?? "")) out.push(`${at}: secret это имя секрета: ${SECRET_NAME_HINT}`);
    else if (names.has(h.secret)) out.push(`${at}: секрет ${h.secret} указан дважды`);
    names.add(h.secret);
  }
  if (c.path && !secretPath(c.path)) out.push(`${at}: path «${c.path}» не подходит: нужен путь вида /bot{key} с одним {key}, до 64 символов`);
  if (c.query && !QUERY_NAME.test(c.query)) out.push(`${at}: query «${c.query}» не подходит как имя параметра`);
  if (c.proxy !== undefined && !SECRET_NAME.test(c.proxy)) out.push(`${at}: proxy это имя секрета с адресом прокси: ${SECRET_NAME_HINT}`);
  if (c.proxy !== undefined && c.proxy === c.secret) out.push(`${at}: для прокси нужен свой секрет, не ключ подключения`);
  return out;
}

/** Коннектор: имя, хосты и права. Пересечения хостов между коннекторами и подключениями проверяет `artifactProblems`. */
function connectorProblems(name: string, c: BuiltConnector): string[] {
  const out: string[] = [];
  const at = `коннектор ${name}`;
  if (!CONNECTOR_NAME.test(name)) out.push(`${at}: имя это строчные латинские буквы, цифры и -, с буквы, до 32 символов`);
  const hosts = c.hosts ?? [];
  if (hosts.length < 1 || hosts.length > CONNECTOR_HOSTS_MAX) out.push(`${at}: hosts: нужен от 1 до ${CONNECTOR_HOSTS_MAX} хостов`);
  for (const h of hosts) {
    if (!HOST.test(h)) out.push(`${at}: hosts: "${h}": нужен точный хост, можно с портом, без схемы, пути и маски`);
    else if (isPachcaHost(h)) out.push(`${at}: hosts: "${h}": ${PACHCA_HOST_HINT}`);
  }
  if (new Set(hosts).size !== hosts.length) out.push(`${at}: hosts: хост повторяется`);
  const scopes = c.scopes ?? [];
  if (scopes.length > CONNECTOR_SCOPES_MAX) out.push(`${at}: scopes: больше ${CONNECTOR_SCOPES_MAX} прав`);
  for (const sc of scopes) {
    if (!CONNECTOR_SCOPE.test(String(sc).trim())) out.push(`${at}: scopes: право «${sc}» не подходит, нужны латиница, цифры и : . _ / -`);
  }
  return out;
}

/** Есть ли в схеме файл (`v.file()`), на любой глубине. */
const hasFile = (schema: unknown): boolean =>
  typeof schema === "object" && schema !== null && ((schema as { "x-file"?: unknown })["x-file"] === true || Object.values(schema).some(hasFile));

/** Другое приложение: имя привязки, id и функции из контракта. */
function otherAppProblems(name: string, a: BuiltOtherApp): string[] {
  const out: string[] = [];
  const at = `apps.${name}`;
  if (!APP_NAME.test(name)) out.push(`${at}: ${APP_NAME_HINT}`);
  if (!APP_ID.test(a.id)) out.push(`${at}: id из 12 строчных латинских букв и цифр`);
  const functions = Object.entries(a.functions ?? {});
  if (functions.length > APP_FUNCTIONS_MAX) out.push(`${at}: функций больше ${APP_FUNCTIONS_MAX}`);
  for (const [fn, f] of functions) {
    if (!PUBLIC.has(f.kind)) out.push(`${at}.${fn}: вида ${f.kind} у открытых функций нет (есть ${[...PUBLIC].join(", ")})`);
    if (hasFile(f.args)) out.push(`${at}.${fn}: файлы между приложениями не передаются`);
    const denied = deniedContractScopes(f.scopes);
    if (denied.length) out.push(`${at}.${fn}: права ${denied.join(", ")} приложениям не выдают, обновите контракт: npx pachca-app use ${name}`);
  }
  return out;
}

/** `apps` функции: вид, сторона и функции, которые есть в контракте. */
function functionAppsProblems(fn: string, f: BuiltFunction, apps: NonNullable<BuiltApp["apps"]>): string[] {
  const declared = Object.entries(f.apps ?? {});
  if (!declared.length) return [];
  if (!APPS.has(f.kind)) return [`${fn}: у ${f.kind} не бывает apps`];
  const out: string[] = [];
  for (const [name, sides] of declared) {
    const app = Object.hasOwn(apps, name) ? apps[name] : undefined;
    if (!app) {
      out.push(`${fn}: приложения ${name} нет в apps, выполните npx pachca-app use <id> --as ${name}`);
      continue;
    }
    if (sides.user?.length && f.kind !== "action") out.push(`${fn}: apps.${name}.user только у action, в фоне сотрудника нет`);
    for (const side of ["user", "bot"] as const) {
      const list = sides[side] ?? [];
      if (new Set(list).size !== list.length) out.push(`${fn}: apps.${name}.${side}: функция повторяется`);
      for (const c of new Set(list)) {
        const target = Object.hasOwn(app.functions, c) ? app.functions[c] : undefined;
        if (!target) out.push(`${fn}: функции ${c} нет в контракте ${name}`);
        else if (side === "bot" && target.scopes?.length) out.push(`${fn}: ${c} работает от имени сотрудника, боту её не вызвать`);
      }
    }
  }
  return out;
}

function webhookProblems(fn: string, name: string, w: BuiltWebhook): string[] {
  const out: string[] = [];
  if (!WEBHOOK_NAME.test(name)) out.push(`${fn}: имя вебхука это латиница, цифры и _, со строчной буквы (оно же адрес /_hooks/${name})`);
  if (!w.signature && !w.allow?.length) out.push(`${fn}: нужна проверка запроса, signature (подпись) или allow (список адресов)`);
  if (w.signature) out.push(...signatureProblems(w.signature, w.id !== undefined, SECRET_NAME_HINT).map((p) => `${fn}: ${p}`));
  if (w.id && Boolean(w.id.header) === Boolean(w.id.json)) out.push(`${fn}: id: нужно ровно одно из header и json`);
  if (w.id?.header && !HEADER_NAME.test(w.id.header)) out.push(`${fn}: id.header «${w.id.header}» не имя заголовка`);
  if (w.id?.json && !JSON_PATH.test(w.id.json)) out.push(`${fn}: id.json «${w.id.json}»: нужен путь вида id или data.event.id`);
  if ((w.allow?.length ?? 0) > 20) out.push(`${fn}: allow: больше 20 адресов`);
  if (w.reply) out.push(...replyProblems(fn, w.reply));
  for (const a of w.allow ?? []) {
    const bits = prefixBits(a);
    if (bits === null) out.push(`${fn}: allow «${a}» не IP-адрес и не сеть CIDR`);
    else if (bits === 0 && !w.signature) out.push(`${fn}: allow «${a}» разрешает любой адрес, а подписи нет: задайте signature или сузьте сеть`);
  }
  return out;
}

/** Ответ вебхука: статус из списка, тип из списка и только с телом, тело до 1 КБ, у json разбирается. */
function replyProblems(fn: string, r: NonNullable<BuiltWebhook["reply"]>): string[] {
  const out: string[] = [];
  if (r.status !== undefined && !REPLY_STATUS.has(r.status)) out.push(`${fn}: reply.status ${r.status}: можно 200, 201, 202 или 204`);
  if (r.type !== undefined && !REPLY_TYPES.has(r.type)) out.push(`${fn}: reply.type «${r.type}»: можно text, json или xml`);
  if (r.type !== undefined && r.body === undefined) out.push(`${fn}: reply.type без body`);
  if (r.status === 204 && r.body !== undefined) out.push(`${fn}: reply: при status 204 тело не отправляется, уберите body`);
  if (r.body !== undefined && new TextEncoder().encode(r.body).length > REPLY_BODY_MAX) out.push(`${fn}: reply.body больше 1 КБ`);
  if (r.type === "json" && r.body !== undefined && !isJson(r.body)) out.push(`${fn}: reply.body не JSON, а type json`);
  return out;
}

function isJson(s: string): boolean {
  try {
    JSON.parse(s);
    return true;
  } catch {
    return false;
  }
}

/** Объявления одной функции. */
function functionProblems(fn: string, f: BuiltFunction, names: BuiltFunctions, tables: ReadonlySet<string>, audiences: ReadonlySet<string>): string[] {
  if (!KINDS.has(f.kind)) return [`${fn}: вида ${f.kind} нет (есть ${FUNCTION_KINDS.join(", ")})`];
  const out: string[] = [];
  const docs = f.docs?.trim() ?? "";
  if (!docs) out.push(`${fn}: нужен docs, что делает функция`);
  else if ([...docs].length > DOCS_MAX) out.push(`${fn}: docs больше ${DOCS_MAX} символов`);
  if (PUBLIC.has(f.kind)) {
    if (!f.callers?.ui && !f.callers?.api) out.push(`${fn}: открытой функции нужен callers: { ui: true } и/или { api: true }, иначе её никто не вызовет`);
  } else if (f.kind === "widget" && f.callers) out.push(`${fn}: callers у widget нет: виджет всегда открыт ленте сообщений и экрану приложения`);
  else if (f.callers) out.push(`${fn}: callers бывает только у query, mutation, action и job`);
  if (f.callers?.api && f.returns === undefined)
    out.push(`${fn}: функции, открытой внешнему API (callers.api), нужен returns: схема ответа это контракт для внешних клиентов`);
  if (f.audiences) {
    if (!PUBLIC.has(f.kind) && f.kind !== "pachcaEvent" && f.kind !== "widget")
      out.push(`${fn}: audiences бывает только у query, mutation, action, job, widget и pachcaEvent: внутренние функции, вебхуки и задания из них наследуют доступ вызывающей`);
    if (!f.audiences.length) out.push(`${fn}: audiences пуст: уберите поле, чтобы открыть функцию всем, кто видит приложение, или перечислите аудитории`);
    if (new Set(f.audiences).size !== f.audiences.length) out.push(`${fn}: audiences: аудитория повторяется`);
    for (const a of f.audiences) if (!audiences.has(a)) out.push(`${fn}: audiences: аудитории ${a} нет, объявите её: export const ${a} = audience({ name: "…", docs: "…" }) в server/`);
  }
  const db = f.db ?? {};
  if ((db.read?.length || db.write?.length) && !QUERY.has(f.kind) && !MUTATION.has(f.kind))
    out.push(`${fn}: db бывает только у запросов и мутаций, действие работает с базой через ctx.runQuery и ctx.runMutation`);
  if (db.write?.length && QUERY.has(f.kind)) out.push(`${fn}: запрос только читает, db.write бывает у мутаций`);
  for (const t of db.read ?? []) if (!tables.has(t)) out.push(`${fn}: db.read: таблицы ${t} нет в schema.ts`);
  for (const t of db.write ?? []) {
    if (t.startsWith("_")) out.push(`${fn}: db.write: в ${t} пишет только платформа`);
    else if (!tables.has(t)) out.push(`${fn}: db.write: таблицы ${t} нет в schema.ts`);
  }
  if (f.files !== undefined && f.files !== "read" && f.files !== "write") out.push(`${fn}: files это "read" или "write"`);
  if (f.files === "write" && QUERY.has(f.kind)) out.push(`${fn}: запрос только читает, files: "write" бывает у мутаций и действий`);
  const pachca = f.pachca ?? {};
  if ((pachca.bot?.length || pachca.user?.length) && (QUERY.has(f.kind) || MUTATION.has(f.kind)))
    out.push(`${fn}: pachca бывает только у действий: запрос и мутация в Пачку не ходят`);
  if (pachca.user?.length && EVENTS.has(f.kind))
    out.push(`${fn}: pachca.user только у action, job и internalAction: у ${f.kind} сотрудника нет, пишите от бота (pachca.bot)`);
  out.push(...scopeProblems(pachca).map((p) => `${fn}: ${p}`));
  if (f.fetch?.length && (QUERY.has(f.kind) || MUTATION.has(f.kind))) out.push(`${fn}: fetch бывает только у действий`);
  for (const h of f.fetch ?? []) {
    if (!HOST.test(h)) out.push(`${fn}: fetch: "${h}": нужен точный хост, можно с портом, без схемы, пути и маски`);
    else if (isClosedPachcaHost(h)) out.push(`${fn}: fetch: "${h}": ${PACHCA_HOST_HINT}`);
  }
  const can = callable(f.kind);
  if (new Set(f.calls).size !== (f.calls?.length ?? 0)) out.push(`${fn}: calls: функция повторяется`);
  for (const c of f.calls ?? []) {
    const target = names[c];
    if (!target) out.push(`${fn}: calls: функции ${c} нет`);
    else if (!can.has(target.kind)) out.push(`${fn}: calls: ${f.kind} не может вызвать ${c} (${target.kind})`);
  }
  if (f.timeout !== undefined) {
    if (!WITH_TIMEOUT.has(f.kind)) out.push(`${fn}: timeout бывает только у job и internalAction`);
    else if (!Number.isInteger(f.timeout) || f.timeout < 1 || f.timeout > TIMEOUT_MAX) out.push(`${fn}: timeout: нужно целое число секунд от 1 до ${TIMEOUT_MAX}`);
  }
  if (f.kind === "webhook") out.push(...webhookProblems(fn, fn.slice(fn.lastIndexOf(".") + 1), f.webhook ?? {}));
  else if (f.webhook) out.push(`${fn}: настройки вебхука бывают только у webhook`);
  if (f.kind === "widget" && f.returns !== undefined) out.push(`${fn}: returns у widget нет: ответ это { blocks }, его проверяет платформа`);
  if (f.kind === "pachcaEvent" && !f.event) out.push(`${fn}: pachcaEvent нужен тип события`);
  else if (f.kind !== "pachcaEvent" && f.event !== undefined) out.push(`${fn}: event бывает только у pachcaEvent`);
  return out;
}

const isRecord = (value: unknown) => typeof value === "object" && value !== null && !Array.isArray(value);

/** Расписание из кода: функция, время и аргументы. Аргументы по схеме функции проверяет `scheduleArgsProblems`. */
function scheduleProblems(name: string, s: BuiltSchedule, functions: BuiltFunctions): string[] {
  const out: string[] = [];
  const at = `расписание ${name}`;
  if (!EXPORT_NAME.test(name)) out.push(`${at}: имя экспорта это латиница, цифры и _, с буквы, до 64 символов`);
  const docs = s.docs?.trim() ?? "";
  if (!docs) out.push(`${at}: нужен docs, что и когда оно делает: его видит человек в списке прав`);
  else if ([...docs].length > DOCS_MAX) out.push(`${at}: docs больше ${DOCS_MAX} символов`);
  const target = functions[s.run ?? ""];
  if (!target) out.push(`${at}: функции ${s.run} нет`);
  else if (!SCHEDULED.has(target.kind))
    out.push(`${at}: ${s.run} это ${target.kind}: по расписанию запускаются mutation, internalMutation, action, internalAction и job`);
  const { cron, timezone, every } = s;
  if (cron && timezone && every === undefined) {
    const why = cronProblem(cron);
    if (why) out.push(`${at}: cron: ${why}`);
    if (!isTimezone(timezone)) out.push(`${at}: timezone: "${timezone}": нужно название вида Europe/Moscow или UTC`);
  } else if (every !== undefined && !cron && !timezone) {
    if (!Number.isInteger(every) || every < 1 || every > EVERY_MAX) out.push(`${at}: every: целое число минут от 1 до ${EVERY_MAX}`);
  } else out.push(`${at}: нужно одно из двух: cron с timezone или every`);
  if (s.missed !== undefined && s.missed !== "skip" && s.missed !== "last") out.push(`${at}: missed: skip или last`);
  if (!isRecord(s.args)) out.push(`${at}: args: нужен объект, для функции без аргументов {}`);
  else if (new TextEncoder().encode(JSON.stringify(s.args)).length > SCHEDULE_ARGS_MAX) out.push(`${at}: args больше 64 КБ`);
  if (s.as === "user")
    out.push(`${at}: as: расписание из кода идёт только от бота: сотрудника, который его создал, нет. Личное расписание создаёт ctx.scheduler.create({ as: "user" })`);
  else if (s.as !== "bot") out.push(`${at}: нужен as: "bot", от чьего имени идут запуски`);
  return out;
}

/** Аргументы расписаний по схеме `args` их функций. */
export function scheduleArgsProblems(m: BuiltApp): string[] {
  return Object.entries(m.schedules ?? {}).flatMap(([name, s]) => {
    const schema = m.functions[s.run ?? ""]?.args as JsonSchema | undefined;
    return schema && isRecord(s.args) ? valueProblems(schema, s.args).map((p) => `расписание ${name}: args: ${p}`) : [];
  });
}

/** Правила сборки, по которым загрузка версии её отклоняет: объявления функций, расписания, подключения, коннекторы, другие приложения, вебхуки, события, база. Два правила `check` проверяет строже загрузки. Это прокси только у одного подключения и общий счёт секретов. */
export function artifactProblems(m: BuiltApp, tables: readonly string[]): string[] {
  const out: string[] = [];
  const functions = m.functions;
  const connections = Object.entries(m.connections ?? {});
  if (connections.length > 20) out.push("подключений больше 20");
  for (const [host, c] of connections) out.push(...connectionProblems(host, c));
  // Ключ подключения свой у каждого подключения
  const keys = new Map<string, string>();
  let keyCount = 0;
  for (const [host, c] of connections) {
    const own = [c.secret, ...(c.headers ?? []).map((h) => h.secret)].filter((s): s is string => !!s);
    keyCount += own.length;
    for (const s of own) {
      const other = keys.get(s);
      if (other !== undefined && other !== host) out.push(`подключение ${host}: секрет ${s} уже у подключения ${other}, нужен свой`);
      keys.set(s, host);
    }
  }
  if (keyCount > 20) out.push("ключей подключений больше 20");
  // Прокси у приложения один: платформа хранит один адрес прокси, поэтому proxy бывает только у одного подключения.
  // Загрузка пока пропускает разные имена прокси и берёт одно из них
  const proxies = connections.flatMap(([host, c]) => (c.proxy === undefined ? [] : [[host, c.proxy] as const]));
  if (proxies.length > 1)
    out.push(`прокси у приложения один, и указать его можно только у одного подключения, а proxy стоит у подключений ${proxies.map(([h]) => h).join(", ")}`);
  const secrets = new Map(keys);
  for (const [host, proxy] of proxies) {
    const other = keys.get(proxy);
    if (other !== undefined && other !== host) out.push(`подключение ${host}: прокси ${proxy} уже ключ подключения ${other}, для прокси нужен свой секрет`);
    if (!secrets.has(proxy)) secrets.set(proxy, host);
  }
  const connectors = Object.entries(m.connectors ?? {});
  if (connectors.length > CONNECTORS_MAX) out.push(`коннекторов больше ${CONNECTORS_MAX}`);
  const owners = new Map<string, string>();
  for (const [name, c] of connectors) {
    out.push(...connectorProblems(name, c));
    for (const h of c.hosts ?? []) {
      const other = owners.get(h);
      if (other !== undefined && other !== name) out.push(`коннектор ${name} и коннектор ${other}: один хост «${h}», коннектор у хоста один`);
      if (Object.hasOwn(m.connections ?? {}, h)) out.push(`коннектор ${name}: хост «${h}» уже у подключения: у хоста либо ключ, либо вход сотрудника`);
      owners.set(h, name);
    }
  }
  for (const [fn, f] of Object.entries(functions)) {
    if (!EVENTS.has(f.kind)) continue;
    for (const name of new Set((f.fetch ?? []).flatMap((h) => owners.get(h) ?? [])))
      out.push(`${fn}: fetch: коннектор ${name} бывает только у action, job и internalAction: у ${f.kind} нет сотрудника, от чьего имени идти в сервис`);
  }
  // Платформа держит один список внешних хостов на приложение: fetch функций, подключения и коннекторы вместе
  const external = new Set([...Object.values(functions).flatMap((f) => f.fetch ?? []), ...connections.map(([h]) => h), ...connectors.flatMap(([, c]) => c.hosts ?? [])]);
  if (external.size > EXTERNAL_HOSTS_MAX && connections.length <= 20) out.push(`внешних хостов больше ${EXTERNAL_HOSTS_MAX}: хосты fetch функций, подключений и коннекторов вместе`);
  out.push(...browserHostProblems(m.browser));
  out.push(...deviceProblems(m.device));
  const apps = Object.entries(m.apps ?? {});
  if (apps.length > APPS_MAX) out.push(`приложений в apps больше ${APPS_MAX}`);
  for (const [name, a] of apps) out.push(...otherAppProblems(name, a));
  const audiences = Object.entries(m.audiences ?? {});
  if (audiences.length > AUDIENCES_MAX) out.push(`аудиторий больше ${AUDIENCES_MAX}`);
  for (const [name, a] of audiences) {
    if (!EXPORT_NAME.test(name)) out.push(`аудитория ${name}: имя экспорта это латиница, цифры и _, с буквы, до 64 символов`);
    const title = a.name?.trim() ?? "";
    if (!title) out.push(`аудитория ${name}: нужен name, название для админа по-русски: audience({ name: "Планировщики", docs: "…" })`);
    else if ([...title].length > AUDIENCE_TITLE_MAX) out.push(`аудитория ${name}: name больше ${AUDIENCE_TITLE_MAX} символов`);
    const docs = a.docs?.trim() ?? "";
    if (!docs) out.push(`аудитория ${name}: нужен docs, кто в ней и зачем им доступ: его видит админ, когда задаёт состав`);
    else if ([...docs].length > DOCS_MAX) out.push(`аудитория ${name}: docs больше ${DOCS_MAX} символов`);
  }
  const tableSet = new Set(tables);
  const audienceSet = new Set(audiences.map(([n]) => n));
  for (const [fn, f] of Object.entries(functions)) out.push(...functionProblems(fn, f, functions, tableSet, audienceSet), ...functionAppsProblems(fn, f, m.apps ?? {}));
  out.push(...chainProblems(functions));
  // Сборка прежнего SDK (в схеме нет _schedules) исполнителя запуска не знает, правила очереди к ней не применяются
  if (tableSet.has("_schedules")) out.push(...queueProblems(m, owners));
  const hooks = Object.entries(functions).filter(([, f]) => f.kind === "webhook");
  if (hooks.length > 10) out.push("вебхуков больше 10");
  const hookNames = new Map<string, string>();
  for (const [fn, f] of hooks) {
    const name = fn.slice(fn.lastIndexOf(".") + 1);
    const other = hookNames.get(name);
    if (other) out.push(`${fn}: вебхук ${name} уже есть (${other}): адрес /_hooks/${name} один, переименуйте функцию`);
    hookNames.set(name, fn);
    const secret = f.webhook?.signature?.secret;
    if (secret && secrets.has(secret)) out.push(`${fn}: секрет ${secret} уже у подключения ${secrets.get(secret)}, для подписи нужен свой`);
  }
  // Секреты приложения считаются вместе: ключи подключений, адрес прокси и секреты подписи вебхуков.
  // Загрузка считает только ключи подключений, а общий предел срабатывает на `secret set`
  const secretNames = new Set([...secrets.keys(), ...hooks.flatMap(([, f]) => f.webhook?.signature?.secret ?? [])]);
  if (secretNames.size > SECRETS_MAX && keyCount <= SECRETS_MAX)
    out.push(`секретов больше ${SECRETS_MAX}: ключи подключений, прокси и подписи вебхуков считаются вместе`);
  const events = new Map<string, string>();
  for (const [fn, f] of Object.entries(functions)) {
    if (f.kind !== "pachcaEvent") continue;
    const other = events.get(f.event ?? "");
    if (other) out.push(`${fn}: событие ${f.event} уже обрабатывает ${other}, на событие одна функция`);
    events.set(f.event ?? "", fn);
  }
  const schedules = Object.entries(m.schedules ?? {});
  if (schedules.length > SCHEDULES_MAX) out.push(`расписаний больше ${SCHEDULES_MAX}`);
  for (const [name, s] of schedules) out.push(...scheduleProblems(name, s, functions));
  if (schedules.reduce((sum, [, s]) => sum + runsPerHour(s), 0) > SCHEDULE_RUNS_MAX) out.push(`расписания из кода запускаются чаще ${SCHEDULE_RUNS_MAX} раз в час`);
  if (m.db === false && (hooks.length || events.size)) out.push("в app.json db: false, а вебхуки и события Пачки идут через очередь базы");
  if (m.db === false && schedules.length) out.push("в app.json db: false, а расписаниям нужна база");
  return out;
}

/** Кто запускает точку входа: её аудитории или `null`, если все (без audiences, вебхук, событие без audiences). */
function entryAudiences(f: BuiltFunction): readonly string[] | null {
  return f.kind !== "webhook" && f.audiences?.length ? f.audiences : null;
}
const who = (fn: string, f: BuiltFunction, set: readonly string[] | null) =>
  set ? `\`${fn}\` (${set.join(", ")})` : f.kind === "webhook" ? `вебхук \`${fn}\` (без аудиторий)` : `\`${fn}\` (без audiences: всем, кто видит приложение)`;

/**
 * Правило цепочки аудиторий: функция вызывает и ставит в очередь только функции, открытые всем её вызывающим. От каждой
 * точки входа (открытая функция, вебхук, событие Пачки) по `calls` через внутренние функции; у достигнутой открытой
 * функции с audiences они должны включать аудитории точки входа. Без audiences у вызываемой открыто всем.
 */
function chainProblems(functions: BuiltFunctions): string[] {
  const out: string[] = [];
  for (const [entry, f] of Object.entries(functions)) {
    if (!PUBLIC.has(f.kind) && f.kind !== "webhook" && f.kind !== "pachcaEvent" && f.kind !== "widget") continue;
    const set = entryAudiences(f);
    const seen = new Set<string>([entry]);
    const walk = (from: string, path: readonly string[]) => {
      for (const callee of functions[from]?.calls ?? []) {
        const g = functions[callee];
        if (!g) continue;
        if (INTERNAL.has(g.kind)) {
          if (seen.has(callee)) continue;
          seen.add(callee);
          walk(callee, [...path, callee]);
          continue;
        }
        const need = g.audiences?.length ? g.audiences : null;
        if (!need) continue;
        const missing = set ? set.filter((a) => !need.includes(a)) : null;
        if (missing && !missing.length) continue;
        const via = path.length ? ` через ${path.map((p) => `\`${p}\``).join(" → ")}` : "";
        const fix = missing
          ? `добавьте ${missing.join(", ")} в audiences \`${callee}\` или вызывайте из функции с audiences [${need.join(", ")}]`
          : `уберите audiences у \`${callee}\` или вызывайте из функции с audiences [${need.join(", ")}]`;
        out.push(`${who(entry, f, set)}${via} вызывает \`${callee}\` (${need.join(", ")}): ${fix}`);
      }
    };
    walk(entry, []);
  }
  return out;
}

const sorted = (list: Iterable<string>) => [...new Set(list)].sort();

/**
 * Правила исполнителя. Функцию, которой нужен сотрудник, нельзя ставить в очередь от бота. Личное расписание создаёт сам
 * сотрудник, поэтому от фоновой точки входа до `create` с `as: "user"` дойти нельзя: ошибка называет путь.
 */
function queueProblems(m: BuiltApp, owners: ReadonlyMap<string, string>): string[] {
  const out: string[] = [];
  const { functions } = m;
  const names = Object.keys(functions).sort();
  const inDb = (fn: string) => QUERY.has(functions[fn]?.kind ?? "") || MUTATION.has(functions[fn]?.kind ?? "");
  /** Функции, которые выполняются в том же запросе (`ctx.runQuery`, `ctx.runMutation`). */
  const sync = (fn: string) => (inDb(fn) ? [] : (functions[fn]!.calls ?? []).filter(inDb));
  /** Зачем функции сотрудник: права от его имени и вход в коннектор, у неё самой и у функций, которые выполняются с ней. */
  const needs = (fn: string) => {
    const chain = functions[fn] ? [fn, ...sync(fn)].map((n) => functions[n]!) : [];
    return [
      ...(chain.some((f) => f.pachca?.user?.length) ? ["pachca.user"] : []),
      ...sorted(chain.flatMap((f) => Object.entries(f.apps ?? {})).flatMap(([app, sides]) => (sides.user?.length ? [`apps.${app}.user`] : []))),
      ...sorted(chain.flatMap((f) => f.fetch ?? []).flatMap((h) => (owners.has(h) ? [`коннектор ${owners.get(h)}`] : []))),
    ].join(", ");
  };
  for (const fn of names) {
    const { queue, calls = [] } = functions[fn]!;
    if (!queue) {
      if (calls.length) out.push(`${fn}: в app.json нет queue, а функция вызывает другие (calls): соберите приложение заново командой ship`);
      continue;
    }
    for (const side of ["bot", "user"] as const) for (const c of queue[side]) if (!calls.includes(c)) out.push(`${fn}: queue.${side}: функции ${c} нет в calls`);
    for (const c of sorted(queue.bot)) {
      if (needs(c))
        out.push(`${fn}: ставит в очередь ${c}, а ей нужен сотрудник (${needs(c)}): очередь его прав не передаёт. Запускайте job с экрана или через API, а для расписания укажите as: "user"`);
    }
  }
  const schedules = Object.entries(m.schedules ?? {}).sort(([a], [b]) => (a < b ? -1 : 1));
  for (const [name, { run = "" }] of schedules) {
    if (needs(run))
      out.push(`расписание ${name}: функции ${run} нужен сотрудник (${needs(run)}), а расписание из кода идёт от бота. Личное расписание создаёт ctx.scheduler.create({ as: "user" })`);
  }
  /** Почему функция работает без сотрудника, пусто, если её запускает только он сам. */
  const background = (fn: string) => {
    const { kind } = functions[fn]!;
    if (kind === "webhook") return "вебхук";
    if (kind === "pachcaEvent") return "событие Пачки";
    if (kind === "widget") return "показ виджета";
    const schedule = schedules.find(([, s]) => s.run === fn);
    if (schedule) return `расписание ${schedule[0]}`;
    const by = (["bot", "user"] as const).flatMap((side) => names.filter((n) => functions[n]!.queue?.[side].includes(fn)));
    // Функция, которая ставит и саму себя: полезнее назвать ту, что запустила цепочку
    if (by.length) return `задание, его ставит ${by.find((n) => n !== fn) ?? fn}`;
    return kind === "job" || kind === "internalAction" ? "задание" : "";
  };
  for (const entry of names) {
    const why = background(entry);
    if (!why) continue;
    const seen = new Set([entry]);
    const walk = (from: string, path: readonly string[]) => {
      const { queue } = functions[from]!;
      if (queue?.user.length) {
        const via = path.length ? ` через ${path.map((p) => `\`${p}\``).join(" → ")}` : "";
        out.push(`${entry} (${why})${via} создаёт расписание ${sorted(queue.user).join(", ")} от имени сотрудника: в фоне сотрудника нет. Создавайте его из функции, которую вызывает экран или API`);
      }
      for (const c of sync(from)) {
        // Поставленная в очередь функция сама фоновая точка входа, её ошибка своя
        if (seen.has(c) || queue?.bot.includes(c) || queue?.user.includes(c)) continue;
        // Открытая функция в calls виджета это его кнопка: её нажимает сам сотрудник
        if (functions[from]!.kind === "widget" && PUBLIC.has(functions[c]!.kind)) continue;
        seen.add(c);
        walk(c, [...path, c]);
      }
    };
    walk(entry, []);
  }
  return out;
}

/** Нужна ли база: есть таблицы схемы, вебхуки, события Пачки или расписания. */
export function builtDb(functions: BuiltFunctions, tables: readonly string[], schedules: BuiltApp["schedules"] = {}): boolean {
  return tables.some((t) => !t.startsWith("_")) || Object.keys(schedules).length > 0 || Object.values(functions).some((f) => f.kind === "webhook" || f.kind === "pachcaEvent");
}
