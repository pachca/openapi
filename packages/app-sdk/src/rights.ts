// Объявления функции: что она делает, кто её вызывает и какие права за ней стоят. Из них строятся типы `ctx`,
// `app.json` и отчёт о приложении, по ним же платформа применяет права. Чего нет в объявлении, того нет в типах.

import type { PachcaOp } from "./pachca.js";

/** Роль сотрудника в компании. */
export type Role = "owner" | "admin" | "user" | "multi_guest" | "guest";

/** Кто может вызвать открытую функцию: `iframe` экран приложения в Пачке, `api` внешний API с токеном пользователя. */
export interface Callers {
  readonly iframe?: boolean;
  readonly api?: boolean;
}

/**
 * Аудитория: категория доступа к функциям. Имя это имя экспорта из модуля `server/` (`export const planners = audience(…)`),
 * состав (люди, теги, чаты, роли) задаёт админ в настройках приложения в Пачке и меняет без новой версии. Новая аудитория
 * пустая, пустая закрыта. Функция с `audiences` открыта тем, кто видит приложение и входит хотя бы в одну из них.
 */
export interface Audience {
  readonly kind: "audience";
  /** Название по-русски, до 64 символов: под ним админ видит аудиторию в разделе «Доступ». */
  readonly name: string;
  /** Кто это и зачем им доступ: админ видит это в разделе «Доступ», когда задаёт состав. */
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

/** Скоупы API Пачки: `bot` от бота приложения, `user` от имени пользователя (только в его запросе). */
export interface PachcaDecl<Sc extends string = string> {
  readonly bot?: readonly Sc[];
  readonly user?: readonly Sc[];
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
 * SOCKS5-прокси (`socks5://user:password@host:port`), через который идут запросы к хосту.
 * Подключение это данные приложения: права на него даёт только `fetch` в объявлении функции.
 */
export type ConnectionInput = { readonly host: string; readonly secret?: string; readonly proxy?: string } & (
  | ConnectionPlace
  | { readonly header?: never; readonly prefix?: never; readonly query?: never; readonly path?: never }
);

export type Connection<H extends string = string> = ConnectionInput & { readonly kind: "connection"; readonly host: H };

export const connection = <const C extends ConnectionInput>(c: C): Connection<C["host"]> & C =>
  ({ ...c, kind: "connection" }) as Connection<C["host"]> & C;

/** Запись `fetch`: подключение или хост литералом (без ключа). */
export type FetchEntry = Connection | string;
export type HostOf<F> = F extends Connection<infer H> ? H : F extends string ? F : never;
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

/** Объявления, общие для всех видов функций. Значения только литералами: сборка читает их из кода как есть. */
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

