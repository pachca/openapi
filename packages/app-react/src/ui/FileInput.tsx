import { useEffect, useLayoutEffect, useRef, useState, type DragEvent } from "react";
import { isFunctionError } from "../index.js";
import { Button } from "./Button.js";
import { Icon } from "./Icon.js";
import { Spinner } from "./Spinner.js";
import { errorText } from "./errorText.js";
import type { Base } from "./internal/base.js";
import { isPromise, runReported } from "./internal/busy.js";
import { cx } from "./internal/cx.js";
import { accepts, acceptText, kindOf, sizeText } from "./internal/files.js";
import { FieldFrame, useField, type FieldBase } from "./internal/field.js";
import { isTouch } from "./internal/touch.js";

export interface FileInputProps extends FieldBase, Base<HTMLDivElement> {
  /** Выбранные файлы, если их хранит форма. Без `value` поле хранит их само */
  value?: File[];
  /** Список выбранных поменялся: добавили или убрали файл. Нужен вместе с `value` */
  onChange?: (files: File[]) => unknown;
  /**
   * Загрузить файл сразу, как выбрали: вызывается на каждый файл отдельно, как вложения в вебе Пачки. Второй аргумент передайте
   * третьим в `pachca.files.upload(api.<модуль>.upload, file, upload)`: в `onProgress` строка файла покажет процент рядом с размером, «45% · 2.3 МБ», а крестик
   * отменит загрузку этого файла через `signal`, остальные продолжатся. Вернули промис: пока он идёт, в строке кружок, после
   * успеха строка уходит, отказ остаётся в строке с «Повторить загрузку». Отказ после отмены не показывается
   */
  onFile?: (file: File, upload: FileUpload) => unknown;
  /** Что принимать: `".pdf,.docx"`, `"image/*"` */
  accept?: string;
  /** Можно несколько файлов */
  multiple?: boolean;
  /** Предел размера одного файла в байтах: `10 * 1024 * 1024` это 10 МБ. Больший файл поле не возьмёт */
  maxSize?: number;
  /** Имя поля, его передаёт `form.field` */
  name?: string;
}

/** Что `FileInput` даёт обработчику `onFile` для одного файла: это и параметры `pachca.files.upload` */
export interface FileUpload {
  /** Отменяется крестиком в строке файла или когда поле ушло с экрана */
  signal: AbortSignal;
  /** Сколько процентов загружено, от 0 до 100 */
  onProgress: (percent: number) => void;
}

/** Загрузка одного файла: процент, пока идёт, или отказ */
interface Upload {
  controller: AbortController;
  percent?: number;
  error?: string;
}

