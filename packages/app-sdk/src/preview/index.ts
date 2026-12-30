// Примеры ответов функций для `npx pachca-app preview`: экраны на этом компьютере без Пачки и без функций.
// Модуль выполняется и в Node (pachca-app читает снимки), и в браузере (подменный window.pachca), поэтому без DOM и Node.
import type { JobPhase } from "../jobs.js";
import type { Actor as FnActor, FunctionRef } from "../server.js";

/** Сотрудник просмотра: как `ctx.actor`, аудитории можно не указывать (по умолчанию ни одной). Функция с `audiences` вне них отказывает `platform_not_in_audience`. */
export type Actor = Omit<FnActor, "audiences" | "via"> & { readonly audiences?: readonly string[]; readonly via?: FnActor["via"] };

declare const PENDING: unique symbol;
declare const FAILURE: unique symbol;
declare const UNFINISHED: unique symbol;

/** Ответа нет: запрос в загрузке, мутация и действие не завершаются, задание выполняется. */
export interface Pending {
  readonly [PENDING]: true;
}

/** Задание, которое ещё не закончилось: `queued` или `running(…)`. */
export interface Unfinished {
  readonly [UNFINISHED]: true;
}

/** Отказ функции: экран получает FunctionError с этим кодом и статусом, как от err в Пачке. */
export interface Failure {
  readonly [FAILURE]: true;
  readonly code: string;
  readonly message: string;
  readonly status: number;
}

type Flat<T> = { [K in keyof T]: T[K] };

/** Номер записи числом, uuid файла строкой: без меток Id, FileId и JobId. Поле, где бывает `undefined`, в примере можно не писать. */
export type Plain<T> =
  T extends number & { readonly __table: string } ? number
  : T extends string & { readonly __file: true } ? string
  : T extends readonly (infer U)[] ? Plain<U>[]
  : T extends object ? Flat<{ [K in keyof T as undefined extends T[K] ? never : K]: Plain<T[K]> } & { [K in keyof T as undefined extends T[K] ? K : never]?: Plain<T[K]> }>
  : T;

/** Что видит ответ: «текущий сотрудник» просмотра. На клиенте Пачки сотрудника нет, его знают только функции (ctx.actor). */
export interface PreviewCtx {
  readonly actor: FnActor;
}

type Fn<A, T> = (args: Plain<A>, ctx: PreviewCtx) => T;
type QueryAnswer<A, R> = Plain<R> | Pending | Failure | Fn<A, Plain<R> | Pending | Failure>;
// Образец мутации без данных может просто изменить записи, как обработчик с ok().
type CallValue<R> = Plain<R> | ([R] extends [null] ? void : never);
type CallAnswer<A, R> = Plain<R> | Pending | Failure | Fn<A, CallValue<R> | Pending | Failure | Promise<CallValue<R>>>;
type JobAnswer<A, R> = Plain<R> | Pending | Unfinished | Failure | Fn<A, Plain<R> | Pending | Unfinished | Failure>;

/** Блоки виджета собраны из готовых типов, меток Id в них нет: ответ той же формы, что у функции. */
type WidgetAnswer<A, R> = R | Pending | Failure | Fn<A, R | Pending | Failure>;

/** Ответ на ссылку `api.<модуль>.<функция>`: значение, функция от аргументов, `pending` или `fail(…)`, у задания ещё `queued` и `running(…)`. */
export type AnswerOf<Ref> = Ref extends FunctionRef<infer K, infer A, infer R>
  ? K extends "query" ? QueryAnswer<A, R> : K extends "widget" ? WidgetAnswer<A, R> : K extends "job" ? JobAnswer<A, R> : CallAnswer<A, R>
  : never;

/** Повторяет api.<модуль>.<функция>: лишний модуль или функция, чужие аргументы и форма ответа не компилируются. */
export type PreviewData<Api> = {
  readonly [M in Exclude<keyof Api, "_jobs">]?: { readonly [F in keyof Api[M]]?: AnswerOf<Api[M][F]> };
};

export interface Shot<Api> {
  readonly path: `/${string}`;
  /** [a-z0-9-], до 41 знака. По умолчанию из адреса: "/" → index, "/notes/1" → notes-1. */
  readonly name?: string;
  /** Другой сотрудник для этого снимка. */
  readonly actor?: Actor;
  /** Ответы поверх общих, только для этого снимка. */
  readonly data?: PreviewData<Api>;
  /** Который час на этом снимке, "10:30": для экранов, где важно «сейчас». */
  readonly time?: string;
  /** По очереди: кнопка, ссылка, вкладка, пункт меню, поле или список с такой подписью. */
  readonly click?: readonly string[];
}

type WidgetRef<Ref> = Ref extends FunctionRef<"widget", infer A, unknown>
  ? { readonly fn: Ref } & ({} extends Plain<A> ? { readonly args?: Plain<A> } : { readonly args: Plain<A> })
  : never;

