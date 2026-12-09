// Разбор Markdown в элементы React. HTML не строится вовсе: что бы ни было в тексте, на экран попадает текстом.
// Строчный разбор идёт по индексам за один проход, без регулярных выражений над всем текстом,
// поэтому длинный или нарочно испорченный текст не подвешивает страницу.
import { Fragment, type ReactNode } from "react";
import { CopyButton } from "../CopyButton.js";
import { Icon } from "../Icon.js";
import { runReported } from "./busy.js";
import { cx } from "./cx.js";

type Align = "left" | "center" | "right" | undefined;
interface Item {
  /** `x` отмечен, ` ` не отмечен, без него обычный пункт */
  task?: string;
  c: Block[];
}
type Block =
  | { t: "p"; v: string }
  | { t: "h"; level: number; v: string }
  | { t: "code"; lang: string; v: string }
  | { t: "quote"; c: Block[] }
  | { t: "list"; ordered: boolean; start: number; items: Item[] }
  | { t: "hr" }
  | { t: "table"; align: Align[]; head: string[]; rows: string[][] };
type Inline =
  | string
  | { t: "br" }
  | { t: "code"; v: string }
  | { t: "em" | "strong" | "s"; c: Inline[] }
  | { t: "a"; href: string; title?: string | undefined; c: Inline[] }
  | { t: "mention"; v: string };

/** Глубже стольких уровней списки и цитаты не вкладываются: дальше текст. */
const DEPTH = 8;
const ASCII_PUNCT = "!\"#$%&'()*+,-./:;<=>?@[\\]^_`{|}~";
const SPACE = /\s/u;
const PUNCT = /[\p{P}\p{S}]/u;
const isSpace = (ch: string | undefined) => ch === undefined || SPACE.test(ch);
const isPunct = (ch: string | undefined) => ch !== undefined && PUNCT.test(ch);
const isBlank = (line: string) => line.trim() === "";

/** Ширина отступа строки в колонках, табуляция до следующей кратной четырём. */
function indent(line: string): number {
  let col = 0;
  for (const ch of line) {
    if (ch === " ") col += 1;
    else if (ch === "\t") col += 4 - (col % 4);
    else break;
  }
  return col;
}

/** Убрать столько колонок отступа, сколько есть, но не больше `n`. */
function strip(line: string, n: number): string {
  let col = 0;
  let i = 0;
  while (i < line.length && col < n) {
    if (line[i] === " ") col += 1;
    else if (line[i] === "\t") {
      const width = 4 - (col % 4);
      if (col + width > n) return " ".repeat(col + width - n) + line.slice(i + 1);
      col += width;
    } else break;
    i += 1;
  }
  return line.slice(i);
}

const run = (s: string, at: number, ch: string) => {
  let end = at;
  while (s[end] === ch) end += 1;
  return end - at;
};

// ───────────────────────────── блоки

interface Fence {
  ch: string;
  size: number;
  at: number;
  lang: string;
}
function fenceOf(line: string): Fence | undefined {
  const at = indent(line);
  if (at > 3) return;
  const rest = line.trimStart();
  const ch = rest[0];
  if (ch !== "`" && ch !== "~") return;
  const size = run(rest, 0, ch);
  const info = rest.slice(size).trim();
  if (size < 3 || (ch === "`" && info.includes("`"))) return;
  return { ch, size, at, lang: info.split(/[ \t]/)[0] ?? "" };
}

function headingOf(line: string): { level: number; v: string } | undefined {
  if (indent(line) > 3) return;
  const rest = line.trimStart();
  const level = run(rest, 0, "#");
  if (level < 1 || level > 6 || (rest[level] !== " " && rest[level] !== "\t")) return;
  let v = rest.slice(level).trim();
  let end = v.length;
  while (end > 0 && v[end - 1] === "#") end -= 1;
  if (end < v.length && (end === 0 || v[end - 1] === " " || v[end - 1] === "\t")) v = v.slice(0, end).trim();
  return v ? { level, v } : undefined;
}

