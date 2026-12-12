import type { ReactNode } from "react";
import { warnOnce } from "./warn.js";

/** Вариант выбора. */
export interface Option<V extends string = string> {
  /** Значение, его получает `onChange` */
  value: V;
  /** Текст варианта */
  label: string;
  /** Вторая строка в списке */
  description?: string;
  /** Видно, но не выбрать */
  disabled?: boolean;
  /** Значок, эмодзи или кружок перед текстом */
  start?: ReactNode;
  /** Цвет тега: крупный кружок перед текстом, а выбранный вариант в `MultiSelect` стоит в поле тегом Пачки. Вместе с `start` берётся `start` */
  color?: string;
}

/**
 * Варианты массивом или словарём «значение: подпись». Порядок словаря задаёт JavaScript: ключи-числа (`"12"`) идут первыми
 * по возрастанию, остальные в порядке записи. Варианты из записей с числовыми id поэтому передают массивом.
 */
export type Options<V extends string = string> = readonly Option<V>[] | Readonly<Record<V, string>>;

/** Варианты всегда массивом. @internal */
export function toOptions<V extends string>(options: Options<V>): readonly Option<V>[] {
  if (Array.isArray(options)) return options as readonly Option<V>[];
  const keys = Object.keys(options);
  if (keys.some(isIndex) && keys.length > 1) {
    warnOnce(`варианты словарём с ключами-числами («${keys.find(isIndex)}») идут по возрастанию ключей, а не в порядке записи. Передайте их массивом { value, label }[]`);
  }
  return Object.entries(options as Record<V, string>).map(([value, label]) => ({ value: value as V, label: label as string }));
}

// Такие ключи объект хранит первыми по возрастанию: «0», «12», но не «012» и не «-1»
const isIndex = (key: string) => /^(0|[1-9]\d*)$/.test(key) && Number(key) < 2 ** 32 - 1;
