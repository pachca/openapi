import { isIP } from "node:net";

import { deviceProblems } from "./device.js";
import { ADDRESSINGS, EVENTS, isDirect } from "./events.js";
import { browserHostProblems, isClosedPachcaHost, isPachcaHost, PACHCA_HOST_HINT } from "./hosts.js";
import { deniedContractScopes, scopeProblems } from "./scopes.js";
import type { ConnectionInput, PachcaDecl } from "./rights.js";
import { FUNCTION_KINDS } from "./server.js";
import { signatureProblems, type BuiltSignature, type BuiltWebhookId } from "./webhooks.js";

// `app.json` сборки и правила, по которым платформа принимает версию. Всё в нём выведено из кода: функции и их
// объявления, аудитории, подключения и коннекторы это экспорты модулей server/, хосты фронта это defineBrowser в browser.ts, другие
// приложения это экспорты apps.ts.

/** Подключение: ключ (`secret`) и его место, прокси. Ключ записи это хост. */
export type BuiltConnection = { headers?: ConnectionInput["headers"]; secret?: string; header?: string; prefix?: string; query?: string; path?: string; proxy?: string };
/** Коннектор: хосты, куда платформа добавляет токен сотрудника, и права у сервиса. Ключ записи это `name` из `connector()`. */
export type BuiltConnector = { hosts: readonly string[]; scopes?: readonly string[] };
export type BuiltWebhook = { signature?: BuiltSignature; allow?: readonly string[]; id?: BuiltWebhookId; verify?: boolean; body?: unknown; reply?: { status?: number; type?: string; body?: string } };

/** Аудитория: название и описание для админа. Ключ записи это имя экспорта `audience`. Состав задают владелец и администраторы: `pachca apps update-audience`. */
export type BuiltAudience = { name?: string; docs?: string };

/** Объявления обработчика в `app.json`: самой функции или шага задания, как в коде, хосты `fetch` строками. */
export interface BuiltHandler {
  /** У задания и каждого его шага: `action` или `mutation`. */
  type?: string;
  docs?: string;
  db?: { read?: readonly string[]; write?: readonly string[] };
  files?: string;
  pachca?: PachcaDecl;
  /** Функции других приложений по имени привязки: `user` от имени сотрудника, `bot` от бота. */
  apps?: Readonly<Record<string, { user?: readonly string[]; bot?: readonly string[] }>>;
  fetch?: readonly string[];
  calls?: readonly string[];
  /** Чтение правил и задания, которые функция запускает по времени от сотрудника и от бота. */
  schedules?: { list?: boolean; user?: readonly string[]; bot?: readonly string[] };
  /** JSON Schema аргументов. */
  args?: unknown;
}
/** Какие события получает обработчик `pachcaEvent`. */
export type BuiltMatch = { event: string; data?: string; callback_id?: string; addressing?: readonly string[] };
/** Функция в `app.json`: вид, схемы и объявления, у задания ещё шаги. */
export interface BuiltFunction extends BuiltHandler {
  kind: string;
  callers?: { ui?: boolean; api?: boolean };
  /** Имена аудиторий, которым открыта функция (или событие, по автору). */
  audiences?: readonly string[];
  match?: BuiltMatch;
  webhook?: BuiltWebhook;
  /** JSON Schema результата (`returns`). */
  returns?: unknown;
  steps?: Readonly<Record<string, BuiltHandler>>;
}
export type BuiltFunctions = Readonly<Record<string, BuiltFunction>>;

/** Другое приложение, функции которого вызывает это: id и схемы используемых функций по id из `apps.ts`. Ключ записи это имя привязки. */
export interface BuiltOtherApp {
  id: string;
  functions: Readonly<Record<string, { kind: string; args?: unknown; returns?: unknown; scopes?: readonly string[] }>>;
}

