import { plural } from "./plural.js";

type Control = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

interface FormProblems {
  /** Ошибки под полями: идентификатор поля и текст */
  fields: Map<string, string>;
  /** Ошибка элемента без `Field` вокруг: её показать негде, кроме строки над кнопками */
  loose: string | undefined;
  /** Куда поставить курсор */
  first: Control | undefined;
}

/** Проверить форму родными правилами браузера, тексты на русском. */
export function checkForm(form: HTMLFormElement): FormProblems {
  const result: FormProblems = { fields: new Map(), loose: undefined, first: undefined };
  for (const element of form.elements) {
    if (!isControl(element)) continue;
    const text = problemOf(element);
    if (!text) continue;
    result.first ??= element;
    const field = element.closest("[data-pui-field]")?.getAttribute("data-pui-field");
    if (!field) result.loose ??= text;
    else if (!result.fields.has(field)) result.fields.set(field, text);
  }
  return result;
}

const isControl = (element: Element): element is Control =>
  (element.tagName === "INPUT" && !["hidden", "submit", "button", "reset", "image"].includes((element as HTMLInputElement).type)) ||
  element.tagName === "TEXTAREA" ||
  element.tagName === "SELECT";

const isBlank = (element: Control) =>
  element.required && (element.tagName === "TEXTAREA" || (element as HTMLInputElement).type === "text") && element.value.trim() === "";

function problemOf(element: Control): string | undefined {
  if (element.matches(":disabled") || (element as HTMLInputElement).readOnly) return undefined;
  const { validity } = element;
  if (validity.valueMissing || isBlank(element)) return missing(element);
  if (validity.customError) return element.validationMessage;
  if (validity.valid) return undefined;
  if (validity.typeMismatch) return element.type === "email" ? "Проверьте адрес почты" : "Укажите ссылку целиком, вместе с https://";
  const { minLength, maxLength, min, max } = element as HTMLInputElement;
  if (validity.tooShort) return `Минимум ${plural(minLength, "символ", "символа", "символов")}`;
  if (validity.tooLong) return `Максимум ${plural(maxLength, "символ", "символа", "символов")}`;
  if (validity.rangeUnderflow) return `Не меньше ${min}`;
  if (validity.rangeOverflow) return `Не больше ${max}`;
  return "Проверьте, что заполнено верно";
}

function missing(element: Control): string {
  if (element.type === "checkbox") return "Отметьте, чтобы продолжить";
  if (element.type === "file") return "Пожалуйста, выберите файл";
  const isChoice = element.type === "radio" || element.tagName === "SELECT" || element.getAttribute("aria-hidden") === "true";
  return isChoice ? "Пожалуйста, выберите значение" : "Пожалуйста, заполните это поле";
}
