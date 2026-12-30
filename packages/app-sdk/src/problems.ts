/** Место в объявлениях приложения: функция, шаг или другой экспорт, поле в нём и элемент списка. */
export interface Place {
  /** Как место называется в тексте: `reports.build`, `reports.build, шаг save`, `crons.nightly`. */
  at: string;
  /** Поле объявления: `calls`, `pachca.user`, `apps.metabase.bot`. */
  field?: string;
  /** Элемент списка в этом поле: `reports.get`. */
  item?: string;
  /** Как назвать место в тексте, если не `at`. */
  name?: string;
}

/** Ошибка или предупреждение: где исправлять и что не так. Места внутри текста это звенья цепочки. */
export interface Problem {
  place?: Place;
  text: readonly (string | Place)[];
}

/** Файл и строка места, если оно видно из кода. */
export type Locate = (place: Place) => string | undefined;

/** Текст проблемы: `server/reports.ts:12: reports.plan: schedules.bot: reports.build (server/reports.ts:20): …`. */
export function problemText({ place, text }: Problem, locate: Locate = () => undefined): string {
  const where = place && locate(place);
  const parts = text.map((part) => {
    if (typeof part === "string") return part;
    const at = locate(part);
    return `${part.name ?? part.at}${at ? ` (${at})` : ""}`;
  });
  return `${where ? `${where}: ` : ""}${parts.join("")}`;
}

/** Звенья цепочки через стрелку. */
export const chainText = (places: readonly Place[]): (string | Place)[] => places.flatMap((place, i) => (i ? [" → ", place] : [place]));

/** Места, которые нашёл разбор исходников. Не нашлось места элемента или поля: подойдёт место того, что их содержит. */
export class Places {
  readonly #where = new Map<string, string>();

  add({ at, field, item }: Place, where: string): void {
    const key = keyOf(at, field, item);
    if (!this.#where.has(key)) this.#where.set(key, where);
  }

  merge(other: Places): void {
    for (const [key, where] of other.#where) if (!this.#where.has(key)) this.#where.set(key, where);
  }

  readonly locate: Locate = ({ at, field = "", item }) => {
    const exact = item === undefined ? undefined : this.#where.get(keyOf(at, field, item));
    if (exact) return exact;
    for (let f = field; f; f = f.slice(0, Math.max(f.lastIndexOf("."), 0))) {
      const where = this.#where.get(keyOf(at, f));
      if (where) return where;
    }
    return this.#where.get(keyOf(at));
  };
}
const keyOf = (at: string, field = "", item = "") => `${at}\n${field}\n${item}`;
