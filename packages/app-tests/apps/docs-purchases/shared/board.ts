/** Колонки доски по порядку. Ключ лежит в базе, название видно на экране. */
export const COLUMNS: Record<string, string> = { new: "Новые", approval: "На согласовании", paid: "Оплачено" };

/** Сюда попадает новая заявка. Пока она здесь, автор может её убрать. */
export const FIRST_COLUMN = Object.keys(COLUMNS)[0]!;

/** Законченные заявки: из последней колонки доска показывает только свежие. */
export const LAST_COLUMN = Object.keys(COLUMNS).at(-1)!;

/** На что тратим. Цвет метки сотрудники видят на карточке. */
export const CATEGORIES: Record<string, { name: string; tone: string }> = {
  hardware: { name: "Техника", tone: "#e8edff" },
  office: { name: "Офис", tone: "#e4f5ea" },
  software: { name: "Программы", tone: "#fff0d6" },
};
