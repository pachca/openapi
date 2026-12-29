import type { AppFailure, ResultAsync } from "./result.js";

import type { FileId } from "./server.js";

/** Метод API Пачки в типах: скоуп, только ли для бота, аргументы и результат. */
export interface PachcaOp<Scope extends string, BotOnly extends boolean, Args, Result> {
  readonly _scope: Scope;
  readonly _botOnly: BotOnly;
  readonly _args: Args;
  readonly _result: Result;
}

type Call<A, R> = {} extends A ? (args?: A) => ResultAsync<R, PachcaError | AppFailure> : (args: A) => ResultAsync<R, PachcaError | AppFailure>;
/** Метод без скоупа: вызов не компилируется, а текст ошибки говорит, что добавить в объявление функции. */
type ScopeRequired<Scope extends string, Side extends string> = (scopeRequired: `добавьте "${Scope}" в pachca.${Side} объявления функции`) => never;

/**
 * Аргументы без файлов приложения: поле файла (`PachcaFileInput`) принимает только байты из кода. uuid файла приложения
 * метод читает из хранилища, а это право `files` объявления.
 */
type BytesOnly<A> = [A] extends [PachcaFileInput] ? ([PachcaFileInput] extends [A] ? PachcaBytesInput : A) : A extends object ? { [K in keyof A]: BytesOnly<A[K]> } : A;
type ArgsOf<A, Files> = HasFiles<Files> extends true ? A : BytesOnly<A>;

/** Клиент одной стороны: методы со скоупом из объявления функции вызываются, остальные остаются заглушками с подсказкой. */
export type PachcaClient<Api, Scopes extends string, Side extends "bot" | "user", Files = never> = {
  [S in keyof Api]: {
    [M in keyof Api[S] as Side extends "user" ? (Api[S][M] extends PachcaOp<string, true, unknown, unknown> ? never : M) : M]:
      Api[S][M] extends PachcaOp<infer Sc, boolean, infer A, infer R> ? ([Sc] extends [Scopes] ? Call<ArgsOf<A, Files>, R> : ScopeRequired<Sc, Side>) : never;
  };
};

/** Клиент стороны по объявленным скоупам: `stub` оставляет методы без скоупа заглушками с подсказкой, `pick` убирает их. */
export type PachcaClientOf<Api, Scopes extends string, Side extends "bot" | "user", Mode extends "stub" | "pick", Files = never> = Mode extends "stub"
  ? PachcaClient<Api, Scopes, Side, Files>
  : {
      [S in keyof Api]: {
        [M in keyof Api[S] as Api[S][M] extends PachcaOp<infer Sc, infer B, unknown, unknown>
          ? [Sc] extends [Scopes] ? (Side extends "user" ? (B extends true ? never : M) : M) : never
          : never]: Api[S][M] extends PachcaOp<string, boolean, infer A, infer R> ? Call<ArgsOf<A, Files>, R> : never;
      };
    };

/** Файл, загруженный в Пачку: кладётся в `files` нового сообщения как есть. */
export interface PachcaUploadedFile {
  key: string;
  name: string;
  size: number;
  fileType: "file" | "image";
}

/**
 * Содержимое файла, которое уходит в Пачку (`uploadFile`, поле `image` у загрузки аватара). Либо uuid файла приложения
 * (`v.file()`, `ctx.files`): платформа берёт его из хранилища сама, через память приложения он не проходит. Либо байты
 * из кода с именем: `Blob`, `ArrayBuffer`, `Uint8Array`, строка или поток (`body` файла из `files.downloadFile`), поток
 * уходит без сборки в памяти. Размер ограничен лимитом платформы (по умолчанию 32 МБ), больше это `platform_file_too_large`.
 */
export type PachcaFileInput =
  | string
  | {
      data: Blob | ArrayBuffer | ArrayBufferView | ReadableStream<Uint8Array> | string;
      /** Имя с расширением: по нему Пачка определяет тип (у сообщения расширение `name` и `key` должно совпадать). */
      name: string;
      contentType?: string;
    };

/**
 * Файл из Пачки (`files.downloadFile`): тело приходит потоком, пока его не прочитали, в памяти приложения его нет.
 * Прочитать один раз: `body` (например, передать в `uploadFile`), `arrayBuffer()` или `text()`. В `ctx.fetch` поток не
 * передать, тело запроса там строка. Сохранить в файлы приложения без чтения в коде: `saveFile`.
 */
export interface PachcaDownload {
  /** Имя из `Content-Disposition`, пустое, если Пачка его не прислала. */
  name: string;
  contentType: string;
  /** Байт, `null` у зашифрованных файлов (Пачка не сообщает размер заранее). */
  size: number | null;
  body: ReadableStream<Uint8Array>;
  arrayBuffer(): Promise<ArrayBuffer>;
  text(): Promise<string>;
}

