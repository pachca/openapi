import type { CSSProperties, Ref } from "react";

/** Что принимает каждый компонент: свой класс, стиль и ref. */
export interface Base<E extends Element = HTMLElement> {
  className?: string;
  style?: CSSProperties;
  id?: string;
  ref?: Ref<E>;
}

export type Tone = "gray" | "blue" | "green" | "yellow" | "red";
