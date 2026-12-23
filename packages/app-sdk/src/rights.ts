// Объявления функции: что она делает, кто её вызывает и какие права за ней стоят. Из них строятся типы `ctx`,
// `app.json` и отчёт о приложении, по ним же платформа применяет права. Чего нет в объявлении, того нет в типах.

import type { PachcaOp } from "./pachca.js";

/** Роль сотрудника в компании. */
export type Role = "owner" | "admin" | "user" | "multi_guest" | "guest";

/** Кто может вызвать открытую функцию: `ui` экран приложения в Пачке, `api` внешний API с токеном пользователя. */
export interface Callers {
  readonly ui?: boolean;
  readonly api?: boolean;
}

/**
 * Аудитория: категория доступа к функциям. Имя это имя экспорта из модуля `server/` (`export const planners = audience(…)`),
 * состав (люди, теги, чаты, роли) задают владелец и администраторы командой `pachca apps update-audience` (метод
 * `PUT /apps/{id}/audiences/{name}`) без новой версии. Новая аудитория пустая, пустая закрыта. Функция с `audiences` открыта тем, кто видит приложение и входит хотя бы в одну из них.
 */
export interface Audience {
  readonly kind: "audience";
  /** Название по-русски, до 64 символов: под ним аудиторию видят владелец и администраторы (`pachca apps list-audiences`). */
  readonly name: string;
  /** Кто это и зачем им доступ: это видят владелец и администраторы, когда задают состав. */
  readonly docs: string;
}

export const audience = (a: { readonly name: string; readonly docs: string }): Audience => ({ kind: "audience", name: a.name, docs: a.docs });

/** Список аудиторий функции: хотя бы одна. */
export type Audiences = readonly [Audience, ...Audience[]];

/** Таблицы, которые функция читает и пишет. `write` включает чтение. */
export interface DbDecl<T extends string = string> {
  readonly read?: readonly T[];
  readonly write?: readonly T[];
}

/**
 * Скоупы API Пачки: `bot` от бота приложения, `user` от имени пользователя (только в его запросе), `as` от подключённых ботов:
 * имя из `bot()` и скоупы, которые нужны этой функции (`as: { reporter: ["messages:create"] }`).
 */
export interface PachcaDecl<Sc extends string = string> {
  readonly bot?: readonly Sc[];
  readonly user?: readonly Sc[];
  readonly as?: { readonly [name: string]: readonly Sc[] };
}

/** Файлы приложения: `read` адреса и описания, `write` ещё загрузка и удаление. */
export type FilesDecl = "read" | "write";

/** Место ключа подключения: заголовок (с префиксом, например `"Bearer "`), параметр адреса или начало пути (`"/bot{key}"`). */
export type ConnectionPlace =
  | { readonly header: string; readonly prefix?: string; readonly query?: never; readonly path?: never }
  | { readonly query: string; readonly header?: never; readonly prefix?: never; readonly path?: never }
  | { readonly path: string; readonly header?: never; readonly prefix?: never; readonly query?: never };

/**
 * Подключение к внешнему сервису: хост и ключ (`secret set NAME`), который платформа сама добавляет в каждый запрос
 * `ctx.fetch` к этому хосту и только в объявленное место. Код ключа не видит. `proxy` это имя секрета с адресом
 * SOCKS5-прокси (`socks5://user:password@host:port`), через который идут запросы к хосту. Прокси у приложения один,
 * поэтому `proxy` указывают только у одного подключения.
 * Подключение это данные приложения: права на него даёт только `fetch` в объявлении функции.
 */
export type ConnectionInput = {
  readonly host: string;
  readonly secret?: string;
  readonly proxy?: string;
  /** Заголовки одного запроса. Для каждого нужен отдельный секрет. */
  readonly headers?: readonly { readonly header: string; readonly secret: string; readonly prefix?: string }[];
} & (
  | ConnectionPlace
  | { readonly header?: never; readonly prefix?: never; readonly query?: never; readonly path?: never }
);

export type Connection<H extends string = string> = ConnectionInput & { readonly kind: "connection"; readonly host: H };

export const connection = <const C extends ConnectionInput>(c: C): Connection<C["host"]> & C =>
  ({ ...c, kind: "connection" }) as Connection<C["host"]> & C;

/** Параметры коннектора: имя, хосты и права, которые приложение запрашивает у сервиса. */
export interface ConnectorInput {
  /** Имя коннектора: строчные латинские буквы, цифры и `-`, с буквы, до 32 символов. По нему фронт начинает вход, а администратор задаёт OAuth-клиент. */
  readonly name: string;
  /** От 1 до 5 хостов сервиса: точное имя, можно с портом, без схемы, пути и маски. Хост принадлежит одному коннектору или подключению. */
  readonly hosts: readonly [string, ...string[]];
  /** Права, которые приложение запрашивает у сервиса (OAuth scopes), до 30. Их видит человек на экране прав и при входе. */
  readonly scopes?: readonly string[];
}