/** `app.json` без версий протокола и SDK: всё, что сборка узнала о приложении из кода. Схема базы в `schema.json`. */
export interface BuiltApp {
  /** Нужна ли база: есть таблицы, вебхуки, события Пачки, задания или расписания. */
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
const STEP_NAME = /^[A-Za-z][A-Za-z0-9_]{0,63}$/;
const STEPS_MAX = 50;
const AUDIENCES_MAX = 10;
const AUDIENCE_TITLE_MAX = 64;
const HOST = /^[a-z0-9]([a-z0-9.-]*[a-z0-9])?(:\d{1,5})?$/;
const CONNECTOR_NAME = /^[a-z][a-z0-9-]{0,31}$/;
const CONNECTOR_SCOPE = /^[A-Za-z0-9:._/-]{1,100}$/;
const CONNECTORS_MAX = 5;
const CONNECTOR_HOSTS_MAX = 5;
const CONNECTOR_SCOPES_MAX = 30;
/** Имя привязки к другому приложению: экспорт из `apps.ts` без суффикса App. */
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
/** Виды, которые запускаются снаружи всегда: у них нет `callers`. */
const ALWAYS_ENTRY = new Set(["webhook", "pachcaEvent", "widget"]);
/** Виды, которые вызывают функции других приложений. */
const APPS = new Set(["action", "job", "webhook", "pachcaEvent"]);

/** Обработчик функции: она сама или шаг задания. `at` это место в тексте ошибки. */
export type Handler = BuiltHandler & { at: string; kind: string; match?: BuiltMatch };
export const handlersOf = (fn: string, f: BuiltFunction): Handler[] => [
  { ...f, at: fn },
  ...Object.entries(f.steps ?? {}).map(([name, step]) => ({ ...step, at: `${fn}, шаг ${name}`, kind: f.kind })),
];
/** Транзакция базы: мутация и задание с `type: "mutation"`. */
const isTransaction = (h: Handler) => h.kind === "mutation" || (h.kind === "job" && h.type === "mutation");
/** Обработчик без сотрудника: вебхук и событие, которое не обращено к приложению. */
const isBackground = (h: Handler) => h.kind === "webhook" || (h.kind === "pachcaEvent" && !isDirect(h.match));
const isEntry = (f: BuiltFunction) => !!f.callers || ALWAYS_ENTRY.has(f.kind);

/** Какие функции обработчик перечисляет в `calls`. */
function callable(h: Handler): ReadonlySet<string> {
  if (h.kind === "query" || h.kind === "mutation") return new Set();
  if (h.kind === "job") return new Set(isTransaction(h) ? ["job"] : ["query", "mutation", "job"]);
  return new Set(h.kind === "widget" ? ["query", "mutation", "action", "job"] : ["query", "mutation"]);
}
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
    if (denied.length) out.push(`${at}.${fn}: права ${denied.join(", ")} приложениям не выдают. Проверьте контракт командой npx pachca-app check`);
  }
  return out;
}

/** `apps` обработчика: вид, сторона и функции, которые есть в контракте. */
function handlerAppsProblems(h: Handler, apps: NonNullable<BuiltApp["apps"]>): string[] {
  const declared = Object.entries(h.apps ?? {});
  if (!declared.length) return [];
  if (!APPS.has(h.kind)) return [`${h.at}: у ${h.kind} не бывает apps`];
  const out: string[] = [];
  for (const [name, sides] of declared) {
    const app = Object.hasOwn(apps, name) ? apps[name] : undefined;
    if (!app) {
      out.push(`${h.at}: приложение ${name} не объявлено. Экспортируйте ${name}App из apps.ts`);
      continue;
    }
    if (sides.user?.length && isBackground(h)) out.push(`${h.at}: apps.${name}.user: ${noActor(h)}`);
    for (const side of ["user", "bot"] as const) {
      const list = sides[side] ?? [];
      if (new Set(list).size !== list.length) out.push(`${h.at}: apps.${name}.${side}: функция повторяется`);
      for (const c of new Set(list)) {
        const target = Object.hasOwn(app.functions, c) ? app.functions[c] : undefined;
        if (!target) out.push(`${h.at}: функции ${c} нет в контракте ${name}`);
        else if (isTransaction(h) && target.kind !== "job") out.push(`${h.at}: apps.${name}: ${c} (${target.kind}): транзакция вызывает только задания, через ctx.job.call`);
        else if (side === "bot" && target.scopes?.length) out.push(`${h.at}: ${c} работает от имени сотрудника, боту её не вызвать`);
        else if (side === "user" && target.kind === "job" && h.kind !== "job")
          out.push(`${h.at}: apps.${name}.user: ${c} это задание, от имени сотрудника его запускают из job через ctx.job.call`);
      }
    }
  }
  return out;
}

