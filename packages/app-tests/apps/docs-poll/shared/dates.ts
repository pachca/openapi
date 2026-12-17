/** Пояс, в котором живёт команда: по нему сервер пишет время в сообщениях и выбирает час напоминания. */
export const OFFSET_HOURS = 3;
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** Какой сегодня день у команды, ГГГГ-ММ-ДД. */
export const today = (): string => new Date(Date.now() + OFFSET_HOURS * HOUR).toISOString().slice(0, 10);

/** Час по времени команды, `ГГГГ-ММ-ДДTЧЧ`: по нему список сотрудников сверяют с Пачкой раз в час */
export const hour = (): string => new Date(Date.now() + OFFSET_HOURS * HOUR).toISOString().slice(0, 13);

const MONTHS = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];

/** Момент по часам команды: «14 декабря, 18:00». */
export function when(ms: number): string {
  const at = new Date(ms + OFFSET_HOURS * HOUR);
  return `${at.getUTCDate()} ${MONTHS[at.getUTCMonth()]}, ${String(at.getUTCHours()).padStart(2, "0")}:${String(at.getUTCMinutes()).padStart(2, "0")}`;
}

/** Слово при числе, без самого числа: `wordFor(3, "голос", "голоса", "голосов")` даёт «голоса». */
export const wordFor = (n: number, one: string, few: string, many: string): string => {
  const d = n % 10;
  const h = n % 100;
  return d === 1 && h !== 11 ? one : d >= 2 && d <= 4 && (h < 12 || h > 14) ? few : many;
};

/** Сколько осталось до конца: «осталось 3 часа». */
export function left(ms: number, now: number): string {
  const rest = ms - now;
  if (rest < 60_000) return "заканчивается";
  const [n, words] =
    rest < HOUR ? [Math.floor(rest / 60_000), ["минута", "минуты", "минут"]] : rest < DAY ? [Math.floor(rest / HOUR), ["час", "часа", "часов"]] : [Math.floor(rest / DAY), ["день", "дня", "дней"]];
  const [one, few, many] = words as [string, string, string];
  return `${wordFor(n as number, "остался", "осталось", "осталось")} ${n} ${wordFor(n as number, one, few, many)}`;
}

/** Когда напомнить тем, кто не ответил: за сутки до конца, у короткого опроса на половине срока. Ночью не пишем. */
export function remindAt(now: number, closesAt: number): number | null {
  const whole = closesAt - now;
  if (whole < 2 * HOUR) return null;
  const at = closesAt - Math.min(DAY, whole / 2);
  const local = new Date(at + OFFSET_HOURS * HOUR);
  const hour = local.getUTCHours();
  if (hour >= 9 && hour < 21) return at;
  // Ночь переносим на 19:00 перед ней
  const evening = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() - (hour < 9 ? 1 : 0), 19) - OFFSET_HOURS * HOUR;
  return evening > now + HOUR ? evening : null;
}
