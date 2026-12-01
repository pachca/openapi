/** Настоящая дата в виде ГГГГ-ММ-ДД: 2026-02-31 не подходит. */
export function isDate(text: string): boolean {
  const ms = Date.parse(`${text}T00:00:00Z`);
  return !Number.isNaN(ms) && new Date(ms).toISOString().slice(0, 10) === text;
}

/** Дней в периоде вместе с первым и последним. */
export function daysIn(from: string, to: string): number {
  return (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000 + 1;
}

/** Есть ли у периодов общий день: каждый начинается не позже, чем кончается другой. */
export function overlap(a: { from: string; to: string }, b: { from: string; to: string }): boolean {
  return a.from <= b.to && b.from <= a.to;
}

/** Месяцы периода: с 2026-11-25 по 2027-01-08 это 2026-11, 2026-12 и 2027-01. */
export function monthsIn(from: string, to: string): string[] {
  const months: string[] = [];
  for (let month = from.slice(0, 7); month <= to.slice(0, 7); ) {
    months.push(month);
    const [year, number] = month.split("-").map(Number);
    month = new Date(Date.UTC(year!, number!, 1)).toISOString().slice(0, 7); // первое число следующего месяца
  }
  return months;
}