/** Почему у обработчика нет прав сотрудника и что с этим сделать. */
const noActor = (h: Handler) =>
  h.kind === "webhook"
    ? "у вебхука нет сотрудника, работайте от бота"
    : 'событие может быть не обращено к приложению, и сотрудника у него нет. Перечислите в match.addressing только "direct", "mention" и "reply" или работайте от бота';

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

/** Что есть только у функции целиком: вид, вызывающие, аудитории, событие, вебхук, итог и шаги. */
function functionProblems(fn: string, f: BuiltFunction, audiences: ReadonlySet<string>): string[] {
  const out: string[] = [];
  const add = (problem: string) => out.push(`${fn}: ${problem}`);
  if (PUBLIC.has(f.kind) && (f.callers || f.kind === "action")) {
    if (!f.callers?.ui && !f.callers?.api) add("открытой функции нужен callers: { ui: true } и/или { api: true }, иначе её никто не вызовет");
  } else if (f.kind === "widget" && f.callers) add("callers у widget нет: виджет всегда открыт ленте сообщений и экрану приложения");
  else if (f.callers) add("callers бывает только у query, mutation, action и job");
  if (f.callers?.api && f.returns === undefined) add("функции, открытой внешнему API (callers.api), нужен returns: схема ответа это контракт для внешних клиентов");
  if (f.audiences) {
    if (!f.callers && f.kind !== "pachcaEvent" && f.kind !== "widget")
      add("audiences бывает только у query, mutation, action, job, widget и pachcaEvent: внутренние функции, вебхуки и задания из них наследуют доступ вызывающей");
    if (!f.audiences.length) add("audiences пуст: уберите поле, чтобы открыть функцию всем, кто видит приложение, или перечислите аудитории");
    if (new Set(f.audiences).size !== f.audiences.length) add("audiences: аудитория повторяется");
    for (const a of f.audiences) if (!audiences.has(a)) add(`audiences: аудитории ${a} нет, объявите её: export const ${a} = audience({ name: "…", docs: "…" }) в server/`);
  }
  if (f.kind === "webhook") out.push(...webhookProblems(fn, fn.slice(fn.lastIndexOf(".") + 1), f.webhook ?? {}));
  else if (f.webhook) add("настройки вебхука бывают только у webhook");
  if (f.kind === "widget" && f.returns !== undefined) add("returns у widget нет: ответ это { blocks }, его проверяет платформа");
  if (f.kind === "pachcaEvent") for (const p of matchProblems(f.match)) add(p);
  else if (f.match !== undefined) add("match бывает только у pachcaEvent");
  if (f.steps === undefined) return out;
  if (f.kind !== "job") return [...out, `${fn}: steps бывает только у job`];
  const steps = Object.entries(f.steps);
  if (!steps.length) add("steps пуст: уберите поле или опишите шаги");
  if (steps.length > STEPS_MAX) add(`шагов больше ${STEPS_MAX}`);
  if (f.returns === undefined) add("заданию с steps нужен returns: это итог всего задания, его возвращает любой обработчик");
  for (const [name, step] of steps) {
    if (!STEP_NAME.test(name)) add(`шаг ${name}: имя это латиница, цифры и _, с буквы, до 64 символов`);
    for (const field of ["callers", "audiences", "returns", "steps", "match", "webhook"]) if (field in step) add(`шаг ${name}: ${field} бывает только у самого задания`);
    if (step.args === undefined) add(`шаг ${name}: нужен args, вход шага`);
  }
  return out;
}

