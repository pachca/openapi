/** Склеить имена классов, пропустив пустые. */
export const cx = (...names: (string | false | null | undefined)[]): string => names.filter(Boolean).join(" ");
