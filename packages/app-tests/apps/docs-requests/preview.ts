import { day, definePreview, fail, pending, type Actor, type Plain } from "@pachca/app-sdk/preview";
import type { Doc } from "@pachca/app-sdk/server";
import { api } from "./_generated/api";
import { addDays, isDate, today } from "./shared/dates";
import { KINDS } from "./shared/kinds";
import type schema from "./schema";

type Request = Plain<Doc<typeof schema, "requests">>;
type Approver = Plain<Doc<typeof schema, "approvers">>;

/** Сотрудники пространства для поиска в «Настройках». Имена придуманы: файл уходит с исходниками версии. */
const staff = [
  { userId: "1", name: "Мария Белова", title: "Руководитель отдела продаж" },
  { userId: "2", name: "Константин Александрович Преображенский-Оболенский", title: "Ведущий инженер по внедрению в крупных компаниях" },
  { userId: "3", name: "Ия Ли", title: "Дизайнер" },
  { userId: "4", name: "Анна Смирнова", title: "Бухгалтер" },
  { userId: "5", name: "Тимур Галиев", title: "Менеджер по работе с клиентами" },
  { userId: "6", name: "Вера Никитина", title: "" },
];
const nameOf = (userId: string) => staff.find((s) => s.userId === userId)?.name;

const isAdmin = (actor: Actor) => actor.role === "owner" || actor.role === "admin";
const notAdmin = () => fail("forbidden", "Настройки меняет администратор пространства", 403);
const ago = (days: number) => Date.now() - days * 86_400_000;

/** Согласующие: Мария Белова (текущий сотрудник), Константин и Анна. Ия Ли раньше согласовывала, её убрали. */
const approvers: Approver[] = [
  { _id: 1, _creationTime: ago(90), userId: "1", name: "Мария Белова" },
  { _id: 2, _creationTime: ago(90), userId: "2", name: "Константин Александрович Преображенский-Оболенский" },
  { _id: 3, _creationTime: ago(30), userId: "4", name: "Анна Смирнова" },
];
const isApprover = (userId: string) => approvers.some((a) => a.userId === userId);
let nextApprover = 4;

/**
 * Заявки Марии во всех статусах, одна не дошла до согласующего. Ей на согласование три: с длинным комментарием,
 * без комментария и без имени (бот ещё не написал). У Веры заявка ждёт Ию Ли, которой больше нет в списке.
 */
const requests: Request[] = [
  { _id: 1, _creationTime: ago(60), author: "1", approver: "9", kind: "vacation", startsOn: day(-50), endsOn: day(-40), status: "canceled" },
  { _id: 2, _creationTime: ago(30), author: "1", approver: "2", kind: "remote", startsOn: day(-20), endsOn: day(-16), status: "rejected" },
  {
    _id: 3,
    _creationTime: ago(10),
    author: "1",
    approver: "2",
    kind: "vacation",
    startsOn: day(14),
    endsOn: day(27),
    comment: "Билеты уже куплены",
    status: "approved",
  },
  { _id: 4, _creationTime: ago(1), author: "1", approver: "4", kind: "dayoff", startsOn: day(3), endsOn: day(3), status: "new", undelivered: true },
  {
    _id: 5,
    _creationTime: ago(2),
    author: "2",
    authorName: "Константин Александрович Преображенский-Оболенский",
    approver: "1",
    kind: "vacation",
    startsOn: day(10),
    endsOn: day(23),
    comment:
      "Две недели на море с семьёй. Все задачи по внедрению передам Тимуру до отъезда, клиентам напишу заранее, на связи буду только в крайнем случае.",
    status: "new",
  },
  { _id: 6, _creationTime: ago(1), author: "3", authorName: "Ия Ли", approver: "1", kind: "dayoff", startsOn: day(2), endsOn: day(2), status: "new" },
  { _id: 7, _creationTime: ago(0), author: "5", approver: "1", kind: "remote", startsOn: day(5), endsOn: day(9), comment: "Ремонт дома, на связи с 9 до 18", status: "new" },
  { _id: 8, _creationTime: ago(4), author: "6", authorName: "Вера Никитина", approver: "3", kind: "vacation", startsOn: day(20), endsOn: day(24), status: "new" },
];
let nextRequest = 9;

/** Утренняя сводка включена. */
let digest = true;

/** Заявка, которую может менять только её автор: иначе ответ как в Пачке, «не найдена». */
const own = (id: number, actor: Actor) => requests.find((r) => r._id === id && r.author === actor.id);

