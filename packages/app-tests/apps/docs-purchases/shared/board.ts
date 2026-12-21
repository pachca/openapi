export type Tone = "gray" | "blue" | "green" | "yellow" | "red" | "purple";


/** Этап доски: ключ в базе, название и цвет кружка из цветов тегов Пачки, их предлагает `ColorPicker`. */
export type Stage = { key: string; name: string; color: string };

/** Цвет кружка этапа: `#RRGGBB`. Набор задаёт выбор цвета на экране. */
/** Цвет нового этапа, пока его не выбрали: синий из цветов тегов Пачки. */
export const DEFAULT_COLOR = "#029CF5";

export const isColor = (color: string): boolean => /^#[0-9a-f]{6}$/i.test(color);

/**
 * Этапы, пока их не меняли: так доска работает без настройки. Первая правка записывает их в базу.
 * Процесс любой: заявку заводят в любом этапе и прикладывают счёт когда угодно, этапы меняют редакторы этапов.
 */
export const DEFAULT_STAGES: Stage[] = [
  { key: "new", name: "Новые", color: "#E83A30" },
  { key: "approval", name: "На согласовании", color: "#FFA84F" },
  { key: "paid", name: "Оплачено", color: "#54D169" },
];

/** Сколько этапов может быть на доске. */
export const MAX_STAGES = 20;

/** На что тратим. Цвет метки сотрудники видят на карточке. */
export const CATEGORIES: Record<string, { name: string; tone: Tone }> = {
  hardware: { name: "Техника", tone: "blue" },
  office: { name: "Офис", tone: "green" },
  software: { name: "Программы", tone: "yellow" },
};

/** Длина текста: название и пояснение заявки, комментарий в обсуждении, название этапа. */
export const LIMITS = { title: 120, explanation: 500, comment: 1000, stage: 40 };
