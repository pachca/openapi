import type { ReactNode } from "react";

/** Пустое значение: его показывают прочерком «—». Ноль не пустой. */
export const isEmpty = (value: ReactNode): boolean => value === undefined || value === null || value === "" || typeof value === "boolean";