function isRule(line: string): boolean {
  if (indent(line) > 3) return false;
  let ch = "";
  let count = 0;
  for (const c of line) {
    if (c === " " || c === "\t") continue;
    if (c !== "-" && c !== "*" && c !== "_") return false;
    if (ch && c !== ch) return false;
    ch = c;
    count += 1;
  }
  return count >= 3;
}

const isQuote = (line: string) => indent(line) <= 3 && line.trimStart().startsWith(">");

interface Marker {
  ordered: boolean;
  /** Знак метки: `-`, `*`, `+`, `.` или `)`. Другой знак начинает новый список */
  kind: string;
  start: number;
  at: number;
  /** Где начинается текст пункта, в колонках */
  width: number;
  rest: string;
}
function markerOf(line: string): Marker | undefined {
  const at = indent(line);
  if (at > 3) return;
  const rest = strip(line, at);
  const number = /^[0-9]{1,9}[.)]/.exec(rest.slice(0, 11))?.[0];
  if (!number && rest[0] !== "-" && rest[0] !== "*" && rest[0] !== "+") return;
  const size = number ? number.length : 1;
  const after = rest.slice(size);
  if (after !== "" && after[0] !== " " && after[0] !== "\t") return;
  const blank = after.trim() === "";
  const gap = blank || indent(after) > 4 ? 1 : indent(after);
  return { ordered: Boolean(number), kind: number ? number.slice(-1) : rest[0]!, start: number ? Number(number.slice(0, -1)) : 1, at, width: at + size + gap, rest: blank ? "" : strip(after, gap) };
}

function cells(line: string): string[] {
  let s = line.trim();
  if (s.startsWith("|")) s = s.slice(1);
  if (s.endsWith("|") && !s.endsWith("\\|")) s = s.slice(0, -1);
  const out: string[] = [];
  let from = 0;
  let cell = "";
  for (let i = 0; i < s.length; i += 1) {
    if (s[i] === "\\" && s[i + 1] === "|") {
      cell += s.slice(from, i) + "|";
      from = i + 2;
      i += 1;
    } else if (s[i] === "|") {
      out.push((cell + s.slice(from, i)).trim());
      cell = "";
      from = i + 1;
    }
  }
  out.push((cell + s.slice(from)).trim());
  return out;
}

function alignsOf(line: string | undefined, count: number): Align[] | undefined {
  if (line === undefined || !line.includes("|") || indent(line) > 3) return;
  const row = cells(line);
  if (row.length !== count) return;
  const out: Align[] = [];
  for (const cell of row) {
    const left = cell.startsWith(":");
    const right = cell.endsWith(":");
    const body = cell.slice(left ? 1 : 0, right ? -1 : undefined);
    if (body === "" || run(body, 0, "-") !== body.length) return;
    out.push(left && right ? "center" : right ? "right" : left ? "left" : undefined);
  }
  return out;
}

const tableAt = (lines: string[], i: number) => {
  const line = lines[i]!;
  return line.includes("|") && indent(line) <= 3 ? alignsOf(lines[i + 1], cells(line).length) : undefined;
};

/** Начинает ли строка свой блок: тогда абзац на ней кончается. */
function interrupts(lines: string[], i: number): boolean {
  const line = lines[i]!;
  const marker = markerOf(line);
  return Boolean(
    fenceOf(line) || headingOf(line) || isRule(line) || isQuote(line) || (marker && marker.rest !== "" && (!marker.ordered || marker.start === 1)) || tableAt(lines, i)
  );
}

