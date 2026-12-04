import { isIP } from "node:net";

type Secret = { host?: string; header?: string; prefix?: string; query?: string; path?: string };
type Webhook = { signature?: { header?: string; secret?: string }; allow?: readonly string[]; id?: { header?: string; json?: string } };

export interface BuiltManifest {
  description?: string;
  db?: boolean;
  fetch?: readonly string[];
  secrets?: Readonly<Record<string, Secret>>;
  proxy?: { secret?: string; hosts?: readonly string[] };
  webhooks?: Readonly<Record<string, Webhook>>;
  pachca?: { events?: readonly string[] };
  public?: readonly string[];
}

export type BuiltFunctions = Readonly<Record<string, { kind: string; event?: string }>>;

const WEBHOOK_NAME = /^[a-z][A-Za-z0-9_]{0,63}$/;
const HOST = /^[a-z0-9]([a-z0-9.-]*[a-z0-9])?(:\d{1,5})?$/;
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
const hostOf = (h: string | undefined) => (h ?? "").trim().toLowerCase();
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

/** Хосты, ключи и пределы манифеста: те же правила, по которым версию принимает платформа. */
function fieldProblems(m: BuiltManifest): string[] {
  const out: string[] = [];
  if ([...(m.description ?? "")].length > 200) out.push("манифест: description: больше 200 символов");
  if ((m.fetch?.length ?? 0) > 20) out.push("манифест: fetch: больше 20 хостов");
  for (const raw of m.fetch ?? []) {
    if (!HOST.test(hostOf(raw))) out.push(`манифест: fetch: "${raw}": нужен точный хост, можно с портом, без схемы, пути и маски`);
  }
  const secrets = Object.entries(m.secrets ?? {});
  if (secrets.length > 20) out.push("манифест: secrets: больше 20 ключей");
  const places = new Map<string, string>();
  for (const [name, s] of secrets) {
    const at = `манифест: secrets.${name}`;
    if (!SECRET_NAME.test(name)) out.push(`${at}: имя это ${SECRET_NAME_HINT}`);
    if ([s.header, s.query, s.path].filter(Boolean).length !== 1) {
      out.push(`${at}: нужно ровно одно место ключа: header (заголовок), query (параметр адреса) или path (начало пути)`);
      continue;
    }
    if (!s.header && s.prefix) out.push(`${at}: prefix бывает только у header`);
    if (s.header) {
      if (!HEADER_NAME.test(s.header) || RESERVED_HEADERS.has(s.header.toLowerCase())) out.push(`${at}: header «${s.header}» не подходит для ключа`);
      if (!PREFIX.test(s.prefix ?? "")) out.push(`${at}: prefix это до 32 печатных символов ASCII`);
    } else if (s.path) {
      if (!secretPath(s.path)) out.push(`${at}: path «${s.path}» не подходит: нужен путь вида /bot{key} с одним {key}, до 64 символов`);
    } else if (!QUERY_NAME.test(s.query!)) {
      out.push(`${at}: query «${s.query}» не подходит как имя параметра`);
    }
    const place = `${hostOf(s.host)} ${s.header ? `header:${s.header.toLowerCase()}` : s.path ? "path" : `query:${s.query}`}`;
    const other = places.get(place);
    if (other) out.push(`${at}: то же место того же хоста, что у secrets.${other}`);
    places.set(place, name);
  }
  if (Object.keys(m.webhooks ?? {}).length > 10) out.push("манифест: webhooks: больше 10 вебхуков");
  for (const [name, w] of Object.entries(m.webhooks ?? {})) {
    const at = `манифест: webhooks.${name}`;
    if (w.signature && !HEADER_NAME.test(w.signature.header ?? "")) out.push(`${at}: signature.header это имя заголовка с подписью`);
    if (w.signature && !SECRET_NAME.test(w.signature.secret ?? "")) out.push(`${at}: signature.secret это имя секрета: ${SECRET_NAME_HINT}`);
    if (w.id && Boolean(w.id.header) === Boolean(w.id.json)) out.push(`${at}: id: нужно ровно одно из header и json`);
    if (w.id?.header && !HEADER_NAME.test(w.id.header)) out.push(`${at}: id.header «${w.id.header}» не имя заголовка`);
    if (w.id?.json && !JSON_PATH.test(w.id.json)) out.push(`${at}: id.json «${w.id.json}»: нужен путь вида id или data.event.id`);
    if ((w.allow?.length ?? 0) > 20) out.push(`${at}: allow: больше 20 адресов`);
  }
  for (const raw of m.public ?? []) {
    const p = raw.trim();
    if (!PUBLIC_PATH.test(p) || p.length > 200 || p.includes("..") || p.includes("//")) out.push(`манифест: public: "${raw}": нужен путь от корня, в конце можно /*`);
  }
  return out;
}

/**
 * Поле `db`, которое ставит сборка. База нужна таблицам схемы, а ещё вебхукам и событиям Пачки, которые идут через очередь в ней.
 * Без базы платформа такую версию не примет. `db: false` из манифеста остаётся, отказ по нему объясняет `manifestProblems`.
 */
export function builtDb(m: BuiltManifest, tables: readonly string[]): boolean | undefined {
  if (m.db === false) return false;
  const queued = Object.keys(m.webhooks ?? {}).length > 0 || (m.pachca?.events?.length ?? 0) > 0;
  return tables.length > 0 || queued ? true : m.db;
}

