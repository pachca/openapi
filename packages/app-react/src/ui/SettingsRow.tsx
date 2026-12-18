import { useLayoutEffect, useRef, type MouseEvent, type ReactNode } from "react";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";

export interface SettingsRowProps extends Base<HTMLDivElement> {
  /** Что настраивается */
  title: ReactNode;
  /** Пояснение под названием */
  description?: ReactNode;
  /** Само значение. Узкое встаёт справа: `Switch`, `Select`, кнопка, `Person`. Широкое под текстом: `Textarea`, `CopyField`, `RadioGroup`, несколько `Checkbox` подряд, `Form`, `Stack`, `List`; кнопка под ним встаёт справа. Подпись поля на экране не повторяется. В узком окне (до 512) кнопка всегда встаёт под текст с левого края, `Switch` остаётся справа, `Select` справа, пока помещается */
  children?: ReactNode;
  /** Под текстом и то, что обычно справа: `Input` с кнопкой «Сохранить» */
  below?: boolean;
  /** Слева от текста: `Avatar` размера 48 у шапки с названием и никнеймом, `EmojiIcon` */
  start?: ReactNode;
}

// Скрытый флажок, который рисуют за собой чужие переключатели, не в счёт
const SWITCH = ':is(input[type="checkbox"], [role="switch"], [role="checkbox"]):not([aria-hidden="true"])';

/** Строка настроек внутри `Card`: название и пояснение, а значение справа (переключатель, список, кнопка) или под ними (поле в несколько строк, адрес для копирования, флажки). Строки разделены чертой. */
export function SettingsRow({ title, description, children, below = false, start, className, ...rest }: SettingsRowProps) {
  const control = useRef<HTMLDivElement>(null);
  /** Единственный переключатель строки, если его можно нажать */
  const only = () => {
    const switches = control.current?.querySelectorAll<HTMLInputElement>(SWITCH);
    if (switches?.length !== 1) return null;
    const [one] = switches;
    return one!.disabled || one!.getAttribute("aria-disabled") === "true" ? null : one!;
  };
  // Такая строка нажимается целиком: значок, текст и поля вокруг. Указатель над ней говорит об этом
  useLayoutEffect(() => {
    control.current?.parentElement?.toggleAttribute("data-toggle", only() !== null);
  });
  const toggle = (event: MouseEvent) => {
    if ((event.target as Element).closest("a, button, input, label, .pui-settings-control")) return;
    if (window.getSelection()?.isCollapsed === false) return; // выделяли текст пояснения
    only()?.click();
  };
  return (
    <div {...rest} className={cx("pui-settings-row", below && "pui-settings-row-below", !!start && "pui-settings-row-start", className)} onClick={toggle}>
      {start && <span className="pui-settings-start">{start}</span>}
      <div className="pui-settings-text">
        <div className="pui-settings-title">{title}</div>
        {description && <div className="pui-settings-description">{description}</div>}
      </div>
      {children && (
        <div ref={control} className="pui-settings-control">
          {children}
        </div>
      )}
    </div>
  );
}
