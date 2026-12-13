import type { MouseEvent, ReactNode, Ref } from "react";
import { cx } from "./cx.js";
import { useKeyboardFocus } from "./keyboardFocus.js";
import { InlineContext } from "./group.js";

interface ControlBoxProps {
  invalid?: boolean | undefined;
  disabled?: boolean | undefined;
  readOnly?: boolean | undefined;
  open?: boolean | undefined;
  start?: ReactNode;
  end?: ReactNode;
  className?: string | undefined;
  ref?: Ref<HTMLDivElement>;
  onClick?: ((event: MouseEvent<HTMLDivElement>) => void) | undefined;
  children: ReactNode;
}

/** Рамка поля ввода: место слева, сам ввод, место справа. Нажатие на любую её часть ставит курсор в поле. */
export function ControlBox({ invalid, disabled, readOnly, open, start, end, className, ref, onClick, children }: ControlBoxProps) {
  const { keyboard, onFocus, onBlur } = useKeyboardFocus(readOnly && !disabled);
  // Число в конце тоже текст: 0 показывается, пустая строка и false нет
  const hasEnd = end != null && end !== false && end !== "";
  return (
    <div
      ref={ref}
      className={cx("pui-control", !!start && "pui-control-has-start", hasEnd && "pui-control-has-end", className)}
      data-invalid={invalid || undefined}
      data-disabled={disabled || undefined}
      data-readonly={readOnly || undefined}
      data-keyboard={keyboard || undefined}
      data-open={open || undefined}
      onFocus={onFocus}
      onBlur={onBlur}
      onMouseDown={(event) => {
        const pressed = (event.target as Element).closest("input, button, a");
        if (pressed && event.currentTarget.contains(pressed)) return;
        event.preventDefault();
        event.currentTarget.querySelector("input")?.focus();
      }}
      onClick={onClick}
    >
      {start && <span className="pui-control-start">{start}</span>}
      {children}
      {/* Текст в конце кончается там же, где кончался бы текст поля без него: 14 от края.
          Кнопка и значок стоят у края, 3 */}
      {hasEnd && (
        <span className="pui-control-end">
          <InlineContext value={true}>{typeof end === "string" || typeof end === "number" ? <span className="pui-control-unit">{end}</span> : end}</InlineContext>
        </span>
      )}
    </div>
  );
}

/** Маленький крестик «Очистить» внутри поля. Клавиатуре он не нужен: поле очищается само, стиранием текста. */
export function ClearButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      className="pui-control-clear"
      tabIndex={-1}
      aria-label="Очистить"
      onMouseDown={(event) => event.preventDefault()}
      onClick={(event) => {
        event.stopPropagation();
        onClick();
      }}
    >
      <svg width={20} height={20} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
        <path d="m7 7 6 6m0-6-6 6" />
      </svg>
    </button>
  );
}
