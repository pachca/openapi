// Время расписаний: cron-выражение, часовой пояс и интервал. Те же правила применяет платформа, общие случаи лежат в
// contract/schedules.json. Ближайшие сроки считает платформа, здесь только проверка.

/** Поля выражения по порядку: название и границы. */
const FIELDS = [
  ["минута", 0, 59],
  ["час", 0, 23],
  ["день месяца", 1, 31],
  ["месяц", 1, 12],
  ["день недели", 0, 7],
] as const;
const CRON_MAX = 100;
/** Самый длинный месяц с таким номером: 29 февраля бывает. */
const MONTH_DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
/** Каждая часть с заглавной: регистр платформа различает. */
const ZONE = /^[A-Z][A-Za-z_]*(\/[A-Z][A-Za-z0-9_+-]*)+$/;

/** Наибольший интервал: 366 дней, как у отложенного задания. */
export const EVERY_MAX = 366 * 24 * 60;

/** Значения одной части поля (`*`, `5`, `1-5`, шаг через косую черту) или `null`, если так писать нельзя. */
function partValues(part: string, min: number, max: number): number[] | null {
  const m = /^(?:\*|(\d{1,2})(?:-(\d{1,2}))?)(?:\/(\d{1,2}))?$/.exec(part);
  if (!m) return null;
  const [, from, to, step] = m;
  // Шаг бывает у звёздочки и диапазона: `5/10` в разных cron значит разное
  if (step !== undefined && from !== undefined && to === undefined) return null;
  const a = from === undefined ? min : Number(from);
  const b = to !== undefined ? Number(to) : from === undefined ? max : a;
  // Шаг больше поля сработал бы один раз за круг: `*/90` в минутах это раз в час, а не в полтора часа
  const by = step === undefined ? 1 : Number(step);
  if (a < min || b > max || a > b || by < 1 || by > max) return null;
  const out: number[] = [];
  for (let n = a; n <= b; n += by) out.push(n);
  return out;
}

/** Поля выражения множествами значений или причина, по которой его не принять. */
function parseCron(expression: string): Set<number>[] | string {
  if ([...expression].length > CRON_MAX) return `выражение длиннее ${CRON_MAX} символов`;
  const fields = expression.trim().split(/\s+/).filter(Boolean);
  if (fields.length !== FIELDS.length) return `нужно пять полей (минута, час, день месяца, месяц, день недели), а здесь ${fields.length}`;
  const sets: Set<number>[] = [];
  for (const [i, [title, min, max]] of FIELDS.entries()) {
    const values = new Set<number>();
    for (const part of fields[i]!.split(",")) {
      const found = partValues(part, min, max);
      if (!found) return `${title} «${fields[i]}»: нужны числа от ${min} до ${max}, *, диапазон 1-5, шаг */5 или 1-9/2, список через запятую`;
      for (const n of found) values.add(n);
    }
    sets.push(values);
  }
  if (fields[2] !== "*" && fields[4] !== "*") return "заданы и день месяца, и день недели: оставьте одно. Если подходит любой из дней, объявите два расписания, а если нужны оба условия сразу, второе проверьте в самой функции";
  const first = Math.min(...sets[2]!);
  if (![...sets[3]!].some((month) => first <= MONTH_DAYS[month - 1]!)) return "такой даты не бывает";
  return sets;
}

/** Что не так с cron-выражением, `null`, если его можно запускать. */
export function cronProblem(expression: string): string | null {
  const parsed = parseCron(expression);
  return typeof parsed === "string" ? parsed : null;
}

/**
 * Часовой пояс: `UTC` или название вида `Europe/Moscow`. Форма проверяется до `Intl`: он принимает ещё сдвиги (`+03:00`),
 * сокращения и `europe/moscow`. Другой регистр внутри (`Europe/MOSCOW`) `Intl` тоже принимает, но возвращает исправленным,
 * по этому ответу он и виден.
 */
export function isTimezone(zone: string): boolean {
  if (zone === "UTC") return true;
  if (!ZONE.test(zone)) return false;
  try {
    const known = new Intl.DateTimeFormat("en-US", { timeZone: zone }).resolvedOptions().timeZone;
    return known === zone || known.toLowerCase() !== zone.toLowerCase(); // у старого названия `Intl` может вернуть новое
  } catch {
    return false;
  }
}

/** Интервал `every` в минутах. `NaN`, если задано не ровно одно из `minutes` и `hours` или это не число. */
export function everyMinutes(every: unknown): number {
  const { minutes, hours, ...rest } = (typeof every === "object" && every !== null ? every : {}) as Record<string, unknown>;
  if (Object.keys(rest).length || (minutes === undefined) === (hours === undefined)) return NaN;
  return typeof minutes === "number" ? minutes : typeof hours === "number" ? hours * 60 : NaN;
}

/** Сколько раз в час запускается расписание: подходящие минуты часа, у интервала с округлением вверх. Неверное время не считается. */
export function runsPerHour(time: { readonly cron?: string; readonly every?: number }): number {
  if (time.every !== undefined) return time.every >= 1 ? Math.ceil(60 / time.every) : 0;
  const parsed = parseCron(time.cron ?? "");
  return typeof parsed === "string" ? 0 : parsed[0]!.size;
}
