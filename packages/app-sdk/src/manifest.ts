import { isIP } from "node:net";

export interface BuiltManifest {
  db?: boolean;
  fetch?: readonly string[];
  secrets?: Readonly<Record<string, { host?: string }>>;
  webhooks?: Readonly<Record<string, { signature?: { secret?: string }; allow?: readonly string[] }>>;
  pachca?: { events?: readonly string[] };
}

export type BuiltFunctions = Readonly<Record<string, { kind: string; event?: string }>>;

const WEBHOOK_NAME = /^[a-z][A-Za-z0-9_]{0,63}$/;

function prefixBits(entry: string): number | null {
  const [addr = "", bits, extra] = entry.trim().split("/");
  const family = isIP(addr);
  if (!family || extra !== undefined) return null;
  const max = family === 4 ? 32 : 128;
  if (bits === undefined) return max;
  if (!/^\d{1,3}$/.test(bits) || Number(bits) > max) return null;
  return Number(bits);
}

/** Правила манифеста, которые платформа проверяет при загрузке версии вместе с функциями сборки. */
export function manifestProblems(m: BuiltManifest, functions: BuiltFunctions): string[] {
  const out: string[] = [];
  const count = (pick: (name: string, f: { kind: string; event?: string }) => boolean) =>
    Object.entries(functions).filter(([n, f]) => pick(n, f)).length;
  const fetch = new Set((m.fetch ?? []).map((h) => h.trim().toLowerCase()));
  for (const [name, s] of Object.entries(m.secrets ?? {})) {
    const host = (s.host ?? "").trim().toLowerCase();
    if (!fetch.has(host)) out.push(`манифест: secrets.${name}: хост «${s.host ?? ""}» не объявлен в fetch`);
  }
  const hooks = Object.entries(m.webhooks ?? {});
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
