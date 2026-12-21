/** Периоды сводки: сколько дней и по скольку дней в точке графика. Считаются по последний день в файле, а не по сегодня. */
export const PERIODS: Record<string, { name: string; days: number; step: number }> = {
  week: { name: "За неделю", days: 7, step: 1 },
  month: { name: "За 30 дней", days: 30, step: 1 },
  quarter: { name: "За квартал", days: 91, step: 7 },
};
