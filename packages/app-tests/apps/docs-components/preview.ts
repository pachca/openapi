import { definePreview, fail } from "@pachca/app-sdk/preview";
import type { PaginationOptions } from "@pachca/app-sdk/server";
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

const tickets = Array.from({ length: 24 }, (_, i) => ({
  _id: i + 1,
  _creationTime: Date.now() - i * 3_600_000,
  title: ["Монитор 27 дюймов", "Доступ к аналитике", "Пропуск в новый офис", "Ноутбуки для продаж"][i % 4]!,
  status: ["new", "doing", "done"][i % 3]!,
  owner: ["Анна Орлова", "Марат Галеев", "Дарья Титова", "Игорь Смирнов"][i % 4]!,
  sum: 12000 + i * 7300,
}));
const ticketsOf = ({ status, search }: { status?: string; search: string }) =>
  tickets.filter((one) => (status === undefined || one.status === status) && one.title.toLowerCase().includes(search.toLowerCase()));

const invoices = Array.from({ length: 60 }, (_, i) => ({
  _id: i + 1,
  _creationTime: Date.now() - i * 3_600_000,
  title: `${["Ноутбуки для продаж", "Аренда зала", "Продление лицензий", "Кофе в офис", "Мониторы", "Печать буклетов"][i % 6]} № ${i + 1}`,
  owner: ["Анна Орлова", "Игорь Смирнов", "Марат Галеев", "Дарья Титова"][i % 4]!,
  team: ["Продажи", "Разработка", "Маркетинг", "Офис"][i % 4]!,
  due: `2026-12-${String((i % 28) + 1).padStart(2, "0")}`,
  paid: i % 3 !== 0,
  sum: 18000 + ((i * 7919) % 97) * 12500,
}));
const invoicesOf = ({ paid, team, owner }: { paid?: boolean; team?: string; owner?: string }) =>
  invoices.filter((one) => (paid === undefined || one.paid === paid) && (team === undefined || one.team === team) && (owner === undefined || one.owner === owner));

// #region page
/** Страница списка: курсор в примерах это номер строки. */
const pageOf = <T>(rows: T[], { numItems, cursor, endCursor }: PaginationOptions) => {
  const start = Number(cursor ?? 0);
  const end = Number(endCursor ?? start + numItems);
  return { page: rows.slice(start, end), isDone: endCursor === undefined && end >= rows.length, continueCursor: String(end) };
};
// #endregion

export default definePreview(api, {
  // Утро: календари по часам открываются с начала дня, а не с часа, когда снимали
  time: "09:30",
  data: {
    requests: {
      last: () => requests[0] ?? null,
      page: ({ paginationOpts }) => pageOf(requests, paginationOpts),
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
    tickets: {
      page: ({ paginationOpts, ...filter }) => pageOf(ticketsOf(filter), paginationOpts),
      count: (filter) => ticketsOf(filter).length,
    },
    invoices: {
      page: ({ paginationOpts, sort, ...filter }) => {
        const rows = invoicesOf(filter);
        // Названия в том же порядке, что у индекса by_title: по кодам символов, а не по алфавиту
        if (sort) rows.sort((a, b) => (sort.by === "sum" ? a.sum - b.sum : a.title < b.title ? -1 : 1) * (sort.direction === "asc" ? 1 : -1));
        return pageOf(rows, paginationOpts);
      },
      count: (filter) => invoicesOf(filter).length,
      remove: ({ ids }) => {
        for (const id of ids) invoices.splice(invoices.findIndex((one) => one._id === id), 1);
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
