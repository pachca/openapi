import { day, definePreview, fail, pending, type Actor } from "@pachca/app-sdk/preview";
import { api } from "./_generated/api";
import { KINDS, STAGES } from "./shared/plans";

/** Имена придуманы: файл уходит с исходниками версии. Длинное имя первым ломает узкую вёрстку. */
const people = new Map([
  ["2", "Константин Александрович Преображенский-Оболенский"],
  ["1", "Мария Белова"],
  ["3", "Лев Ковалёв"],
  ["4", "Анна Смирнова"],
  ["5", "Тимур Галиев"],
  ["6", "Вера Никитина"],
]);

/** Фото есть не у всех: у остальных на его месте инициалы. */
const photos: Record<string, string> = {}; // фото на снимках нет: у всех цветные инициалы

const person = (id: string) => ({ id, name: people.get(id) ?? "Сотрудник", photo: photos[id] });
const isHr = (actor: Actor) => actor.audiences?.includes("hr") ?? false;

/** Анна Смирнова новичок. Мария Белова её наставник. Тимур Галиев в аудитории «HR». */
const ANNA: Actor = { id: "4", role: "user" };
const MARIA: Actor = { id: "1", role: "user" };
const TIMUR: Actor = { id: "5", role: "admin", audiences: ["hr"] };

type Step = { _id: number; stage: string; title: string; minutes: number; text: string };

const WEEK: Omit<Step, "_id" | "stage">[] = [
  { title: "Заполнить профиль в Пачке", minutes: 10, text: "Поставьте фото, должность и отдел. Так коллеги быстрее поймут, к кому идти с вопросом." },
  { title: "Познакомиться с командой", minutes: 15, text: "Напишите пару слов о себе в чат «Вся команда»: где работали раньше и чем увлекаетесь." },
  {
    title: "Настроить рабочие сервисы",
    minutes: 20,
    text: "Доступы к почте, календарю и трекеру задач уже выданы.\n\nКак войти в каждый, описано в документе [Рабочие сервисы](https://wiki.example.ru/services).",
  },
  {
    title: "Пройти вводный курс",
    minutes: 25,
    text: "Курс [Как мы работаем](https://learn.example.ru/intro) из трёх уроков: **ценности**, **процессы** и **устройство отделов**.\n\nВопросы, которые появятся по ходу, запишите для встречи с наставником.",
  },
  { title: "Встретиться с наставником", minutes: 30, text: "Договоритесь о встрече в первые три дня. Обсудите задачи на месяц и кого ещё стоит знать в лицо." },
];
const MONTH: Omit<Step, "_id" | "stage">[] = [
  { title: "Прочитать регламент отпусков и больничных", minutes: 15, text: "Регламент лежит в [базе знаний](https://wiki.example.ru/vacations). Заявление на отпуск подают за две недели." },
  { title: "Сделать первую задачу вместе с наставником", minutes: 240, text: "Наставник выберет небольшую задачу из трекера. Делайте её вместе: так быстрее разобраться в процессах." },
  { title: "Познакомиться с соседними отделами", minutes: 60, text: "Сходите на планёрку продаж и поддержки. Послушайте, с чем они приходят к вашему отделу." },
  { title: "Встреча по итогам месяца", minutes: 45, text: "Наставник и руководитель спросят, что получилось и что мешает. Подготовьте пару мыслей заранее." },
];

let next = 100;
const templates = [
  {
    _id: 1,
    _creationTime: Date.now(),
    title: "Общий план",
    steps: [...WEEK.map((s) => ({ ...s, stage: "week" })), ...MONTH.map((s) => ({ ...s, stage: "month" }))].map((s, i) => ({ ...s, _id: i + 1 })) as Step[],
  },
  { _id: 2, _creationTime: Date.now(), title: "Отдел продаж", steps: [{ _id: 20, stage: "week", title: "Прослушать пять записей звонков", minutes: 60, text: "" }] as Step[] },
];

type Task = { id: number; stage: string; title: string; minutes: number; text: string; done: boolean; doneBy?: string };
const tasksFrom = (done: { week: number; month: number }, doneBy?: string): Task[] =>
  templates[0]!.steps.map((s) => {
    const before = templates[0]!.steps.filter((o) => o.stage === s.stage && o._id < s._id).length;
    return { id: next++, stage: s.stage, title: s.title, minutes: s.minutes, text: s.text, done: before < done[s.stage as "week" | "month"], doneBy: before === 0 && s.stage === "month" ? doneBy : undefined };
  });

/** Новичок с длинным именем прошёл первую неделю, Анна на середине, Лев выходит через три дня. */
const newcomers = [
  { id: 1, userId: "2", mentor: "1", startsOn: day(-20), template: templates[0]!.title, tasks: tasksFrom({ week: 5, month: 2 }, "1") },
  { id: 2, userId: "4", mentor: "1", startsOn: day(-2), template: templates[0]!.title, tasks: tasksFrom({ week: 3, month: 0 }) },
  { id: 3, userId: "3", mentor: "5", startsOn: day(3), template: templates[0]!.title, tasks: tasksFrom({ week: 0, month: 0 }) },
];
type Newcomer = (typeof newcomers)[number];

