import { definePreview, fail } from "@pachca/app-sdk/preview";
import { api } from "./_generated/api";

/** Ответы для `npx pachca-app preview`: с ними открываются примеры, которым нужен ответ функции (список с продолжением, настройки, подтверждение). */
const TITLES = ["Монитор 27 дюймов", "Доступ к аналитике", "Пропуск в новый офис", "Кресло в переговорную", "Лицензия на редактор", "Кофемашина на 3-й этаж"];

let next = 61;
const requests: { _id: number; _creationTime: number; title: string; reason?: string; days?: number; owner: string }[] = Array.from({ length: 60 }, (_, i) => ({
  _id: 60 - i,
  _creationTime: Date.now() - i * 3_600_000,
  title: `${TITLES[i % TITLES.length]}, заявка ${60 - i}`,
  owner: "1",
}));
let digest = true;

export default definePreview(api, {
  // Утро: календари по часам открываются с начала дня, а не с часа, когда снимали
  time: "09:30",
  data: {
    requests: {
      last: () => requests[0] ?? null,
      // #region page
      page: ({ paginationOpts: { numItems, cursor, endCursor } }) => {
        const start = Number(cursor ?? 0); // курсор примера это номер строки
        const end = Number(endCursor ?? start + numItems);
        return { page: requests.slice(start, end), isDone: endCursor === undefined && end >= requests.length, continueCursor: String(end) };
      },
      // #endregion
      add: ({ title, reason, days }, { actor }) => {
        requests.unshift({ _id: next, _creationTime: Date.now(), title, ...(reason && { reason }), ...(days !== undefined && { days }), owner: actor.id });
        return next++;
      },
      remove: ({ id }) => {
        const index = requests.findIndex((one) => one._id === id);
        if (index < 0) return fail("not_found", "Заявка не найдена", 404);
        requests.splice(index, 1);
      },
    },
    settings: {
      get: () => ({ digest }),
      setDigest: ({ on }) => {
        digest = on;
      },
    },
    codes: {
      check: ({ code }) => (code === "246810" ? undefined : fail("wrong_code", "Неверный код, проверьте СМС")),
    },
  },
});