/**
 * Вход сотрудника во внешний сервис по OAuth (Sentry, Jira, Google): токен каждого сотрудника хранит платформа и сама
 * добавляет `Authorization: Bearer` в его запросы `ctx.fetch` к `hosts`, код токена не видит. Это данные приложения: права
 * даёт только `fetch` в объявлении функции (`fetch: [sentry]`), хосты коннектора ей открыты от имени сотрудника, который её
 * вызвал. Берёт его только `action`: в фоне (`internalAction`, `job`, `webhook`, `pachcaEvent`) сотрудника нет, и `fetch` с
 * коннектором там не компилируется. `action`, запущенная планировщиком, тоже без сотрудника: `ctx.fetch` к хосту коннектора откажет.
 */
export type Connector<H extends string = string> = {
  readonly kind: "connector";
  readonly name: string;
  readonly hosts: readonly H[];
  readonly scopes?: readonly string[];
};

export const connector = <const C extends ConnectorInput>(c: C): Connector<C["hosts"][number]> & C => ({ ...c, kind: "connector" }) as Connector<C["hosts"][number]> & C;

/** Параметры подключённого бота: имя в этом приложении и всё, что приложение у него просит. */
export interface BotInput {
  /** Имя бота в приложении: строчные латинские буквы, цифры и `-`, с буквы, до 32 символов. По нему права берёт `pachca.as` функции, а администратор подключает бота. */
  readonly name: string;
  /** Скоупы API Пачки, которые приложение просит у бота: хотя бы один. Их видит человек, когда загружает версию и когда подключает бота. */
  readonly scopes: readonly [string, ...string[]];
}

/**
 * Обычный бот пространства, от имени которого приложение отправляет сообщения и читает чаты, не получая его токен. Какой
 * это бот, решает владелец или администратор командой `npx pachca-app bot connect <имя> --bot <id>`, до этого вызовы
 * отвечают `bot_not_connected`. Объявляют его экспортом модуля `server/*.ts`, права функции даёт `pachca: { as: { <имя>: […] } }`,
 * а клиент бота `ctx.pachca.as(reporter)`. В приложении таких ботов до 5.
 */
export type ConnectedBot<N extends string = string> = {
  readonly kind: "bot";
  readonly name: N;
  readonly scopes: readonly string[];
};

export const bot = <const C extends BotInput>(c: C): ConnectedBot<C["name"]> & C => ({ ...c, kind: "bot" }) as ConnectedBot<C["name"]> & C;

/** Запись `fetch`: подключение, коннектор или хост литералом (без ключа). */
export type FetchEntry = Connection | Connector | string;
/** Запись `fetch` у фоновой функции: без коннектора, потому что сотрудника в фоне нет. */
export type BackgroundFetchEntry = Exclude<FetchEntry, Connector>;
export type HostOf<F> = F extends Connection<infer H> ? H : F extends Connector<infer H> ? H : F extends string ? F : never;
/** Адрес запроса на объявленный хост. */
export type FetchUrl<H extends string> = `https://${H}/${string}` | `https://${H}`;

/** Ответ `ctx.fetch`. */
export interface FetchResponse {
  status: number;
  /** `status` от 200 до 299. */
  ok: boolean;
  /** Заголовки ответа, имя в любом регистре. `Set-Cookie`, `Content-Length` и `Content-Encoding` платформа не передаёт. */
  headers: Headers;
  text(): Promise<string>;
  json(): Promise<unknown>;
}
export interface FetchInit {
  method?: string;
  headers?: Record<string, string>;
  body?: string;
}

/** Скоупы, которые встречаются в API Пачки. */
export type ScopeOf<Api> = {
  [S in keyof Api]: { [M in keyof Api[S]]: Api[S][M] extends PachcaOp<infer Sc, boolean, unknown, unknown> ? Sc : never }[keyof Api[S]];
}[keyof Api];

/** Объявления, общие для всех видов функций. Значения только литералами, другие `check` не пропустит. */
export interface Declarations {
  /** Что делает функция, одной-двумя фразами. Из этого строятся отчёт о приложении и описание во внешнем API. */
  readonly docs: string;
  readonly callers?: Callers;
  readonly audiences?: Audiences;
  readonly db?: DbDecl;
  readonly files?: FilesDecl;
  readonly pachca?: PachcaDecl;
  readonly fetch?: readonly FetchEntry[];
  /** Функции, которые эта вызывает (`ctx.runQuery`, `ctx.runMutation`) или ставит в очередь (`ctx.scheduler`): `"модуль.функция"`. */
  readonly calls?: readonly string[];
}

