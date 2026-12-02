import { createContext } from "react";

/** Ошибки проверки формы: идентификатор поля и текст. Их кладёт `Form`, показывает `FieldFrame`. */
export const FormErrors = createContext<ReadonlyMap<string, string>>(new Map());
