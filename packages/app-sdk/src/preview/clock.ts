/**
 * Часы снимка: поле `time` в preview.ts ставит на странице это время сегодняшнего дня, дальше часы идут. Выполняется в браузере
 * первым, до preview.ts и кода экранов, поэтому функция самодостаточна: ни импортов, ни внешних имён.
 */
export function shiftClock(times: Readonly<Record<string, string>>, cookie: string): void {
  const name = `${cookie}-${location.port || "80"}=`;
  const own = document.cookie.split(/;\s*/).find((part) => part.startsWith(name));
  const shot = (document.currentScript as HTMLScriptElement | null)?.dataset.shot ?? (own && decodeURIComponent(own.slice(name.length)));
  const time = (shot && times[shot]) || times[""];
  if (!time) return;
  const real = Date;
  const start = new real();
  const [hours = 0, minutes = 0] = time.split(":").map(Number);
  const shift = new real(start).setHours(hours, minutes, 0, 0) - start.getTime();
  const now = () => real.now() + shift;
  globalThis.Date = new Proxy(real, {
    construct: (target, args, self) => Reflect.construct(target, args.length ? args : [now()], self) as Date,
    apply: () => new real(now()).toString(),
    get: (target, key) => (key === "now" ? now : Reflect.get(target, key)),
  });
}
