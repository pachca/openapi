// Что и как показывает Lightbox, кроме картинок. Платформа запрещает фреймы по адресу и отдаёт видео, звук и SVG без типа,
// поэтому файл читается `fetch`: медиа играет из Blob с типом по расширению, текст и HTML берутся строкой.
import { useEffect, useState, useSyncExternalStore } from "react";
import { Button } from "../Button.js";
import { CodeBlock } from "../CodeBlock.js";
import { Icon } from "../Icon.js";
import type { LightboxFile, LightboxKind } from "../Lightbox.js";
import { Markdown } from "../Markdown.js";
import { Spinner } from "../Spinner.js";
import { cx } from "./cx.js";

// Тема окна для документа HTML, как HtmlPreviewFrame.tsx веба: prefers-color-scheme во фрейме показал бы тему системы
const readDark = () => {
  const theme = document.documentElement.getAttribute("data-pachca-theme");
  if (theme) return theme === "dark";
  return typeof matchMedia === "function" && matchMedia("(prefers-color-scheme: dark)").matches;
};
const subscribeTheme = (onChange: () => void) => {
  if (typeof MutationObserver === "undefined") return () => {};
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-pachca-theme"] });
  return () => observer.disconnect();
};

/** Тема Пачки атрибутом `data-pachca-theme` у `<html>` документа, как withPreviewTheme в legacy/lib/sanitize-html.ts:141. Перекраситься документ решает сам: свои цвета и `color-scheme: dark` под `[data-pachca-theme="dark"]`. Без тёмной схемы браузер рисует его на белом, как в вебе (HtmlPreviewFrame.tsx:8). */
export const withTheme = (html: string, dark: boolean) => html.replace(/<html(?=[\s>])/i, `<html data-pachca-theme="${dark ? "dark" : "light"}"`);

// Текстовые файлы больше не показываются, как в TextViewer.tsx веба
const MAX_TEXT = 1024 * 1024;

const EXTENSIONS: Record<Exclude<LightboxKind, "other">, string> = {
  image: "png jpg jpeg gif webp avif bmp svg",
  video: "mp4 webm mov m4v ogv",
  audio: "mp3 wav ogg m4a aac flac opus",
  html: "html htm",
  markdown: "md markdown",
  text: "txt log csv tsv json xml yml yaml toml ini conf env js mjs cjs ts tsx jsx py rb go rs java kt swift c h cpp cs php sh bash zsh sql css scss less vue svelte",
};

const TYPES: Record<string, string> = {
  svg: "image/svg+xml",
  mp4: "video/mp4",
  m4v: "video/mp4",
  webm: "video/webm",
  mov: "video/quicktime",
  ogv: "video/ogg",
  mp3: "audio/mpeg",
  wav: "audio/wav",
  ogg: "audio/ogg",
  opus: "audio/ogg",
  m4a: "audio/mp4",
  aac: "audio/aac",
  flac: "audio/flac",
};

