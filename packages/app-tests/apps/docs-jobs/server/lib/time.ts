/** Разница часового пояса с UTC в момент at, в миллисекундах. Для Europe/Moscow это 3 часа. */
function zoneOffset(at: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
  }).formatToParts(at);
  const part = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const local = Date.UTC(part("year"), part("month") - 1, part("day"), part("hour"), part("minute"), part("second"));
  return local - Math.floor(at / 1000) * 1000;
}

/** Ближайшее после now время, когда в поясе timeZone наступает hour часов. Метка времени в миллисекундах. */
export function nextRunAt(now: number, hour: number, timeZone: string): number {
  const today = new Date(now + zoneOffset(now, timeZone));
  for (let day = 0; ; day++) {
    const local = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() + day, hour);
    const at = local - zoneOffset(local - zoneOffset(now, timeZone), timeZone);
    if (at > now) return at;
  }
}
