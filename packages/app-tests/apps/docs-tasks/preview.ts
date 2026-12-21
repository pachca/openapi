import { day, definePreview, fail, file, pending, type Actor } from "@pachca/app-sdk/preview";
import { api } from "./_generated/api";
import { taskBlocks, taskHeight } from "./shared/card";
import { FIRST_COLUMN, LAST_COLUMN, LIMITS, PROJECTS } from "./shared/tasks";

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

const nameOf = (id: string) => people.get(id) ?? "Сотрудник";
const ago = (hours: number) => Date.now() - hours * 3_600_000;

type Task = {
  _id: number;
  _creationTime: number;
  number: number;
  title: string;
  text?: string;
  status: string;
  project: string;
  urgent: boolean;
  dueOn?: string;
  assignee?: string;
  author: string;
  doneOn?: string;
  checks: number;
  checked: number;
  comments: number;
};

/**
 * Продуктовая команда на неделе. Все три колонки, просроченный срок, срок сегодня, задача без исполнителя, длинное название.
 * Мария Белова (кто смотрит) автор задачи #139 и исполнитель #142 и #135: их она двигает, остальные только открывает.
 */
const tasks: Task[] = [
  { _id: 12, _creationTime: ago(3), number: 142, title: "Собрать отзывы о новой версии", status: "todo", project: "product", urgent: false, dueOn: day(4), assignee: "1", author: "4", checks: 2, checked: 0, comments: 1 },
  {
    _id: 11,
    _creationTime: ago(20),
    number: 141,
    title: "Описать сценарии для мобильного приложения: офлайн-режим, синхронизация черновиков и повтор отправки",
    status: "todo",
    project: "dev",
    urgent: true,
    dueOn: day(-2),
    assignee: "2",
    author: "3",
    checks: 3,
    checked: 0,
    comments: 0,
  },
  { _id: 10, _creationTime: ago(30), number: 140, title: "Подготовить письмо клиентам", status: "todo", project: "marketing", urgent: false, author: "5", checks: 0, checked: 0, comments: 0 },
  {
    _id: 9,
    _creationTime: ago(50),
    number: 139,
    title: "Сверстать страницу тарифов",
    text: "Три тарифа в ряд, годовая оплата со скидкой. Макет в треде, тексты согласованы с маркетингом.\n\nНа телефоне тарифы друг под другом, кнопка «Попробовать» всегда видна.",
    status: "doing",
    project: "design",
    urgent: true,
    dueOn: day(0),
    assignee: "4",
    author: "1",
    checks: 3,
    checked: 1,
    comments: 4,
  },
  { _id: 8, _creationTime: ago(70), number: 138, title: "Проверить форму регистрации", status: "doing", project: "product", urgent: false, dueOn: day(2), assignee: "3", author: "2", checks: 2, checked: 1, comments: 1 },
  { _id: 7, _creationTime: ago(90), number: 137, title: "Обновить иконки в приложении", status: "doing", project: "design", urgent: false, assignee: "5", author: "5", checks: 0, checked: 0, comments: 0 },
  { _id: 6, _creationTime: ago(120), number: 136, title: "Провести интервью с командами", status: "done", project: "product", urgent: false, assignee: "4", author: "1", doneOn: day(-1), checks: 2, checked: 2, comments: 1 },
  { _id: 5, _creationTime: ago(150), number: 135, title: "Согласовать план запуска", status: "done", project: "marketing", urgent: false, dueOn: day(-4), assignee: "1", author: "4", doneOn: day(-3), checks: 2, checked: 2, comments: 2 },
];

const checks = [
  { id: 1, task: 9, text: "Сетка тарифов на компьютере", done: true },
  { id: 2, task: 9, text: "Тарифы на телефоне друг под другом", done: false },
  { id: 3, task: 9, text: "Переключатель «Месяц / Год» с пересчётом цены", done: false },
  { id: 4, task: 12, text: "Опросить десять клиентов", done: false },
  { id: 5, task: 12, text: "Свести ответы в таблицу", done: false },
];