export default definePreview(api, {
  actor: { id: "1", role: "admin" },
  data: {
    approvers: {
      me: (_args, { actor }) => ({ id: actor.id, isApprover: isApprover(actor.id), isAdmin: isAdmin(actor) }),
      list: () => [...approvers].sort((a, b) => a.userId.localeCompare(b.userId)),
      search: ({ text }, { actor }) => {
        if (!isAdmin(actor)) return notAdmin();
        const words = text.trim().toLowerCase();
        return words ? staff.filter((s) => `${s.name} ${s.title}`.toLowerCase().includes(words)).slice(0, 10) : [];
      },
      add: ({ userId }, { actor }) => {
        if (!isAdmin(actor)) return notAdmin();
        const name = nameOf(userId);
        if (!name) return fail("not_found", "Сотрудник не найден", 404);
        if (!isApprover(userId)) approvers.push({ _id: nextApprover++, _creationTime: Date.now(), userId, name });
      },
      remove: ({ id }, { actor }) => {
        if (!isAdmin(actor)) return notAdmin();
        const i = approvers.findIndex((a) => a._id === id);
        if (i >= 0) approvers.splice(i, 1);
      },
    },
    requests: {
      mine: (_args, { actor }) => requests.filter((r) => r.author === actor.id).sort((a, b) => b._creationTime - a._creationTime),
      inbox: (_args, { actor }) => (isApprover(actor.id) ? requests.filter((r) => r.approver === actor.id && r.status === "new") : []),
      waiting: (_args, { actor }) => (isAdmin(actor) ? requests.filter((r) => r.status === "new") : notAdmin()),
      create: (args, { actor }) => {
        if (!Object.hasOwn(KINDS, args.kind)) return fail("bad_kind", "Выберите тип заявки");
        if (!isDate(args.startsOn) || !isDate(args.endsOn)) return fail("bad_dates", "Укажите даты");
        if (args.startsOn < today()) return fail("bad_dates", "Дата начала уже прошла");
        if (args.endsOn < args.startsOn) return fail("bad_dates", "Дата окончания раньше даты начала");
        if (args.startsOn > addDays(today(), 365)) return fail("bad_dates", "Заявку подают не раньше чем за год");
        if ((args.comment ?? "").length > 500) return fail("bad_comment", "Комментарий до 500 символов");
        if (args.approver === actor.id) return fail("bad_approver", "Себе заявку отправить нельзя");
        if (!isApprover(args.approver)) return fail("bad_approver", "Выберите согласующего из списка");
        const { kind, startsOn, endsOn, approver } = args;
        requests.push({ _id: nextRequest, _creationTime: Date.now(), author: actor.id, approver, kind, startsOn, endsOn, comment: args.comment?.trim() || undefined, status: "new" });
        return nextRequest++; // в Пачке бот пишет согласующему, здесь сообщений нет
      },
      decide: ({ id, approve }, { actor }) => {
        const request = requests.find((r) => r._id === id && r.approver === actor.id);
        if (!request || !isApprover(actor.id)) return fail("not_found", "Заявка не найдена", 404);
        if (request.status !== "new") return fail("closed", "По заявке уже есть решение", 409);
        request.status = approve ? "approved" : "rejected";
      },
      cancel: ({ id }, { actor }) => {
        const request = own(id, actor);
        if (!request) return fail("not_found", "Заявка не найдена", 404);
        if (request.status === "new" || request.status === "approved") request.status = "canceled";
      },
      reassign: ({ id, approver }, { actor }) => {
        if (!isAdmin(actor)) return notAdmin();
        const request = requests.find((r) => r._id === id);
        if (!request) return fail("not_found", "Заявка не найдена", 404);
        if (request.status !== "new") return fail("closed", "Заявка решения не ждёт", 409);
        if (request.author === approver) return fail("bad_approver", "Себе заявку не согласуют");
        if (!isApprover(approver)) return fail("bad_approver", "Выберите согласующего из списка");
        Object.assign(request, { approver, undelivered: undefined });
      },
      resend: ({ id }, { actor }) => {
        const request = own(id, actor);
        if (!request) return fail("not_found", "Заявка не найдена", 404);
        request.undelivered = undefined;
      },
    },
    digest: {
      status: (_args, { actor }) => (isAdmin(actor) ? { on: digest } : notAdmin()),
      toggle: ({ on }, { actor }) => {
        if (!isAdmin(actor)) return notAdmin();
        digest = on;
      },
    },
  },
  shots: [
    { path: "/requests", name: "requests" },
    { path: "/requests/new", name: "new" },
    { path: "/inbox", name: "inbox" },
    { path: "/settings", name: "settings" },
    { path: "/requests", name: "empty", data: { requests: { mine: [] } } }, // «Заявок пока нет»
    { path: "/requests", name: "loading", data: { requests: { mine: pending } } },
    { path: "/requests", name: "error", data: { requests: { mine: fail("forbidden", "Заявки доступны только сотрудникам", 403) } } },
    { path: "/requests", name: "employee", actor: { id: "6", role: "user" } }, // только вкладка «Мои заявки»
  ],
});
