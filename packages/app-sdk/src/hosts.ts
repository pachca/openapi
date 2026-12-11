
const HOST_RE = /^(\*\.)?[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*(:\d{1,5})?$/;
const HINT = "точный хост или маска поддомена *.example.com, можно с портом, без схемы и пути";

/** Домены Пачки: в её API приложение ходит через `ctx.pachca`, браузер туда не пускается, `ctx.fetch` только в открытый API. */
const PACHCA_DOMAINS = ["pachca.com"];

/**
 * Хост открытого API Пачки. Сюда `ctx.fetch` ходит с токеном бота или админа из секрета, как сторонняя интеграция:
 * платформа пускает только путь `/api/shared/v1`, внутренний API закрыт.
 */
const PACHCA_OPEN_API = "api.pachca.com";

/** Хост или маска (`*.x`) приходится на домен Пачки или его поддомен. Платформа отклоняет такие и по своим доменам. */
export function isPachcaHost(h: string): boolean {
  const name = (h.split(":", 1)[0] ?? "").toLowerCase().replace(/^\*\./, "");
  return PACHCA_DOMAINS.some((d) => name === d || name.endsWith(`.${d}`));
}

export const PACHCA_HOST_HINT = "это API Пачки, в него функция ходит через ctx.pachca";

/** Хост открытого API Пачки (`api.pachca.com`, порт 443): его можно объявить в `fetch` и подключении. */
export function isPachcaOpenApiHost(h: string): boolean {
  const [name = "", port] = h.toLowerCase().split(":", 2);
  return name === PACHCA_OPEN_API && (port === undefined || port === "443");
}

/** Хост Пачки, который нельзя объявить в `fetch` и подключении: всё, кроме открытого API. */
export function isClosedPachcaHost(h: string): boolean {
  return isPachcaHost(h) && !isPachcaOpenApiHost(h);
}

export const PACHCA_FETCH_HINT = `это API Пачки, в него функция ходит через ctx.pachca, а ctx.fetch только в открытый API ${PACHCA_OPEN_API}`;

/** Почему запись `browser` не подходит, или `null`. */
export function browserHostError(h: string): string | null {
  const [name = "", port] = h.split(":", 2);
  if (h === "") return "пустой хост";
  if (h.includes("://") || h.endsWith(":")) return "без схемы: только хост";
  if (/[/?#]/.test(h)) return "без пути: только хост";
  if (h === "*" || h.startsWith("*:")) return "голая * открыла бы любой хост";
  if ((h.match(/\*/g)?.length ?? 0) > 1 || (h.includes("*") && !h.startsWith("*."))) return "маска только в начале: *.example.com";
  if (!HOST_RE.test(h) || h.length > 253) return HINT;
  if (port !== undefined && (Number(port) < 1 || Number(port) > 65535)) return "порт от 1 до 65535";
  if (name.startsWith("*.")) {
    const rest = name.slice(2);
    if (!rest.includes(".")) return "маска на домене первого уровня открыла бы слишком много: укажите *.example.com";
    if (/^[0-9.]+$/.test(rest)) return "маска по IP-адресам не поддерживается";
  }
  return null;
}

/** Ошибки списка `browser` в виде строк для вывода, пусто если всё верно. Хосты сравниваются в нижнем регистре, как у платформы. */
export function browserHostProblems(list: readonly string[] | undefined): string[] {
  const out: string[] = [];
  if ((list?.length ?? 0) > 20) out.push("browser.ts: больше 20 хостов");
  for (const raw of list ?? []) {
    const why = browserHostError(raw.trim().toLowerCase());
    if (why) out.push(`browser.ts: "${raw}": ${why}`);
    else if (isPachcaHost(raw.trim())) out.push(`browser.ts: "${raw}": ${PACHCA_HOST_HINT}`);
  }
  return out;
}
