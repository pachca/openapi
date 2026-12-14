/** Слово при числе: `plural(3, "стикер", "стикера", "стикеров")`. */
export const plural = (n: number, one: string, few: string, many: string): string => {
  const [tens, units] = [Math.abs(n) % 100, Math.abs(n) % 10];
  if (tens > 10 && tens < 20) return many;
  return units === 1 ? one : units > 1 && units < 5 ? few : many;
};

/** Число со словом: «5 стикеров». */
export const count = (n: number, one: string, few: string, many: string): string => `${n} ${plural(n, one, few, many)}`;
