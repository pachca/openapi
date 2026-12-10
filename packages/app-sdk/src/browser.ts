/** Хост записи `browser` в адресе: маска `*.example.com` даёт любой поддомен. */
type BrowserHost<H extends string> = H extends `*.${infer Rest}` ? `${string}.${Rest}` : H;
/** Адрес запроса фронта на объявленный хост. */
export type BrowserUrl<H extends string> = `https://${BrowserHost<H>}/${string}` | `https://${BrowserHost<H>}`;

/** Хосты фронта, которые открывает CSP приложения. */
export interface Browser<H extends string = string> {
  readonly hosts: readonly H[];
  /** `fetch` браузера только на объявленные хосты: адрес на другой хост не компилируется, а CSP его закроет. */
  fetch(url: BrowserUrl<H>, init?: RequestInit): Promise<Response>;
}

/** Хост `url` подходит под запись `browser` (точный хост или маска `*.example.com`, порт как есть). */
export function browserAllows(hosts: readonly string[], url: string): boolean {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return false;
  }
  if (u.protocol !== "https:") return false;
  return hosts.some((h) => {
    const host = h.toLowerCase();
    return host.startsWith("*.") ? u.host.endsWith(host.slice(1)) && u.host.length > host.length - 1 : u.host === host;
  });
}

/**
 * Хосты, на которые фронт ходит из браузера: fetch, картинки, шрифты, стили, медиа (тайлы карт, CDN картинок, публичные
 * API без ключа). Точный хост или маска поддомена `*.example.com`, можно с портом, без схемы и пути. Скрипты всё равно
 * только свои, ключи сюда не подставляются: всё с ключом идёт серверной функцией через `fetch`.
 * Пишется в `browser.ts` в корне приложения: `export default defineBrowser({ hosts: ["*.tiles.example.com"] })`.
 */
export function defineBrowser<const H extends string>(b: { hosts: readonly H[] }): Browser<H> {
  const hosts = b.hosts;
  return {
    hosts,
    fetch: (url, init) =>
      browserAllows(hosts, url)
        ? fetch(url, init)
        : Promise.reject(Object.assign(new Error(`${url}: хоста нет в browser.ts, добавьте его в hosts`), { code: "undeclared" })),
  };
}
