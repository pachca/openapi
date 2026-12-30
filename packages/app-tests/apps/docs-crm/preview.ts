import { day, definePreview, fail, pending, type Actor } from "@pachca/app-sdk/preview";
import { api } from "./_generated/api";
import { FIRST_STAGE, LIMITS, STAGES, change } from "./shared/deals";

/** Имена придуманы: файл уходит с исходниками версии. Длинное имя первым ломает узкую вёрстку. */
const people = new Map([
  ["2", "Константин Александрович Преображенский-Оболенский"],
  ["1", "Мария Белова"],
  ["3", "Лев Ковалёв"],
  ["4", "Анна Смирнова"],
  ["5", "Тимур Галиев"],
]);

/** Фото есть не у всех: у остальных на его месте инициалы. */
const photos: Record<string, string> = {}; // фото на снимках нет: у всех цветные инициалы

const member = (id: string) => ({ name: people.get(id) ?? "Сотрудник", src: photos[id] });
const lead = (actor: Actor) => actor.audiences?.includes("leads") ?? false;
const ago = (hours: number) => Date.now() - hours * 3_600_000;

type Deal = {
  _id: number;
  _creationTime: number;
  company: string;
  contact: string;
  email?: string;
  phone?: string;
  sum: number;
  stage: string;
  owner: string;
  step?: string;
  stepOn?: string;
  notes?: string;
  reason?: string;
  wonOn?: string;
  comments: number;
};

let next = 20;
/** Все этапы, дела на сегодня и просроченные, длинное название компании, сделка без шага и почты. */
const deals: Deal[] = [
  { _id: 1, _creationTime: ago(30), company: "Кофейни «Зерно»", contact: "Ирина Кузнецова", email: "irina@zerno.example", sum: 180_000, stage: "new", owner: "4", step: "Провести демо", stepOn: day(0), comments: 1 },
  { _id: 2, _creationTime: ago(50), company: "Пекарня на Садовой", contact: "Алексей Волков", phone: "+7 912 345-67-89", sum: 48_000, stage: "new", owner: "3", step: "Уточнить бюджет", stepOn: day(2), comments: 0 },
  { _id: 10, _creationTime: ago(2), company: "Гостиница «Волна»", contact: "Сергей Орлов", sum: 0, stage: "new", owner: "1", comments: 0 },
  {
    _id: 3,
    _creationTime: ago(240),
    company: "Клиника «Улыбка»",
    contact: "Ольга Соколова",
    email: "o.sokolova@ulybka.example",
    phone: "+7 495 123-45-67",
    sum: 96_000,
    stage: "offer",
    owner: "2",
    step: "Отправить смету",
    stepOn: day(-3),
    notes: "Три филиала, начинают с одного. Решение принимает главный врач, Ольга готовит сравнение поставщиков.",
    comments: 4,
  },
  { _id: 4, _creationTime: ago(120), company: "Школа танцев «Ритм»", contact: "Иван Петров", sum: 70_000, stage: "offer", owner: "4", step: "Обсудить сроки", stepOn: day(1), comments: 1 },
  { _id: 5, _creationTime: ago(300), company: "Цветочная лавка «Флора»", contact: "Юлия Маркова", sum: 54_000, stage: "contract", owner: "5", step: "Получить подпись", stepOn: day(0), comments: 0 },
  {
    _id: 6,
    _creationTime: ago(500),
    company: "Производственная компания «Уральские металлоконструкции и сплавы»",
    contact: "Виктор Андреевич Широков-Задунайский",
    email: "v.shirokov-zadunaysky@ural-metall-splavy.example",
    sum: 2_450_000,
    stage: "contract",
    owner: "2",
    step: "Согласовать договор с юристами клиента и отправить итоговую версию на подпись",
    stepOn: day(-1),
    comments: 12,
  },
  { _id: 7, _creationTime: ago(700), company: "Автосервис «Мотор»", contact: "Дмитрий Лебедев", sum: 120_000, stage: "won", owner: "3", wonOn: day(-2), comments: 0 },
  { _id: 8, _creationTime: ago(900), company: "Студия йоги «Прана»", contact: "Елена Фролова", sum: 36_000, stage: "won", owner: "4", wonOn: day(-6), comments: 2 },
  { _id: 9, _creationTime: ago(800), company: "Типография «Оттиск»", contact: "Павел Зайцев", sum: 210_000, stage: "lost", owner: "5", reason: "Выбрали поставщика дешевле на 15%", comments: 0 },
];