const EVENT_NAMES: readonly string[] = EVENTS;
/** Уточнение по типу события. */
const REFINEMENTS: Readonly<Record<string, "data" | "callback_id" | "addressing">> = { "button.click": "data", "view.submit": "callback_id", "message.new": "addressing" };

/** Условие события: известный тип и уточнение только этого типа. */
function matchProblems(m: BuiltMatch | undefined): string[] {
  if (!m) return ['pachcaEvent нужен match, какие события он получает: match: { event: "message.new" }'];
  if (!EVENT_NAMES.includes(m.event)) return [`match.event: события «${m.event}» нет (есть ${EVENTS.join(", ")})`];
  const out: string[] = [];
  for (const [field, value] of Object.entries(m)) {
    if (field === "event") continue;
    const event = Object.keys(REFINEMENTS).find((e) => REFINEMENTS[e] === field);
    if (!event) out.push(`match: поля ${field} нет`);
    else if (event !== m.event) out.push(`match.${field} бывает только у ${event}`);
    else if (field !== "addressing" && typeof value !== "string") out.push(`match.${field}: нужна строка`);
  }
  if (m.addressing === undefined || m.event !== "message.new") return out;
  const list: readonly unknown[] = Array.isArray(m.addressing) ? m.addressing : [];
  if (!list.length) out.push(`match.addressing пуст: уберите поле или перечислите варианты (${ADDRESSINGS.join(", ")})`);
  for (const a of list) if (!(ADDRESSINGS as readonly unknown[]).includes(a)) out.push(`match.addressing: варианта «${String(a)}» нет (есть ${ADDRESSINGS.join(", ")})`);
  if (list.some((a, i) => i > 0 && String(list[i - 1]) >= String(a))) out.push("match.addressing: варианты перечисляют по алфавиту и без повторов");
  return out;
}

/** Событие, которое подходит обоим условиям, `null` если такого нет. */
function overlap(a: BuiltMatch, b: BuiltMatch): string | null {
  if (a.event !== b.event) return null;
  const field = REFINEMENTS[a.event];
  if (!field || (a[field] === undefined && b[field] === undefined)) return a.event;
  if (field === "addressing") {
    const both = ADDRESSINGS.filter((x) => (a.addressing ?? ADDRESSINGS).includes(x) && (b.addressing ?? ADDRESSINGS).includes(x));
    return both.length ? `${a.event} с addressing ${both.join(", ")}` : null;
  }
  return a[field] !== undefined && b[field] !== undefined && a[field] !== b[field] ? null : `${a.event} с ${field} «${a[field] ?? b[field]}»`;
}