function parseBlocks(lines: string[], depth: number): Block[] {
  if (depth >= DEPTH) return lines.some((line) => !isBlank(line)) ? [{ t: "p", v: lines.map((line) => line.trim()).join("\n").trim() }] : [];
  const blocks: Block[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i]!;
    if (isBlank(line)) {
      i += 1;
      continue;
    }
    const fence = fenceOf(line);
    if (fence) {
      const body: string[] = [];
      i += 1;
      while (i < lines.length) {
        const end = fenceOf(lines[i]!);
        if (end && end.ch === fence.ch && end.size >= fence.size && end.lang === "") break;
        body.push(strip(lines[i]!, fence.at));
        i += 1;
      }
      i += 1;
      blocks.push({ t: "code", lang: fence.lang, v: body.join("\n") });
      continue;
    }
    const heading = headingOf(line);
    if (heading) {
      blocks.push({ t: "h", ...heading });
      i += 1;
      continue;
    }
    if (isRule(line)) {
      blocks.push({ t: "hr" });
      i += 1;
      continue;
    }
    if (isQuote(line)) {
      const inner: string[] = [];
      while (i < lines.length && isQuote(lines[i]!)) {
        const rest = lines[i]!.trimStart().slice(1);
        inner.push(rest[0] === " " || rest[0] === "\t" ? rest.slice(1) : rest);
        i += 1;
      }
      blocks.push({ t: "quote", c: parseBlocks(inner, depth + 1) });
      continue;
    }
    const marker = markerOf(line);
    if (marker) {
      i = parseList(lines, i, marker, depth, blocks);
      continue;
    }
    const align = tableAt(lines, i);
    if (align) {
      const head = cells(line);
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length && !isBlank(lines[i]!) && lines[i]!.includes("|") && !interrupts(lines, i)) {
        const row = cells(lines[i]!);
        rows.push(head.map((_, col) => row[col] ?? ""));
        i += 1;
      }
      blocks.push({ t: "table", align, head, rows });
      continue;
    }
    const text = [line.trim()];
    i += 1;
    while (i < lines.length && !isBlank(lines[i]!) && !interrupts(lines, i)) {
      text.push(lines[i]!.trim());
      i += 1;
    }
    blocks.push({ t: "p", v: text.join("\n") });
  }
  return blocks;
}

/** Список: пункты с одним видом метки, вложенное это строки с отступом от метки хотя бы в два пробела. */
function parseList(lines: string[], i: number, first: Marker, depth: number, blocks: Block[]): number {
  const items: Item[] = [];
  const nested = first.at + 2;
  let marker: Marker | undefined = first;
  while (marker && marker.kind === first.kind) {
    const body = [marker.rest];
    const width = marker.width;
    i += 1;
    while (i < lines.length) {
      const line = lines[i]!;
      if (isBlank(line)) {
        let next = i + 1;
        while (next < lines.length && isBlank(lines[next]!)) next += 1;
        if (next >= lines.length || indent(lines[next]!) < nested) break;
        for (; i < next; i += 1) body.push("");
        continue;
      }
      const at = indent(line);
      if (at >= nested) body.push(strip(line, Math.min(at, width)));
      else if (!isBlank(body[body.length - 1]!) && !interrupts(lines, i) && !markerOf(line)) body.push(line.trim());
      else break;
      i += 1;
    }
    let task: string | undefined;
    const head = body[0]!;
    if (/^\[[ xX]\]([ \t]|$)/.test(head.slice(0, 4))) {
      task = head[1] === " " ? " " : "x";
      body[0] = head.slice(3).trimStart();
    }
    items.push({ task, c: parseBlocks(body, depth + 1) });
    let next = i;
    while (next < lines.length && isBlank(lines[next]!)) next += 1;
    marker = next < lines.length && !isRule(lines[next]!) ? markerOf(lines[next]!) : undefined;
    if (!marker || marker.at >= nested || marker.kind !== first.kind) break;
    i = next;
  }
  blocks.push({ t: "list", ordered: first.ordered, start: first.start, items });
  return i;
}

// ───────────────────────────── строка

