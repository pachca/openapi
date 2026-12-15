// Подпись вебхука: `from` известного сервиса раскрывается при сборке в схему, которую проверяет платформа. Схема
// записана в версии приложения, поэтому правка списка здесь загруженные версии не меняет.

/** Время отправки, вошедшее в подпись: unix, секунды. */
export interface WebhookTimestamp {
  /** Заголовок со временем отправки. Может быть тем же, что и у подписи. */
  header: string;
  /** Вид значения, если кроме времени в нём есть что-то ещё: `"t={timestamp}"`. Без него значение целиком это время. */
  value?: string;
  /** На сколько секунд время отправки может отличаться от часов платформы. Обычно 300. */
  tolerance: number;
}

/** Сервисы, чью подпись SDK знает: от автора нужен только секрет. */
export type WebhookService = "app-store-connect" | "github" | "gitlab" | "pachca" | "standard-webhooks" | "telegram";

/** Подпись известного сервиса. `standard-webhooks` это любой сервис по https://www.standardwebhooks.com. */
export interface KnownWebhookSignature {
  from: WebhookService;
  /** Имя секрета приложения (`secret set`), которым подписывает сервис. */
  secret: string;
}

/** Своя схема: HMAC-SHA256 или секрет в заголовке. Шаблоны это текст с подстановками в фигурных скобках. */
export interface CustomWebhookSignature {
  from: "custom";
  /** Имя секрета приложения (`secret set`), которым подписывает сервис. */
  secret: string;
  /** Заголовок с подписью. */
  header: string;
  /**
   * Вид значения заголовка с одной подстановкой: `"{hex}"`, `"sha256={hex}"`, `"v1,{base64}"` или `"{secret}"`, если
   * сервис присылает сам секрет, а не подпись.
   */
  value: string;
  /** Что подписано: `{body}`, `{timestamp}`, `{id}`. Например `"{id}.{timestamp}.{body}"`. Без него подписано тело. */
  signed?: string;
  /** Как из секрета получить ключ: `"whsec_{base64}"`, `"{hex}"`. Без него ключ это байты секрета. */
  key?: string;
  /** Разделитель, если подписей или полей в заголовке несколько. Достаточно одной верной подписи. */
  separator?: " " | "," | ";";
  /** Откуда взять `{timestamp}`. Нужен вместе с этой подстановкой в `signed`. */
  timestamp?: WebhookTimestamp;
}

/** Подпись запроса: `from` это сервис из списка или `"custom"` со своей схемой. */
export type WebhookSignature = KnownWebhookSignature | CustomWebhookSignature;

/** Схема подписи в `app.json`, её проверяет платформа. */
export interface BuiltSignature {
  header?: string;
  secret?: string;
  value?: string;
  signed?: string;
  key?: string;
  separator?: string;
  timestamp?: { header?: string; value?: string; tolerance?: number };
}
export type BuiltWebhookId = { header?: string; json?: string };

type Service = { signature: Omit<BuiltSignature, "secret">; id?: BuiltWebhookId };

const STANDARD: Service = {
  signature: {
    header: "webhook-signature",
    value: "v1,{base64}",
    signed: "{id}.{timestamp}.{body}",
    key: "whsec_{base64}",
    separator: " ",
    timestamp: { header: "webhook-timestamp", tolerance: 300 },
  },
  id: { header: "webhook-id" },
};

/** `id` это идентификатор события, по которому платформа отбрасывает повтор. Без него повтор узнаётся по телу. */
const SERVICES: Readonly<Record<WebhookService, Service>> = {
  // https://developer.apple.com/documentation/appstoreconnectapi/configuring-webhook-notifications
  "app-store-connect": { signature: { header: "X-Apple-Signature", value: "hmacsha256={hex}" } },
  // https://docs.github.com/en/webhooks/using-webhooks/validating-webhook-deliveries
  github: { signature: { header: "X-Hub-Signature-256", value: "sha256={hex}" }, id: { header: "X-GitHub-Delivery" } },
  // https://docs.gitlab.com/user/project/integrations/webhooks, signing token
  gitlab: STANDARD,
  // https://dev.pachca.com/guides/webhook/handler
  pachca: { signature: { header: "Pachca-Signature", value: "{hex}" } },
  // https://github.com/standard-webhooks/standard-webhooks
  "standard-webhooks": STANDARD,
  // https://core.telegram.org/bots/api#setwebhook, secret_token
  telegram: { signature: { header: "X-Telegram-Bot-Api-Secret-Token", value: "{secret}" }, id: { json: "update_id" } },
};

export const WEBHOOK_SERVICES = Object.keys(SERVICES) as readonly WebhookService[];
const CUSTOM_FIELDS = ["header", "secret", "value", "signed", "key", "separator", "timestamp"] as const;

