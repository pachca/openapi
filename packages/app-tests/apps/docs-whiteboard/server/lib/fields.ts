import { type Result, type AppFailure, err, ok, v } from "@pachca/app-sdk/server";
import { LIMITS } from "../../shared/limits";

/**
 * Поля элемента доски, как их отдаёт и принимает `Whiteboard`. Какие из них читаются, решает вид элемента:
 * у стикера размер, текст и цвет, у линии второй конец и привязки, у рисунка точки, у картинки ключ файла.
 * Ключ файла лежит строкой, а не `v.file()`: копию картинки кладёт и тот, кто файл не загружал, а `v.file()` принимает
 * файл только от загрузившего. Что файл есть и это картинка, проверяет сама мутация.
 */
export const patchFields = {
  x: v.optional(v.number()),
  y: v.optional(v.number()),
  w: v.optional(v.number()),
  h: v.optional(v.number()),
  z: v.optional(v.number()),
  text: v.optional(v.string()),
  tone: v.optional(v.string()),
  shape: v.optional(v.string()),
  size: v.optional(v.string()),
  x2: v.optional(v.number()),
  y2: v.optional(v.number()),
  from: v.optional(v.string()),
  to: v.optional(v.string()),
  arrow: v.optional(v.string()),
  route: v.optional(v.string()),
  points: v.optional(v.string()),
  width: v.optional(v.number()),
  emoji: v.optional(v.string()),
  image: v.optional(v.string()),
};
export const itemFields = { ...patchFields, type: v.string(), x: v.number(), y: v.number() };

export interface Patch {
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  z?: number;
  text?: string;
  tone?: string;
  shape?: string;
  size?: string;
  x2?: number;
  y2?: number;
  from?: string;
  to?: string;
  arrow?: string;
  route?: string;
  points?: string;
  width?: number;
  emoji?: string;
  image?: string;
}

const TYPES = ["note", "text", "shape", "section", "line", "draw", "stamp", "table", "image"];
const CHOICES = {
  tone: ["yellow", "orange", "red", "purple", "blue", "green", "gray"],
  shape: ["rect", "round", "ellipse", "diamond", "triangle"],
  size: ["s", "m", "l"],
  arrow: ["none", "end", "both"],
  route: ["straight", "elbow"],
};
const KEY = /^[a-z0-9]{6,24}$/;
const FILE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/** Доска без краёв, но не бесконечная: дальше миллиона пикселей от начала элемент не уедет. */
const SPAN = 1_000_000;

const bad = (what: string) => err({ code: "bad_item", message: `Доска не приняла изменение: ${what}` });

function number(value: number, min: number, max: number, what: string) {
  if (!Number.isFinite(value) || value < min || value > max) return bad(what);
  return ok(Math.round(value * 10) / 10);
}

/** Точка доски: комментарий ставят в тех же пределах, что и элементы. */
export function pointOf(x: number | undefined, y: number | undefined) {
  const left = number(x ?? NaN, -SPAN, SPAN, "место комментария");
  if (left.isErr()) return err(left.error);
  const top = number(y ?? NaN, -SPAN, SPAN, "место комментария");
  if (top.isErr()) return err(top.error);
  return ok({ x: left.value, y: top.value });
}

/** Ключ элемента придумывает экран: короткая строка из букв и цифр. */
export function keyOf(key: string | undefined) {
  if (!key || !KEY.test(key)) return bad("ключ элемента");
  return ok(key);
}

export function typeOf(type: string) {
  if (!TYPES.includes(type)) return bad("вид элемента");
  return ok(type);
}

/**
 * Поля из вызова, проверенные по одному. Экрану сервер не верит: числа в пределах, строки из списков, текст не длиннее предела.
 * У таблицы в тексте лежат все её ячейки, поэтому предел текста у неё свой. Ключ файла картинки правкой не меняется.
 */
export function clean(input: Patch, type?: string): Result<Patch, AppFailure> {
  const out: Patch = {};
  for (const name of ["x", "y", "x2", "y2", "z"] as const) {
    const value = input[name];
    if (value !== undefined) {
      const result = number(value, -SPAN, SPAN, "место");
      if (result.isErr()) return err(result.error);
      out[name] = result.value;
    }
  }
  for (const name of ["w", "h"] as const) {
    const value = input[name];
    if (value !== undefined) {
      const result = number(value, 0, 20_000, "размер");
      if (result.isErr()) return err(result.error);
      out[name] = result.value;
    }
  }
  if (input.width !== undefined) {
      const result = number(input.width, 1, 40, "толщина линии");
      if (result.isErr()) return err(result.error);
      out.width = result.value;
    }
  for (const name of ["tone", "shape", "size", "arrow", "route"] as const) {
    const value = input[name];
    if (value === undefined) continue;
    if (!CHOICES[name].includes(value)) return bad("цвет или вид");
    out[name] = value;
  }
  if (input.text !== undefined) {
    const limit = type === "table" ? LIMITS.table : LIMITS.text;
    if (input.text.length > limit) return err({ code: "bad_text", message: type === "table" ? "В таблице слишком много текста: разделите её на две" : `Текст до ${limit} символов` });
    out.text = input.text;
  }
  for (const name of ["from", "to"] as const) {
    const value = input[name];
    if (value === undefined) continue;
    if (value !== "" && !KEY.test(value)) return bad("ключ элемента");
    out[name] = value;
  }
  if (input.points !== undefined) {
    if (input.points.length > LIMITS.points || !/^[\d., -]*$/.test(input.points)) return bad("рисунок");
    out.points = input.points;
  }
  if (input.emoji !== undefined) {
    if (!input.emoji || input.emoji.length > 16) return bad("штамп");
    out.emoji = input.emoji;
  }
  return ok(out);
}

export type Fields = Patch & { type: string; x: number; y: number };

/** Новый элемент для записи в таблицу: вид из списка, поля проверены. */
export function rowOf(item: Fields): Result<Fields, AppFailure> {
  const kind = typeOf(item.type);
  if (kind.isErr()) return err(kind.error);
  const type = kind.value;
  const cleanResult = clean(item, type);
  if (cleanResult.isErr()) return err(cleanResult.error);
  const { x, y, ...rest } = cleanResult.value;
  if (type !== "image") return ok({ ...rest, type, x: x ?? 0, y: y ?? 0 });
  if (!item.image || !FILE.test(item.image)) return bad("картинка");
  return ok({ ...rest, type, x: x ?? 0, y: y ?? 0, image: item.image });
}
const NAMES = Object.keys(itemFields) as (keyof typeof itemFields)[];

/** Только поля элемента: без служебных полей записи, ключа, доски и автора. */
export function fieldsOf(item: Fields): Fields {
  return Object.fromEntries(NAMES.filter((name) => item[name] !== undefined).map((name) => [name, item[name]])) as unknown as Fields;
}
