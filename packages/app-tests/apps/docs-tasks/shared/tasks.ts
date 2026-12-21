/** Колонки доски по порядку. Ключ лежит в базе, название видно на экране. */
export const COLUMNS: Record<string, string> = { todo: "В планах", doing: "В работе", done: "Готово" };

/** Сюда попадает новая задача. */
export const FIRST_COLUMN = Object.keys(COLUMNS)[0]!;

/** Законченные задачи: доска показывает из них только свежие, а дата переноса сюда идёт в экспорт. */
export const LAST_COLUMN = Object.keys(COLUMNS).at(-1)!;

/** Сюда встаёт задача, когда её берут в работу. */
export const DOING = "doing";

type Tone = "gray" | "blue" | "green" | "yellow" | "red" | "purple";

/** Проекты команды. Цвет метки сотрудники видят на карточке. */
export const PROJECTS: Record<string, { name: string; tone: Tone }> = {
  product: { name: "Продукт", tone: "yellow" },
  design: { name: "Дизайн", tone: "purple" },
  dev: { name: "Разработка", tone: "blue" },
  marketing: { name: "Маркетинг", tone: "green" },
};

export const LIMITS = { title: 120, text: 2000, check: 200, checks: 20, comment: 1000 };

/** Для людей: 18.12.2026. */
export const shown = (date: string): string => date.split("-").reverse().join(".");
