import { isIP } from "node:net";

import { cronProblem } from "./cron.js";
import { deviceProblems } from "./device.js";
import { ADDRESSINGS, EVENTS, isDirect } from "./events.js";
import { browserHostProblems, isClosedPachcaHost, isPachcaHost, PACHCA_HOST_HINT } from "./hosts.js";
import { valueProblem } from "./schema.js";
import { deniedContractScopes, scopeProblems } from "./scopes.js";
import { bytesText, DEFAULT_LIMITS, jsonBytes, MAX_TIME, type Limits } from "./limits.js";
import { chainText, type Place, type Problem } from "./problems.js";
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
  errors?: string[];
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
/** Имя экспорта, которое видит платформа: аудитория или расписание. */
const EXPORT_NAME = /^[A-Za-z][A-Za-z0-9_]{0,63}$/;
const STEP_NAME = /^[A-Za-z][A-Za-z0-9_]{0,63}$/;
const STEPS_MAX = 50;
const AUDIENCES_MAX = 10;
const RULE_NAME_MAX = 500;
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
  ...Object.entries(f.steps ?? {}).map(([name, step]) => ({ ...step, at: stepPlace(fn, name), kind: f.kind })),
];
/** Как называется шаг задания в текстах и в местах. */
export const stepPlace = (fn: string, step: string) => `${fn}, шаг ${step}`;
/** Транзакция базы: мутация и задание с `type: "mutation"`. */
const isTransaction = (h: Handler) => h.kind === "mutation" || (h.kind === "job" && h.type === "mutation");
/** Обработчик без сотрудника: вебхук и событие, которое не обращено к приложению. */
export const isBackground = (h: Handler) => h.kind === "webhook" || (h.kind === "pachcaEvent" && !isDirect(h.match));
export const isEntry = (f: BuiltFunction) => !!f.callers || ALWAYS_ENTRY.has(f.kind);

/** Пути от входов без `audiences` до чтения `_scheduled`: сам вход, его шаги и всё, что он вызывает. */
export function openRuns(functions: Readonly<Record<string, BuiltFunction>>): string[] {
  const open = (f: BuiltFunction) => (f.kind === "widget" || f.callers?.ui || f.callers?.api) && !f.audiences?.length;
  const paths = (fn: string, before: string, seen: Set<string>): string[] => {
    seen.add(fn);
    return handlersOf(fn, functions[fn]!).flatMap((h) => [
      ...(h.db?.read?.includes("_scheduled") ? [before + h.at] : []),
      // У вызванной функции без audiences свой путь
      ...(h.calls ?? []).flatMap((to) => (functions[to] && !open(functions[to]) && !seen.has(to) ? paths(to, `${before}${h.at} → `, seen) : [])),
    ]);
  };
  return Object.keys(functions).filter((fn) => open(functions[fn]!)).flatMap((fn) => paths(fn, "", new Set()));
}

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

/** Ошибки одного места: текст начинается с его имени. */
function reporter(out: Problem[], at: string) {
  return (text: string, field?: string, item?: string) => void out.push({ place: { at, field, item }, text: [`${at}: ${text}`] });
}

/** Подключение: место ключа, прокси. */
function connectionProblems(host: string, c: BuiltConnection): Problem[] {
  const out: Problem[] = [];
  const add = reporter(out, `подключение ${host}`);
  if (!HOST.test(host)) add("нужен точный хост, можно с портом, без схемы, пути и маски", "host");
  else if (isClosedPachcaHost(host)) add(PACHCA_HOST_HINT, "host");
  const places = [c.header, c.query, c.path].filter(Boolean).length;
  if (c.secret !== undefined) {
    if (!SECRET_NAME.test(c.secret)) add(`secret это имя секрета: ${SECRET_NAME_HINT}`, "secret");
    if (places !== 1) add(`нужно ровно одно место ключа: header (заголовок), query (параметр адреса) или path (начало пути)`);
  } else if (places) add(`место ключа без secret: добавьте имя секрета`);
  if (!c.header && c.prefix) add("prefix бывает только у header", "prefix");
  const headers = new Set<string>();
  const names = new Set([c.secret, c.proxy]);
  function checkHeader(field: string, header: string, prefix?: string) {
    const key = header.toLowerCase();
    if (!HEADER_NAME.test(header) || RESERVED_HEADERS.has(key)) add(`header «${header}» не подходит для ключа`, field);
    if (!PREFIX.test(prefix ?? "")) add("prefix это до 32 печатных символов ASCII", field);
    if (headers.has(key)) add(`заголовок ${header} указан дважды`, field);
    headers.add(key);
  }
  if (c.header) checkHeader("header", c.header, c.prefix);
  for (const h of c.headers ?? []) {
    checkHeader("headers", h.header ?? "", h.prefix);
    if (!SECRET_NAME.test(h.secret ?? "")) add(`secret это имя секрета: ${SECRET_NAME_HINT}`, "headers");
    else if (names.has(h.secret)) add(`секрет ${h.secret} указан дважды`, "headers");
    names.add(h.secret);
  }
  if (c.path && !secretPath(c.path)) add(`path «${c.path}» не подходит: нужен путь вида /bot{key} с одним {key}, до 64 символов`, "path");
  if (c.query && !QUERY_NAME.test(c.query)) add(`query «${c.query}» не подходит как имя параметра`, "query");
  if (c.proxy !== undefined && !SECRET_NAME.test(c.proxy)) add(`proxy это имя секрета с адресом прокси: ${SECRET_NAME_HINT}`, "proxy");
  if (c.proxy !== undefined && c.proxy === c.secret) add("для прокси нужен свой секрет, не ключ подключения", "proxy");
  return out;
}

