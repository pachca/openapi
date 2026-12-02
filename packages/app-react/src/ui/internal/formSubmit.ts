import { useEffect, useRef, useState, type FormEvent, type RefObject } from "react";
import { errorText } from "../errorText.js";
import { useBusy } from "./busy.js";
import { reportError } from "./toasts.js";
import { checkForm } from "./validity.js";

interface FormSubmit {
  busy: boolean;
  /** Ошибки под полями */
  problems: ReadonlyMap<string, string>;
  /** Строка над кнопками: отказ отправки или ошибка элемента без подписи */
  alert: string | undefined;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  /** Поля поменялись: убрать ошибки, которые больше не верны */
  recheck: () => void;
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
    console.error(error);
    setAlert(errorText(error));
  });

  const recheck = () => {
    if (problems.size === 0 || !form.current) return;
    const { fields } = checkForm(form.current);
    const left = new Map([...problems].filter(([id, text]) => fields.get(id) === text));
    if (left.size !== problems.size) setProblems(left);
  };
  useEffect(recheck);

  return {
    busy,
    problems,
    alert,
    recheck,
    onSubmit: (event) => {
      if (event.target !== event.currentTarget) return; // форма окна, открытого внутри этой формы
      event.preventDefault();
      event.stopPropagation();
      if (busy) return;
      const { fields, loose, first } = checkForm(event.currentTarget);
      setProblems(fields);
      setAlert(loose);
      if (first) return first.focus();
      void run(onSubmit).then((ok) => {
        if (ok && mounted.current) onDone();
      });
    },
  };
}
