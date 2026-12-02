import type { ReactElement, ReactNode, Ref } from "react";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";
import { withRender } from "./internal/slot.js";
import { TipContext, useTip } from "./internal/tip.js";

export interface TooltipProps extends Omit<Base<HTMLSpanElement>, "id" | "ref"> {
  /** Текст подсказки: несколько слов, без важного, чего нет на экране */
  content: ReactNode;
  /** Элемент, к которому подсказка */
  children: ReactElement;
  /** `id` получает элемент внутри: обёртка сама места не занимает */
  id?: string;
  /** `ref` получает элемент внутри, как и `id` */
  ref?: Ref<HTMLElement>;
}

/** Подсказка под указателем и при переходе с клавиатуры, от касания на телефоне не открывается. У `IconButton` она уже есть. */
export function Tooltip({ content, children, className, style, ...passed }: TooltipProps) {
  const [tip, hint] = useTip(content, true);
  // Tooltip может стоять триггером меню: свойства триггера нужны самой кнопке
  const child = Object.keys(passed).length > 0 ? withRender(children, passed as Parameters<typeof withRender>[1]) : children;
  return (
    <TipContext value={true}>
      <span {...tip} className={cx("pui-tooltip", className)} style={style} data-pui-tooltip="">
        {child}
      </span>
      {hint}
    </TipContext>
  );
}
