import type { MutationResult } from "./jobs.js";
import type { FileId, FunctionRef, Id, UploadSession } from "./server.js";

export type { FileId, FunctionRef, Id, UploadSession };
export type { JobId, JobsApi, JobState, JobStatus, MutationResult } from "./jobs.js";
export { PROTOCOL } from "./protocol.js";
export { browserAllows, defineBrowser, type Browser, type BrowserUrl } from "./browser.js";
export { defineDevice, DEVICE_NAMES, type Device, type DeviceName } from "./device.js";

/**
 * Ошибка вызова функции: `code` и `status` из `AppError` на сервере, `connection_lost`, `launch_required`, `version_changed`
 * (загружена новая версия, документ устарел), `access_changed` (изменился доступ сотрудника, нужен перезапуск) и другие.
 */
export interface FunctionError extends Error {
  readonly name: "FunctionError";
  readonly status: number;
  readonly code: string;
}

/** Локальное представление запросов для оптимистичного значения: читать и подменять можно только живые запросы. */
export interface OptimisticStore {
  getQuery<A, R>(ref: FunctionRef<"query", A, R>, args: A): R | undefined;
  setQuery<A, R>(ref: FunctionRef<"query", A, R>, args: A, value: R): void;
}

/** `outdated`: загружена новая версия приложения, этот документ больше не соединяется. Хост предлагает человеку открыть новую. */
export type ConnectionStatus = "live" | "reconnecting" | "outdated";

/**
 * Описание файла, которое `pachca.files.upload` и `pachca.download` передают функции загрузки. Байтов в нём нет: они идут
 * отдельно, по адресу из сессии.
 */
export interface UploadRequest {
  filename: string;
  size: number;
  contentType: string;
  checksum?: string;
}

/**
 * Функция загрузки: `action` или `mutation` приложения с `files: "write"`, которая принимает `UploadRequest`, проверяет,
 * кому и что можно загружать, и возвращает `ctx.files.generateUploadUrl(...)`. Кто может её вызвать, решают её `callers`
 * и `audiences`, как у любой функции.
 */
export type UploadFunction<A = UploadRequest> = FunctionRef<"action" | "mutation", A, UploadSession> &
  ([UploadRequest] extends [A] ? unknown : { readonly "функция загрузки должна принимать UploadRequest": UploadRequest });

/** Параметры `pachca.files.upload`. */
export interface UploadOptions {
  signal?: AbortSignal;
  /** Процент отправленного, 0..100. */
  onProgress?: (percent: number) => void;
}

/**
 * Ошибка загрузки файла. `code`: `aborted`, `network`, `timeout`, `http` (тогда `status` от хранилища или платформы),
 * `invalid_session` (функция загрузки вернула не сессию `generateUploadUrl`, а у `pachca.download` сессию без
 * `temporary`), `unauthorized`. Отказ функции загрузки (её `AppError`, `caller_forbidden`, `not_in_audience`, лимит файла 413
 * `file_too_large`, квота 422 `quota_exceeded`, частота 429 `rate_limited`) приходит как `FunctionError`.
 */
export interface UploadError extends Error {
  readonly name: "UploadError";
  readonly code: string;
  readonly status: number;
}

/** Параметры `pachca.download` для `Blob`. */
export interface DownloadOptions {
  /** Имя файла в окне скачивания. */
  filename: string;
  /** Отмена загрузки временного файла. */
  signal?: AbortSignal;
  /** Процент загрузки временного файла, 0..100. */
  onProgress?: (percent: number) => void;
}

/** Чем закончилось скачивание: человек скачал файл (`downloaded`) или отказался в окне подтверждения (`cancelled`). */
export type DownloadStatus = "downloaded" | "cancelled";

export interface Files {
  /**
   * Загружает файл и возвращает его uuid для мутации (`v.file()`). Сессию открывает функция загрузки приложения `via`
   * (встроенной нет), затем SDK пробует способы по порядку (`presigned_upload` в хранилище, `upload_url` на origin
   * приложения) и подтверждает загрузку. Записать uuid в документ это отдельная мутация. Хранилище внешнее: хост бакета
   * добавлен в `connect-src`, остальное идёт на origin приложения.
   */
  upload<A>(via: UploadFunction<A>, file: File, options?: UploadOptions): Promise<FileId>;
  /** Класс ошибок загрузки: `error instanceof pachca.files.UploadError`. */
  readonly UploadError: abstract new (...args: never[]) => UploadError;
}

/** Состояние входа сотрудника в сервис (`pachca.connectors.status`). */
export interface ConnectorStatus {
  /** Сотрудник вошёл, и права покрывают те, что приложение объявило в `connector()` текущей версии. */
  readonly connected: boolean;
  /** Администратор настроил коннектор (адреса входа и OAuth-клиент). Без этого войти нельзя: `npx pachca-app connector set <имя>`. */
  readonly configured: boolean;
}

/**
 * Ошибка входа в сервис. `code`: `connector_not_declared` (коннектора с таким именем нет в приложении), `connector_not_configured`
 * (администратор не настроил коннектор), `unauthorized` (нет токена запуска), `http` (прочее, тогда `status` от платформы).
 */
export interface ConnectorError extends Error {
  readonly name: "ConnectorError";
  readonly code: string;
  readonly status: number;
}