/** Ссылка только с адресом, который браузер понял сам, и только http, https и mailto. Иначе `null`. */
export function safeHref(raw: string): string | null {
  try {
    const url = new URL(raw.trim());
    return ["http:", "https:", "mailto:"].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

const EMAIL = /^[\w.%+-]+@[\w-]+(?:\.[\w-]+)+$/;
const LOCAL = /[\w.%+-]/;
const NICK = /[A-Za-z0-9_.-]/;
const URL_TAIL = ".,;:!?»\"'*_~";
const unescape = (s: string) => {
  let out = "";
  for (let i = 0; i < s.length; i += 1) {
    if (s[i] === "\\" && ASCII_PUNCT.includes(s[i + 1] ?? " ")) i += 1;
    out += s[i] ?? "";
  }
  return out;
};

/** Адрес и конец ссылки после `](`. Заголовок в кавычках разбирается и не показывается. */
function destination(s: string, at: number): { url: string; end: number } | undefined {
  let i = at;
  while (s[i] === " ") i += 1;
  let url: string;
  if (s[i] === "<") {
    const from = i + 1;
    i = from;
    while (i < s.length && i - from < 2048 && s[i] !== ">" && s[i] !== "<" && s[i] !== "\n") i += 1;
    if (s[i] !== ">") return;
    url = s.slice(from, i);
    i += 1;
  } else {
    const from = i;
    let depth = 0;
    while (i < s.length && i - from < 2048) {
      const c = s[i]!;
      if (c === "\\" && i + 1 < s.length) {
        i += 2;
        continue;
      }
      if (c === " " || c === "\t" || c === "\n") break;
      if (c === "(") depth += 1;
      else if (c === ")") {
        if (depth === 0) break;
        depth -= 1;
      }
      i += 1;
    }
    url = unescape(s.slice(from, i));
  }
  while (s[i] === " " || s[i] === "\t") i += 1;
  const quote = s[i] === "(" ? ")" : s[i] === '"' || s[i] === "'" ? s[i] : undefined;
  if (quote) {
    const from = i + 1;
    i = from;
    while (i < s.length && i - from < 256 && s[i] !== quote) i += s[i] === "\\" ? 2 : 1;
    if (s[i] !== quote) return;
    i += 1;
    while (s[i] === " " || s[i] === "\t") i += 1;
  }
  return s[i] === ")" ? { url, end: i + 1 } : undefined;
}

/** Пары квадратных скобок за один проход: где закрывается каждая открытая. */
function brackets(s: string): Map<number, number> {
  const pairs = new Map<number, number>();
  const open: number[] = [];
  for (let i = 0; i < s.length; i += 1) {
    if (s[i] === "\\") i += 1;
    else if (s[i] === "[") open.push(i);
    else if (s[i] === "]" && open.length > 0) pairs.set(open.pop()!, i);
  }
  return pairs;
}

/** Серии обратных кавычек по длине: закрывающую ищем вперёд, не возвращаясь. */
function ticks(s: string): (size: number, from: number) => number {
  const runs = new Map<number, number[]>();
  for (let i = 0; i < s.length; i += 1) {
    if (s[i] !== "`") continue;
    const size = run(s, i, "`");
    const list = runs.get(size) ?? [];
    list.push(i);
    runs.set(size, list);
    i += size - 1;
  }
  const seen = new Map<number, number>();
  return (size, from) => {
    const list = runs.get(size);
    if (!list) return -1;
    let at = seen.get(size) ?? 0;
    while (at < list.length && list[at]! < from) at += 1;
    seen.set(size, at);
    return at < list.length ? list[at]! : -1;
  };
}

interface Frame {
  ch: string;
  n: number;
  c: Inline[];
}

const add = (list: Inline[], node: Inline) => {
  const last = list.length - 1;
  if (typeof node === "string" && typeof list[last] === "string") list[last] += node;
  else if (node !== "") list.push(node);
};

/** Строчная разметка: выделение, код, ссылки, упоминания. `links` выключен внутри текста ссылки. */
function parseInline(s: string, links: boolean): Inline[] {
  const frames: Frame[] = [{ ch: "", n: 0, c: [] }];
  const floor: Record<string, number> = { "*": 0, _: 0, "~": 0 };
  const closeOf = ticks(s);
  const pairs = links ? brackets(s) : undefined;
  let text = "";
  const top = () => frames[frames.length - 1]!;
  const flush = () => {
    add(top().c, text);
    text = "";
  };
  const push = (node: Inline) => {
    flush();
    add(top().c, node);
  };
  /** Незакрытые выделения выше `k` становятся текстом внутри `k`. */
  const collapse = (k: number) => {
    const into = frames[k]!.c;
    for (let j = k + 1; j < frames.length; j += 1) {
      add(into, frames[j]!.ch.repeat(frames[j]!.n));
      for (const node of frames[j]!.c) add(into, node);
    }
    frames.length = k + 1;
    for (const key in floor) floor[key] = Math.min(floor[key]!, k);
  };
  const delimiter = (ch: string, n: number, opens: boolean, closes: boolean) => {
    let left = n;
    while (closes && left > 0) {
      let k = frames.length - 1;
      while (k > floor[ch]! && frames[k]!.ch !== ch) k -= 1;
      if (k <= floor[ch]!) {
        floor[ch] = frames.length - 1;
        break;
      }
      collapse(k);
      const frame = frames[k]!;
      const use = ch === "~" || (frame.n >= 2 && left >= 2) ? 2 : 1;
      const node: Inline = { t: ch === "~" ? "s" : use === 2 ? "strong" : "em", c: frame.c };
      frame.n -= use;
      left -= use;
      if (frame.n > 0) frame.c = [node];
      else {
        frames.pop();
        for (const key in floor) floor[key] = Math.min(floor[key]!, frames.length - 1);
        add(top().c, node);
      }
    }
    if (left > 0 && opens) frames.push({ ch, n: left, c: [] });
    else if (left > 0) add(top().c, ch.repeat(left));
  };

  let i = 0;
  while (i < s.length) {
    const ch = s[i]!;
    const before = s[i - 1];
    if (ch === "\\" && (s[i + 1] === "\n" || ASCII_PUNCT.includes(s[i + 1] ?? " "))) {
      if (s[i + 1] !== "\n") text += s[i + 1];
      i += s[i + 1] === "\n" ? 1 : 2;
      continue;
    }
    if (ch === "\n") {
      let end = text.length;
      while (end > 0 && (text[end - 1] === " " || text[end - 1] === "\t")) end -= 1;
      text = text.slice(0, end);
      push({ t: "br" });
      i += 1;
      while (s[i] === " " || s[i] === "\t") i += 1;
      continue;
    }
    if (ch === "`") {
      const size = run(s, i, "`");
      const close = closeOf(size, i + size);
      if (close < 0) text += s.slice(i, i + size);
      else {
        let v = s.slice(i + size, close).replaceAll("\n", " ");
        if (v.length > 2 && v[0] === " " && v[v.length - 1] === " " && v.trim() !== "") v = v.slice(1, -1);
        push({ t: "code", v });
      }
      i = close < 0 ? i + size : close + size;
      continue;
    }
    if (ch === "*" || ch === "_" || ch === "~") {
      const size = run(s, i, ch);
      const after = s[i + size];
      if (ch === "~" && size !== 2) {
        text += s.slice(i, i + size);
        i += size;
        continue;
      }
      const left = !isSpace(after) && (!isPunct(after) || isSpace(before) || isPunct(before));
      const right = !isSpace(before) && (!isPunct(before) || isSpace(after) || isPunct(after));
      flush();
      delimiter(ch, size, ch === "_" ? left && (!right || isPunct(before)) : left, ch === "_" ? right && (!left || isPunct(after)) : right);
      i += size;
      continue;
    }
    if (pairs && (ch === "[" || (ch === "!" && s[i + 1] === "["))) {
      const open = ch === "!" ? i + 1 : i;
      const close = pairs.get(open);
      const target = close !== undefined && s[close + 1] === "(" ? destination(s, close + 2) : undefined;
      if (close !== undefined && target) {
        const label = s.slice(open + 1, close);
        const href = safeHref(target.url);
        const inner = ch === "!" ? [label.trim() || target.url] : parseInline(label, false);
        if (href) push({ t: "a", href, title: label.trim() === target.url.trim() ? undefined : href, c: inner });
        else for (const node of inner) push(node);
        i = target.end;
        continue;
      }
    }
    if (pairs && ch === "<") {
      let end = i + 1;
      while (end < s.length && end - i < 2048 && s[end] !== ">" && s[end] !== "<" && !isSpace(s[end])) end += 1;
      const raw = s.slice(i + 1, end);
      const href = s[end] !== ">" ? null : /^[a-z][a-z0-9+.-]*:/i.test(raw) ? safeHref(raw) : EMAIL.test(raw) ? safeHref(`mailto:${raw}`) : null;
      if (href) {
        push({ t: "a", href, c: [raw] });
        i = end + 1;
        continue;
      }
    }
    const boundary = pairs && (before === undefined || isSpace(before) || "(*_~«\"'".includes(before));
    if (boundary && (ch === "h" || ch === "H") && /^https?:\/\//i.test(s.slice(i, i + 8))) {
      let end = i;
      let opens = 0;
      let closes = 0;
      while (end < s.length && !isSpace(s[end]) && s[end] !== "<") {
        if (s[end] === "(") opens += 1;
        else if (s[end] === ")") closes += 1;
        end += 1;
      }
      while (end > i) {
        const last = s[end - 1]!;
        if (URL_TAIL.includes(last)) end -= 1;
        else if (last === ")" && closes > opens) {
          closes -= 1;
          end -= 1;
        } else break;
      }
      const raw = s.slice(i, end);
      const href = safeHref(raw);
      if (href && /^https?:\/\/[^/]/i.test(raw)) {
        push({ t: "a", href, c: [raw] });
        i = end;
        continue;
      }
    }
    if (boundary && ch === "@") {
      let end = i + 1;
      while (end < s.length && NICK.test(s[end]!)) end += 1;
      while (end > i + 1 && s[end - 1] === ".") end -= 1;
      if (end > i + 1) {
        push({ t: "mention", v: s.slice(i + 1, end) });
        i = end;
        continue;
      }
    }
    if (boundary && /[A-Za-z0-9]/.test(ch)) {
      let at = i;
      while (at < s.length && LOCAL.test(s[at]!)) at += 1;
      if (s[at] === "@") {
        let end = at + 1;
        while (end < s.length && /[\w.-]/.test(s[end]!)) end += 1;
        while (end > at + 1 && (s[end - 1] === "." || s[end - 1] === "-")) end -= 1;
        const raw = s.slice(i, end);
        const href = EMAIL.test(raw) ? safeHref(`mailto:${raw}`) : null;
        if (href) {
          push({ t: "a", href, c: [raw] });
          i = end;
          continue;
        }
      }
    }
    text += ch;
    i += 1;
  }
  flush();
  collapse(0);
  return frames[0]!.c;
}

// ───────────────────────────── вывод

export interface MarkdownView {
  /** Ник смотрящего в нижнем регистре, без собачки */
  me: string | undefined;
  onMention: ((nickname: string) => unknown) | undefined;
}

export const LANGS: Record<string, string> = {
  js: "JavaScript",
  jsx: "JavaScript",
  javascript: "JavaScript",
  ts: "TypeScript",
  tsx: "TypeScript",
  typescript: "TypeScript",
  json: "JSON",
  sh: "Bash",
  bash: "Bash",
  shell: "Bash",
  zsh: "Bash",
  sql: "SQL",
  py: "Python",
  python: "Python",
  html: "HTML",
  css: "CSS",
  yaml: "YAML",
  yml: "YAML",
  go: "Go",
  kotlin: "Kotlin",
  kt: "Kotlin",
  swift: "Swift",
  csharp: "C#",
  cs: "C#",
  java: "Java",
};

function inlineNodes(nodes: Inline[], view: MarkdownView): ReactNode[] {
  return nodes.map((node, key) => {
    if (typeof node === "string") return node;
    switch (node.t) {
      case "br":
        return <br key={key} />;
      case "code":
        return (
          <code key={key} className="pui-md-code">
            {node.v}
          </code>
        );
      case "em":
        return <em key={key}>{inlineNodes(node.c, view)}</em>;
      case "strong":
        return <strong key={key}>{inlineNodes(node.c, view)}</strong>;
      case "s":
        return <s key={key}>{inlineNodes(node.c, view)}</s>;
      case "a":
        return (
          <a key={key} className="pui-md-link" href={node.href} title={node.title} target="_blank" rel="noopener noreferrer nofollow">
            {inlineNodes(node.c, view)}
          </a>
        );
      case "mention": {
        const everyone = node.v === "all" || node.v === "here";
        const className = cx("pui-md-mention", !everyone && node.v.toLowerCase() === view.me && "pui-md-mention-me");
        const { onMention } = view;
        return onMention && !everyone ? (
          <button key={key} type="button" className={className} onClick={() => runReported(() => onMention(node.v))}>
            @{node.v}
          </button>
        ) : (
          <span key={key} className={className}>
            @{node.v}
          </span>
        );
      }
    }
  });
}

const inline = (text: string, view: MarkdownView) => inlineNodes(parseInline(text, true), view);

function itemNodes(item: Item, view: MarkdownView): ReactNode {
  const [first, ...rest] = item.c;
  // Короткий пункт без абзаца, как в сообщениях Пачки
  const content =
    first?.t === "p"
      ? [<Fragment key="text">{inline(first.v, view)}</Fragment>, ...blockNodes(rest, view)]
      : blockNodes(item.c, view);
  if (item.task === undefined) return content;
  const done = item.task === "x";
  return (
    <>
      <span className="pui-md-box" data-checked={done || undefined} aria-hidden="true">
        {done && <Icon name="check" size={12} />}
      </span>
      <div className="pui-md-task-text">
        <span className="pui-hidden">{done ? "Выполнено" : "Не выполнено"} </span>
        {content}
      </div>
    </>
  );
}

function blockNodes(blocks: Block[], view: MarkdownView): ReactNode[] {
  return blocks.map((block, key) => {
    switch (block.t) {
      case "p":
        return <p key={key}>{inline(block.v, view)}</p>;
      case "h": {
        const Tag = `h${Math.min(block.level + 2, 6)}` as "h3";
        return (
          <Tag key={key} className={`pui-md-h${Math.min(block.level, 3)}`}>
            {inline(block.v, view)}
          </Tag>
        );
      }
      case "code":
        return (
          <div key={key} className="pui-md-pre">
            <div className="pui-md-pre-head">
              <span className="pui-md-lang">{block.lang ? (LANGS[block.lang.toLowerCase()] ?? block.lang) : "Текст"}</span>
              <CopyButton value={block.v} size="sm" label="Скопировать код" />
            </div>
            <pre>
              <code>{block.v}</code>
            </pre>
          </div>
        );
      case "quote":
        return (
          <blockquote key={key} className="pui-md-quote">
            {blockNodes(block.c, view)}
          </blockquote>
        );
      case "hr":
        return <hr key={key} className="pui-md-hr" />;
      case "list": {
        const tasks = block.items.every((item) => item.task !== undefined);
        const items = block.items.map((item, i) => (
          <li key={i} className={item.task === undefined ? undefined : "pui-md-task"}>
            {itemNodes(item, view)}
          </li>
        ));
        if (!block.ordered) return <ul key={key} className={cx("pui-md-ul", tasks && "pui-md-tasks")}>{items}</ul>;
        const last = block.start + block.items.length - 1;
        return (
          <ol key={key} className="pui-md-ol" start={block.start === 1 ? undefined : block.start} data-wide={last >= 1000 ? "4" : last >= 100 ? "3" : undefined}>
            {items}
          </ol>
        );
      }
      case "table":
        return (
          <div key={key} className="pui-md-table">
            <table>
              <thead>
                <tr>
                  {block.head.map((cell, i) => (
                    <th key={i} data-align={block.align[i]}>
                      {inline(cell, view)}
                    </th>
                  ))}
                </tr>
              </thead>
              {block.rows.length > 0 && (
                <tbody>
                  {block.rows.map((row, r) => (
                    <tr key={r}>
                      {row.map((cell, i) => (
                        <td key={i} data-align={block.align[i]}>
                          {inline(cell, view)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              )}
            </table>
          </div>
        );
    }
  });
}

/** Длиннее этого текст показывается без разметки: разбор не должен тормозить экран. */
export const PLAIN_AFTER = 100_000;

/** Блоки текста готовыми элементами. */
export function renderMarkdown(text: string, view: MarkdownView): ReactNode[] {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  if (text.length > PLAIN_AFTER) {
    const blocks: ReactNode[] = [];
    let lineBreaks: ReactNode[] = [];
    const close = () => {
      if (lineBreaks.length > 0) blocks.push(<p key={blocks.length}>{lineBreaks}</p>);
      lineBreaks = [];
    };
    for (const line of lines) {
      if (isBlank(line)) close();
      else lineBreaks.push(lineBreaks.length > 0 ? [<br key={`b${lineBreaks.length}`} />, line] : line);
    }
    close();
    return blocks;
  }
  return blockNodes(parseBlocks(lines, 0), view);
}