/** Коннектор: имя, хосты и права. Пересечения хостов между коннекторами и подключениями проверяет `artifactProblems`. */
function connectorProblems(name: string, c: BuiltConnector): Problem[] {
  const out: Problem[] = [];
  const add = reporter(out, `коннектор ${name}`);
  if (!CONNECTOR_NAME.test(name)) add(`имя это строчные латинские буквы, цифры и -, с буквы, до 32 символов`);
  const hosts = c.hosts ?? [];
  if (hosts.length < 1 || hosts.length > CONNECTOR_HOSTS_MAX) add(`hosts: нужен от 1 до ${CONNECTOR_HOSTS_MAX} хостов`, "hosts");
  for (const h of hosts) {
    if (!HOST.test(h)) add(`hosts: "${h}": нужен точный хост, можно с портом, без схемы, пути и маски`, "hosts", h);
    else if (isPachcaHost(h)) add(`hosts: "${h}": ${PACHCA_HOST_HINT}`, "hosts", h);
  }
  if (new Set(hosts).size !== hosts.length) add("hosts: хост повторяется", "hosts");
  const scopes = c.scopes ?? [];
  if (scopes.length > CONNECTOR_SCOPES_MAX) add(`scopes: больше ${CONNECTOR_SCOPES_MAX} прав`, "scopes");
  for (const sc of scopes) {
    if (!CONNECTOR_SCOPE.test(String(sc).trim())) add(`scopes: право «${sc}» не подходит, нужны латиница, цифры и : . _ / -`, "scopes", sc);
  }
  return out;
}

/** Есть ли в схеме файл (`v.file()`), на любой глубине. */
const hasFile = (schema: unknown): boolean =>
  typeof schema === "object" && schema !== null && ((schema as { "x-file"?: unknown })["x-file"] === true || Object.values(schema).some(hasFile));

/** Другое приложение: имя привязки, id и функции из контракта. */
function otherAppProblems(name: string, a: BuiltOtherApp): Problem[] {
  const out: Problem[] = [];
  const at = `apps.${name}`;
  const add = reporter(out, at);
  if (!APP_NAME.test(name)) add(APP_NAME_HINT);
  if (!APP_ID.test(a.id)) add("id из 12 строчных латинских букв и цифр");
  const functions = Object.entries(a.functions ?? {});
  if (functions.length > APP_FUNCTIONS_MAX) add(`функций больше ${APP_FUNCTIONS_MAX}`);
  for (const [fn, f] of functions) {
    const refuse = (text: string) => void out.push({ place: { at }, text: [`${at}.${fn}: ${text}`] });
    if (!PUBLIC.has(f.kind)) refuse(`вида ${f.kind} у открытых функций нет (есть ${[...PUBLIC].join(", ")})`);
    if (hasFile(f.args)) refuse("файлы между приложениями не передаются");
    const denied = deniedContractScopes(f.scopes);
    if (denied.length) refuse(`права ${denied.join(", ")} приложениям не выдают. Проверьте контракт командой npx pachca-app check`);
  }
  return out;
}

/** `apps` обработчика: вид, сторона и функции, которые есть в контракте. */
function handlerAppsProblems(h: Handler, apps: NonNullable<BuiltApp["apps"]>): Problem[] {
  const declared = Object.entries(h.apps ?? {});
  if (!declared.length) return [];
  const out: Problem[] = [];
  const add = reporter(out, h.at);
  if (!APPS.has(h.kind)) {
    add(`у ${h.kind} не бывает apps`, "apps");
    return out;
  }
  for (const [name, sides] of declared) {
    const app = Object.hasOwn(apps, name) ? apps[name] : undefined;
    if (!app) {
      add(`приложение ${name} не объявлено. Экспортируйте ${name}App из apps.ts`, `apps.${name}`);
      continue;
    }
    if (sides.user?.length && isBackground(h)) add(`apps.${name}.user: ${noActor(h)}`, `apps.${name}.user`);
    for (const side of ["user", "bot"] as const) {
      const field = `apps.${name}.${side}`;
      const list = sides[side] ?? [];
      if (new Set(list).size !== list.length) add(`${field}: функция повторяется`, field);
      for (const c of new Set(list)) {
        const target = Object.hasOwn(app.functions, c) ? app.functions[c] : undefined;
        if (!target) add(`функции ${c} нет в контракте ${name}`, field, c);
        else if (isTransaction(h) && target.kind !== "job") add(`apps.${name}: ${c} (${target.kind}): транзакция вызывает только задания, через ctx.job.call`, field, c);
        else if (side === "bot" && target.scopes?.length) add(`${c} работает от имени сотрудника, боту её не вызвать`, field, c);
        else if (side === "user" && target.kind === "job" && h.kind !== "job")
          add(`${field}: ${c} это задание, от имени сотрудника его запускают из job через ctx.job.call`, field, c);
      }
    }
  }
  return out;
}

/** Почему у обработчика нет прав сотрудника и что с этим сделать. */
const noActor = (h: Handler) =>
  h.kind === "webhook"
    ? "у вебхука нет сотрудника, работайте от бота"
    : h.kind === "widget"
      ? "виджет открывается вместе с чатом, это не обращение сотрудника. Создавайте личное расписание из функции, которую вызывает кнопка"
      : h.match && h.match.event !== "message.new"
        ? `у события ${h.match.event} нет сотрудника, работайте от бота`
        : 'событие может быть не обращено к приложению, и сотрудника у него нет. Перечислите в match.addressing только "direct", "mention" и "reply" или работайте от бота';

