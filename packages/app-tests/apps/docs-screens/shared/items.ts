/** Статусы по порядку: ключ лежит в базе, название видно на экране. */
export const STATUSES: Record<string, string> = { new: "Новая", doing: "В работе", done: "Готово" };

/** Цвет статуса: серый, синий идёт, жёлтый ждёт, зелёный готово, красный отказ. */
export const TONES: Record<string, "gray" | "blue" | "yellow" | "green" | "red"> = { new: "yellow", doing: "blue", done: "green" };

/** 48000 → «48 000 ₽» */
export const money = (sum: number): string => `${sum.toLocaleString("ru-RU")} ₽`;

/** 2026-12-10 → «10 декабря» */
export const day = (date: string): string => new Date(`${date}T12:00`).toLocaleDateString("ru-RU", { day: "numeric", month: "long" });