/** Что можно обработчику: функции или шагу задания. */
function handlerProblems(h: Handler, m: BuiltApp, tables: ReadonlySet<string>, personalHosts: ReadonlyMap<string, string>): string[] {
  const out: string[] = [];
  const add = (problem: string) => out.push(`${h.at}: ${problem}`);
  const docs = h.docs?.trim() ?? "";
  if (!docs) add("нужен docs, что делает функция");
  else if ([...docs].length > DOCS_MAX) add(`docs больше ${DOCS_MAX} символов`);
  if (h.kind === "job") {
    if (h.type !== "action" && h.type !== "mutation") add('заданию нужен type: "action" работает с внешними сервисами, "mutation" это транзакция в базе');
  } else if (h.type !== undefined) add("type бывает только у job и его шагов");
  const local = h.kind === "query" || isTransaction(h);
  const db = h.db ?? {};
  if ((db.read?.length || db.write?.length) && !local) add('db бывает только у запросов, мутаций и заданий с type: "mutation", действие работает с базой через ctx.runQuery и ctx.runMutation');
  if (db.write?.length && h.kind === "query") add("запрос только читает, db.write бывает у мутаций");
  for (const t of db.read ?? []) if (!tables.has(t)) add(`db.read: таблицы ${t} нет в schema.ts`);
  for (const t of db.write ?? []) {
    if (t.startsWith("_")) add(`db.write: в ${t} пишет только платформа`);
    else if (!tables.has(t)) add(`db.write: таблицы ${t} нет в schema.ts`);
  }
  if (h.files !== undefined && h.files !== "read" && h.files !== "write") add('files это "read" или "write"');
  if (h.files === "write" && h.kind === "query") add('запрос только читает, files: "write" бывает у мутаций и действий');
  const pachca = h.pachca ?? {};
  const bots = Object.entries(pachca.as ?? {});
  if ((pachca.bot?.length || pachca.user?.length || bots.length) && local) add("pachca бывает только у действий: запрос и транзакция в Пачку не ходят");
  if (pachca.user?.length && isBackground(h)) add(`pachca.user: ${noActor(h)}`);
  for (const p of scopeProblems(pachca)) add(p);
  for (const [name, scopes] of bots) {
    const bot = m.bots?.[name];
    if (!bot) add(`pachca.as.${name}: бот не объявлен. Экспортируйте bot({ name: "${name}", scopes: […] }) в server/`);
    else for (const scope of scopes) if (!bot.scopes?.includes(scope)) add(`pachca.as.${name}: ${scope} нет в scopes этого бота`);
    for (const p of scopeProblems({ bot: scopes })) add(`pachca.as.${name}: ${p}`);
  }
  if (h.fetch?.length && local) add("fetch бывает только у действий");
  for (const host of h.fetch ?? []) {
    if (!HOST.test(host)) add(`fetch: "${host}": нужен точный хост, можно с портом, без схемы, пути и маски`);
    else if (isClosedPachcaHost(host)) add(`fetch: "${host}": ${PACHCA_HOST_HINT}`);
  }
  if (isBackground(h)) for (const name of new Set((h.fetch ?? []).flatMap((host) => personalHosts.get(host) ?? []))) add(`fetch: коннектор ${name}: ${noActor(h)}`);
  if (new Set(h.calls).size !== (h.calls?.length ?? 0)) add("calls: функция повторяется");
  const can = callable(h);
  for (const c of h.calls ?? []) {
    const target = m.functions[c];
    if (!target) add(`calls: функции ${c} нет`);
    else if (can.has(target.kind)) continue;
    else if (h.kind === "job" && isTransaction(h)) add(`calls: ${c} (${target.kind}): транзакция вызывает только другие задания, через ctx.job.call`);
    else if (target.kind === "job") add(`calls: ${c} (job): задание запускают по времени, через schedules и ctx.schedules.create`);
    else add(`calls: ${h.kind} не может вызвать ${c} (${target.kind})`);
  }
  return [...out, ...handlerAppsProblems(h, m.apps ?? {}), ...handlerSchedulesProblems(h, m)];
}

