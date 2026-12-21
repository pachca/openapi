/** Этапы плана по порядку. Ключ лежит в базе, название видно на экране и в сообщениях бота. */
export const STAGES: Record<string, { name: string; plan: string }> = {
  week: { name: "Первая неделя", plan: "План на первую неделю" },
  month: { name: "Первый месяц", plan: "План на первый месяц" },
};

export const FIRST_STAGE = Object.keys(STAGES)[0]!;

/** Что лежит в материалах. */
export const KINDS: Record<string, { name: string; icon: "graduation-cap" | "file-text"; open: string }> = {
  course: { name: "Курс", icon: "graduation-cap", open: "Открыть курс" },
  doc: { name: "Документ", icon: "file-text", open: "Открыть документ" },
};

const MONTHS = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];

/** День словами: «15 декабря». */
export function dayName(day: string): string {
  const [, month, date] = day.split("-").map(Number);
  return `${date} ${MONTHS[month! - 1]}`;
}

export const LIMITS = { steps: 40, title: 120, text: 4000, minutes: 480, newcomers: 200, materials: 100, templates: 50, people: 1000 };

/** Длительность шага: «15 мин», «1 ч 30 мин». */
export function duration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return [h && `${h} ч`, (m || !h) && `${m} мин`].filter(Boolean).join(" ");
}

/** Число со словом: `count(3, "шаг", "шага", "шагов")` даёт «3 шага». */
export function count(n: number, one: string, few: string, many: string): string {
  const d = n % 10;
  const h = n % 100;
  return `${n} ${d === 1 && h !== 11 ? one : d >= 2 && d <= 4 && (h < 12 || h > 14) ? few : many}`;
}
