import { useEffect, useId, useLayoutEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Button } from "./Button.js";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";
import { useDialog } from "./internal/dialogContext.js";
import { FormErrors } from "./internal/formErrors.js";
import { useFormSubmit } from "./internal/formSubmit.js";
import { usePageHead } from "./internal/pageHead.js";
import { useOwnRef } from "./internal/refs.js";
import { isTouch } from "./internal/touch.js";
import { warnOnce } from "./internal/warn.js";

export interface FormProps extends Base<HTMLFormElement> {
  /** Поля, одно под другим */
  children: ReactNode;
  /** Отправить. Вернули промис: кнопка занята, пока он не завершится, отказ покажет строка над кнопками, введённое остаётся */
  onSubmit: () => unknown;
  /** Текст кнопки отправки: «Создать», «Сохранить» */
  submit: string;
  /** Кнопки рядом с кнопкой отправки: «Отменить». В окне они слева от неё, на экране и в панели `Sheet` справа */
  actions?: ReactNode;
  /** Красная кнопка: отправка что-то удаляет */
  danger?: boolean;
  /** Не давать отправить: `disabled={!form.changed}` */
  disabled?: boolean;
  /** Форма внутри окна или панели, которая их не закрывает: комментарий под карточкой. Правке записи в `Sheet` с `onBack` не нужно: форма сама возвращает к записи. Кнопка остаётся под полями */
  inline?: boolean;
  /** Кнопка отправки в шапке экрана, справа от заголовка `Page`: экран создания или правки с длинной формой, где кнопка под полями осталась бы за прокруткой. В узкой шапке от неё остаётся синяя галочка. Отказ отправки пишется под полями и сам прокручивается в поле зрения. Нужен `Page` с `title`, в окне не действует */
  head?: boolean;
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
 * Форма: сама рисует кнопку отправки, проверяет поля, показывает отказ, а после успеха закрывает `Dialog` и `Sheet` (в `Sheet` с `onBack` возвращает на шаг назад).
 * В окне кнопки стоят внизу справа, на экране и в панели `Sheet` под полями слева.
 * На телефоне клавиша ввода в строке переходит к следующему полю, а в последней отправляет форму, как на компьютере.
 */
export function Form({ children, onSubmit, submit, actions, danger, disabled, inline, head, className, style, id, ref }: FormProps) {
  const own = useId();
  const formId = id ?? own;
  const around = useDialog();
  const dialog = inline ? null : around;
  // Внизу справа кнопки стоят только у окна: в панели они под полями слева, как на экране
  const windowed = Boolean(dialog) && !dialog?.flow;
  const [form, attach] = useOwnRef(ref);
  const { busy, problems, alert, recheck, submit: sendNow, onSubmit: send } = useFormSubmit(form, onSubmit, () => dialog?.close());

  // Кнопка в шапке экрана: форма просит у `Page` место и рисует кнопку туда порталом, с формой её связывает атрибут `form`
  const page = usePageHead();
  const inHead = Boolean(head) && !dialog;
  if (inHead && !page) warnOnce("Form: head работает только на экране Page с title. Без шапки кнопка остаётся под полями");
  const want = inHead ? page?.want : undefined;
  useEffect(() => want?.(), [want]);
  const slot = inHead ? (page?.slot ?? null) : null;
  // Отказ отправки под полями длинной формы оказался бы за прокруткой: кнопка наверху, а строка внизу
  const refusal = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (alert && slot) refusal.current?.scrollIntoView?.({ block: "center" });
  }, [alert, slot]);

  // Клавиша ввода на телефоне: «Далее» в строке, после которой есть поле, «Готово» в последней. Своё `enterKeyHint` автора остаётся
  useLayoutEffect(() => {
    const fields = form.current ? fieldsOf(form.current) : [];
    fields.forEach((el, i) => {
      if (!typed(el) || (el.hasAttribute("enterkeyhint") && el.dataset.puiEnter === undefined)) return;
      el.dataset.puiEnter = "";
      el.setAttribute("enterkeyhint", i < fields.length - 1 ? "next" : "done");
    });
  });

  const line = alert && (
    <p ref={refusal} className="pui-form-alert" role="alert">
      {alert}
    </p>
  );
  // Кнопка отправляет форму сама и отменяет родную отправку. Рамка, в которой приложение открыто, может запрещать формы
  // (песочница без allow-forms): тогда браузер молча не шлёт событие `submit`, и кнопка ничего бы не делала.
  // Клавиша ввода в строке приходит сюда же: браузер нажимает ею главную кнопку формы
  const button = (
    <Button
      type="submit"
      form={formId}
      variant="primary"
      danger={danger}
      busy={busy}
      disabled={disabled}
      narrowIcon={slot ? "check" : undefined}
      onClick={(event) => {
        event.preventDefault();
        if (form.current) sendNow(form.current);
      }}
    >
      {submit}
    </Button>
  );
  const footer = (
    <div className={cx("pui-form-footer", windowed && "pui-form-footer-dialog")}>
      {line}
      <div className="pui-form-actions">
        {windowed && actions}
        {button}
        {!windowed && actions}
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
        sendNow(event.currentTarget);
      }}
    >
      <FormErrors value={problems}>{children}</FormErrors>
      {inHead && page ? (
        // Пока шапка не нарисовала место, кнопки нет нигде: под полями она мелькнула бы и исчезла
        <>
          {line && <div className="pui-form-footer">{line}</div>}
          {slot &&
            createPortal(
              <>
                {actions}
                {button}
              </>,
              slot
            )}
        </>
      ) : dialog?.footer ? (
        createPortal(footer, dialog.footer)
      ) : (
        footer
      )}
    </form>
  );
}
