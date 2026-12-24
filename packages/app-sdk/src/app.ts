import type { PachcaDecl, ScheduleDecl } from "./rights.js";
import { isIP } from "node:net";

import { deviceProblems } from "./device.js";
import { browserHostProblems, isClosedPachcaHost, isPachcaHost, PACHCA_HOST_HINT } from "./hosts.js";
import { deniedContractScopes, scopeProblems } from "./scopes.js";
import type { ConnectionInput } from "./rights.js";
import { FUNCTION_KINDS } from "./server.js";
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

/** Функция в `app.json`: вид, схемы и объявления как в коде, хосты `fetch` строками. */
export interface BuiltFunction {
  kind: string;
  docs?: string;
  callers?: { ui?: boolean; api?: boolean };
  /** Имена аудиторий, которым открыта функция (или событие, по автору). */
  audiences?: readonly string[];
  db?: { read?: readonly string[]; write?: readonly string[] };
  files?: string;
  pachca?: PachcaDecl;
  scheduler?: ScheduleDecl;
  /** Функции других приложений по имени привязки: `user` от имени сотрудника, `bot` от бота. */
  apps?: Readonly<Record<string, { user?: readonly string[]; bot?: readonly string[] }>>;
  fetch?: readonly string[];
  calls?: readonly string[];
  event?: string;
  webhook?: BuiltWebhook;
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
  /** Нужна ли база: есть таблицы, вебхуки или события Пачки. */
  db?: boolean;
  audiences?: Readonly<Record<string, BuiltAudience>>;
  connections?: Readonly<Record<string, BuiltConnection>>;
  /** Вход сотрудников во внешние сервисы: хосты и права по имени коннектора. */
  connectors?: Readonly<Record<string, BuiltConnector>>;
  /** Хосты фронта из `defineBrowser`. */
  browser?: readonly string[];
  /** Камера и микрофон из `defineDevice`. */
  device?: readonly string[];
  /** Другие приложения, функции которых вызывает это. */
  apps?: Readonly<Record<string, BuiltOtherApp>>;
  bots?: Readonly<Record<string, { scopes: readonly string[] }>>;
  crons?: Readonly<Record<string, { name: string; handler: string; args: unknown; as: 'bot'; cron?: string; interval?: number }>>;
  functions: BuiltFunctions;
}

const WEBHOOK_NAME = /^[a-z][A-Za-z0-9_]{0,63}$/;
const AUDIENCE_NAME = /^[A-Za-z][A-Za-z0-9_]{0,63}$/;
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
const QUERY = new Set(["query"]);
const MUTATION = new Set(["mutation"]);
const BACKGROUND = new Set(["webhook", "pachcaEvent"]);
/** Виды, которые вызывают функции других приложений. */
const APPS = new Set(["action", "job", ...BACKGROUND]);
const callable = (kind: string) => new Set(
  QUERY.has(kind) || MUTATION.has(kind) ? [] :
  kind === "widget" ? ["query", "mutation", "action", "job"] : ["query", "mutation"]
);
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
    if (sides.user?.length && BACKGROUND.has(f.kind)) out.push(`${fn}: apps.${name}.user только у action и job, в фоне сотрудника нет`);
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
  if (PUBLIC.has(f.kind) && (f.callers || f.kind === "action")) {
    if (!f.callers?.ui && !f.callers?.api) out.push(`${fn}: открытой функции нужен callers: { ui: true } и/или { api: true }, иначе её никто не вызовет`);
  } else if (f.kind === "widget" && f.callers) out.push(`${fn}: callers у widget нет: виджет всегда открыт ленте сообщений и экрану приложения`);
  else if (f.callers) out.push(`${fn}: callers бывает только у query, mutation, action и job`);
  if (f.callers?.api && f.returns === undefined)
    out.push(`${fn}: функции, открытой внешнему API (callers.api), нужен returns: схема ответа это контракт для внешних клиентов`);
  if (f.audiences) {
    if (!f.callers && f.kind !== "pachcaEvent" && f.kind !== "widget")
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
  if (pachca.user?.length && BACKGROUND.has(f.kind))
    out.push(`${fn}: pachca.user только у action и job: в фоне пользователя нет, пишите от бота (pachca.bot)`);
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
  if (f.kind === "webhook") out.push(...webhookProblems(fn, fn.slice(fn.lastIndexOf(".") + 1), f.webhook ?? {}));
  else if (f.webhook) out.push(`${fn}: настройки вебхука бывают только у webhook`);
  if (f.kind === "widget" && f.returns !== undefined) out.push(`${fn}: returns у widget нет: ответ это { blocks }, его проверяет платформа`);
  if (f.kind === "pachcaEvent" && !f.event) out.push(`${fn}: pachcaEvent нужен тип события`);
  else if (f.kind !== "pachcaEvent" && f.event !== undefined) out.push(`${fn}: event бывает только у pachcaEvent`);
  return out;
}