/** Правила манифеста, которые платформа проверяет при загрузке версии вместе с функциями сборки. */
export function manifestProblems(m: BuiltManifest, functions: BuiltFunctions): string[] {
  const out = fieldProblems(m);
  const count = (pick: (name: string, f: { kind: string; event?: string }) => boolean) =>
    Object.entries(functions).filter(([n, f]) => pick(n, f)).length;
  const fetch = new Set((m.fetch ?? []).map(hostOf));
  for (const [name, s] of Object.entries(m.secrets ?? {})) {
    if (!fetch.has(hostOf(s.host))) out.push(`манифест: secrets.${name}: хост «${s.host ?? ""}» не объявлен в fetch`);
  }
  const hooks = Object.entries(m.webhooks ?? {});
  if (m.proxy) {
    const name = m.proxy.secret ?? "";
    if (!SECRET_NAME.test(name)) out.push(`манифест: proxy: secret это имя секрета с адресом прокси: ${SECRET_NAME_HINT}`);
    if (m.secrets && name in m.secrets) out.push(`манифест: proxy: секрет ${name} уже ключ подключения в secrets, для прокси нужен свой`);
    for (const [hook, w] of hooks) {
      if (w.signature?.secret === name) out.push(`манифест: proxy: секрет ${name} уже подпись вебхука ${hook}, для прокси нужен свой`);
    }
    if (!m.proxy.hosts?.length) out.push("манифест: proxy: нужен hosts, хотя бы один хост из fetch");
    for (const h of m.proxy.hosts ?? []) {
      if (!fetch.has(hostOf(h))) out.push(`манифест: proxy: хост «${h}» не объявлен в fetch`);
    }
  }
  if (hooks.length && m.db === false) out.push("манифест: вебхуки ставятся в очередь базы приложения, уберите db: false");
  for (const [name, w] of hooks) {
    if (!WEBHOOK_NAME.test(name)) out.push(`манифест: webhooks.${name}: имя это латиница, цифры и _, со строчной буквы`);
    if (!w.signature && !w.allow?.length) out.push(`манифест: webhooks.${name}: нужна проверка запроса, signature (подпись) или allow (список адресов)`);
    for (const a of w.allow ?? []) {
      const bits = prefixBits(a);
      if (bits === null) out.push(`манифест: webhooks.${name}: allow «${a}» не IP-адрес и не сеть CIDR`);
      else if (bits === 0 && !w.signature) out.push(`манифест: webhooks.${name}: allow «${a}» разрешает любой адрес, а подписи нет: задайте signature или сузьте сеть`);
    }
    const secret = w.signature?.secret;
    if (secret && m.secrets && secret in m.secrets) out.push(`манифест: webhooks.${name}: секрет ${secret} уже ключ подключения в secrets, для подписи нужен свой`);
    const n = count((fn, f) => f.kind === "webhook" && fn.slice(fn.lastIndexOf(".") + 1) === name);
    if (n !== 1) out.push(`манифест: webhooks.${name}: нужна ровно одна функция webhook с именем ${name} (найдено ${n})`);
  }
  const events = m.pachca?.events ?? [];
  if (events.length && m.db === false) out.push("манифест: события Пачки ставятся в очередь базы приложения, уберите db: false");
  for (const e of events) {
    const n = count((_, f) => f.kind === "pachcaEvent" && f.event === e);
    if (n !== 1) out.push(`манифест: pachca.events: нужна ровно одна функция pachcaEvent("${e}") (найдено ${n})`);
  }
  for (const [fn, f] of Object.entries(functions)) {
    if (f.kind === "pachcaEvent" && !events.includes(f.event ?? "")) out.push(`${fn}: обрабатывает событие «${f.event ?? ""}», которого нет в pachca.events манифеста`);
  }
  return out;
}

const FIELDS = ["description", "fetch", "browser", "secrets", "proxy", "webhooks", "pachca", "public", "db"];
const PACHCA_FIELDS = ["bot", "user", "events"];
const SECRET_FIELDS = ["host", "header", "prefix", "query", "path"];
const PROXY_FIELDS = ["secret", "hosts"];
const WEBHOOK_FIELDS = ["signature", "allow", "id"];

/** Что платформа примет, но читать или вызывать не будет: опечатки в полях манифеста и функции webhook без записи в нём. */
export function manifestWarnings(m: BuiltManifest, functions: BuiltFunctions): string[] {
  const unknown = (at: string, value: unknown, fields: readonly string[]) =>
    Object.keys(value ?? {}).filter((k) => !fields.includes(k)).map((k) => `манифест: поля ${at}${k} нет, платформа его не читает`);
  const out = [...unknown("", m, FIELDS), ...unknown("pachca.", m.pachca, PACHCA_FIELDS), ...unknown("proxy.", m.proxy, PROXY_FIELDS)];
  for (const [name, s] of Object.entries(m.secrets ?? {})) out.push(...unknown(`secrets.${name}.`, s, SECRET_FIELDS));
  for (const [name, w] of Object.entries(m.webhooks ?? {})) out.push(...unknown(`webhooks.${name}.`, w, WEBHOOK_FIELDS));
  for (const [fn, f] of Object.entries(functions)) {
    const name = fn.slice(fn.lastIndexOf(".") + 1);
    if (f.kind === "webhook" && !Object.hasOwn(m.webhooks ?? {}, name)) out.push(`${fn}: обрабатывает вебхук «${name}», которого нет в webhooks манифеста: платформа его не вызовет`);
  }
  return out;
}