function webhookProblems(fn: string, name: string, w: BuiltWebhook): Problem[] {
  const out: Problem[] = [];
  const add = reporter(out, fn);
  if (!WEBHOOK_NAME.test(name)) add(`имя вебхука это латиница, цифры и _, со строчной буквы (оно же адрес /_hooks/${name})`);
  if (!w.signature && !w.allow?.length) add("нужна проверка запроса, signature (подпись) или allow (список адресов)");
  if (w.signature) for (const p of signatureProblems(w.signature, w.id !== undefined, SECRET_NAME_HINT)) add(p, "signature");
  if (w.id && Boolean(w.id.header) === Boolean(w.id.json)) add("id: нужно ровно одно из header и json", "id");
  if (w.id?.header && !HEADER_NAME.test(w.id.header)) add(`id.header «${w.id.header}» не имя заголовка`, "id.header");
  if (w.id?.json && !JSON_PATH.test(w.id.json)) add(`id.json «${w.id.json}»: нужен путь вида id или data.event.id`, "id.json");
  if ((w.allow?.length ?? 0) > 20) add("allow: больше 20 адресов", "allow");
  if (w.reply) for (const p of replyProblems(w.reply)) add(p, "reply");
  for (const a of w.allow ?? []) {
    const bits = prefixBits(a);
    if (bits === null) add(`allow «${a}» не IP-адрес и не сеть CIDR`, "allow", a);
    else if (bits === 0 && !w.signature) add(`allow «${a}» разрешает любой адрес, а подписи нет: задайте signature или сузьте сеть`, "allow", a);
  }
  return out;
}

