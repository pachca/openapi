/** Пределы: по ним поля не дают набрать лишнее, а сервер отказывает. */
export const LIMITS = { title: 100, name: 40, seats: 200, guests: 50, offices: 20, rooms: 50, perDay: 50, ahead: 180, hours: 12, people: 2000 } as const;

/** Пояса офисов в минутах от UTC. */
export const ZONES = [
  { value: "120", label: "UTC+2, Калининград" },
  { value: "180", label: "UTC+3, Москва" },
  { value: "240", label: "UTC+4, Самара" },
  { value: "300", label: "UTC+5, Екатеринбург" },
  { value: "360", label: "UTC+6, Омск" },
  { value: "420", label: "UTC+7, Новосибирск" },
  { value: "480", label: "UTC+8, Иркутск" },
  { value: "540", label: "UTC+9, Якутск" },
  { value: "600", label: "UTC+10, Владивосток" },
  { value: "660", label: "UTC+11, Магадан" },
  { value: "720", label: "UTC+12, Камчатка" },
];

export const zoneName = (offset: number): string => ZONES.find((z) => z.value === String(offset))?.label ?? `UTC${offset < 0 ? "−" : "+"}${Math.abs(offset) / 60}`;

/** Сколько человек помещается и что есть в комнате: «до 8 человек · экран · ВКС». */
export function equipment(room: { seats: number; screen: boolean; video: boolean }): string {
  const units = room.seats % 10;
  const people = units === 1 && room.seats % 100 !== 11 ? "человека" : "человек";
  return [`до ${room.seats} ${people}`, room.screen && "экран", room.video && "ВКС"].filter(Boolean).join(" · ");
}

/** Коротко для строки календаря: «12 мест · экран · ВКС». */
export function brief(room: { seats: number; screen: boolean; video: boolean }): string {
  const n = room.seats % 100;
  const word = n % 10 === 1 && n !== 11 ? "место" : n % 10 >= 2 && n % 10 <= 4 && (n < 12 || n > 14) ? "места" : "мест";
  return [`${room.seats} ${word}`, room.screen && "экран", room.video && "ВКС"].filter(Boolean).join(" · ");
}