/** Вход сотрудника во внешний сервис по OAuth (`connector()` в `server/`). Токен остаётся у платформы, фронт его не видит. */
export interface Connectors {
  /** Вошёл ли сотрудник. После входа в окне сервиса опрашивайте раз в пару секунд: сигнала о входе нет. */
  status(name: string): Promise<ConnectorStatus>;
  /**
   * Адрес страницы входа в сервисе, действует 10 минут. Показывайте его ссылкой `<a href={url} target="_blank">`: окно
   * открывает только клик человека, из кода (`window.open`) оно не откроется. Пачка перед переходом спросит человека, что
   * приложение открывает внешнюю ссылку.
   */
  start(name: string): Promise<string>;
  /** Снять вход сотрудника: токен у платформы стирается. Повторный вход начинается с `start`. */
  disconnect(name: string): Promise<void>;
  /** Класс ошибок: `error instanceof pachca.connectors.ConnectorError`. */
  readonly ConnectorError: abstract new (...args: never[]) => ConnectorError;
}

export interface Pachca {
  /** Разовое чтение запроса. Для экрана, который должен обновляться сам, нужен `subscribe`. */
  query<A, R>(ref: FunctionRef<"query", A, R>, args: A): Promise<R>;
  /**
   * Мутация. Выполняется ровно один раз, даже если связь оборвалась: после переподключения SDK отправит её с тем же
   * номером. Мутации документа применяются в том порядке, в котором вызваны. `optimisticUpdate` показывает ожидаемый
   * результат сразу: он держится, пока сервер не подтвердит запись, и заменяется настоящим значением. Задание (`job`)
   * запускается так же: результат это номер задания, статус читает `_jobs.get`.
   */
  mutation<K extends "mutation" | "job", A, R>(
    ref: FunctionRef<K, A, R>,
    args: A,
    options?: { optimisticUpdate?: (store: OptimisticStore, args: A) => void }
  ): Promise<MutationResult<K, R>>;
  /** Действие выполняется не больше одного раза: при обрыве связи промис отклоняется с кодом `connection_lost`, повтора нет. */
  action<A, R>(ref: FunctionRef<"action", A, R>, args: A): Promise<R>;
  /** Подписка на запрос: `onData` получает текущий результат и каждое изменение. Возвращает отписку. */
  subscribe<A, R>(
    ref: FunctionRef<"query", A, R>,
    args: A,
    onData: (value: R) => void,
    handlers?: { onError?: (error: FunctionError) => void; onStatus?: (status: ConnectionStatus) => void }
  ): () => void;
  /** Файлы приложения: загрузка. Показ (`ctx.files.url`) и сохранение в документ делает сервер. */
  readonly files: Files;
  /**
   * Скачивание файла сотрудником. Фрейм приложения скачивать не может, поэтому скачивает Пачка: она показывает окно с
   * названием приложения, именем и размером файла и после согласия сохраняет файл. Байты идут с origin приложения.
   *
   * - `download(url)`: адрес из `ctx.files.url(id, { download: true })`, файл приложения. Право на него решает функция,
   *   которая выдала адрес. Адрес живёт 10–20 минут, после этого хост отвечает `expired`, и адрес нужно запросить заново.
   * - `download(via, blob, { filename })`: файл, собранный на экране. SDK загружает его временным файлом через функцию
   *   загрузки `via`, которая вызывает `generateUploadUrl({ ..., temporary: true })`, и скачивает по адресу из сессии.
   *   Временный файл живёт час, занимает квоту компании, в документ не сохраняется. Ошибки загрузки как у `files.upload`.
   *
   * Отказ это `FunctionError` с `code`: `host_unsupported` (Пачка не умеет скачивать, сотрудник видит плашку), `bad_url`,
   * `bad_filename`, `busy` (уже открыто другое окно скачивания), `expired`, `not_found`, `download_failed` (скачать не
   * удалось по другой причине).
   */
  download(url: string): Promise<DownloadStatus>;
  download<A>(via: UploadFunction<A>, blob: Blob, options: DownloadOptions): Promise<DownloadStatus>;
  /**
   * Снимок или запись звука силами Пачки. Хост спрашивает человека на своём origin, снимает и отдаёт байты в функцию
   * загрузки `via` (`action` или `mutation` с `files: "write"`). Обратно приходит uuid файла. `kind` это `photo` или `audio`.
   * Показ как у любого файла: `ctx.files.url`. Отказ это `FunctionError` с `code`: `host_unsupported`, `denied`, `cancelled`,
   * `busy`, `capture_failed`. Ошибки загрузки как у `files.upload`.
   */
  capture<A>(via: UploadFunction<A>, options: { kind: "photo" | "audio" }): Promise<FileId>;
  /**
   * Место устройства силами Пачки. Хост спрашивает человека и возвращает координаты в градусах и точность в метрах.
   * Файла нет. Отказ тот же, что у `capture`.
   */
  locate(): Promise<{ latitude: number; longitude: number; accuracy: number }>;
  /** Класс ошибок вызова: `error instanceof pachca.FunctionError`. */
  readonly FunctionError: abstract new (...args: never[]) => FunctionError;
  /** Вход сотрудника во внешние сервисы приложения (`connector()` в `server/`). */
  readonly connectors: Connectors;
}

declare global {
  /** Клиентский SDK Пачки. Подставляется платформой, неизменяемый. */
  const pachca: Pachca;
  interface Window {
    readonly pachca: Pachca;
  }
}