/** Файл Пачки, сохранённый в файлы приложения (`saveFile`). */
export interface PachcaSavedFile {
  /** uuid файла приложения: в поле `v.file()`, в `ctx.files.url`. */
  id: FileId;
  name: string;
  size: number;
  contentType: string;
}

/** Методы платформы для файлов на каждой стороне: загрузка в Пачку и сохранение вложения в файлы приложения. */
export interface PachcaFileMethods {
  /**
   * Загружает файл в Пачку и возвращает описание для поля `files` сообщения:
   * `messages.createMessage({ body: { message: { …, files: [file] } } })`. Нужен скоуп `uploads:write`. Аргумент — байты
   * с именем или uuid файла приложения (`PachcaFileInput`), uuid только при `files` в объявлении. У файла приложения права проверяйте сами.
   * После `const meta = await ctx.files.metadata(id)` проверьте `meta.isOk()` и владельца в `meta.value?.owner`.
   * При отказе платформы в `err` придёт код `platform_…`, при отказе Пачки — `PachcaError`.
   */
  uploadFile(file: PachcaFileInput): ResultAsync<PachcaUploadedFile, PachcaError | AppFailure>;
  /**
   * Скачивает вложение Пачки (`id` из поля `id` вложения, `target` как у `files.downloadFile`) прямо в файлы приложения
   * и возвращает uuid нового файла: дальше `ctx.files.url(id)` или поле `v.file()`. Нужен скоуп `files:read` и `files: "write"`, в коде
   * приложения содержимое не появляется. Владелец файла это `ctx.actor` вызова (в задании и вебхуке без владельца), лимиты и
   * квота как у файлов приложения (`platform_file_too_large`, `platform_quota_exceeded`). Отказ Пачки (`confidential_download_denied`…)
   * это `PachcaError`.
   */
  saveFile(args: { id: number; target?: "pdf_preview" | "pdf_first_page" | "thumb" | "image"; name?: string }): ResultAsync<PachcaSavedFile, PachcaError | AppFailure>;
}

/** Байты из кода с именем: загрузка в Пачку без файлов приложения. */
export type PachcaBytesInput = Exclude<PachcaFileInput, string>;
/** Файл приложения без `files` в объявлении: вызов не компилируется, текст ошибки говорит, что добавить. */
type FilesRequired<Level extends string> = (filesRequired: `добавьте files: "${Level}" в объявление функции`) => never;
type HasFiles<Files> = [Files] extends [never] ? false : [Files] extends ["read" | "write"] ? true : false;
type WritesFiles<Files> = [Files] extends [never] ? false : [Files] extends ["write"] ? true : false;
/** `uploadFile`: uuid файла приложения только при `files` в объявлении, иначе только байты из кода. */
type UploadOf<Files> = HasFiles<Files> extends true ? PachcaFileMethods["uploadFile"] : (file: PachcaBytesInput) => ResultAsync<PachcaUploadedFile, PachcaError | AppFailure>;

/**
 * Методы файлов со скоупами: без скоупа `stub` оставляет заглушку с подсказкой, `pick` убирает метод. Файл приложения
 * они трогают только по `files` объявления: `uploadFile(uuid)` читает его (`files: "read"`), `saveFile` пишет (`files: "write"`).
 */
export type SideFilesOf<Scopes extends string, Side extends "bot" | "user", Mode extends "stub" | "pick" = "stub", Files = never> = Mode extends "stub"
  ? {
      uploadFile: ["uploads:write"] extends [Scopes] ? UploadOf<Files> : ScopeRequired<"uploads:write", Side>;
      saveFile: ["files:read"] extends [Scopes]
        ? WritesFiles<Files> extends true ? PachcaFileMethods["saveFile"] : FilesRequired<"write">
        : ScopeRequired<"files:read", Side>;
    }
  : (["uploads:write"] extends [Scopes] ? { uploadFile: UploadOf<Files> } : {}) &
      (["files:read"] extends [Scopes] ? (WritesFiles<Files> extends true ? Pick<PachcaFileMethods, "saveFile"> : {}) : {});

/** Ответ Пачки с ошибкой: `status` HTTP, `code` из тела (`insufficient_scope`, `not_found`, `role_forbidden`…). */
export class PachcaError extends Error {
  readonly status: number;
  readonly code: string;
  readonly body: unknown;
  readonly retryAfter?: number;
  constructor(status: number, code: string, message: string, body: unknown, retryAfter?: number) {
    super(message);
    this.name = "PachcaError";
    this.status = status;
    this.code = code;
    this.body = body;
    this.retryAfter = retryAfter;
  }
}
