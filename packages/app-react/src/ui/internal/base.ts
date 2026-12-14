import type { CSSProperties, Ref } from "react";

/** Что принимает каждый компонент: свой класс, стиль и ref. */
export interface Base<E extends Element = HTMLElement> {
  className?: string;
  style?: CSSProperties;
  id?: string;
  ref?: Ref<E>;
}

/** Цвета по смыслу: один набор у `Badge`, `Tag`, `Dot`, `Banner`, колонки `Board`, строки `BarList` и аватара без картинки. */
export type Tone = "gray" | "blue" | "green" | "yellow" | "red" | "purple";