/** `schedules`: кто создаёт правила и для каких заданий. */
function handlerSchedulesProblems(h: Handler, m: BuiltApp): string[] {
  const s = h.schedules;
  if (!s) return [];
  const out: string[] = [];
  const add = (problem: string) => out.push(`${h.at}: schedules${problem}`);
  for (const field of Object.keys(s)) if (field !== "list" && field !== "user" && field !== "bot") add(`: поля ${field} нет (есть list, user, bot)`);
  if (s.list !== undefined && s.list !== true) add(".list: пишут только list: true, без чтения поля нет");
  if (s.list && isTransaction(h) && h.kind === "job") add('.list бывает только у type: "action"');
  for (const side of ["user", "bot"] as const) {
    const list = s[side];
    if (!list) continue;
    if (h.kind === "query" || h.kind === "widget") add(`.${side}: ${h.kind} только читает расписания, ему доступен list`);
    else if (h.kind === "job") add(`.${side}: внутри job нельзя ставить новые запуски. Продолжение это ctx.job.next, вложенное задание ctx.job.call`);
    else if (side === "user" && isBackground(h)) add(`.user: ${noActor(h)}`);
    if (new Set(list).size !== list.length) add(`.${side}: функция повторяется`);
    for (const name of list) {
      const target = m.functions[name];
      if (!target) add(`.${side}: функции ${name} нет`);
      else if (target.kind !== "job") add(`.${side}: ${name} не job, по времени запускаются только задания`);
    }
  }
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
  // Платформа держит один список внешних хостов на приложение: fetch функций, подключения и коннекторы вместе
  const external = new Set([...Object.entries(functions).flatMap(([fn, f]) => handlersOf(fn, f).flatMap((h) => h.fetch ?? [])), ...connections.map(([h]) => h), ...connectors.flatMap(([, c]) => c.hosts ?? [])]);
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
  for (const [fn, f] of Object.entries(functions)) {
    if (!KINDS.has(f.kind)) out.push(`${fn}: вида ${f.kind} нет (есть ${FUNCTION_KINDS.join(", ")})`);
    else out.push(...functionProblems(fn, f, audienceSet), ...handlersOf(fn, f).flatMap((h) => handlerProblems(h, m, tableSet, owners)));
  }
  out.push(...chainProblems(functions), ...botProblems(m), ...actorProblems(m, owners), ...jobProblems(functions));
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
  const events = Object.entries(functions).filter(([, f]) => f.kind === "pachcaEvent");
  events.forEach(([fn, f], i) => {
    for (const [other, g] of events.slice(0, i)) {
      const event = f.match && g.match && overlap(f.match, g.match);
      if (event) out.push(`${fn}: событие ${event} уже обрабатывает ${other}, на событие одна функция`);
    }
  });
  if (m.db === false && (hooks.length || events.length)) out.push("в app.json db: false, а вебхуки и события Пачки идут через очередь базы");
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
 * точки входа (открытая функция, вебхук, событие Пачки) по `calls` и `schedules.user` через внутренние функции; у достигнутой открытой
 * функции с audiences они должны включать аудитории точки входа. Без audiences у вызываемой открыто всем.
 */
function chainProblems(functions: BuiltFunctions): string[] {
  const out: string[] = [];
  for (const [entry, f] of Object.entries(functions)) {
    if (!isEntry(f)) continue;
    const set = entryAudiences(f);
    const seen = new Set<string>([entry]);
    const walk = (from: string, path: readonly string[]) => {
      for (const callee of new Set(handlersOf(from, functions[from]!).flatMap((h) => [...(h.calls ?? []), ...(h.schedules?.user ?? [])]))) {
        const g = functions[callee];
        if (!g) continue;
        if (!isEntry(g)) {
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

/** Нужна ли база: есть таблицы схемы, вебхуки, события Пачки, задания или расписания. */
export function builtDb(functions: BuiltFunctions, tables: readonly string[]): boolean {
  return tables.some((t) => !t.startsWith("_")) || Object.values(functions).some((f) => f.kind === "webhook" || f.kind === "pachcaEvent" || f.kind === "job" || !!f.schedules);
}

/** Боты других приложений и расписания из кода (`cron`). */
function botProblems(m: BuiltApp): string[] {
  const out: string[] = [];
  for (const [name, b] of Object.entries(m.bots ?? {})) {
    if (!APP_NAME.test(name) || !b.scopes?.length) out.push(`bots.${name}: нужны имя бота и scopes`);
    out.push(...scopeProblems({ bot: b.scopes }).map((problem) => `bots.${name}: ${problem}`));
  }
  for (const [key, spec] of Object.entries(m.crons ?? {})) {
    const path = `crons.${key}`;
    if (spec.as !== "bot" || !spec.name?.trim()) out.push(`${path}: нужны name и as: "bot"`);
    if (
      (spec.cron === undefined) === (spec.interval === undefined) ||
      (spec.interval !== undefined && (!Number.isSafeInteger(spec.interval) || spec.interval <= 0)) ||
      (spec.cron !== undefined && spec.cron.trim().split(/\s+/).length !== 5) ||
      "timezone" in spec
    )
      out.push(`${path}: нужен interval в миллисекундах или cron из пяти полей в UTC`);
    if (m.functions[spec.handler]?.kind !== "job") out.push(`${path}: ${spec.handler} не job, по времени запускаются только задания`);
  }
  return out;
}

/**
 * Путь от функции `start` до обработчика, который подходит под `found`, по `calls` и `schedules.user`: их работа идёт от того же
 * сотрудника. Кнопки виджета не входят: нажатие это отдельный вызов.
 */
function pathTo(functions: BuiltFunctions, start: string, found: (h: Handler) => boolean): string[] | null {
  const queue: string[][] = [[start]];
  const seen = new Set([start]);
  for (let path = queue.shift(); path; path = queue.shift()) {
    const fn = path[path.length - 1]!;
    const f = functions[fn];
    if (!f) continue;
    for (const h of handlersOf(fn, f)) {
      if (found(h)) return path;
      for (const next of [...(h.calls ?? []), ...(h.schedules?.user ?? [])]) {
        const button = f.kind === "widget" && !!functions[next]?.callers && functions[next]?.kind !== "query";
        if (button || seen.has(next)) continue;
        seen.add(next);
        queue.push([...path, next]);
      }
    }
  }
  return null;
}

/** Права сотрудника не доходят туда, где его нет: к боту в расписаниях, к вебхуку и фоновому событию. */
function actorProblems(m: BuiltApp, personalHosts: ReadonlyMap<string, string>): string[] {
  const out: string[] = [];
  const personal = (h: Handler) =>
    !!h.pachca?.user?.length || !!h.schedules?.user?.length || !!h.fetch?.some((host) => personalHosts.has(host)) || Object.values(h.apps ?? {}).some((a) => a.user?.length);
  const byBot = (place: string, fn: string) => {
    const path = pathTo(m.functions, fn, personal);
    if (path) out.push(`${place}: ${path.join(" → ")}: работает с правами сотрудника, бот её не запустит`);
  };
  for (const [key, spec] of Object.entries(m.crons ?? {})) byBot(`crons.${key}`, spec.handler);
  for (const [fn, f] of Object.entries(m.functions)) {
    for (const h of handlersOf(fn, f)) for (const name of new Set(h.schedules?.bot)) byBot(`${h.at}: schedules.bot`, name);
    if (f.kind !== "widget" && !isBackground({ ...f, at: fn })) continue;
    const path = pathTo(m.functions, fn, (h) => !!h.schedules?.user?.length);
    if (path && path.length > 1) out.push(`${fn}: ${path.slice(1).join(" → ")}: личное расписание (schedules.user) создают только при прямом обращении сотрудника`);
  }
  return out;
}

/** Задание не запускает новых ни само, ни через свои мутации, и не ждёт само себя через `ctx.job.call`. */
function jobProblems(functions: BuiltFunctions): string[] {
  const out: string[] = [];
  const jobs = Object.entries(functions).filter(([, f]) => f.kind === "job");
  const nested = new Map(jobs.map(([fn, f]) => [fn, [...new Set(handlersOf(fn, f).flatMap((h) => h.calls ?? []))].filter((c) => functions[c]?.kind === "job")]));
  for (const [fn, f] of jobs)
    for (const h of handlersOf(fn, f))
      for (const c of h.calls ?? []) {
        const s = functions[c]?.kind === "mutation" ? functions[c].schedules : undefined;
        if (s?.user?.length || s?.bot?.length) out.push(`${h.at}: calls: внутри job нельзя ставить новые запуски, а ${c} создаёт расписания. Продолжение это ctx.job.next, вложенное задание ctx.job.call`);
      }
  const looped = new Set<string>();
  for (const [fn] of jobs) {
    if (looped.has(fn)) continue;
    const loop = loopFrom(nested, fn);
    if (!loop) continue;
    for (const name of loop) looped.add(name);
    out.push(`цикл ctx.job.call: ${[...loop, fn].join(" → ")}, задание ждёт само себя`);
  }
  return out;
}

/** Кратчайший путь от `start` обратно к нему, без повтора `start` в конце. */
function loopFrom(edges: ReadonlyMap<string, readonly string[]>, start: string): string[] | null {
  const queue: string[][] = [[start]];
  const seen = new Set<string>();
  for (let path = queue.shift(); path; path = queue.shift()) {
    for (const next of edges.get(path[path.length - 1]!) ?? []) {
      if (next === start) return path;
      if (seen.has(next)) continue;
      seen.add(next);
      queue.push([...path, next]);
    }
  }
  return null;
}