/**
 * Виджет сообщения на снимке. `fn`, `args`, `height` и `path` те же, что в поле `widget` сообщения, а блоки отдаёт ответ функции
 * из `data`.
 */
export type WidgetShot<Api> = { [M in Exclude<keyof Api, "_jobs">]: { [F in keyof Api[M]]: WidgetRef<Api[M][F]> }[keyof Api[M]] }[Exclude<keyof Api, "_jobs">] & {
  /** Высота из сообщения, от 100 до 900. По умолчанию 100. */
  readonly height?: number;
  /** Экран, который открывает нажатие на виджет. По умолчанию главный. */
  readonly path?: `/${string}`;
  /** [a-z0-9-], до 41 знака. По умолчанию из имени функции: card.poll → card-poll. */
  readonly name?: string;
  /** Другой сотрудник для этого снимка. */
  readonly actor?: Actor;
  /** Ответы поверх общих, только для этого снимка. */
  readonly data?: PreviewData<Api>;
  /** Который час на этом снимке, "10:30". */
  readonly time?: string;
};

export interface Preview<Api> {
  /** По умолчанию { id: "1", role: "admin", audiences: [], via: null }. */
  readonly actor?: Actor;
  readonly data: PreviewData<Api>;
  /** Который час на всех экранах, "10:30". Без поля часы компьютера. */
  readonly time?: string;
  readonly shots?: readonly Shot<Api>[];
  /** Виджеты в сообщениях: снимок карточки в самой широкой и самой узкой ширине чата. */
  readonly widgets?: readonly WidgetShot<Api>[];
}

/** Примеры ответов для `npx pachca-app preview`: `export default definePreview(api, { data, shots, widgets })` в `preview.ts`. */
export function definePreview<Api>(api: Api, preview: NoInfer<Preview<Api>>): Preview<Api> {
  void api;
  return preview;
}

/** Ключи из общего реестра: `preview.ts` и подменный `window.pachca` узнают ответы и из разных копий модуля. */
const PENDING_KEY = Symbol.for("pachca.preview.pending");
const FAILURE_KEY = Symbol.for("pachca.preview.failure");
const UNFINISHED_KEY = Symbol.for("pachca.preview.unfinished");

/** Ответа нет: запрос остаётся в загрузке, мутация и действие не завершаются, задание выполняется. */
export const pending: Pending = Object.freeze({ [PENDING_KEY]: true }) as unknown as Pending;

const unfinished = (at: { state: "pending" | "running"; step: string | null; phase: JobPhase | null }): Unfinished =>
  Object.freeze({ [UNFINISHED_KEY]: Object.freeze(at) }) as unknown as Unfinished;

/** Задание ещё не начиналось, оно ждёт места в очереди: `state` это `pending`, `phase` это `ready`. */
export const queued: Unfinished = unfinished({ state: "pending", step: null, phase: "ready" });

/** Задание идёт: какой шаг и чем он занят. Без полей это работающий вход. */
export function running(at: { readonly step?: string; readonly phase?: JobPhase } = {}): Unfinished {
  return unfinished({ state: "running", step: at.step ?? null, phase: at.phase ?? "running" });
}

/** Отказ функции с кодом, текстом и статусом (по умолчанию 400), как `err` в Пачке. */
export function fail(code: string, message?: string, status = 400): Failure {
  if (!Number.isInteger(status) || status < 0 || status > 599) throw new Error(`fail("${code}"): статус от 0 до 599`);
  return Object.freeze({ [FAILURE_KEY]: true, code, message: message ?? code, status }) as unknown as Failure;
}

/** Хэш FNV-1a: одно имя всегда даёт один uuid. */
function fnv(text: string, seed: number): number {
  let h = seed >>> 0;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/** uuid версии 4 из имени: один и тот же при каждом запуске. */
function fileUuid(name: string): string {
  const hex = [0x811c9dc5, 0x050c5d1f, 0x2d4a5b6c, 0x1b873593].map((s) => fnv(name, s).toString(16).padStart(8, "0")).join("");
  const variant = ((parseInt(hex[16]!, 16) & 0x3) | 0x8).toString(16);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

/** Файл-пример: адрес как у ctx.files.url, сервер просмотра отдаёт заглушку (картинка с именем или текст). */
export function file(name: string): { id: string; url: string; downloadUrl: string } {
  const id = fileUuid(name);
  const url = `/_files/${id}?exp=4102444800&sig=preview&name=${encodeURIComponent(name)}`;
  return { id, url, downloadUrl: `${url}&dl=1` };
}

/** Дата ГГГГ-ММ-ДД со сдвигом в днях от сегодняшней по часам компьютера: примеры всегда вокруг сегодняшнего дня. */
export function day(offset = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