const planOf = (n: Newcomer, actor: Actor) => ({
  id: n.id,
  startsOn: n.startsOn,
  template: n.template,
  newcomer: person(n.userId),
  mentor: person(n.mentor),
  canCheck: actor.id === n.userId || actor.id === n.mentor,
  tasks: n.tasks.map((t) => ({ ...t, doneBy: t.doneBy && t.doneBy !== n.userId ? person(t.doneBy).name : undefined })),
});

const materials = [
  { _id: 1, _creationTime: Date.now(), title: "Как мы работаем", kind: "course", url: "https://learn.example.ru/intro", note: "3 урока, 25 минут" },
  { _id: 2, _creationTime: Date.now(), title: "Рабочие сервисы", kind: "doc", url: "https://wiki.example.ru/services", note: "Почта, календарь и трекер задач" },
  {
    _id: 3,
    _creationTime: Date.now(),
    title: "Информационная безопасность и работа с персональными данными клиентов",
    kind: "course",
    url: "https://learn.example.ru/security",
    note: "Обязательный курс в первый месяц",
  },
  { _id: 4, _creationTime: Date.now(), title: "Регламент отпусков и больничных", kind: "doc", url: "https://wiki.example.ru/vacations" },
];

const findTemplate = (id: number) => templates.find((t) => t._id === id);
const findStep = (id: number) => templates.flatMap((t) => t.steps.map((step) => ({ template: t, step }))).find((s) => s.step._id === id);