let nextComment = 6;
/** Обсуждение клиники за три дня: подряд два от длинного имени. */
const comments: { _id: number; _creationTime: number; deal: number; author: string; text: string }[] = [
  { _id: 1, _creationTime: ago(70), deal: 3, author: "2", text: "Созвонились с Ольгой: им важна интеграция с записью пациентов. Смету жду от внедрения." },
  { _id: 2, _creationTime: ago(69.5), deal: 3, author: "2", text: "Ещё просили показать отчёт по повторным визитам." },
  { _id: 3, _creationTime: ago(30), deal: 3, author: "1", text: "Добавь в смету обучение администраторов, в прошлый раз это решило вопрос." },
  { _id: 4, _creationTime: ago(1), deal: 3, author: "4", text: "Смета у меня, пришлю после обеда" },
  { _id: 5, _creationTime: ago(3), deal: 1, author: "1", text: "На демо возьми кейс сети «Бодрое утро»" },
];

const history: { _id: number; deal: number; author: string; at: number; field: string; from?: string; to?: string }[] = [
  { _id: 1, deal: 3, author: "1", at: ago(240), field: "created" },
  { _id: 2, deal: 3, author: "1", at: ago(200), field: "owner", from: "1", to: "2" },
  { _id: 3, deal: 3, author: "2", at: ago(100), field: "stage", from: "new", to: "offer" },
  { _id: 4, deal: 3, author: "2", at: ago(60), field: "sum", from: "80000", to: "96000" },
];

const withOwner = (d: Deal) => ({ ...d, ownerName: member(d.owner).name, ownerPhoto: member(d.owner).src });
const editable = (actor: Actor, d: Deal) => lead(actor) || d.owner === actor.id;

/** Сорок сделок: длинные колонки и прокрутка доски. */
const COMPANIES = ["Салон «Лён»", "Кафе «Печка»", "Фитнес-клуб «Пульс»", "Книжный «Абзац»", "Ветклиника «Лапа»", "Хостел «Полка»", "Сервис «Чистый дом»", "Склад «Север»"];
const many = Array.from({ length: 40 }, (_, i) =>
  withOwner({
    _id: 100 + i,
    _creationTime: ago(i * 5),
    company: `${COMPANIES[i % COMPANIES.length]}, филиал ${(i % 5) + 1}`,
    contact: ["Ирина Кузнецова", "Алексей Волков", "Ольга Соколова", "Иван Петров"][i % 4]!,
    sum: 15_000 + i * 7_500,
    stage: Object.keys(STAGES)[i % 5]!,
    owner: String((i % 5) + 1),
    step: i % 5 < 3 ? "Перезвонить" : undefined,
    stepOn: i % 5 < 3 ? day((i % 7) - 3) : undefined,
    wonOn: i % 5 === 3 ? day(-(i % 10)) : undefined,
    reason: i % 5 === 4 ? "Нет бюджета в этом году" : undefined,
    comments: i % 4,
  })
);