/** Поле для файлов: перетащить или выбрать. На телефоне перетаскивания нет: нажатие на поле предлагает фото, камеру или файл. Само проверяет размер и вид, показывает выбранное и даёт убрать. */
export function FileInput({
  value,
  onChange,
  onFile,
  accept,
  multiple = false,
  maxSize,
  name,
  className,
  style,
  id,
  ref,
  ...field
}: FileInputProps) {
  const [own, setOwn] = useState<File[]>([]);
  const [refused, setRefused] = useState<string>();
  const [over, setOver] = useState(false);
  // Загрузки по файлам, как в вебе (MessageUploads.tsx: свой AbortController у каждой): отчёты отменённой и прошлой сюда не пишут
  const [uploads, setUploads] = useState<ReadonlyMap<File, Upload>>(new Map());
  const live = useRef(new Set<AbortController>());
  // На телефоне файл не перетащить: вся область открывает выбор фото, камеры или файла
  const [touch] = useState(isTouch);
  const input = useRef<HTMLInputElement>(null);
  const files = value ?? own;
  // Загрузка кончается позже отрисовки: убирать файл из списка надо из последнего списка, а не из того, что был при выборе
  const latest = useRef(files);
  latest.current = files;
  const toZone = useRef(false);
  const missing = !!field.required && files.length === 0;
  const shown = { ...field, error: field.error || refused };
  const ids = useField(shown, id);
  const { id: controlId, "aria-describedby": described } = ids.control;

  useLayoutEffect(() => input.current?.setCustomValidity(missing ? "Пожалуйста, выберите файл" : ""), [missing]);

  // Строка с крестиком ушла вместе с фокусом: дальше с клавиатуры выбирают файл заново
  useEffect(() => {
    if (toZone.current) document.getElementById(controlId)?.focus();
    toZone.current = false;
  }, [files, controlId]);

  // Файл, брошенный мимо, браузер открыл бы вместо приложения
  useEffect(() => {
    const stop = (event: globalThis.DragEvent) => {
      if (event.defaultPrevented || !event.dataTransfer?.types.includes("Files")) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = "none";
    };
    window.addEventListener("dragover", stop);
    window.addEventListener("drop", stop);
    return () => {
      window.removeEventListener("dragover", stop);
      window.removeEventListener("drop", stop);
    };
  }, []);

  // Поле ушло с экрана: его загрузки никто не покажет, их отменяет и веб (MessageUploads.tsx:417-421)
  useEffect(() => {
    const running = live.current;
    return () => {
      for (const controller of running) controller.abort();
      running.clear();
    };
  }, []);

  const keep = (next: File[]) => {
    latest.current = next; // две загрузки, кончившиеся разом, убирают каждая свой файл из уже убавленного списка
    setOwn(next);
    if (onChange) runReported(() => onChange(next));
  };
  const change = (file: File, update: (upload: Upload) => Upload | undefined, controller: AbortController) =>
    setUploads((prev) => {
      const upload = prev.get(file);
      if (!upload || upload.controller !== controller) return prev;
      const next = new Map(prev);
      const changed = update(upload);
      if (changed) next.set(file, changed);
      else next.delete(file);
      return next;
    });
  const start = (file: File) => {
    if (!onFile) return;
    uploads.get(file)?.controller.abort();
    const controller = new AbortController();
    const { signal } = controller;
    const onProgress = (percent: number) => {
      if (signal.aborted) return;
      const value = Math.min(100, Math.max(0, Math.round(percent)));
      change(file, (upload) => (upload.percent === value ? upload : { ...upload, percent: value }), controller);
    };
    let result: unknown;
    try {
      result = onFile(file, { signal, onProgress });
    } catch (error) {
      result = Promise.reject(error);
    }
    // Без промиса загрузку не видно: файл остаётся в списке, как выбранный
    if (!isPromise(result)) return;
    live.current.add(controller);
    setUploads((prev) => new Map(prev).set(file, { controller }));
    Promise.resolve(result).then(
      () => {
        live.current.delete(controller);
        if (signal.aborted) return;
        change(file, () => undefined, controller);
        keep(latest.current.filter((one) => one !== file));
      },
      (error: unknown) => {
        live.current.delete(controller);
        if (signal.aborted) return; // отменили крестиком: это не отказ
        console.error(error);
        const text = isFunctionError(error) ? errorText(error) : "Не загрузился";
        change(file, (upload) => ({ controller: upload.controller, error: text }), controller);
      }
    );
  };
  const add = (picked: File[]) => {
    if (field.disabled || picked.length === 0) return;
    const good = picked.filter((file) => accepts(file, accept) && !(maxSize && file.size > maxSize));
    const bad = picked.find((file) => !good.includes(file));
    setRefused(bad && refusal(bad, accept, maxSize, picked.length > 1));
    if (good.length === 0) return;
    const next = multiple ? [...latest.current, ...good] : good.slice(0, 1);
    // Один файл заменяет прежний: его загрузка больше не нужна
    if (!multiple) for (const file of latest.current) cancel(file);
    keep(next);
    for (const file of next.filter((one) => good.includes(one))) start(file);
  };
  const cancel = (file: File) => {
    const upload = uploads.get(file);
    if (!upload) return;
    upload.controller.abort();
    live.current.delete(upload.controller);
    change(file, () => undefined, upload.controller);
  };
  const remove = (file: File) => {
    cancel(file);
    keep(latest.current.filter((one) => one !== file));
    toZone.current = true;
  };
  const pick = () => input.current?.click();
  const drop = {
    onDragOver: (event: DragEvent) => {
      if (field.disabled || !event.dataTransfer.types.includes("Files")) return;
      event.preventDefault();
      setOver(true);
    },
    onDragLeave: (event: DragEvent) => {
      if (!(event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget))) setOver(false);
    },
    onDrop: (event: DragEvent) => {
      event.preventDefault();
      setOver(false);
      add([...event.dataTransfer.files]);
    },
  };
  const limits = [accept && `Формат: ${acceptText(accept)}`, maxSize && `До ${sizeText(maxSize)}`].filter(Boolean).join(". ");

  return (
    <FieldFrame {...shown} ids={ids} group className={className} style={style}>
      <div ref={ref} className={cx("pui-files", over && files.length > 0 && "pui-files-over")} {...drop}>
        {files.map((file, i) => (
          <FileRow
            key={`${file.name}-${file.size}-${file.lastModified}-${i}`}
            file={file}
            upload={uploads.get(file)}
            onRetry={() => start(file)}
            onRemove={() => remove(file)}
          />
        ))}
        {files.length === 0 ? (
          <button
            id={controlId}
            aria-describedby={described}
            type="button"
            className={cx("pui-files-zone", over && "pui-files-zone-over")}
            data-invalid={ids.error ? true : undefined}
            disabled={field.disabled}
            aria-labelledby={`${ids.labelId} ${controlId}`}
            onClick={pick}
          >
            <Icon name="upload" size={28} />
            <span>{touch ? (multiple ? "Выберите файлы" : "Выберите файл") : multiple ? "Перетащите файлы или выберите" : "Перетащите файл или выберите"}</span>
            {limits && <span className="pui-files-limits">{limits}</span>}
          </button>
        ) : (
          multiple && (
            <Button id={controlId} className="pui-files-add" size="sm" icon="plus" disabled={field.disabled} onClick={pick}>
              Добавить файл
            </Button>
          )
        )}
        <input
          ref={input}
          className="pui-hidden"
          type="file"
          name={name}
          accept={accept}
          multiple={multiple}
          disabled={field.disabled}
          tabIndex={-1}
          aria-hidden="true"
          onFocus={() => document.getElementById(controlId)?.focus()}
          onChange={(event) => {
            const picked = [...(event.target.files ?? [])];
            event.target.value = ""; // тот же файл можно выбрать ещё раз
            add(picked);
          }}
        />
      </div>
    </FieldFrame>
  );
}

