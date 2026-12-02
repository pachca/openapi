import { useId, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Button } from "./Button.js";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";
import { useDialog } from "./internal/dialogContext.js";
import { FormErrors } from "./internal/formErrors.js";
import { useFormSubmit } from "./internal/formSubmit.js";
import { useOwnRef } from "./internal/refs.js";

export interface FormProps extends Base<HTMLFormElement> {
  /** Поля, одно под другим */
  children: ReactNode;
  /** Отправить. Вернули промис: кнопка занята, пока он не завершится, отказ покажет строка над кнопками, введённое остаётся */
  onSubmit: () => unknown;
  /** Текст кнопки отправки: «Создать», «Сохранить» */
  submit: string;
  /** Кнопки рядом с кнопкой отправки: «Отменить». В окне они слева от неё, на экране справа */
  actions?: ReactNode;
  /** Красная кнопка: отправка что-то удаляет */
  danger?: boolean;
  /** Не давать отправить: `disabled={!form.changed}` */
  disabled?: boolean;
  /** Форма внутри окна, которая его не закрывает: комментарий под карточкой. Кнопка остаётся под полями */
  inline?: boolean;
}

/** Форма: сама рисует кнопку отправки, проверяет поля, показывает отказ, а в `Dialog` закрывает его после успеха. */
export function Form({ children, onSubmit, submit, actions, danger, disabled, inline, className, style, id, ref }: FormProps) {
  const own = useId();
  const formId = id ?? own;
  const around = useDialog();
  const dialog = inline ? null : around;
  const [form, attach] = useOwnRef(ref);
  const { busy, problems, alert, recheck, onSubmit: send } = useFormSubmit(form, onSubmit, () => dialog?.close());

  const footer = (
    <div className={cx("pui-form-footer", dialog && "pui-form-footer-dialog")}>
      {alert && (
        <p className="pui-form-alert" role="alert">
          {alert}
        </p>
      )}
      <div className="pui-form-actions">
        {dialog && actions}
        <Button type="submit" form={formId} variant={danger ? "danger" : "primary"} busy={busy} disabled={disabled}>
          {submit}
        </Button>
        {!dialog && actions}
      </div>
    </div>
  );

  return (
    <form
      ref={attach}
      id={formId}
      className={cx("pui-form", className)}
      style={style}
      noValidate
      onSubmit={send}
      onInput={() => setTimeout(recheck)}
      onKeyDown={(event) => {
        // Enter в многострочном поле это новая строка, отправляет Ctrl+Enter
        if (event.key !== "Enter" || !(event.ctrlKey || event.metaKey) || !(event.target instanceof HTMLTextAreaElement)) return;
        if (event.target.form !== event.currentTarget || disabled) return;
        event.preventDefault();
        event.currentTarget.requestSubmit();
      }}
    >
      <FormErrors value={problems}>{children}</FormErrors>
      {dialog?.footer ? createPortal(footer, dialog.footer) : footer}
    </form>
  );
}
