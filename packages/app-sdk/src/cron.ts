// Диалект cron у расписаний: пять полей в UTC, как их разбирает платформа. Случаи общие с ней, contract/cron.json.

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
/** Дней в месяце, у февраля с 29-м. */
const MONTH_DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

interface Field {
  name: string;
  min: number;
  max: number;
  names?: readonly string[];
}
const FIELDS: readonly [Field, Field, Field, Field, Field] = [
  { name: "минута", min: 0, max: 59 },
  { name: "час", min: 0, max: 23 },
  { name: "день месяца", min: 1, max: 31 },
  { name: "месяц", min: 1, max: 12, names: MONTHS },
  { name: "день недели", min: 0, max: 6, names: DAYS },
];

const SHAPE = "нужны пять полей в UTC: минута, час, день месяца, месяц и день недели";

/** Число или имя месяца и дня недели, `null`, если это не они. */
function parseValue(text: string, { min, names }: Field): number | null {
  const named = names?.indexOf(text.toLowerCase()) ?? -1;
  if (named >= 0) return named + min;
  return /^\+?\d{1,9}$/.test(text) ? Number(text) : null;
}

/** Значения одного поля; `star`: поле не ограничивает день. Строка это ошибка. */
function parseField(text: string, field: Field): { values: ReadonlySet<number>; star: boolean } | string {
  const wrong = (why: string) => `поле «${text}» (${field.name}): ${why}`;
  const values = new Set<number>();
  let star = false;
  for (const part of text.split(",").filter(Boolean)) {
    const [range = "", every, ...slashes] = part.split("/");
    const [from = "", to, ...hyphens] = range.split("-");
    if (slashes.length || hyphens.length) return wrong(`не разобрать «${part}», диапазон пишется 1-5, шаг */15`);
    const any = from === "*" || from === "?";
    const start = any ? field.min : parseValue(from, field);
    const last = any || (to === undefined && every !== undefined) ? field.max : to === undefined ? start : parseValue(to, field);
    const step = every === undefined ? 1 : parseValue(every, { ...field, names: undefined });
    if (start === null || last === null || step === null) return wrong(`не разобрать «${part}»`);
    if (start < field.min || last > field.max) return wrong(`можно от ${field.min} до ${field.max}`);
    if (start > last) return wrong(`в диапазоне «${range}» начало больше конца`);
    if (step === 0) return wrong("шаг не бывает нулевым");
    star ||= any && step === 1;
    for (let value = start; value <= last; value += step) values.add(value);
  }
  return { values, star };
}

/** Почему платформа не примет расписание `cron`, `null`, если примет. */
export function cronProblem(spec: string): string | null {
  const parts = spec.trim().split(/\s+/);
  if (/[=@]/.test(spec)) return `${SHAPE}, без сокращений вроде @daily и без часового пояса`;
  if (parts.length !== FIELDS.length) return SHAPE;
  const fields: { values: ReadonlySet<number>; star: boolean }[] = [];
  for (const [i, field] of FIELDS.entries()) {
    const parsed = parseField(parts[i]!, field);
    if (typeof parsed === "string") return parsed;
    fields.push(parsed);
  }
  const [minutes, hours, days, months, weekdays] = fields as [(typeof fields)[0], (typeof fields)[0], (typeof fields)[0], (typeof fields)[0], (typeof fields)[0]];
  const onMonthDay = [...months.values].some((month) => [...days.values].some((day) => day <= MONTH_DAYS[month - 1]!));
  const onWeekday = months.values.size > 0 && weekdays.values.size > 0;
  // Заданы и день месяца, и день недели: хватает любого из них. Иначе день подходит под оба поля
  const runs = days.star || weekdays.star ? onMonthDay && onWeekday : onMonthDay || onWeekday;
  return runs && minutes.values.size && hours.values.size ? null : "такого дня нет, расписание никогда не сработает";
}
