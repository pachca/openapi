import { useRef, type MouseEvent, type ReactNode } from "react";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";

export interface SettingsRowProps extends Base<HTMLDivElement> {
  /** Что настраивается */
  title: ReactNode;
  /** Пояснение под названием */
  description?: ReactNode;
  /** Само значение. Узкое встаёт справа: `Switch`, `Select`, кнопка, `Person`. Широкое под текстом: `Textarea`, `CopyField`, `RadioGroup`, несколько `Checkbox` подряд, `Form`, `Stack`, `List`; кнопка под ним встаёт справа. Подпись поля на экране не повторяется. В узком окне переходит под текст всё */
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
  // Нажатие на текст строки переключает её переключатель
  const toggle = (event: MouseEvent) => {
    if ((event.target as Element).closest("a, button, input, label")) return;
    const switches = control.current?.querySelectorAll<HTMLElement>(SWITCH);
    if (switches?.length === 1) switches[0]!.click();
  };
  return (
    <div {...rest} className={cx("pui-settings-row", below && "pui-settings-row-below", !!start && "pui-settings-row-start", className)}>
      {start && <span className="pui-settings-start">{start}</span>}
      <div className="pui-settings-text" onClick={toggle}>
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
