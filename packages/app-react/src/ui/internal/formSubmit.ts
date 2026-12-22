import { useEffect, useRef, useState, type FormEvent, type RefObject } from "react";
import { errorText } from "../errorText.js";
import { useBusy } from "./busy.js";
import { logError } from "./logError.js";
import { reportError } from "./toasts.js";
import { checkForm } from "./validity.js";

interface FormSubmit {
  busy: boolean;
  /** Ошибки под полями */
  problems: ReadonlyMap<string, string>;
  /** Строка над кнопками: отказ отправки или ошибка элемента без подписи */
  alert: string | undefined;
  /** Отправить форму: проверить поля и вызвать обработчик автора */
  submit: (form: HTMLFormElement) => void;
  /** Событие `submit` самой формы. Браузер шлёт его не всегда, поэтому кнопка и клавиша ввода зовут `submit` сами */
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  /** Поля поменялись: убрать ошибки, которые больше не верны */
  recheck: () => void;
}

/** Ближайший предок, который прокручивается по вертикали. */
function scroller(field: HTMLElement): HTMLElement | null {
  for (let node = field.parentElement; node; node = node.parentElement) {
    const { overflowY } = getComputedStyle(node);
    if ((overflowY === "auto" || overflowY === "scroll") && node.scrollHeight > node.clientHeight) return node;
  }
  return null;
}

/**
 * Курсор в первое поле с ошибкой. `focus()` сам показывает поле, только когда фокус в него переходит: если курсор уже там,
 * а экран с тех пор прокрутили до кнопки или кнопка стоит в шапке, поле осталось бы за краем. Тогда прокручиваем сами.
 */
function reveal(field: HTMLElement): void {
  field.focus();
  const frame = scroller(field)?.getBoundingClientRect();
  if (!frame) return;
  const box = field.getBoundingClientRect();
  if (box.top < frame.top || box.bottom > frame.bottom) field.scrollIntoView({ block: "center" });
}

/** Отправка формы: проверка полей, занятость, отказ строкой, закрытие окна после успеха. */
export function useFormSubmit(form: RefObject<HTMLFormElement | null>, onSubmit: () => unknown, onDone: () => void): FormSubmit {
  const [problems, setProblems] = useState<ReadonlyMap<string, string>>(new Map());
  const [alert, setAlert] = useState<string>();
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const [busy, run] = useBusy((error) => {
    if (!mounted.current) return reportError(error); // окно уже закрыли: отказ всё равно должны увидеть
    logError(error);
    setAlert(errorText(error));
  });

  const recheck = () => {
    if (problems.size === 0 || !form.current) return;
    const { fields } = checkForm(form.current);
    const left = new Map([...problems].filter(([id, text]) => fields.get(id) === text));
    if (left.size !== problems.size) setProblems(left);
  };
  useEffect(recheck);

  const submit = (target: HTMLFormElement) => {
    if (busy) return;
    const { fields, loose, first } = checkForm(target);
    setProblems(fields);
    setAlert(loose);
    if (first) return reveal(first);
    void run(onSubmit).then((ok) => {
      if (ok && mounted.current) onDone();
    });
  };

  return {
    busy,
    problems,
    alert,
    recheck,
    submit,
    onSubmit: (event) => {
      if (event.target !== event.currentTarget) return; // форма окна, открытого внутри этой формы
      event.preventDefault();
      event.stopPropagation();
      submit(event.currentTarget);
    },
  };
}