/** Расширение с буквой: «2026.12» в названии картинки расширением не считается */
function extensionOf(name: string): string | undefined {
  const found = /\.([a-z0-9]{1,8})$/i.exec(name.split(/[?#]/)[0]!)?.[1];
  return found && /[a-z]/i.test(found) ? found.toLowerCase() : undefined;
}

export const fileExtension = (file: LightboxFile) => extensionOf(file.name) ?? extensionOf(file.src);

/** Чем показать файл: `kind`, иначе расширение имени и адреса. Без расширения это картинка, незнакомое расширение без превью. */
export function kindOf(file: LightboxFile): LightboxKind {
  if (file.kind) return file.kind;
  const extension = fileExtension(file);
  if (!extension) return "image";
  const known = (Object.keys(EXTENSIONS) as (keyof typeof EXTENSIONS)[]).find((kind) => EXTENSIONS[kind].split(" ").includes(extension));
  return known ?? "other";
}

type Remote = { status: "loading" | "failed" | "large" } | { status: "ready"; value: string };

/** Файл по адресу: строкой или адресом Blob с нужным типом. Без `src` ничего не читает. */
export function useRemote(src: string | null, as: "text" | "url", type?: string): Remote {
  const [state, setState] = useState<{ src: string; remote: Remote }>();
  // Адрес blob: и data: уже готов, а fetch к нему политика платформы не пускает
  const ready = as === "url" && !!src && /^(blob|data):/.test(src);
  useEffect(() => {
    if (!src || ready) return;
    const abort = new AbortController();
    let made: string | undefined;
    const done = (remote: Remote) => !abort.signal.aborted && setState({ src, remote });
    void (async () => {
      try {
        const response = await fetch(src, { signal: abort.signal });
        if (!response.ok) return done({ status: "failed" });
        if (as === "text" && Number(response.headers.get("content-length")) > MAX_TEXT) return done({ status: "large" });
        const blob = await response.blob();
        if (as === "text") return done(blob.size > MAX_TEXT ? { status: "large" } : { status: "ready", value: await blob.text() });
        if (abort.signal.aborted) return;
        made = URL.createObjectURL(type ? new Blob([blob], { type }) : blob);
        done({ status: "ready", value: made });
      } catch {
        done({ status: "failed" });
      }
    })();
    return () => {
      abort.abort();
      if (made) URL.revokeObjectURL(made);
      setState(undefined);
    };
  }, [src, as, type, ready]);
  if (ready) return { status: "ready", value: src };
  return state && state.src === src ? state.remote : { status: "loading" };
}

export const mimeOf = (file: LightboxFile) => TYPES[fileExtension(file) ?? ""];

/** Плашка вместо содержимого, как «Этот файл без превью» в вебе. */
export function NoPreview({ title, onDownload }: { title: string; onDownload?: (() => unknown) | undefined }) {
  return (
    <div className="pui-lightbox-none">
      <Icon name="file-text" size={28} />
      <p className="pui-lightbox-none-title">{title}</p>
      {onDownload && (
        <>
          <p className="pui-lightbox-none-hint">Скачайте его, чтобы посмотреть содержимое</p>
          <Button icon="download" onClick={() => onDownload()}>
            Скачать файл
          </Button>
        </>
      )}
    </div>
  );
}

const pretty = (code: string) => {
  try {
    return JSON.stringify(JSON.parse(code), null, 2);
  } catch {
    return code;
  }
};

/** Всё, что не картинка. */
export function FileView({ file, kind, onExpired, onDownload }: { file: LightboxFile; kind: Exclude<LightboxKind, "image">; onExpired?: () => boolean; onDownload?: (() => unknown) | undefined }) {
  const media = kind === "video" || kind === "audio";
  const text = kind === "html" || kind === "markdown" || kind === "text";
  const remote = useRemote(media || text ? file.src : null, media ? "url" : "text", media ? (mimeOf(file) ?? (kind === "video" ? "video/mp4" : "audio/mpeg")) : undefined);
  const [broken, setBroken] = useState(false);
  const dark = useSyncExternalStore(subscribeTheme, readDark, () => false);
  // Не прочитался по истёкшему адресу: просмотр берёт свежий, и FileView начинается заново с новым ключом
  useEffect(() => {
    if (remote.status === "failed") onExpired?.();
  }, [remote.status]);

  if (kind === "other") return <NoPreview title="Этот файл без превью" onDownload={onDownload} />;
  if (broken || remote.status === "failed") return <NoPreview title="Не удалось открыть файл" onDownload={onDownload} />;
  if (remote.status === "large") return <NoPreview title="Файл слишком большой для просмотра" onDownload={onDownload} />;
  if (remote.status !== "ready") return <Spinner />;

  if (kind === "video") return <video className="pui-lightbox-video" src={remote.value} aria-label={file.name} controls playsInline onError={() => setBroken(true)} />;
  if (kind === "audio") return <audio className="pui-lightbox-audio" src={remote.value} aria-label={file.name} controls onError={() => setBroken(true)} />;
  // Пустой sandbox: скрипты, формы и переходы документа не работают, стили и картинки data: и с хостов browser.ts видны.
  // Картинку по адресу приложения Safari показывает, а Chrome нет: у документа без своего origin 'self' не совпадает.
  // allow-scripts и allow-same-origin добавлять нельзя: вместе они снимают песочницу
  // Документ без своего фона в тёмной теме браузер рисует на белом холсте, до загрузки виден фон Пачки, как в вебе
  if (kind === "html") return <iframe className="pui-lightbox-frame" data-dark={dark || undefined} title={file.name} sandbox="" srcDoc={withTheme(remote.value, dark)} />;
  const extension = fileExtension(file);
  return (
    <div className={cx("pui-lightbox-sheet", kind === "text" && "pui-lightbox-sheet-code")} tabIndex={0}>
      {kind === "markdown" ? (
        <Markdown text={remote.value} />
      ) : (
        <CodeBlock code={extension === "json" ? pretty(remote.value) : remote.value} language={!extension || extension === "txt" || extension === "log" ? "text" : extension} label={file.name} />
      )}
    </div>
  );
}
