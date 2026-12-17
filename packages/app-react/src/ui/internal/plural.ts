/**
 * Число со словом в нужной форме: `plural(24, "заявка", "заявки", "заявок")` даёт «24 заявки», с 1 «1 заявка», с 5 «5 заявок».
 * Слова идут в формах для 1, 2 и 5. Так подписывают число записей в `Toolbar`: `count={plural(rows.length, "заявка", "заявки", "заявок")}`.
 */
export function plural(count: number, one: string, few: string, many: string): string {
  const tens = Math.abs(count) % 100;
  const units = tens % 10;
  const word = tens > 10 && tens < 20 ? many : units === 1 ? one : units > 1 && units < 5 ? few : many;
  return `${count} ${word}`;
}
