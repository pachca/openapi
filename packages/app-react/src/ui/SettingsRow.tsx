import { useRef, type MouseEvent, type ReactNode } from "react";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";

export interface SettingsRowProps extends Base<HTMLDivElement> {
  /** Что настраивается */
  title: ReactNode;
  /** Пояснение под названием */
  description?: ReactNode;
  /** Справа: `Switch`, `Select`, поле или кнопка. Подпись поля на экране не повторяется. В узком окне переходит под текст */
  children?: ReactNode;
}

// Скрытый флажок, который рисуют за собой чужие переключатели, не в счёт
const SWITCH = ':is(input[type="checkbox"], [role="switch"], [role="checkbox"]):not([aria-hidden="true"])';

/** Строка настроек внутри `Card`: название и пояснение слева, переключатель, поле или кнопка справа. */
export function SettingsRow({ title, description, children, className, ...rest }: SettingsRowProps) {
  const control = useRef<HTMLDivElement>(null);
  // Как в вебе: нажатие на текст строки переключает её переключатель
  const toggle = (event: MouseEvent) => {
    if ((event.target as Element).closest("a, button, input, label")) return;
    const switches = control.current?.querySelectorAll<HTMLElement>(SWITCH);
    if (switches?.length === 1) switches[0]!.click();
  };
  return (
    <div {...rest} className={cx("pui-settings-row", className)}>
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