export default definePreview(api, {
  actor: ANNA,
  data: {
    people: {
      me: (_args, { actor }) => ({ id: actor.id, isAdmin: actor.role === "owner" || actor.role === "admin" }),
      hello: () => {}, // в Пачке берёт имя из Пачки, здесь имена уже в примерах
    },
    team: {
      list: () => [...people.keys()].map((id) => ({ id, name: people.get(id)!, src: photos[id] })),
      refresh: () => {},
    },
    newcomers: {
      access: (_args, { actor }) => ({ hr: isHr(actor), mentor: newcomers.some((n) => n.mentor === actor.id) }),
      list: (_args, { actor }) =>
        newcomers
          .filter((n) => isHr(actor) || n.mentor === actor.id)
          .map((n) => ({
            id: n.id,
            startsOn: n.startsOn,
            name: person(n.userId).name,
            photo: photos[n.userId],
            mentorName: person(n.mentor).name,
            mentorPhoto: photos[n.mentor],
            done: n.tasks.filter((t) => t.done).length,
            total: n.tasks.length,
          }))
          .sort((a, b) => b.startsOn.localeCompare(a.startsOn)),
      get: ({ id }, { actor }) => {
        const n = newcomers.find((o) => o.id === id);
        if (!n) return null;
        if (!isHr(actor) && actor.id !== n.mentor && actor.id !== n.userId) return fail("forbidden", "План видят HR, наставник и сам новичок", 403);
        return planOf(n, actor);
      },
      add: ({ userId, mentor, startsOn, template }) => {
        if (userId === mentor) return fail("same_person", "Наставником станет другой сотрудник");
        if (newcomers.some((n) => n.userId === userId)) return fail("taken", "У этого сотрудника план уже есть", 409);
        const from = findTemplate(template);
        if (!from) return fail("not_found", "Шаблон удалили, выберите другой", 404);
        const id = next++;
        newcomers.push({ id, userId, mentor, startsOn, template: from.title, tasks: from.steps.map((s) => ({ id: next++, stage: s.stage, title: s.title, minutes: s.minutes, text: s.text, done: false })) });
        return id;
      },
      update: ({ id, mentor, startsOn }) => {
        const found = newcomers.find((n) => n.id === id);
        if (!found) return fail("not_found", "Новичка уже убрали", 404);
        if (mentor === found.userId) return fail("same_person", "Наставником станет другой сотрудник");
        Object.assign(found, { mentor, startsOn });
      },
      remove: ({ id }) => {
        const i = newcomers.findIndex((n) => n.id === id);
        if (i >= 0) newcomers.splice(i, 1);
      },
    },
    plans: {
      mine: (_args, { actor }) => {
        const n = newcomers.find((o) => o.userId === actor.id);
        return n ? planOf(n, actor) : null;
      },
      check: ({ id, done }, { actor }) => {
        const n = newcomers.find((o) => o.tasks.some((t) => t.id === id));
        const task = n?.tasks.find((t) => t.id === id);
        if (!n || !task) return fail("not_found", "Шаг убрали из плана", 404);
        if (actor.id !== n.userId && actor.id !== n.mentor) return fail("forbidden", "Шаги отмечает новичок или его наставник", 403);
        task.done = done;
        task.doneBy = done ? actor.id : undefined;
      },
    },
    templates: {
      list: () => templates.map((t) => ({ id: t._id, title: t.title, steps: t.steps.length, minutes: t.steps.reduce((sum, s) => sum + s.minutes, 0) })),
      get: ({ id }) => {
        const t = findTemplate(id);
        return t ? { _id: t._id, _creationTime: t._creationTime, title: t.title, steps: t.steps.map((s, order) => ({ ...s, _creationTime: Date.now(), template: t._id, order })) } : null;
      },
      create: ({ title }) => {
        if (!title.trim()) return fail("bad_title", "Название от 1 до 120 символов");
        const id = next++;
        templates.push({ _id: id, _creationTime: Date.now(), title: title.trim(), steps: [] });
        return id;
      },
      rename: ({ id, title }) => {
        const t = findTemplate(id);
        if (t) t.title = title.trim();
      },
      remove: ({ id }) => {
        const i = templates.findIndex((t) => t._id === id);
        if (i >= 0) templates.splice(i, 1);
      },
      addStep: ({ template, ...step }) => {
        if (!Object.hasOwn(STAGES, step.stage)) return fail("bad_stage", "Выберите этап");
        findTemplate(template)?.steps.push({ _id: next++, ...step });
      },
      updateStep: ({ id, ...changed }) => {
        const found = findStep(id);
        if (found) Object.assign(found.step, changed);
      },
      moveStep: ({ id, up }) => {
        const found = findStep(id);
        if (!found) return;
        const { steps } = found.template;
        const stage = steps.filter((s) => s.stage === found.step.stage);
        const other = stage[stage.indexOf(found.step) + (up ? -1 : 1)];
        if (!other) return;
        const a = steps.indexOf(found.step);
        const b = steps.indexOf(other);
        [steps[a], steps[b]] = [other, found.step];
      },
      removeStep: ({ id }) => {
        const found = findStep(id);
        if (found) found.template.steps.splice(found.template.steps.indexOf(found.step), 1);
      },
    },
    materials: {
      list: () => materials,
      add: ({ title, kind, url, note }) => {
        if (!Object.hasOwn(KINDS, kind)) return fail("bad_kind", "Выберите, курс это или документ");
        if (!url.startsWith("https://")) return fail("bad_url", "Ссылка начинается с https://");
        materials.push({ _id: next++, _creationTime: Date.now(), title, kind, url, note: note ?? "" });
      },
      update: ({ id, title, kind, url, note }) => {
        const found = materials.find((m) => m._id === id);
        if (!found) return fail("not_found", "Материал уже убрали", 404);
        if (!url.startsWith("https://")) return fail("bad_url", "Ссылка начинается с https://");
        Object.assign(found, { title, kind, url, note: note ?? "" });
      },
      remove: ({ id }) => {
        const i = materials.findIndex((m) => m._id === id);
        if (i >= 0) materials.splice(i, 1);
      },
    },
  },
  shots: [
    // Новичок: план первой недели, 3 шага из 5
    { path: "/plan", name: "plan" },
    { path: "/plan", name: "plan-month", click: ["Первый месяц"] },
    { path: "/plan", name: "step", click: ["Пройти вводный курс"] },
    { path: "/plan", name: "plan-soon", actor: { id: "3", role: "user" } }, // до первого дня ещё три дня
    { path: "/plan", name: "plan-none", actor: { id: "6", role: "user" } }, // плана нет
    { path: "/plan", name: "loading", data: { plans: { mine: pending } } },
    { path: "/materials", name: "materials" },
    // Наставник: свои новички и план одного из них
    { path: "/newcomers", name: "mentor", actor: MARIA },
    { path: "/newcomers/2", name: "mentor-plan", actor: MARIA },
    // HR: все новички, добавление, шаблоны
    { path: "/newcomers", name: "hr", actor: TIMUR },
    { path: "/newcomers", name: "hr-new", actor: TIMUR, click: ["Новичок"] },
    { path: "/newcomers", name: "hr-empty", actor: TIMUR, data: { newcomers: { list: [] } } },
    { path: "/newcomers/2", name: "newcomer-edit", actor: TIMUR, click: ["Действия с планом", "Редактировать"] }, // день выхода и наставник
    { path: "/materials", name: "material-edit", actor: TIMUR, click: ["Действия с материалом", "Редактировать"] },
    { path: "/settings", name: "settings", actor: TIMUR },
    { path: "/settings/templates/1", name: "template", actor: TIMUR },
    { path: "/settings/templates/1", name: "template-step", actor: TIMUR, click: ["Пройти вводный курс"] },
    { path: "/materials", name: "materials-hr", actor: TIMUR },
  ],
});

