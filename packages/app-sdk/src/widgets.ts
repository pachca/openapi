import type { FunctionRef } from "./server.js";

// Ответ функции widget. Блок это компонент @pachca/app-react/ui, записанный данными: type это имя компонента, поля его
// пропсы. children это text, у контейнеров blocks, onClick и onChange это action, вместо имени и картинки сотрудника его id.
// Форму проверяет и платформа (contract/widget.json), поэтому новый блок добавляется в обоих местах.

/** id сотрудника: строка из `ctx.actor.id` или число из API Пачки. Имя и аватар подставляет Пачка. */
export type WidgetUserId = string | number;

type Tone = "gray" | "blue" | "green" | "yellow" | "red" | "purple";
type ChartTone = Tone | "cyan";
type Gap = 4 | 8 | 12 | 16 | 20 | 24;

/** Что вызвать по нажатию: открытая мутация, действие или задание из `calls` виджета и её аргументы. */
export interface WidgetAction {
  /** `api.<модуль>.<функция>`. В ответе, который получает экран, это имя функции. */
  fn: FunctionRef<"mutation" | "action" | "job", any, any> | string;
  args?: { readonly [name: string]: unknown };
}

export interface HeadingBlock {
  type: "heading";
  text: string;
  level?: 1 | 2 | 3;
  /** Одна строка под заголовком. */
  description?: string;
  /** Не больше стольких строк, от 1 до 40, остальное заменит многоточие. @default 1 */
  lines?: number;
}
export interface TextBlock {
  type: "text";
  text: string;
  tone?: "default" | "muted" | "primary" | "red" | "green";
  size?: "sm" | "md" | "lg";
  strong?: boolean;
  /** Не больше стольких строк, от 1 до 40, остальное заменит многоточие. @default 1 */
  lines?: number;
}
export interface MarkdownBlock {
  type: "markdown";
  text: string;
  size?: "md" | "sm";
  /** Не больше стольких строк, от 1 до 40, остальное заменит многоточие. @default 1 */
  lines?: number;
}
/** Поля записи: подпись и значение. Значение это строка или блок. */
export interface FactsBlock { type: "facts"; items: readonly { label: string; value: string | PersonBlock | AvatarGroupBlock | BadgeBlock }[] }
export interface BadgeBlock { type: "badge"; text: string; tone?: Tone; size?: "sm" | "md" }
export interface TagBlock {
  type: "tag";
  text: string;
  emoji?: string;
  tone?: Tone;
  /** Свой цвет кружка: `#F5317F`. */
  color?: string;
}
export interface DotBlock { type: "dot"; text: string; tone?: Tone; color?: string }
export interface AvatarBlock { type: "avatar"; userId: WidgetUserId; size?: 20 | 28 | 36 | 48 | 60 }
export interface PersonBlock { type: "person"; userId: WidgetUserId; description?: string; size?: 20 | 28 | 36 | 48 }
export interface AvatarGroupBlock { type: "avatarGroup"; userIds: readonly WidgetUserId[]; max?: number; size?: 20 | 28 | 36 }
export interface ProgressBlock { type: "progress"; value: number; max?: number; label?: string; ariaLabel?: string; segments?: boolean }
export interface StatBlock {
  type: "stat";
  label: string;
  value: string | number;
  aside?: string;
  hint?: string;
  progress?: { value: number; max: number; segments?: boolean };
  trend?: readonly (number | null)[];
  trendTone?: ChartTone;
  change?: { value: number | null; label?: string; better?: "up" | "down" };
}
export interface SparklineBlock {
  type: "sparkline";
  ariaLabel: string;
  values: readonly (number | null)[];
  tone?: ChartTone;
  area?: boolean;
  fromZero?: boolean;
  format?: "number" | "currency" | "percent";
}
export interface BarListBlock { type: "barList"; ariaLabel: string; items: readonly { label: string; value?: number; tone?: Tone }[]; total?: number; max?: number }
export interface StepsBlock {
  type: "steps";
  ariaLabel: string;
  kind?: "approval" | "process";
  items: readonly {
    title: string;
    state: "done" | "current" | "waiting" | "rejected" | "skipped";
    userId?: WidgetUserId;
    /** Дата, местное время или момент ISO 8601 с Z или смещением. */
    date?: string;
    note?: string;
    stateLabel?: string;
  }[];
}
/** Нужно хотя бы одно из `title` и `text`. */
export type BannerBlock = { type: "banner"; tone?: Tone } & ({ text: string; title?: string } | { title: string; text?: undefined });
export interface DividerBlock { type: "divider"; label?: string }

interface PollFields {
  type: "poll";
  ariaLabel: string;
  options: readonly { value: string | number; label: string; note?: string; votes?: number; voters?: readonly WidgetUserId[]; correct?: boolean }[];
  total?: number;
  disabled?: boolean;
  results?: boolean;
  leaders?: boolean;
  confirm?: boolean;
  /** Функция голоса. Выбор Пачка добавляет в её аргументы полем `value`, с `multiple` это список. Без неё голосовать нельзя. */
  action?: WidgetAction;
}
export type PollBlock = PollFields & ({ multiple?: false; value?: string | number } | { multiple: true; value?: readonly (string | number)[] });

interface ButtonFields {
  type: "button";
  text: string;
  variant?: "primary" | "secondary";
  danger?: boolean;
  size?: "md" | "sm";
  wide?: boolean;
  disabled?: boolean;
  /** Вопрос перед действием. */
  confirm?: string;
  /** Что сказать при отказе. Без него текст `AppError`. */
  error?: string;
}
/** Ровно одно из `action`, `href` (адрес `https://`) и `path` (экран приложения). */
export type ButtonBlock = ButtonFields &
  (
    | { action: WidgetAction; href?: undefined; path?: undefined }
    | { href: string; action?: undefined; path?: undefined }
    | { path: string; action?: undefined; href?: undefined }
  );

/** Блоки, которые можно поставить внутрь `row` и `grid`. */
export type WidgetInnerBlock =
  | HeadingBlock | TextBlock | MarkdownBlock | FactsBlock | BadgeBlock | TagBlock | DotBlock | AvatarBlock | PersonBlock | AvatarGroupBlock
  | ProgressBlock | StatBlock | SparklineBlock | BarListBlock | StepsBlock | BannerBlock | DividerBlock | PollBlock | ButtonBlock;

/** Части в одну строку без переноса: если места мало, подписи сокращаются многоточием. */
export interface RowBlock { type: "row"; blocks: readonly WidgetInnerBlock[]; gap?: Gap; justify?: "start" | "between" | "end"; align?: "center" | "start" | "end" }
/** Одинаковые части в колонки, например несколько `stat`. Число колонок от ширины не зависит. */
export interface GridBlock {
  type: "grid";
  blocks: readonly WidgetInnerBlock[];
  /** @default 2 */
  columns?: 1 | 2 | 3 | 4;
  gap?: Gap;
}

export type WidgetBlock = WidgetInnerBlock | RowBlock | GridBlock;

/** Что возвращает функция `widget`: блоки сверху вниз, JSON до 16 КБ. Всё, что она вернула, зритель может прочитать. */
export interface WidgetResult {
  blocks: readonly WidgetBlock[];
}
