import { useState, type ImgHTMLAttributes, type SyntheticEvent } from "react";

// Адрес файла приложения из ctx.files.url: /_files/<uuid>?exp=<секунды>&sig=…. Он меняется с каждым окном подписи, а кэш
// браузера ищет картинку по полному адресу. Поэтому для одного файла держим адрес, пока он действует: картинка на экране
// не перекачивается, новый показ того же файла берёт её из кэша браузера.
const FILE = /\/_files\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:\?|$)/;
/** Адрес, которому осталось меньше этого, считается истёкшим: картинка может не успеть загрузиться. */
const MARGIN_MS = 30_000;

type Signed = { readonly uuid: string; readonly url: string; readonly exp: number };

/** Последний показанный адрес каждого файла. Общий для всех картинок документа. */
const shown = new Map<string, Signed>();

const parse = (url: string): Signed | null => {
  const m = FILE.exec(url);
  if (!m) return null;
  const exp = Number(new URL(url, "http://x/").searchParams.get("exp"));
  return Number.isFinite(exp) && exp > 0 ? { uuid: m[1]!, url, exp: exp * 1000 } : null;
};
const alive = (s: Signed) => s.exp - Date.now() > MARGIN_MS;

/** Адрес для нового показа: прошлый, пока действует, иначе свежий из запроса. */
const pick = (fresh: Signed): string => {
  const prev = shown.get(fresh.uuid);
  if (prev && alive(prev)) return prev.url;
  shown.set(fresh.uuid, fresh);
  return fresh.url;
};

/** Свойства `<img>` от `useFileSrc`: `src` и `onError`, который берёт свежий адрес, если показанный истёк. */
export interface FileSrc {
  readonly src: string | undefined;
  /** `true`, если переключил на свежий адрес; `false`, если свежего нет и картинка действительно не загрузилась. */
  readonly onError: (event?: SyntheticEvent<HTMLImageElement>) => boolean;
}

/**
 * Адрес файла приложения для `<img>`: `<img {...useFileSrc(note.imageUrl)} />`. Передавайте адрес из `useQuery`, где функция
 * вызвала `ctx.files.url(id)`: платформа сама присылает новый адрес до истечения старого.
 *
 * - Картинка на экране не перекачивается: `src` не меняется, когда запрос прислал новый адрес того же файла.
 * - Новый показ того же файла берёт прошлый адрес, пока он действует, и браузер находит картинку в кэше.
 * - Ошибка загрузки (адрес истёк, пока картинка грузилась) переключает на последний адрес из запроса.
 * - Не загрузилась, а свежего адреса ещё не было: следующий адрес того же файла из запроса пробуется сам.
 *
 * Другой файл показывается сразу. Адрес не из `ctx.files.url` (статика, `data:`) отдаётся как есть.
 */
export function useFileSrc(url: string | null | undefined): FileSrc {
  const fresh = url ? parse(url) : null;
  const [state, setState] = useState<{ key: string | null; src: string | undefined; failed?: boolean }>(() => ({
    key: fresh?.uuid ?? url ?? null,
    src: fresh ? pick(fresh) : (url ?? undefined),
  }));
  const key = fresh?.uuid ?? url ?? null;
  let current = state;
  if (key !== state.key) {
    current = { key, src: fresh ? pick(fresh) : (url ?? undefined) };
    setState(current);
  } else if (state.failed && fresh && fresh.url !== state.src) {
    // Показанный адрес не загрузился, а запрос прислал новый: пробуем его
    shown.set(fresh.uuid, fresh);
    current = { key, src: fresh.url };
    setState(current);
  }
  const onError = () => {
    if (!fresh || current.src === fresh.url) {
      if (!current.failed) setState({ ...current, failed: true });
      return false;
    }
    shown.set(fresh.uuid, fresh);
    setState({ key, src: fresh.url });
    return true;
  };
  return { src: current.src, onError };
}

/** Свойства `FileImage`: как у `<img>`, `src` это адрес из `ctx.files.url`. */
export interface FileImageProps extends Omit<ImgHTMLAttributes<HTMLImageElement>, "src"> {
  readonly src: string | null | undefined;
}

/** `<img>` для файла приложения: `<FileImage src={note.imageUrl} alt="" />`. Адрес держит, как `useFileSrc`: новый адрес того же файла не перекачивает картинку. */
export function FileImage({ src, onError, ...rest }: FileImageProps) {
  const file = useFileSrc(src);
  if (!file.src) return null;
  return (
    <img
      {...rest}
      src={file.src}
      onError={(e) => {
        file.onError(e);
        onError?.(e);
      }}
    />
  );
}
