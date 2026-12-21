/** Время в виде ЧЧ:ММ. */
export const isTime = (time: string): boolean => /^([01]\d|2[0-3]):[0-5]\d$/.test(time);

/** Минуты от полуночи: «10:30» это 630. */
export const minutes = (time: string): number => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

/** Время через столько-то минут после полуночи, `undefined` за полночью. */
export const timeAt = (total: number): string | undefined =>
  total < 0 || total >= 24 * 60 ? undefined : `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;

/** Встречи в один день пересекаются: одна начинается раньше, чем кончается другая. Время ЧЧ:ММ сравнивается строкой. */
export const overlaps = (a: { start: string; end: string }, b: { start: string; end: string }): boolean => a.start < b.end && b.start < a.end;

/** Метка времени начала: часы брони в поясе её офиса. `offset` в минутах от UTC. */
export const startsAt = (date: string, time: string, offset: number): number => Date.parse(`${date}T00:00:00Z`) + (minutes(time) - offset) * 60_000;

/** Сегодняшняя дата в поясе офиса. */
export const todayIn = (offset: number): string => new Date(Date.now() + offset * 60_000).toISOString().slice(0, 10);