/** Ответ вебхука: статус из списка, тип из списка и только с телом, тело до 1 КБ, у json разбирается. */
function replyProblems(r: NonNullable<BuiltWebhook["reply"]>): string[] {
  const out: string[] = [];
  if (r.status !== undefined && !REPLY_STATUS.has(r.status)) out.push(`reply.status ${r.status}: можно 200, 201, 202 или 204`);
  if (r.type !== undefined && !REPLY_TYPES.has(r.type)) out.push(`reply.type «${r.type}»: можно text, json или xml`);
  if (r.type !== undefined && r.body === undefined) out.push("reply.type без body");
  if (r.status === 204 && r.body !== undefined) out.push("reply: при status 204 тело не отправляется, уберите body");
  if (r.body !== undefined && new TextEncoder().encode(r.body).length > REPLY_BODY_MAX) out.push("reply.body больше 1 КБ");
  if (r.type === "json" && r.body !== undefined && !isJson(r.body)) out.push("reply.body не JSON, а type json");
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

/** v.result и v.fetchResponse описывают данные на границе шагов задания. */
function specialSchema(schema: unknown, place: "args" | "step" | "field" | "result" = "args"): string | undefined {
  if (!schema || typeof schema !== "object") return;
  const s = schema as Record<string, unknown>;
  if (s.type === "result") {
    if (place !== "field") return "v.result разрешён только в поле верхнего уровня аргументов шага";
    if (!s.value || typeof s.value !== "object") return "у v.result нет схемы успешного значения";
    return specialSchema(s.value, "result");
  }
  if (s.type === "fetchResponse" && place !== "result") return "v.fetchResponse разрешён только внутри v.result в аргументах шага";
  for (const value of Object.values(s.properties ?? {})) {
    const problem = specialSchema(value, place === "step" ? "field" : "args");
    if (problem) return problem;
  }
  if (Array.isArray(s.anyOf)) for (const alt of s.anyOf) {
    if (place === "result" && alt?.type === "fetchResponse") return "HTTP-ответ нельзя смешать с другими формами в v.union: примите его отдельным шагом с полем v.result(v.fetchResponse())";
    const problem = specialSchema(alt);
    if (problem) return problem;
  }
  return specialSchema(s.items);
}

function functionProblems(fn: string, f: BuiltFunction, audiences: ReadonlySet<string>): Problem[] {
  const out: Problem[] = [];
  const add = reporter(out, fn);
  for (const [field, schema] of [["args", f.args], ["returns", f.returns], ["body", f.webhook?.body]] as const) {
    const problem = specialSchema(schema);
    if (problem) add(problem, field);
  }
  if (PUBLIC.has(f.kind) && (f.callers || f.kind === "action")) {
    if (!f.callers?.ui && !f.callers?.api) add("открытой функции нужен callers: { ui: true } и/или { api: true }, иначе её никто не вызовет", "callers");
  } else if (f.kind === "widget" && f.callers) add("callers у widget нет: виджет всегда открыт ленте сообщений и экрану приложения", "callers");
  else if (f.callers) add("callers бывает только у query, mutation, action и job", "callers");
  if (f.callers?.api && f.returns === undefined) add("функции, открытой внешнему API (callers.api), нужен returns: схема ответа это контракт для внешних клиентов", "callers.api");
  if (f.audiences) {
    if (!f.callers && f.kind !== "pachcaEvent" && f.kind !== "widget")
      add("audiences бывает только у query, mutation, action, job, widget и pachcaEvent: внутренние функции, вебхуки и задания из них наследуют доступ вызывающей", "audiences");
    if (!f.audiences.length) add("audiences пуст: уберите поле, чтобы открыть функцию всем, кто видит приложение, или перечислите аудитории", "audiences");
    if (new Set(f.audiences).size !== f.audiences.length) add("audiences: аудитория повторяется", "audiences");
    for (const a of f.audiences) if (!audiences.has(a)) add(`audiences: аудитории ${a} нет, объявите её: export const ${a} = audience({ name: "…", docs: "…" }) в server/`, "audiences", a);
  }
  if (f.kind === "webhook") out.push(...webhookProblems(fn, fn.slice(fn.lastIndexOf(".") + 1), f.webhook ?? {}));
  else if (f.webhook) add("настройки вебхука бывают только у webhook");
  if (f.kind === "widget" && f.returns !== undefined) add("returns у widget нет: ответ это { blocks }, его проверяет платформа", "returns");
  if (f.kind === "pachcaEvent") for (const [problem, field] of matchProblems(f.match)) add(problem, field);
  else if (f.match !== undefined) add("match бывает только у pachcaEvent", "match");
  if (f.steps === undefined) return out;
  if (f.kind !== "job") {
    add("steps бывает только у job", "steps");
    return out;
  }
  const steps = Object.entries(f.steps);
  if (!steps.length) add("steps пуст: уберите поле или опишите шаги", "steps");
  if (steps.length > STEPS_MAX) add(`шагов больше ${STEPS_MAX}`, "steps");
  if (f.returns === undefined) add("заданию с steps нужен returns: это итог всего задания, его возвращает любой обработчик");
  for (const [name, step] of steps) {
    const at = stepPlace(fn, name);
    const refuse = (text: string, field?: string) => void out.push({ place: { at, field }, text: [`${fn}: шаг ${name}: ${text}`] });
    if (!STEP_NAME.test(name)) refuse("имя это латиница, цифры и _, с буквы, до 64 символов");
    for (const field of ["callers", "audiences", "returns", "steps", "match", "webhook"]) if (field in step) refuse(`${field} бывает только у самого задания`, field);
    if (step.args === undefined) refuse("нужен args, вход шага");
    const problem = specialSchema(step.args, "step");
    if (problem) refuse(problem, "args");
  }
  return out;
}

const EVENT_NAMES: readonly string[] = EVENTS;
/** Уточнение по типу события. */
const REFINEMENTS: Readonly<Record<string, "data" | "callback_id" | "addressing">> = { "button.click": "data", "view.submit": "callback_id", "message.new": "addressing" };

/** Условие события: известный тип и уточнение только этого типа. Ошибка и поле, в котором она. */
function matchProblems(m: BuiltMatch | undefined): [problem: string, field: string][] {
  if (!m) return [['pachcaEvent нужен match, какие события он получает: match: { event: "message.new", addressing: ["direct", "mention", "reply"] }', "match"]];
  if (!EVENT_NAMES.includes(m.event)) return [[`match.event: события «${m.event}» нет (есть ${EVENTS.join(", ")})`, "match.event"]];
  const out: [string, string][] = [];
  for (const [field, value] of Object.entries(m)) {
    if (field === "event") continue;
    const event = Object.keys(REFINEMENTS).find((e) => REFINEMENTS[e] === field);
    if (!event) out.push([`match: поля ${field} нет`, `match.${field}`]);
    else if (event !== m.event) out.push([`match.${field} бывает только у ${event}`, `match.${field}`]);
    else if (field !== "addressing" && typeof value !== "string") out.push([`match.${field}: нужна строка`, `match.${field}`]);
  }
  if (m.event !== "message.new") return out;
  const add = (problem: string) => void out.push([problem, "match.addressing"]);
  const list: readonly unknown[] = Array.isArray(m.addressing) ? m.addressing : [];
  if (!list.length) add(`match.addressing обязателен: перечислите, какие сообщения получает обработчик. Все сообщения это [${ADDRESSINGS.map((x) => `"${x}"`).join(", ")}]`);
  for (const a of list) if (!(ADDRESSINGS as readonly unknown[]).includes(a)) add(`match.addressing: варианта «${String(a)}» нет (есть ${ADDRESSINGS.join(", ")})`);
  if (list.some((a, i) => i > 0 && String(list[i - 1]) >= String(a))) add("match.addressing: варианты перечисляют по алфавиту и без повторов");
  return out;
}

/** Событие, которое подходит обоим условиям, `null` если такого нет. */
function overlap(a: BuiltMatch, b: BuiltMatch): string | null {
  if (a.event !== b.event) return null;
  const field = REFINEMENTS[a.event];
  if (field === "addressing") {
    const both = ADDRESSINGS.filter((x) => a.addressing?.includes(x) && b.addressing?.includes(x));
    return both.length ? `${a.event} с addressing ${both.join(", ")}` : null;
  }
  if (!field || (a[field] === undefined && b[field] === undefined)) return a.event;
  return a[field] !== undefined && b[field] !== undefined && a[field] !== b[field] ? null : `${a.event} с ${field} «${a[field] ?? b[field]}»`;
}

/** Каждое событие Пачки получает один обработчик: условия любых двух не пересекаются. Кто автор события, на это не влияет. */
function eventProblems(events: readonly (readonly [string, BuiltFunction])[]): Problem[] {
  return events.flatMap(([fn, f], i) =>
    events.slice(0, i).flatMap(([other, g]): Problem[] => {
      const event = f.match && g.match && overlap(f.match, g.match);
      if (!event) return [];
      const audiences = f.audiences || g.audiences ? "Аудитории условия не разводят: " : "";
      return [
        {
          place: { at: fn, field: "match" },
          text: [`${fn}: событие ${event} уже обрабатывает `, { at: other, field: "match" }, `. ${audiences}${audiences ? "событие" : "Событие"} получает одна функция. Сделайте условия match разными или обработайте его в одной функции, а общий код вынесите в обычную функцию`],
        },
      ];
    }),
  );
}

/** Что можно обработчику: функции или шагу задания. */
function handlerProblems(h: Handler, m: BuiltApp, tables: ReadonlySet<string>, personalHosts: ReadonlyMap<string, string>): Problem[] {
  const out: Problem[] = [];
  const add = reporter(out, h.at);
  const docs = h.docs?.trim() ?? "";
  if (!docs) add("нужен docs, что делает функция", "docs");
  else if ([...docs].length > DOCS_MAX) add(`docs больше ${DOCS_MAX} символов`, "docs");
  if (h.kind === "job") {
    if (h.type !== "action" && h.type !== "mutation") add('заданию нужен type: "action" работает с внешними сервисами, "mutation" это транзакция в базе', "type");
  } else if (h.type !== undefined) add("type бывает только у job и его шагов", "type");
  const local = h.kind === "query" || isTransaction(h);
  const db = h.db ?? {};
  if ((db.read?.length || db.write?.length) && !local)
    add('db бывает только у запросов, мутаций и заданий с type: "mutation", действие работает с базой через ctx.runQuery и ctx.runMutation', "db");
  if (db.write?.length && h.kind === "query") add("запрос только читает, db.write бывает у мутаций", "db.write");
  for (const t of db.read ?? []) if (!tables.has(t)) add(`db.read: таблицы ${t} нет в schema.ts`, "db.read", t);
  for (const t of db.write ?? []) {
    if (t.startsWith("_")) add(`db.write: в ${t} пишет только платформа`, "db.write", t);
    else if (!tables.has(t)) add(`db.write: таблицы ${t} нет в schema.ts`, "db.write", t);
  }
  if (h.files !== undefined && h.files !== "read" && h.files !== "write") add('files это "read" или "write"', "files");
  if (h.files === "write" && h.kind === "query") add('запрос только читает, files: "write" бывает у мутаций и действий', "files");
  const pachca = h.pachca ?? {};
  const bots = Object.entries(pachca.as ?? {});
  if ((pachca.bot?.length || pachca.user?.length || bots.length) && local) add("pachca бывает только у действий: запрос и транзакция в Пачку не ходят", "pachca");
  if (pachca.user?.length && isBackground(h)) add(`pachca.user: ${noActor(h)}`, "pachca.user");
  for (const p of scopeProblems(pachca)) add(p, "pachca");
  for (const [name, scopes] of bots) {
    const field = `pachca.as.${name}`;
    const bot = m.bots?.[name];
    if (!bot) add(`${field}: бот не объявлен. Экспортируйте bot({ name: "${name}", scopes: […] }) в server/`, field);
    else for (const scope of scopes) if (!bot.scopes?.includes(scope)) add(`${field}: ${scope} нет в scopes этого бота`, field, scope);
    for (const p of scopeProblems({ bot: scopes })) add(`${field}: ${p}`, field);
  }
  if (h.fetch?.length && local) add("fetch бывает только у действий", "fetch");
  for (const host of h.fetch ?? []) {
    if (!HOST.test(host)) add(`fetch: "${host}": нужен точный хост, можно с портом, без схемы, пути и маски`, "fetch", host);
    else if (isClosedPachcaHost(host)) add(`fetch: "${host}": ${PACHCA_HOST_HINT}`, "fetch", host);
  }
  if (isBackground(h)) for (const name of new Set((h.fetch ?? []).flatMap((host) => personalHosts.get(host) ?? []))) add(`fetch: коннектор ${name}: ${noActor(h)}`, "fetch");
  if (new Set(h.calls).size !== (h.calls?.length ?? 0)) add("calls: функция повторяется", "calls");
  const can = callable(h);
  for (const c of h.calls ?? []) {
    const target = m.functions[c];
    if (target && can.has(target.kind)) continue;
    const why = !target
      ? `функции ${c} нет`
      : h.kind === "job" && isTransaction(h)
        ? `${c} (${target.kind}): транзакция вызывает только другие задания, через ctx.job.call`
        : target.kind === "job"
          ? `${c} (job): задание запускают по времени, через schedules и ctx.schedules.create`
          : `${h.kind} не может вызвать ${c} (${target.kind})`;
    add(`calls: ${why}`, "calls", c);
  }
  return [...out, ...handlerAppsProblems(h, m.apps ?? {}), ...handlerSchedulesProblems(h, m)];
}

/** `schedules`: кто создаёт правила и для каких заданий. */
function handlerSchedulesProblems(h: Handler, m: BuiltApp): Problem[] {
  const s = h.schedules;
  if (!s) return [];
  const out: Problem[] = [];
  const add = reporter(out, h.at);
  for (const field of Object.keys(s)) if (field !== "list" && field !== "user" && field !== "bot") add(`schedules: поля ${field} нет (есть list, user, bot)`, `schedules.${field}`);
  if (s.list !== undefined && s.list !== true) add("schedules.list: пишут только list: true, без чтения поля нет", "schedules.list");
  if (s.list && isTransaction(h) && h.kind === "job") add('schedules.list бывает только у type: "action"', "schedules.list");
  for (const side of ["user", "bot"] as const) {
    const list = s[side];
    if (!list) continue;
    const field = `schedules.${side}`;
    if (h.kind === "query" || h.kind === "widget") add(`${field}: ${h.kind} только читает расписания, ему доступен list`, field);
    else if (h.kind === "job") add(`${field}: внутри job нельзя ставить новые запуски. Продолжение это ctx.job.next, вложенное задание ctx.job.call`, field);
    else if (side === "user" && isBackground(h)) add(`${field}: ${noActor(h)}`, field);
    if (new Set(list).size !== list.length) add(`${field}: функция повторяется`, field);
    for (const name of list) {
      const target = m.functions[name];
      if (!target) add(`${field}: функции ${name} нет`, field, name);
      else if (target.kind !== "job") add(`${field}: ${name} не job, по времени запускаются только задания`, field, name);
    }
  }
  return out;
}

/** Правила сборки, по которым загрузка версии её отклоняет: объявления функций, подключения, коннекторы, другие приложения, вебхуки, события, база. Два правила `check` проверяет строже загрузки. Это прокси только у одного подключения и общий счёт секретов. */
export function artifactProblems(m: BuiltApp, tables: readonly string[], limits: Limits = DEFAULT_LIMITS): Problem[] {
  const out: Problem[] = [];
  /** Ошибка о приложении целиком, без места. */
  const add = (...text: string[]) => void out.push(...text.map((t) => ({ text: [t] })));
  const functions = m.functions;
  const connections = Object.entries(m.connections ?? {});
  if (connections.length > 20) add("подключений больше 20");
  for (const [host, c] of connections) out.push(...connectionProblems(host, c));
  // Ключ подключения свой у каждого подключения
  const keys = new Map<string, string>();
  let keyCount = 0;
  for (const [host, c] of connections) {
    const own = [c.secret, ...(c.headers ?? []).map((h) => h.secret)].filter((s): s is string => !!s);
    keyCount += own.length;
    for (const s of own) {
      const other = keys.get(s);
      if (other !== undefined && other !== host) reporter(out, `подключение ${host}`)(`секрет ${s} уже у подключения ${other}, нужен свой`);
      keys.set(s, host);
    }
  }
  if (keyCount > 20) add("ключей подключений больше 20");
  // Прокси у приложения один: платформа хранит один адрес прокси, поэтому proxy бывает только у одного подключения.
  // Загрузка пока пропускает разные имена прокси и берёт одно из них
  const proxies = connections.flatMap(([host, c]) => (c.proxy === undefined ? [] : [[host, c.proxy] as const]));
  if (proxies.length > 1)
    add(`прокси у приложения один, и указать его можно только у одного подключения, а proxy стоит у подключений ${proxies.map(([h]) => h).join(", ")}`);
  const secrets = new Map(keys);
  for (const [host, proxy] of proxies) {
    const other = keys.get(proxy);
    if (other !== undefined && other !== host) reporter(out, `подключение ${host}`)(`прокси ${proxy} уже ключ подключения ${other}, для прокси нужен свой секрет`, "proxy");
    if (!secrets.has(proxy)) secrets.set(proxy, host);
  }
  const connectors = Object.entries(m.connectors ?? {});
  if (connectors.length > CONNECTORS_MAX) add(`коннекторов больше ${CONNECTORS_MAX}`);
  const owners = new Map<string, string>();
  for (const [name, c] of connectors) {
    out.push(...connectorProblems(name, c));
    for (const h of c.hosts ?? []) {
      const other = owners.get(h);
      const place = { at: `коннектор ${name}`, field: "hosts", item: h };
      if (other !== undefined && other !== name) out.push({ place, text: [`коннектор ${name} и коннектор ${other}: один хост «${h}», коннектор у хоста один`] });
      if (Object.hasOwn(m.connections ?? {}, h)) out.push({ place, text: [`коннектор ${name}: хост «${h}» уже у подключения: у хоста либо ключ, либо вход сотрудника`] });
      owners.set(h, name);
    }
  }
  // Платформа держит один список внешних хостов на приложение: fetch функций, подключения и коннекторы вместе
  const external = new Set([...Object.entries(functions).flatMap(([fn, f]) => handlersOf(fn, f).flatMap((h) => h.fetch ?? [])), ...connections.map(([h]) => h), ...connectors.flatMap(([, c]) => c.hosts ?? [])]);
  if (external.size > EXTERNAL_HOSTS_MAX && connections.length <= 20) add(`внешних хостов больше ${EXTERNAL_HOSTS_MAX}: хосты fetch функций, подключений и коннекторов вместе`);
  add(...browserHostProblems(m.browser), ...deviceProblems(m.device));
  const apps = Object.entries(m.apps ?? {});
  if (apps.length > APPS_MAX) add(`приложений в apps больше ${APPS_MAX}`);
  for (const [name, a] of apps) out.push(...otherAppProblems(name, a));
  const audiences = Object.entries(m.audiences ?? {});
  if (audiences.length > AUDIENCES_MAX) add(`аудиторий больше ${AUDIENCES_MAX}`);
  for (const [name, a] of audiences) {
    const refuse = reporter(out, `аудитория ${name}`);
    if (!EXPORT_NAME.test(name)) refuse("имя экспорта это латиница, цифры и _, с буквы, до 64 символов");
    const title = a.name?.trim() ?? "";
    if (!title) refuse('нужен name, название для админа по-русски: audience({ name: "Планировщики", docs: "…" })', "name");
    else if ([...title].length > AUDIENCE_TITLE_MAX) refuse(`name больше ${AUDIENCE_TITLE_MAX} символов`, "name");
    const docs = a.docs?.trim() ?? "";
    if (!docs) refuse("нужен docs, кто в ней и зачем им доступ: его видит админ, когда задаёт состав", "docs");
    else if ([...docs].length > DOCS_MAX) refuse(`docs больше ${DOCS_MAX} символов`, "docs");
  }
  const tableSet = new Set(tables);
  const audienceSet = new Set(audiences.map(([n]) => n));
  for (const [fn, f] of Object.entries(functions)) {
    if (!KINDS.has(f.kind)) reporter(out, fn)(`вида ${f.kind} нет (есть ${FUNCTION_KINDS.join(", ")})`);
    else out.push(...functionProblems(fn, f, audienceSet), ...handlersOf(fn, f).flatMap((h) => handlerProblems(h, m, tableSet, owners)));
  }
  out.push(...chainProblems(functions), ...botProblems(m, limits), ...actorProblems(m, owners), ...jobProblems(functions));
  const hooks = Object.entries(functions).filter(([, f]) => f.kind === "webhook");
  if (hooks.length > 10) add("вебхуков больше 10");
  const hookNames = new Map<string, string>();
  for (const [fn, f] of hooks) {
    const name = fn.slice(fn.lastIndexOf(".") + 1);
    const other = hookNames.get(name);
    if (other) out.push({ place: { at: fn }, text: [`${fn}: вебхук ${name} уже есть (`, { at: other }, `): адрес /_hooks/${name} один, переименуйте функцию`] });
    hookNames.set(name, fn);
    const secret = f.webhook?.signature?.secret;
    if (secret && secrets.has(secret)) reporter(out, fn)(`секрет ${secret} уже у подключения ${secrets.get(secret)}, для подписи нужен свой`, "signature.secret");
  }
  // Секреты приложения считаются вместе: ключи подключений, адрес прокси и секреты подписи вебхуков.
  // Загрузка считает только ключи подключений, а общий предел срабатывает на `secret set`
  const secretNames = new Set([...secrets.keys(), ...hooks.flatMap(([, f]) => f.webhook?.signature?.secret ?? [])]);
  if (secretNames.size > SECRETS_MAX && keyCount <= SECRETS_MAX)
    add(`секретов больше ${SECRETS_MAX}: ключи подключений, прокси и подписи вебхуков считаются вместе`);
  const events = Object.entries(functions).filter(([, f]) => f.kind === "pachcaEvent");
  out.push(...eventProblems(events));
  if (m.db === false && (hooks.length || events.length)) add("в app.json db: false, а вебхуки и события Пачки идут через очередь базы");
  return out;
}

/** Кто запускает точку входа: её аудитории или `null`, если все (без audiences, вебхук, событие без audiences). */
function entryAudiences(f: BuiltFunction): readonly string[] | null {
  return f.kind !== "webhook" && f.audiences?.length ? f.audiences : null;
}
/** Обработчик в обратных кавычках: `` `reports.build`, шаг save ``. */
const quoted = (at: string) => at.replace(/^[^,]+/, "`$&`");
const who = (at: string, f: BuiltFunction, set: readonly string[] | null) =>
  set ? `${quoted(at)} (${set.join(", ")})` : f.kind === "webhook" ? `вебхук ${quoted(at)} (без аудиторий)` : `${quoted(at)} (без audiences: всем, кто видит приложение)`;

/**
 * Правило цепочки аудиторий: функция вызывает и ставит в очередь только функции, открытые всем её вызывающим. От каждой
 * точки входа (открытая функция, вебхук, событие Пачки) по `calls` и `schedules.user` через внутренние функции; у достигнутой открытой
 * функции с audiences они должны включать аудитории точки входа. Без audiences у вызываемой открыто всем.
 */
function chainProblems(functions: BuiltFunctions): Problem[] {
  const out: Problem[] = [];
  for (const [entry, f] of Object.entries(functions)) {
    if (!isEntry(f)) continue;
    const set = entryAudiences(f);
    const seen = new Set<string>([entry]);
    const reported = new Set<string>();
    const walk = (from: string, path: readonly Place[]) => {
      for (const { to, place } of edgesOf(from, functions[from]!)) {
        const g = functions[to];
        if (!g) continue;
        const edges = [...path, place];
        if (!isEntry(g)) {
          if (seen.has(to)) continue;
          seen.add(to);
          walk(to, edges);
          continue;
        }
        const need = g.audiences?.length ? g.audiences : null;
        if (!need || reported.has(`${from} ${to}`)) continue;
        const missing = set ? set.filter((a) => !need.includes(a)) : null;
        if (missing && !missing.length) continue;
        reported.add(`${from} ${to}`);
        const [start, ...via] = edges as [Place, ...Place[]];
        const callee: Place = { at: to, field: "audiences", name: quoted(to) };
        const instead = ` или вызывайте из функции с audiences [${need.join(", ")}]`;
        out.push({
          place: start,
          text: [
            who(start.at, f, set),
            ...(via.length ? [" через ", ...chainText(via.map((p) => ({ ...p, name: quoted(p.at) })))] : []),
            ` вызывает ${quoted(to)} (${need.join(", ")}): `,
            ...(missing ? [`добавьте ${missing.join(", ")} в audiences `, callee, instead] : ["уберите audiences у ", callee, instead]),
          ],
        });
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
function botProblems(m: BuiltApp, limits: Limits): Problem[] {
  const out: Problem[] = [];
  for (const [name, b] of Object.entries(m.bots ?? {})) {
    const add = reporter(out, `bots.${name}`);
    if (!APP_NAME.test(name) || !b.scopes?.length) add("нужны имя бота и scopes");
    for (const problem of scopeProblems({ bot: b.scopes })) add(problem, "scopes");
  }
  for (const [key, spec] of Object.entries(m.crons ?? {})) {
    const add = reporter(out, `crons.${key}`);
    if (!EXPORT_NAME.test(key)) add("имя экспорта это латиница, цифры и _, с буквы, до 64 символов");
    const name = ruleNameProblem(spec.name ?? "");
    if (name) add(name, "name");
    if (spec.as !== "bot") add('расписание из кода работает от бота: as: "bot"', "as");
    if ("timezone" in spec) add("часового пояса у расписания нет, поля cron в UTC", "timezone");
    if ((spec.cron === undefined) === (spec.interval === undefined)) add("нужно ровно одно из interval (миллисекунды) и cron (пять полей в UTC)");
    else if (spec.cron !== undefined) {
      const problem = cronProblem(spec.cron);
      if (problem) add(`cron: ${problem}`, "cron");
    } else if (!isInterval(spec.interval)) add("interval: нужно целое число миллисекунд от 60000", "interval");
    const target = m.functions[spec.handler];
    if (target?.kind !== "job") add(`handler: ${spec.handler} не job, по времени запускаются только задания`, "handler");
    else {
      const problem = valueProblem(asJson(spec.args), target.args, "args");
      if (problem) add(`${problem}. Аргументы сверяются с args задания ${spec.handler}`, "args");
    }
    const size = jsonBytes(spec.args);
    if (size > limits.args_bytes) add(argsTooLarge("args", size, limits), "args");
  }
  return out;
}
/** Название правила: его видят сотрудник и администратор. */
export const ruleNameProblem = (name: string): string | null =>
  !name.trim() ? "нужен name, название правила" : new TextEncoder().encode(name).length > RULE_NAME_MAX ? `name больше ${RULE_NAME_MAX} байт` : null;
const isInterval = (ms: unknown) => Number.isSafeInteger(ms) && (ms as number) >= 60_000 && (ms as number) <= MAX_TIME;
/** Значение, каким его получит платформа: без полей `undefined`. */
const asJson = (value: unknown): unknown => JSON.parse(JSON.stringify(value) ?? "null");
export const argsTooLarge = (what: string, size: number, limits: Limits) => `${what}: ${size} байт JSON в UTF-8, а предел ${bytesText(limits.args_bytes)} (${limits.args_bytes} байт)`;

/** Кнопка виджета, а не его собственный вызов: нажимает её человек, и права у нажатия свои. */
export const isButton = (from: BuiltFunction, to: BuiltFunction | undefined) => from.kind === "widget" && !!to?.callers && to.kind !== "query";

/** Кого обработчики функции вызывают от того же сотрудника: `calls` и личные расписания, с местом объявления. */
function edgesOf(fn: string, f: BuiltFunction): { to: string; place: Place }[] {
  return handlersOf(fn, f).flatMap((h) =>
    [["calls", h.calls] as const, ["schedules.user", h.schedules?.user] as const].flatMap(([field, list]) => (list ?? []).map((to) => ({ to, place: { at: h.at, field, item: to } }))),
  );
}

/** Право сотрудника, которое обработчик берёт сам. */
function personalRight(h: Handler, personalHosts: ReadonlyMap<string, string>): { field: string; name: string } | null {
  if (h.pachca?.user?.length) return { field: "pachca.user", name: "pachca.user" };
  if (h.schedules?.user?.length) return { field: "schedules.user", name: "schedules.user" };
  const host = h.fetch?.find((x) => personalHosts.has(x));
  if (host !== undefined) return { field: "fetch", name: `коннектор ${personalHosts.get(host)}` };
  const app = Object.entries(h.apps ?? {}).find(([, sides]) => sides.user?.length)?.[0];
  return app === undefined ? null : { field: `apps.${app}.user`, name: `apps.${app}.user` };
}

/**
 * Кратчайший путь от функции `start` до обработчика, у которого `found` нашёл право, по `calls` и `schedules.user`: их работа идёт
 * от того же сотрудника. Шаги входят все: какой из них выполнится, решает код. Кнопки виджета не входят, нажатие это отдельный вызов.
 */
function pathTo<T extends { field: string }>(functions: BuiltFunctions, start: string, found: (h: Handler) => T | null): { chain: Place[]; right: T } | null {
  const queue: { fn: string; chain: Place[] }[] = [{ fn: start, chain: [] }];
  const seen = new Set([start]);
  for (let node = queue.shift(); node; node = queue.shift()) {
    const { fn, chain } = node;
    const f = functions[fn];
    if (!f) continue;
    for (const h of handlersOf(fn, f)) {
      const right = found(h);
      if (right) return { chain: [...chain, { at: h.at, field: right.field }], right };
    }
    for (const { to, place } of edgesOf(fn, f)) {
      if (isButton(f, functions[to]) || seen.has(to)) continue;
      seen.add(to);
      queue.push({ fn: to, chain: [...chain, place] });
    }
  }
  return null;
}

/** Права сотрудника не доходят туда, где его нет: к боту в расписаниях, к вебхуку и фоновому событию. */
function actorProblems(m: BuiltApp, personalHosts: ReadonlyMap<string, string>): Problem[] {
  const out: Problem[] = [];
  const personal = (h: Handler) => personalRight(h, personalHosts);
  const byBot = (place: Place, title: string, fn: string, fix: string) => {
    const path = pathTo(m.functions, fn, personal);
    if (path) out.push({ place, text: [`${title}: `, ...chainText(path.chain), `: работает с правами сотрудника (${path.right.name}), бот её не запустит. ${fix}`] });
  };
  for (const [key, spec] of Object.entries(m.crons ?? {}))
    byBot({ at: `crons.${key}`, field: "handler" }, `crons.${key}`, spec.handler, "Перейдите в задании на права бота или создавайте личное расписание из действия сотрудника: ctx.schedules.create");
  for (const [fn, f] of Object.entries(m.functions)) {
    for (const h of handlersOf(fn, f))
      for (const name of new Set(h.schedules?.bot))
        byBot({ at: h.at, field: "schedules.bot", item: name }, `${h.at}: schedules.bot`, name, 'Запускайте от сотрудника (schedules.user и as: "user") или перейдите в задании на права бота');
    const entry: Handler = { ...f, at: fn };
    if (f.kind !== "widget" && !isBackground(entry)) continue;
    // Виджет сам работает от того, кто смотрит, ему закрыты только новые личные расписания
    const path = pathTo(m.functions, fn, f.kind === "widget" ? (h) => (h.schedules?.user?.length ? { field: "schedules.user", name: "schedules.user" } : null) : personal);
    if (!path || path.chain.length < 2) continue;
    out.push({ place: path.chain[0], text: [`${fn}: `, ...chainText(path.chain.slice(1)), `: ${path.right.name}: ${noActor(entry)}`] });
  }
  return out;
}

/** Задание не запускает новых ни само, ни через свои мутации, и не ждёт само себя через `ctx.job.call`. */
function jobProblems(functions: BuiltFunctions): Problem[] {
  const out: Problem[] = [];
  const jobs = Object.entries(functions).filter(([, f]) => f.kind === "job");
  const nested = new Map(jobs.map(([fn, f]) => [fn, edgesOf(fn, f).filter(({ to }) => functions[to]?.kind === "job")]));
  for (const [fn, f] of jobs)
    for (const { to, place } of edgesOf(fn, f)) {
      const s = functions[to]?.kind === "mutation" ? functions[to].schedules : undefined;
      const side = s?.user?.length ? "user" : s?.bot?.length ? "bot" : undefined;
      if (!side) continue;
      const target: Place = { at: to, field: `schedules.${side}` };
      out.push({ place, text: [`${place.at}: calls: внутри job нельзя ставить новые запуски, а `, target, " создаёт расписания. Продолжение это ctx.job.next, вложенное задание ctx.job.call"] });
    }
  const looped = new Set<string>();
  for (const [fn] of jobs) {
    if (looped.has(fn)) continue;
    const loop = loopFrom(nested, fn);
    if (!loop) continue;
    for (const { from } of loop) looped.add(from);
    const places = loop.map(({ place }) => place);
    out.push({
      place: places[0],
      text: ["цикл ctx.job.call: ", ...chainText([...places, { at: fn, name: fn }]), ", задание ждёт само себя. Повтор работы это переход к своему шагу через ctx.job.next"],
    });
  }
  return out;
}

/** Кратчайший цикл через `start`: вызовы по порядку, последний ведёт обратно в `start`. */
function loopFrom(edges: ReadonlyMap<string, readonly { to: string; place: Place }[]>, start: string): { from: string; place: Place }[] | null {
  const queue: { fn: string; path: { from: string; place: Place }[] }[] = [{ fn: start, path: [] }];
  const seen = new Set<string>();
  for (let node = queue.shift(); node; node = queue.shift()) {
    for (const { to, place } of edges.get(node.fn) ?? []) {
      const path = [...node.path, { from: node.fn, place }];
      if (to === start) return path;
      if (seen.has(to)) continue;
      seen.add(to);
      queue.push({ fn: to, path });
    }
  }
  return null;
}
