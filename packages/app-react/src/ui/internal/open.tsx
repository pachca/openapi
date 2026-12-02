import type { ReactElement, ReactNode } from "react";
import { cx } from "./cx.js";
import { withRender } from "./slot.js";

interface OpenProps {
  busy: boolean;
  onOpen: (() => void) | undefined;
  render: ReactElement | undefined;
  className: string;
  children: ReactNode;
}

/** Название, которое открывает всю строку или карточку: кнопка или ссылка, чья область нажатия растянута на родителя. */
export function Open({ busy, onOpen, render, className, children }: OpenProps) {
  const props = {
    className: cx("pui-open", className),
    "aria-busy": busy || undefined,
    ...(onOpen && { onClick: () => onOpen() }),
    children,
  };
  return render ? withRender(render, props) : <button type="button" {...props} />;
}
