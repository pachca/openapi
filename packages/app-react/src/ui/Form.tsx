import { useId, useLayoutEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Button } from "./Button.js";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";
import { useDialog } from "./internal/dialogContext.js";
import { FormErrors } from "./internal/formErrors.js";
import { useFormSubmit } from "./internal/formSubmit.js";
import { useOwnRef } from "./internal/refs.js";
import { isTouch } from "./internal/touch.js";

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

// Поля формы по порядку: то, куда переходит «Далее» на клавиатуре телефона
const FIELD =
  'input:not([type="hidden"], [type="submit"], [type="button"], [type="reset"], [type="image"], [type="checkbox"], [type="radio"], [type="range"], [type="file"], [type="color"]), textarea, select, [role="combobox"]';
const fieldsOf = (form: HTMLFormElement) =>
  [...form.elements].filter(
    (el): el is HTMLElement => el instanceof HTMLElement && el.matches(FIELD) && !el.matches(":disabled") && el.tabIndex >= 0 && el.getAttribute("aria-hidden") !== "true"
  );
/** Однострочное поле, где набирают с клавиатуры телефона */
const typed = (el: Element): el is HTMLInputElement =>
  el instanceof HTMLInputElement && /^(text|email|url|tel|password)$/.test(el.type) && !el.readOnly && el.getAttribute("inputmode") !== "none" && !el.hasAttribute("role");

/**
 * Форма: сама рисует кнопку отправки, проверяет поля, показывает отказ, а в `Dialog` закрывает его после успеха.
 * На телефоне клавиша ввода в строке переходит к следующему полю, а в последней отправляет форму, как на компьютере.
 */
export function Form({ children, onSubmit, submit, actions, danger, disabled, inline, className, style, id, ref }: FormProps) {
  const own = useId();
  const formId = id ?? own;
  const around = useDialog();
  const dialog = inline ? null : around;
  const [form, attach] = useOwnRef(ref);
  const { busy, problems, alert, recheck, onSubmit: send } = useFormSubmit(form, onSubmit, () => dialog?.close());

  // Клавиша ввода на телефоне: «Далее» в строке, после которой есть поле, «Готово» в последней. Своё `enterKeyHint` автора остаётся
  useLayoutEffect(() => {
    const fields = form.current ? fieldsOf(form.current) : [];
    fields.forEach((el, i) => {
      if (!typed(el) || (el.hasAttribute("enterkeyhint") && el.dataset.puiEnter === undefined)) return;
      el.dataset.puiEnter = "";
      el.setAttribute("enterkeyhint", i < fields.length - 1 ? "next" : "done");
    });
  });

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
        // «Далее» на телефоне ведёт к следующему полю, а не отправляет форму недозаполненной
        const target = event.target as Element;
        if (event.key === "Enter" && !event.nativeEvent.isComposing && !event.ctrlKey && !event.metaKey && !event.shiftKey && typed(target) && target.getAttribute("enterkeyhint") === "next" && isTouch()) {
          const fields = fieldsOf(event.currentTarget);
          const next = fields[fields.indexOf(target) + 1];
          if (next) {
            event.preventDefault();
            next.focus();
            return;
          }
        }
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