export default definePreview(api, {
  // Мария Белова руководит продажами: правит все сделки и назначает ответственных
  actor: { id: "1", role: "user", audiences: ["leads"] },
  data: {
    people: {
      me: (_args, { actor }) => ({ id: actor.id, isAdmin: actor.role === "owner" || actor.role === "admin" }),
      hello: () => {}, // в Пачке берёт имя из Пачки, здесь имена уже в примерах
    },
    deals: {
      board: (_args, { actor }) => ({ lead: lead(actor), deals: deals.map(withOwner) }),
      get: ({ id }, { actor }) => {
        const d = deals.find((one) => one._id === id);
        if (!d) return null;
        return {
          ...withOwner(d),
          lead: lead(actor),
          canEdit: editable(actor, d),
          history: history
            .filter((h) => h.deal === id)
            .reverse()
            .map((h) => ({
              _id: h._id,
              at: h.at,
              text: h.field === "owner" ? change(h.field, member(h.from!).name, member(h.to!).name) : change(h.field, h.from, h.to),
              authorName: member(h.author).name,
              authorPhoto: member(h.author).src,
            })),
        };
      },
      team: () => [...people].map(([id, name]) => ({ id, name, src: photos[id] })),
      create: (args, { actor }) => {
        if (!args.company.trim()) return fail("bad_company", "Напишите название компании");
        if (!args.contact.trim()) return fail("bad_contact", "Напишите, с кем говорим");
        const id = next++;
        deals.unshift({ ...args, _id: id, _creationTime: Date.now(), stage: FIRST_STAGE, owner: args.owner || actor.id, comments: 0 });
        return id;
      },
      update: ({ id, ...args }, { actor }) => {
        const d = deals.find((one) => one._id === id);
        if (!d) return fail("not_found", "Сделку уже удалили", 404);
        if (!editable(actor, d)) return fail("forbidden", "Сделку правит её ответственный или руководитель продаж", 403);
        Object.assign(d, args);
      },
      move: ({ id, stage, reason }, { actor }) => {
        const d = deals.find((one) => one._id === id);
        if (!d) return fail("not_found", "Сделку уже удалили", 404);
        if (!editable(actor, d)) return fail("forbidden", "Сделку правит её ответственный или руководитель продаж", 403);
        if (stage === "lost" && !reason?.trim()) return fail("bad_reason", "Напишите причину отказа");
        Object.assign(d, { stage, reason: stage === "lost" ? reason : undefined, wonOn: stage === "won" ? day(0) : undefined });
      },
      remove: ({ id }) => {
        const i = deals.findIndex((one) => one._id === id);
        if (i >= 0) deals.splice(i, 1);
      },
    },
    comments: {
      list: ({ deal }, { actor }) => ({
        comments: comments
          .filter((c) => c.deal === deal)
          .map((c) => ({ _id: c._id, _creationTime: c._creationTime, text: c.text, authorName: member(c.author).name, authorPhoto: member(c.author).src })),
      }),
      add: ({ deal, text }, { actor }) => {
        const found = deals.find((d) => d._id === deal);
        if (!found) return fail("not_found", "Сделку уже удалили", 404);
        if (!text.trim() || text.trim().length > LIMITS.comment) return fail("bad_text", `Комментарий от 1 до ${LIMITS.comment} символов`);
        comments.push({ _id: nextComment++, _creationTime: Date.now(), deal, author: actor.id, text: text.trim() });
        found.comments += 1;
      },
    },
  },
  shots: [
    { path: "/deals", name: "board" },
    { path: "/deals", name: "due", click: ["Только на сегодня"] }, // только дела на сегодня и просроченные
    { path: "/deals/3", name: "deal" },
    { path: "/deals/3", name: "deal-stage", click: ["Этап"] }, // этап выбором под названием
    { path: "/deals/3", name: "comments", click: ["Комментарии"] },
    { path: "/deals/3", name: "history", click: ["История"] },
    { path: "/deals/3", name: "edit", click: ["Действия со сделкой", "Редактировать"] },
    { path: "/deals/3", name: "lose", click: ["Этап", "Отказ"] }, // окно с причиной отказа
    { path: "/deals/9", name: "lost" }, // причина отказа вместо следующего шага
    { path: "/deals", name: "new", click: ["Сделка"] },
    { path: "/deals", name: "many", data: { deals: { board: { lead: true, deals: many } } } },
    // Лев Ковалёв, менеджер: двигает и правит только свои сделки, чужие смотрит и комментирует
    { path: "/deals", name: "manager", actor: { id: "3", role: "user" } },
    { path: "/deals/3", name: "manager-deal", actor: { id: "3", role: "user" } },
    { path: "/deals", name: "empty", data: { deals: { board: { lead: true, deals: [] } } } },
    { path: "/deals", name: "loading", data: { deals: { board: pending } } },
    { path: "/deals/3", name: "deal-loading", data: { deals: { get: pending } } },
    { path: "/deals/3", name: "comments-loading", data: { comments: { list: pending } } },
    { path: "/deals", name: "error", data: { deals: { board: fail("platform_function_error", "Сбой в функции", 500) } } },
  ],
});