/** Схема подписи и `id` для `app.json`. `problem`: чем объявление неверно, остальное проверяет `signatureProblems`. */
export function buildSignature(declared: unknown, id?: BuiltWebhookId): { signature?: BuiltSignature; id?: BuiltWebhookId; problem?: string } {
  const s = (declared ?? {}) as Record<string, unknown>;
  const from = s.from;
  if (from === undefined)
    return {
      problem:
        `signature: нужен from: сервис (${WEBHOOK_SERVICES.join(", ")}) или "custom" со своей схемой. ` +
        `Прежняя запись { header, secret } это { from: "custom", header, secret, value }, где value это вид значения заголовка, например "sha256={hex}"`,
    };
  if (from === "custom") {
    const extra = Object.keys(s).filter((k) => k !== "from" && !(CUSTOM_FIELDS as readonly string[]).includes(k));
    if (extra.length) return { problem: `signature: полей ${extra.join(", ")} нет` };
    return { signature: Object.fromEntries(CUSTOM_FIELDS.filter((k) => s[k] !== undefined).map((k) => [k, s[k]])), ...(id ? { id } : {}) };
  }
  const service = typeof from === "string" && Object.hasOwn(SERVICES, from) ? SERVICES[from as WebhookService] : undefined;
  if (!service) return { problem: `signature.from: сервиса «${String(from)}» нет, есть ${WEBHOOK_SERVICES.join(", ")} и "custom"` };
  const extra = Object.keys(s).filter((k) => k !== "from" && k !== "secret");
  if (extra.length) return { problem: `signature: у from: "${from}" задаётся только secret, уберите ${extra.join(", ")}. Другая схема описывается через from: "custom"` };
  if (id && service.signature.signed?.includes("{id}")) return { problem: `id: у from: "${from}" идентификатор входит в подпись, SDK задаёт его сам: уберите id` };
  const { header, ...scheme } = service.signature;
  const used = id ?? service.id;
  return { signature: { header, secret: s.secret as string, ...scheme }, ...(used ? { id: used } : {}) };
}

const HEADER_NAME = /^[A-Za-z0-9-]{1,64}$/;
const SECRET_NAME = /^[A-Z][A-Z0-9_]{0,63}$/;
const TEMPLATE = /^[\x20-\x7e]{1,128}$/;
const SEPARATORS: readonly string[] = [" ", ",", ";"];
const TOLERANCE_MAX = 86400;

/** Подстановки шаблона по порядку или текст ошибки. */
function placeholders(template: unknown, allowed: readonly string[]): string[] | string {
  if (typeof template !== "string" || !TEMPLATE.test(template)) return "нужна строка ASCII до 128 символов";
  const names: string[] = [];
  for (const [p, name = ""] of template.matchAll(/\{([^{}]*)\}/g)) {
    if (!allowed.includes(name)) return `подстановки ${p} нет, есть {${allowed.join("}, {")}}`;
    if (names.includes(name)) return `подстановка ${p} повторяется`;
    names.push(name);
  }
  return /[{}]/.test(template.replace(/\{[^{}]*\}/g, "")) ? "лишняя фигурная скобка" : names;
}

/** Ошибка шаблона, где нужна ровно одна подстановка. */
function singleProblem(template: unknown, allowed: readonly string[]): string | undefined {
  const names = placeholders(template, allowed);
  if (typeof names === "string") return names;
  return names.length === 1 ? undefined : `нужна ровно одна подстановка из {${allowed.join("}, {")}}`;
}

/** Ошибки схемы: те же правила и тексты у платформы (`contract/declarations.json`). `hasId`: у вебхука есть `id`. */
export function signatureProblems(s: BuiltSignature, hasId: boolean, secretHint: string): string[] {
  const out: string[] = [];
  const add = (p: string) => void out.push(`signature.${p}`);
  if (!HEADER_NAME.test(s.header ?? "")) add("header это имя заголовка с подписью");
  if (!SECRET_NAME.test(s.secret ?? "")) add(`secret это имя секрета: ${secretHint}`);
  if (!s.value) {
    add("value: нужен вид значения заголовка, например sha256={hex}");
    return out;
  }
  const value = singleProblem(s.value, ["hex", "base64", "secret"]);
  if (value) add(`value: ${value}`);
  else if (s.value.includes("{secret}")) {
    if (s.signed || s.key || s.separator || s.timestamp) add("value: {secret} это сам секрет, а не подпись: signed, key, separator и timestamp с ним не нужны");
    return out;
  }
  let signed: string[] = [];
  if (s.signed) {
    const names = placeholders(s.signed, ["body", "timestamp", "id"]);
    if (typeof names === "string") add(`signed: ${names}`);
    else {
      signed = names;
      if (!names.includes("body")) add("signed: нужна подстановка {body}, иначе тело запроса не подписано");
    }
  }
  if (signed.includes("id") && !hasId) add("signed: для {id} нужен id вебхука: откуда брать идентификатор события");
  if (s.key) {
    const key = singleProblem(s.key, ["base64", "hex"]);
    if (key) add(`key: ${key}`);
  }
  if (s.separator) {
    if (!SEPARATORS.includes(s.separator)) add("separator: можно пробел, запятую или точку с запятой");
    else if (s.value.includes(s.separator)) add("separator есть внутри value: подписи нельзя разделить");
  }
  const t = s.timestamp;
  if (Boolean(t) !== signed.includes("timestamp")) add("timestamp и подстановка {timestamp} в signed нужны вместе");
  if (t) {
    if (!HEADER_NAME.test(t.header ?? "")) add("timestamp.header это имя заголовка со временем отправки");
    const time = t.value ? singleProblem(t.value, ["timestamp"]) : undefined;
    if (time) add(`timestamp.value: ${time}`);
    if (!Number.isInteger(t.tolerance) || t.tolerance! < 1 || t.tolerance! > TOLERANCE_MAX) add(`timestamp.tolerance: нужны секунды от 1 до ${TOLERANCE_MAX}`);
  }
  return out;
}
