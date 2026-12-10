import { useEffect, useLayoutEffect, useRef, useState, type DragEvent } from "react";
import { isFunctionError } from "../index.js";
import { Button } from "./Button.js";
import { Icon } from "./Icon.js";
import { Spinner } from "./Spinner.js";
import { errorText } from "./errorText.js";
import type { Base } from "./internal/base.js";
import { runReported, useBusy } from "./internal/busy.js";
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
   * Загрузить сразу, как выбрали. Вернули промис: поле покажет загрузку, после неё уберёт файлы из списка, а при отказе предложит
   * повторить. `progress(file)` передайте в `onProgress` у `pachca.files.upload`: строка файла покажет процент рядом с размером,
   * «45% · 2.3 МБ», как в вебе Пачки
   */
  onFiles?: (files: File[], progress: (file: File) => (percent: number) => void) => unknown;
  /** Что принимать: `".pdf,.docx"`, `"image/*"` */
  accept?: string;
  /** Можно несколько файлов */
  multiple?: boolean;
  /** Предел размера одного файла в байтах: `10 * 1024 * 1024` это 10 МБ. Больший файл поле не возьмёт */
  maxSize?: number;
  /** Имя поля, его передаёт `form.field` */
  name?: string;
}

/** Поле для файлов: перетащить или выбрать. На телефоне перетаскивания нет: нажатие на поле предлагает фото, камеру или файл. Само проверяет размер и вид, показывает выбранное и даёт убрать. */
export function FileInput({
  value,
  onChange,
  onFiles,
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
  const [failed, setFailed] = useState<string>();
  const [over, setOver] = useState(false);
  // Ход загрузки по файлам: отчёты прошлой загрузки сюда уже не пишут
  const [percents, setPercents] = useState<ReadonlyMap<File, number>>(new Map());
  const batch = useRef(0);
  // На телефоне файл не перетащить: вся область открывает выбор фото, камеры или файла
  const [touch] = useState(isTouch);
  const [busy, run] = useBusy((error) => {
    console.error(error);
    setFailed(isFunctionError(error) ? errorText(error) : "Не загрузился");
  });
  const input = useRef<HTMLInputElement>(null);
  const files = value ?? own;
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

  const keep = (next: File[]) => {
    setFailed(undefined);
    setOwn(next);
    if (onChange) runReported(() => onChange(next));
  };
  const send = (next: File[]) => {
    if (!onFiles) return;
    let uploaded = false;
    let mine = 0;
    const progress = (file: File) => (percent: number) => {
      if (mine === 0 || batch.current !== mine) return;
      const value = Math.min(100, Math.max(0, Math.round(percent)));
      setPercents((prev) => (prev.get(file) === value ? prev : new Map(prev).set(file, value)));
    };
    void run(() => {
      mine = ++batch.current;
      setFailed(undefined);
      setPercents(new Map());
      const result = onFiles(next, progress);
      uploaded = typeof (result as { then?: unknown } | null | undefined)?.then === "function";
      return result;
    }).then((ok) => {
      if (mine === 0) return; // загрузка уже шла: этот запуск не начался
      if (batch.current === mine) batch.current++;
      setPercents(new Map());
      if (ok && uploaded) keep([]);
    });
  };
  const add = (picked: File[]) => {
    if (busy || field.disabled || picked.length === 0) return;
    const good = picked.filter((file) => accepts(file, accept) && !(maxSize && file.size > maxSize));
    const bad = picked.find((file) => !good.includes(file));
    setRefused(bad && refusal(bad, accept, maxSize, picked.length > 1));
    if (good.length === 0) return;
    const next = multiple ? [...files, ...good] : good.slice(0, 1);
    keep(next);
    send(next);
  };
  const remove = (file: File) => {
    const next = files.filter((one) => one !== file);
    keep(next);
    if (!busy && onFiles && failed === undefined) send(next);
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
            busy={busy}
            percent={percents.get(file)}
            failed={failed}
            onRetry={() => send(files)}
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
            <Button id={controlId} className="pui-files-add" size="sm" icon="plus" disabled={field.disabled || busy} onClick={pick}>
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
  busy: boolean;
  percent: number | undefined;
  failed: string | undefined;
  onRetry: () => void;
  onRemove: () => void;
}

function FileRow({ file, busy, percent, failed, onRetry, onRemove }: FileRowProps) {
  const { kind, icon } = kindOf(file);
  return (
    <div className="pui-file" data-kind={kind}>
      <span className="pui-file-tile">{busy ? <Spinner size={20} /> : <Icon name={icon} />}</span>
      <span className="pui-file-text">
        <span className="pui-file-name" title={file.name}>
          {file.name}
        </span>
        {failed && !busy ? (
          <span className="pui-file-failed" role="alert">
            {failed}{" "}
            <button type="button" onClick={onRetry}>
              Повторить загрузку
            </button>
          </span>
        ) : (
          <span className="pui-file-size">{busy && percent !== undefined ? `${percent}% · ${sizeText(file.size)}` : sizeText(file.size)}</span>
        )}
      </span>
      <button type="button" className="pui-icon-button" aria-label={`Убрать ${file.name}`} disabled={busy} onClick={onRemove}>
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