/** Правила сборки, по которым загрузка версии её отклоняет: объявления функций, подключения, коннекторы, другие приложения, вебхуки, события, база. Два правила `check` проверяет строже загрузки. Это прокси только у одного подключения и общий счёт секретов. */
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
    if (!BACKGROUND.has(f.kind)) continue;
    for (const name of new Set((f.fetch ?? []).flatMap((h) => owners.get(h) ?? [])))
      out.push(`${fn}: fetch: коннектор ${name} бывает только у action и job: у ${f.kind} нет сотрудника, от чьего имени идти в сервис`);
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
    if (!AUDIENCE_NAME.test(name)) out.push(`аудитория ${name}: имя экспорта это латиница, цифры и _, с буквы, до 64 символов`);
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
  out.push(...chainProblems(functions), ...scheduleProblems(m));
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
  if (m.db === false && (hooks.length || events.size)) out.push("в app.json db: false, а вебхуки и события Пачки идут через очередь базы");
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
    if (!f.callers && f.kind !== "webhook" && f.kind !== "pachcaEvent" && f.kind !== "widget") continue;
    const set = entryAudiences(f);
    const seen = new Set<string>([entry]);
    const walk = (from: string, path: readonly string[]) => {
      for (const callee of [...functions[from]?.calls ?? [], ...functions[from]?.scheduler?.user ?? []]) {
        const g = functions[callee];
        if (!g) continue;
        if (!g.callers && PUBLIC.has(g.kind)) {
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

/** Нужна ли база: есть таблицы схемы, вебхуки или события Пачки. */
export function builtDb(functions: BuiltFunctions, tables: readonly string[]): boolean {
  return tables.some((t) => !t.startsWith("_")) || Object.values(functions).some((f) => f.kind === "webhook" || f.kind === "pachcaEvent" || f.kind === "job" || !!f.scheduler);
}

// Локальные рёбра проверяем и без сети. Платформа повторяет проверку по всему графу,
// включая текущие контракты других приложений, и при каждом выполнении.
function scheduleProblems(m: BuiltApp): string[] {
  const out: string[] = [];
  const connectors = new Set(Object.values(m.connectors ?? {}).flatMap((c) => c.hosts));
  const pending: [string, "bot" | "user", string][] = [];
  const visited = new Set<string>();
  const checkTarget = (path: string, handler: string, next = false) => {
    const target = m.functions[handler];
    if (!target || (target.kind !== "job" && (next || target.kind !== "mutation" || target.callers))) {
      out.push(`${path}: ${handler}: нужен job${next ? "" : " или внутренняя mutation"}`);
    }
  };
  for (const [name, b] of Object.entries(m.bots ?? {})) {
    if (!APP_NAME.test(name) || !b.scopes?.length) out.push(`bots.${name}: нужны имя бота и scopes`);
    out.push(...scopeProblems({ bot: b.scopes }).map((problem) => `bots.${name}: ${problem}`));
  }
  for (const [key, spec] of Object.entries(m.crons ?? {})) {
    const path = `crons.${key}`;
    if (spec.as !== "bot" || !spec.name?.trim()) out.push(`${path}: нужны name и as: "bot"`);
    if ((spec.cron === undefined) === (spec.interval === undefined) || (spec.interval !== undefined && (!Number.isSafeInteger(spec.interval) || spec.interval <= 0))
        || (spec.cron !== undefined && spec.cron.trim().split(/\s+/).length !== 5) || "timezone" in spec) {
      out.push(`${path}: нужен interval в миллисекундах или cron из пяти полей в UTC`);
    }
    checkTarget(path, spec.handler);
    pending.push([spec.handler, "bot", path]);
  }
  for (const [fn, f] of Object.entries(m.functions)) {
    for (const [name, scopes] of Object.entries(f.pachca?.as ?? {})) {
      const bot = m.bots?.[name];
      if (!bot || (!APPS.has(f.kind) && f.kind !== "widget")) out.push(`${fn}: pachca.as.${name}: нужен объявленный бот и действие`);
      for (const scope of scopes) if (!bot?.scopes?.includes(scope)) out.push(`${fn}: pachca.as.${name}: ${scope} нет в объявлении бота`);
      out.push(...scopeProblems({ bot: scopes }).map((problem) => `${fn}: pachca.as.${name}: ${problem}`));
    }
    if (f.kind === "job" || BACKGROUND.has(f.kind)) pending.push([fn, f.kind === "job" ? "user" : "bot", fn]);
    for (const [edge, names] of Object.entries(f.scheduler ?? {})) {
      const path = `${fn}: scheduler.${edge}`;
      if (f.kind === "query" || f.kind === "widget" || !["user", "bot", "continue"].includes(edge) ||
          (edge === "continue" && f.kind !== "job")) out.push(`${path} недоступен в ${f.kind}`);
      if (new Set(names).size !== names.length) out.push(`${path}: функция повторяется`);
      for (const name of names) {
        checkTarget(path, name, edge === "continue");
        if (edge === "user" || edge === "bot") pending.push([name, edge, path]);
      }
    }
  }
  for (const [fn, actor, path] of pending) {
    const f = m.functions[fn];
    if (!f || visited.has(actor + fn)) continue;
    visited.add(actor + fn);
    const trace = fn === path ? fn : `${path} → ${fn}`;
    if (f.scheduler?.user?.length) out.push(`${trace}: scheduler.user доступен только при прямом вызове сотрудника`);
    if (actor === "bot" && (f.pachca?.user?.length || f.fetch?.some(h => connectors.has(h)) ||
        Object.values(f.apps ?? {}).some(a => a.user?.length))) out.push(`${trace}: бот не может работать с правами сотрудника`);
    for (const name of [...f.calls ?? [], ...f.scheduler?.continue ?? []]) pending.push([name, actor, trace]);
  }
  return out;
}