let nextComment = 5;
/** Обсуждение страницы тарифов за три дня: подряд два от длинного имени. */
const comments = [
  { _id: 1, _creationTime: ago(50), task: 9, author: "4", text: "Макет готов, ссылку оставила в треде." },
  { _id: 2, _creationTime: ago(26), task: 9, author: "2", text: "Годовую скидку пишем как «−20%» или суммой? В макете по-разному." },
  { _id: 3, _creationTime: ago(25.5), task: 9, author: "2", text: "И ещё: на телефоне кнопка «Попробовать» уезжает под цену, поправим?" },
  { _id: 4, _creationTime: ago(1), task: 9, author: "1", text: "Пишем процентом, сумму показываем под ценой. Кнопку подниму." },
];

const canChange = (task: Task, actor: Actor) => task.author === actor.id || task.assignee === actor.id;
const withNames = (t: Task) => ({ ...t, assigneeName: t.assignee && nameOf(t.assignee), assigneePhoto: t.assignee && photos[t.assignee] });

function detail(id: number, actor: Actor) {
  const task = tasks.find((t) => t._id === id);
  if (!task) return null;
  return {
    ...withNames(task),
    authorName: nameOf(task.author),
    authorPhoto: photos[task.author],
    checklist: checks.filter((c) => c.task === id).map(({ id, text, done }) => ({ id, text, done })),
    canChange: canChange(task, actor),
  };
}

let next = 13;

