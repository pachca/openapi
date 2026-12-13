import { day, definePreview, fail, file, pending, type Actor, type Plain } from "@pachca/app-sdk/preview";
import type { Doc } from "@pachca/app-sdk/server";
import { api } from "./_generated/api";
import { STATUSES } from "./shared/items";
import type schema from "./schema";

type Item = Plain<Doc<typeof schema, "items">>;
type Watcher = Plain<Doc<typeof schema, "watchers">>;

/** Сотрудники пространства. Имена придуманы: файл уходит с исходниками версии. Длинное имя первым ломает узкую вёрстку. */
const staff = [
  { userId: "1", name: "Мария Белова", title: "Руководитель отдела закупок" },
  { userId: "2", name: "Константин Александрович Преображенский-Оболенский", title: "Юрист" },
  { userId: "3", name: "Ия Ли", title: "Дизайнер" },
  { userId: "4", name: "Анна Смирнова", title: "Бухгалтер" },
  { userId: "5", name: "Тимур Галиев", title: "" },
];
const nameOf = (userId: string) => staff.find((s) => s.userId === userId)?.name ?? "Сотрудник";

const isAdmin = (actor: Actor) => actor.role === "owner" || actor.role === "admin";
const notAdmin = () => fail("forbidden", "Настройки меняет администратор пространства", 403);
const missing = () => fail("not_found", "Запись не найдена", 404);
const foreign = () => fail("forbidden", "Менять можно только свои записи", 403);
const ago = (days: number) => Date.now() - days * 86_400_000;

/** Файл у записи. В просмотре его адрес ведёт на заглушку с тем же именем. */
const contract = file("Договор поставки №148.pdf");
const files = new Map([[contract.id, "Договор поставки №148.pdf"]]);

let next = 12;
/**
 * Записи за полгода (их считает «Сводка»), во всех статусах. Длинное название, нулевая сумма, сумма в миллионы,
 * запись без срока и запись с файлом.
 */
const items: Item[] = [
  { _id: 11, _creationTime: ago(0), title: "Канцелярия на квартал", status: "new", sum: 12_400, dueOn: day(7), owner: "3" },
  {
    _id: 10,
    _creationTime: ago(2),
    title: "Договор поставки серверного оборудования для нового офиса с монтажом, настройкой и гарантийным обслуживанием на три года",
    status: "doing",
    sum: 4_870_000,
    dueOn: day(21),
    file: contract.id,
    owner: "2",
  },
  { _id: 9, _creationTime: ago(5), title: "Пропуска для стажёров", status: "new", sum: 0, owner: "1" },
  { _id: 8, _creationTime: ago(12), title: "Обучение по охране труда", status: "doing", sum: 36_000, dueOn: day(3), owner: "4" },
  { _id: 7, _creationTime: ago(25), title: "Ремонт кондиционера", status: "done", sum: 18_500, owner: "5" },
  { _id: 6, _creationTime: ago(40), title: "Мебель в переговорную", status: "done", sum: 215_000, dueOn: day(-30), owner: "1" },
  { _id: 5, _creationTime: ago(62), title: "Подписка на сервис рассылок", status: "done", sum: 48_000, owner: "3" },
  { _id: 4, _creationTime: ago(80), title: "Кофемашина", status: "done", sum: 96_000, owner: "4" },
  { _id: 3, _creationTime: ago(105), title: "Ноутбуки для отдела продаж", status: "done", sum: 1_120_000, owner: "2" },
  { _id: 2, _creationTime: ago(130), title: "Аренда зала для конференции", status: "done", sum: 340_000, owner: "1" },
  { _id: 1, _creationTime: ago(160), title: "Визитки", status: "done", sum: 7_200, owner: "5" },
];

const canEdit = (actor: Actor, item: Item) => item.owner === actor.id || isAdmin(actor);
const named = (actor: Actor, list: Item[]) => list.map((x) => ({ ...x, ownerName: nameOf(x.owner), canEdit: canEdit(actor, x) }));
const newest = () => [...items].sort((a, b) => b._creationTime - a._creationTime);

/** Пятьдесят строк, а в конце строка-заготовка: продолжение грузится при прокрутке. */
const many = {
  items: Array.from({ length: 50 }, (_, i) => ({
    _id: 100 + i,
    _creationTime: ago(i),
    title: ["Картриджи", "Командировка в Казань", "Доставка образцов клиенту", "Абонемент в бассейн", "Перевод документов"][i % 5]!,
    status: Object.keys(STATUSES)[i % 3]!,
    sum: 2_000 + i * 1_350,
    owner: staff[i % 5]!.userId,
    ownerName: staff[i % 5]!.name,
    canEdit: i % 2 === 0,
  })),
  more: true,
};

