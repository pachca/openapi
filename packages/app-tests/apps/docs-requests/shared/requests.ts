import { daysIn } from "./dates";
import { wordFor } from "./words";

/** Для людей: 14.07.2027 или 14.07.2027 – 27.07.2027. */
export function period(startsOn: string, endsOn: string): string {
  const show = (date: string) => date.split("-").reverse().join(".");
  return startsOn === endsOn ? show(startsOn) : `${show(startsOn)} – ${show(endsOn)}`;
}

/** Порядок согласования: его выбирают в настройках типа и в своей заявке. */
export const MODES: Record<string, string> = { chain: "По очереди", all: "Все сразу", any: "Любой из них" };

export const MODE_HINTS: Record<string, string> = {
  chain: "Следующий получает заявку, когда согласовал предыдущий",
  all: "Заявка согласована, когда согласовали все",
  any: "Решает тот, кто ответил первым",
};

export const STATUSES: Record<string, string> = {
  pending: "На согласовании",
  approved: "Согласована",
  rejected: "Отклонена",
  canceled: "Отозвана",
};

/** Пределы: по ним поля не дают набрать лишнее, а сервер отказывает. */
export const LIMITS = { title: 60, hint: 140, text: 1000, comment: 500, approvers: 8, types: 30, sum: 1_000_000_000, days: 366, people: 2000 } as const;

/** Значки типов заявок на выбор. */
export const EMOJIS = ["🌴", "☀️", "🏠", "🤒", "✈️", "🛒", "💳", "🧾", "🔑", "💻", "🎓", "📄", "🚗", "🎉", "🛠️", "✍️"];

/** Значок заявки без типа. */
export const CUSTOM_EMOJI = "✍️";

/** Готовые типы для первого запуска: согласующих администратор назначит сам. */
export const STARTER = [
  { title: "Отпуск", emoji: "🌴", hint: "Ежегодный и за свой счёт", dates: true, sum: false },
  { title: "Отгул", emoji: "☀️", hint: "День-два по личным делам", dates: true, sum: false },
  { title: "Удалённая работа", emoji: "🏠", hint: "Работа не из офиса", dates: true, sum: false },
  { title: "Командировка", emoji: "✈️", hint: "Даты поездки и бюджет", dates: true, sum: true },
  { title: "Закупка", emoji: "🛒", hint: "Техника, программы, мебель", dates: false, sum: true },
  { title: "Доступ к системе", emoji: "🔑", hint: "Напишите, к чему и зачем", dates: false, sum: false },
];

/** 34 500 ₽: пробел между разрядами неразрывный, сумма не рвётся на строки. */
export const rubles = (sum: number): string => `${String(sum).replace(/\B(?=(\d{3})+(?!\d))/g, " ")} ₽`;

/** Главное о заявке одной строкой: «14.07.2027 – 27.07.2027, 14 дней · 34 500 ₽». */
export function facts(r: { startsOn?: string; endsOn?: string; sum?: number }): string {
  const parts: string[] = [];
  if (r.startsOn && r.endsOn) {
    const days = daysIn(r.startsOn, r.endsOn);
    parts.push(`${period(r.startsOn, r.endsOn)}, ${days} ${wordFor(days, "день", "дня", "дней")}`);
  }
  if (r.sum !== undefined) parts.push(rubles(r.sum));
  return parts.join(" · ");
}

/** Кто согласует, одной строкой: «По очереди: Мария Белова → Игорь Лесков». */
export function routeLine(mode: string, names: string[]): string {
  if (names.length === 0) return "Согласующих нет";
  if (names.length === 1) return `Согласует ${names[0]}`;
  if (mode === "chain") return `По очереди: ${names.join(" → ")}`;
  return `${mode === "any" ? "Любой из" : "Все сразу"}: ${names.join(", ")}`;
}