interface FileRowProps {
  file: File;
  upload: Upload | undefined;
  onRetry: () => void;
  onRemove: () => void;
}

function FileRow({ file, upload, onRetry, onRemove }: FileRowProps) {
  const { kind, icon } = kindOf(file);
  const busy = upload !== undefined && upload.error === undefined;
  return (
    <div className="pui-file" data-kind={kind} aria-busy={busy || undefined}>
      <span className="pui-file-tile">{busy ? <Spinner size={20} /> : <Icon name={icon} />}</span>
      <span className="pui-file-text">
        <span className="pui-file-name" title={file.name}>
          {file.name}
        </span>
        {upload?.error !== undefined ? (
          <span className="pui-file-failed" role="alert">
            {upload.error}{" "}
            <button type="button" onClick={onRetry}>
              Повторить загрузку
            </button>
          </span>
        ) : (
          <span className="pui-file-size">{busy && upload.percent !== undefined ? `${upload.percent}% · ${sizeText(file.size)}` : sizeText(file.size)}</span>
        )}
      </span>
      {/* Крестик как в вебе (MessageUploads.tsx:1487-1496): пока грузится, отменяет загрузку этого файла, потом убирает его */}
      <button type="button" className="pui-icon-button" aria-label={busy ? `Отменить загрузку ${file.name}` : `Убрать ${file.name}`} onClick={onRemove}>
        <Icon name="x" size={16} />
      </button>
    </div>
  );
}

function refusal(file: File, accept: string | undefined, maxSize: number | undefined, many: boolean): string {
  const name = many ? ` «${file.name}»` : "";
  if (!accepts(file, accept)) return `Файл${name} не подходит. Формат: ${acceptText(accept!)}`;
  return `Файл${name} слишком большой. Максимальный размер\u00a0— ${sizeText(maxSize!)}`;
}