let notify = true;
const watchers: Watcher[] = [
  { _id: 1, _creationTime: ago(30), userId: "1", name: "Мария Белова" },
  { _id: 2, _creationTime: ago(20), userId: "2", name: "Константин Александрович Преображенский-Оболенский" },
];
let nextWatcher = 3;

export default definePreview(api, {
  actor: { id: "1", role: "admin" },
  data: {
    people: {
      me: (_args, { actor }) => ({ id: actor.id, isAdmin: isAdmin(actor) }),
      hello: () => {}, // в Пачке берёт имя из Пачки, здесь имена уже в примерах
    },
    items: {
      list: (_args, { actor }) => named(actor, newest()),
      page: ({ status, limit }, { actor }) => {
        const rows = newest().filter((x) => status === "all" || x.status === status);
        return { items: named(actor, rows.slice(0, limit)), more: rows.length > limit };
      },
      get: ({ id }, { actor }) => {
        const item = items.find((x) => x._id === id);
        if (!item) return null;
        return { ...item, ownerName: nameOf(item.owner), fileName: item.file && (files.get(item.file) ?? "Файл"), canEdit: canEdit(actor, item) };
      },
      fileUrl: ({ id }) => {
        const item = items.find((x) => x._id === id);
        return item?.file ? file(files.get(item.file) ?? "Файл").downloadUrl : missing();
      },
      add: (args, { actor }) => {
        const title = args.title.trim();
        if (!title || title.length > 120) return fail("bad_title", "Название от 1 до 120 символов");
        const _id = next++;
        items.push({ ...args, _id, _creationTime: Date.now(), title, status: "new", owner: actor.id });
        return _id;
      },
      discard: () => {}, // файл в просмотре живёт до перезапуска, удалять нечего
      setStatus: ({ id, status }, { actor }) => {
        const item = items.find((x) => x._id === id);
        if (!item) return missing();
        if (!canEdit(actor, item)) return foreign();
        if (!Object.hasOwn(STATUSES, status)) return fail("bad_status", "Такого статуса нет");
        item.status = status;
      },
      remove: ({ id }, { actor }) => {
        const i = items.findIndex((x) => x._id === id);
        if (i < 0) return missing();
        if (!canEdit(actor, items[i]!)) return foreign();
        items.splice(i, 1);
      },
    },
    settings: {
      get: (_args, { actor }) => (isAdmin(actor) ? { notify, watchers: [...watchers].sort((a, b) => a.userId.localeCompare(b.userId)) } : notAdmin()),
      setNotify: ({ on }, { actor }) => {
        if (!isAdmin(actor)) return notAdmin();
        notify = on;
      },
      search: ({ text }, { actor }) => {
        if (!isAdmin(actor)) return notAdmin();
        const words = text.trim().toLowerCase();
        return words ? staff.filter((s) => `${s.name} ${s.title}`.toLowerCase().includes(words)).slice(0, 10) : [];
      },
      addWatcher: ({ userId }, { actor }) => {
        if (!isAdmin(actor)) return notAdmin();
        const person = staff.find((s) => s.userId === userId);
        if (!person) return fail("not_found", "Сотрудник не найден", 404);
        if (!watchers.some((w) => w.userId === userId)) watchers.push({ _id: nextWatcher++, _creationTime: Date.now(), userId, name: person.name });
      },
      removeWatcher: ({ id }, { actor }) => {
        if (!isAdmin(actor)) return notAdmin();
        const i = watchers.findIndex((w) => w._id === id);
        if (i >= 0) watchers.splice(i, 1);
      },
    },
  },
  shots: [
    { path: "/items", name: "list" },
    { path: "/items", name: "new", click: ["Запись"] }, // окно «Новая запись»
    { path: "/items/10", name: "card" }, // длинное название, файл, срок
    { path: "/board", name: "board" },
    { path: "/table", name: "table" },
    { path: "/numbers", name: "numbers" },
    { path: "/settings", name: "settings" },
    { path: "/items", name: "many", data: { items: { page: many } } },
    { path: "/items", name: "empty", data: { items: { page: { items: [], more: false } } } }, // «Здесь пока пусто»
    { path: "/items", name: "loading", data: { items: { page: pending } } },
    { path: "/items", name: "error", data: { items: { page: fail("function_error", "Сбой в функции", 500) } } },
    { path: "/board", name: "employee", actor: { id: "4", role: "user" } }, // двигаются только свои карточки, нет вкладки «Настройки»
  ],
});