export default definePreview(api, {
  actor: { id: "1", role: "user" },
  data: {
    people: {
      me: (_args, { actor }) => ({ id: actor.id, isAdmin: actor.role === "owner" || actor.role === "admin" }),
      hello: () => {}, // в Пачке берёт имя из Пачки, здесь имена уже в примерах
    },
    team: {
      list: () => [...people].map(([id, name]) => ({ id, name, src: photos[id] })),
      refresh: () => {},
    },
    tasks: {
      board: () => tasks.map(withNames),
      get: ({ id }, { actor }) => detail(id, actor),
      create: ({ checklist, ...args }, { actor }) => {
        const title = args.title.trim();
        if (!title || title.length > LIMITS.title) return fail("bad_title", `Название от 1 до ${LIMITS.title} символов`);
        const list = checklist.map((c) => c.text.trim()).filter(Boolean);
        const id = next++;
        tasks.unshift({ ...args, _id: id, _creationTime: Date.now(), number: 130 + id, title, status: FIRST_COLUMN, author: actor.id, checks: list.length, checked: 0, comments: 0 });
        list.forEach((text, i) => checks.push({ id: id * 100 + i, task: id, text, done: false }));
        return id;
      },
      update: ({ id, ...args }, { actor }) => {
        const task = tasks.find((t) => t._id === id);
        if (!task) return fail("not_found", "Задачу уже удалили", 404);
        if (!canChange(task, actor)) return fail("forbidden", "Задачу меняют её автор и исполнитель", 403);
        const { checklist, ...rest } = args;
        Object.assign(task, rest, { title: args.title.trim() });
        // Прежние пункты остаются со своими отметками, новые без отметки
        const keep = new Set(checklist.flatMap((c) => (c.id === undefined ? [] : [c.id])));
        for (let i = checks.length - 1; i >= 0; i--) if (checks[i]!.task === id && !keep.has(checks[i]!.id)) checks.splice(i, 1);
        checklist.forEach((c, i) => (c.id === undefined ? checks.push({ id: id * 100 + 50 + i, task: id, text: c.text, done: false }) : Object.assign(checks.find((x) => x.id === c.id)!, { text: c.text })));
        Object.assign(task, { checks: checklist.length, checked: checks.filter((c) => c.task === id && c.done).length });
      },
      take: ({ id }, { actor }) => {
        const task = tasks.find((t) => t._id === id);
        if (!task) return fail("not_found", "Задачу уже удалили", 404);
        if (task.assignee && task.assignee !== actor.id) return fail("taken", "Задачу уже взял другой сотрудник", 409);
        Object.assign(task, { assignee: actor.id, status: "doing" });
      },
      move: ({ id, status }, { actor }) => {
        const task = tasks.find((t) => t._id === id);
        if (!task) return fail("not_found", "Задачу уже удалили", 404);
        if (!canChange(task, actor)) return fail("forbidden", "Задачу переносят её автор и исполнитель", 403);
        Object.assign(task, { status, doneOn: status === LAST_COLUMN ? day(0) : undefined });
      },
      check: ({ id, done }) => {
        const item = checks.find((c) => c.id === id);
        const task = tasks.find((t) => t._id === item?.task);
        if (!item || !task) return fail("not_found", "Пункт уже убрали из чек-листа", 404);
        if (item.done !== done) task.checked += done ? 1 : -1;
        item.done = done;
      },
      remove: ({ id }, { actor }) => {
        const i = tasks.findIndex((t) => t._id === id);
        if (i < 0) return;
        if (!canChange(tasks[i]!, actor)) return fail("forbidden", "Задачу удаляют её автор и исполнитель", 403);
        tasks.splice(i, 1);
      },
    },
    comments: {
      list: ({ task }, { actor }) => ({
        comments: comments
          .filter((c) => c.task === task)
          .map((c) => ({ _id: c._id, _creationTime: c._creationTime, text: c.text, authorName: nameOf(c.author), authorPhoto: photos[c.author] })),
      }),
      add: ({ task, text }, { actor }) => {
        const found = tasks.find((t) => t._id === task);
        if (!found) return fail("not_found", "Задачу уже удалили", 404);
        if (!text.trim() || text.trim().length > LIMITS.comment) return fail("bad_text", `Комментарий от 1 до ${LIMITS.comment} символов`);
        comments.push({ _id: nextComment++, _creationTime: Date.now(), task, author: actor.id, text: text.trim() });
        found.comments += 1;
      },
    },
    csv: {
      // В выгрузке названия вместо ключей и имена вместо id
      rows: () => tasks.map((t) => ({ number: t.number, title: t.title, project: PROJECTS[t.project]?.name ?? t.project, status: t.status, urgent: t.urgent, dueOn: t.dueOn ?? "", assignee: t.assignee ? nameOf(t.assignee) : "", assigneeId: t.assignee ?? "", createdOn: day(0), doneOn: t.doneOn ?? "" })),
      createFile: ({ filename }) => ({ uploadUuid: file(filename).id, uploadUrl: file(filename).url, strategy: ["upload_url" as const] }), // в Пачке адрес загрузки временного файла
    },
    card: {
      task: ({ id }, { actor }) => ({ blocks: taskBlocks(detail(id, actor)) }),
    },
  },
  shots: [
    { path: "/tasks", name: "board" },
    { path: "/tasks/9", name: "task" }, // своя задача: обсуждение, меню, удаление
    { path: "/tasks/9", name: "task-checklist", click: ["Чек-лист"] },
    { path: "/tasks/9", name: "task-comments", click: ["Комментарии"] },
    { path: "/tasks/9", name: "comments-loading", data: { comments: { list: pending } }, click: ["Комментарии"] },
    { path: "/tasks/11", name: "task-other", actor: { id: "5", role: "user" } }, // чужая задача: срок прошёл, только смотреть и комментировать
    { path: "/tasks/11", name: "task-other-checklist", actor: { id: "5", role: "user" }, click: ["Чек-лист"] },
    { path: "/tasks/10", name: "task-free", actor: { id: "3", role: "user" } }, // задача без исполнителя: любой берёт её в работу
    { path: "/tasks/10", name: "task-take", actor: { id: "3", role: "user" }, click: ["Взять в работу"] }, // взял: исполнитель он, задача в работе
    { path: "/tasks/10", name: "task-free-own", actor: { id: "5", role: "user" } }, // автор свободной задачи: кнопка рядом со статусом и меню
    { path: "/tasks/9", name: "task-status", click: ["Статус"] },
    { path: "/tasks/9", name: "task-menu", click: ["Действия с задачей"] },
    { path: "/tasks/9", name: "task-edit", click: ["Действия с задачей", "Редактировать"] },
    { path: "/tasks", name: "new", click: ["Задача"] }, // окно «Новая задача»
    { path: "/tasks", name: "mine", click: ["Только мои"] },
    { path: "/tasks", name: "empty", data: { tasks: { board: [] } } }, // «Задач пока нет»
    { path: "/tasks", name: "loading", data: { tasks: { board: pending } } },
  ],
  // Задача в сообщении бота у исполнителя: статус, срок, чек-лист и кнопка следующего шага
  widgets: [
    { fn: api.card.task, args: { id: 9 }, height: taskHeight({ ...tasks.find((t) => t._id === 9)!, canChange: true }), path: "/tasks/9", name: "task-message", actor: { id: "4", role: "user" } },
  ],
});
