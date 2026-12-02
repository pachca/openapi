import type { IconName } from "../icons.js";

/** «512 Б», «3.5 КБ», «1.2 МБ» */
export function sizeText(bytes: number): string {
  const units = ["Б", "КБ", "МБ", "ГБ"];
  let size = bytes;
  let unit = 0;
  while (size >= 1024 && unit < units.length - 1) {
    size /= 1024;
    unit += 1;
  }
  return `${unit === 0 ? size : Number(size.toFixed(1))}\u00a0${units[unit]}`;
}

/** Подходит ли файл под `accept`: «.pdf,image/*». Перетащенные файлы браузер сам не проверяет. */
export function accepts(file: File, accept: string | undefined): boolean {
  const rules = (accept ?? "").split(",").map((rule) => rule.trim().toLowerCase()).filter(Boolean);
  if (rules.length === 0) return true;
  const name = file.name.toLowerCase();
  const type = file.type.toLowerCase();
  return rules.some((rule) =>
    rule.startsWith(".") ? name.endsWith(rule) : rule.endsWith("/*") ? type.startsWith(rule.slice(0, -1)) : type === rule
  );
}

const GROUPS: Record<string, string> = { "image/*": "картинки", "video/*": "видео", "audio/*": "аудио", "text/*": "текст" };

/** «.zip», «картинки, .pdf» */
export const acceptText = (accept: string): string =>
  accept
    .split(",")
    .map((rule) => rule.trim())
    .filter(Boolean)
    .map((rule) => GROUPS[rule] ?? (/\/\w+$/.test(rule) ? `.${rule.split("/")[1]}` : rule))
    .join(", ");

const KINDS: [kind: string, icon: IconName, names: string][] = [
  ["image", "image", "png jpg jpeg gif webp svg heic bmp tiff"],
  ["word", "file-text", "doc docx odt pages"],
  ["excel", "table-2", "xls xlsx csv ods numbers"],
  ["powerpoint", "chart-pie", "ppt pptx odp key"],
  ["pdf", "file-text", "pdf"],
  ["video", "video", "mp4 mov avi mkv webm"],
  ["audio", "mic", "mp3 wav ogg m4a flac"],
  ["text", "file-text", "txt rtf log"],
  ["archive", "archive", "zip rar 7z tar gz"],
  ["data", "file-text", "json xml yaml yml sql"],
  ["html", "globe", "html htm"],
  ["markdown", "file-text", "md"],
];

/** Значок и цвет плитки по расширению. */
export function kindOf(file: File): { kind: string; icon: IconName } {
  const extension = /\.([^.]+)$/.exec(file.name)?.[1]?.toLowerCase() ?? "";
  const found = KINDS.find(([, , names]) => names.split(" ").includes(extension)) ?? KINDS.find(([kind]) => file.type.startsWith(`${kind}/`));
  return found ? { kind: found[0], icon: found[1] } : { kind: "other", icon: "file" };
}
