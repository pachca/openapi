import { day, definePreview, fail, file, pending, type Actor } from "@pachca/app-sdk/preview";
import { api } from "./_generated/api";
import { requestBlocks, requestHeight } from "./shared/card";
import { daysIn, isDate } from "./shared/dates";
import { CUSTOM_EMOJI, EMOJIS, LIMITS, MODES, STARTER } from "./shared/requests";

/** Сотрудники пространства. Имена придуманы: файл уходит с исходниками версии. Длинное имя ломает узкую вёрстку первым. */
const staff = [
  { userId: "1", name: "Мария Белова", title: "Руководитель отдела продаж" },
  { userId: "2", name: "Константин Александрович Преображенский-Оболенский", title: "Ведущий инженер по внедрению в крупных компаниях" },
  { userId: "3", name: "Лев Ковалёв", title: "Системный администратор" },
  { userId: "4", name: "Анна Смирнова", title: "Главный бухгалтер" },
  { userId: "5", name: "Тимур Галиев", title: "Менеджер по работе с клиентами" },
  { userId: "6", name: "Вера Никитина", title: undefined },
  { userId: "7", name: "Игорь Лесков", title: "Финансовый директор" },
  { userId: "8", name: "Дарья Титова", title: "Руководитель отдела кадров" },
];
/** Фото есть не у всех: у остальных на его месте инициалы. */
const photoOf = (userId: string) => (["1", "5", "8"].includes(userId) ? file(`${userId}.png`).url : undefined);
const person = (userId: string) => staff.find((s) => s.userId === userId);
const nameOf = (userId: string) => person(userId)?.name ?? "Сотрудник";

const isAdmin = (actor: Actor) => actor.role === "owner" || actor.role === "admin";
/** В аудитории «Ведут заявки»: настройки, все заявки и замена согласующего. */
const isManager = (actor: Actor) => actor.audiences?.includes("managers") ?? false;
const notAdmin = () => fail("forbidden", "Это доступно тем, кто ведёт заявки", 403);
const notFound = () => fail("not_found", "Заявка не найдена", 404);
const ago = (days: number) => Date.now() - days * 86_400_000;

type Type = { _id: number; title: string; emoji: string; hint?: string; dates: boolean; sum: boolean; mode: string; hidden?: boolean; approvers: string[] };

/**
 * Типы на все случаи: цепочка, все сразу, любой из, один согласующий. «Справка» ещё не настроена, «Обучение» скрыто:
 * оба видит только администратор в настройках.
 */
const types: Type[] = [
  { _id: 1, title: "Отпуск", emoji: "🌴", hint: "Ежегодный и за свой счёт", dates: true, sum: false, mode: "chain", approvers: ["1", "8"] },
  { _id: 2, title: "Отгул", emoji: "☀️", hint: "День-два по личным делам", dates: true, sum: false, mode: "any", approvers: ["1", "5"] },
  { _id: 3, title: "Удалённая работа", emoji: "🏠", hint: "Работа не из офиса", dates: true, sum: false, mode: "chain", approvers: ["2"] },
  { _id: 4, title: "Командировка", emoji: "✈️", hint: "Даты поездки и бюджет", dates: true, sum: true, mode: "all", approvers: ["2", "4"] },
  { _id: 5, title: "Закупка", emoji: "🛒", hint: "Техника, программы, мебель", dates: false, sum: true, mode: "chain", approvers: ["1", "4", "7"] },
  { _id: 6, title: "Доступ к системе", emoji: "🔑", hint: "Напишите, к чему и зачем", dates: false, sum: false, mode: "any", approvers: ["3", "6"] },
  { _id: 7, title: "Справка с места работы", emoji: "📄", dates: false, sum: false, mode: "chain", approvers: [] },
  { _id: 8, title: "Обучение", emoji: "🎓", hint: "Курсы и конференции за счёт компании", dates: true, sum: true, mode: "chain", hidden: true, approvers: ["8", "7"] },
];
let nextType = 9;

type Request = {
  _id: number;
  _creationTime: number;
  author: string;
  type?: number;
  title: string;
  emoji: string;
  text?: string;
  startsOn?: string;
  endsOn?: string;
  sum?: number;
  mode: string;
  status: string;
  closedAt?: number;
};
type Step = { _id: number; request: number; userId: string; order: number; state: string; askedAt?: number; comment?: string; decidedAt?: number; undelivered?: boolean };

const requests: Request[] = [];
const steps: Step[] = [];
let nextStep = 1;

/** Заявка с маршрутом одной строкой: состояние каждого согласующего по порядку. */
function sample(request: Omit<Request, "_creationTime" | "closedAt">, days: number, route: [userId: string, state: string, comment?: string][], closed?: number): void {
  requests.push({ ...request, _creationTime: ago(days), closedAt: closed === undefined ? undefined : ago(closed) });
  for (const [order, [userId, state, comment]] of route.entries()) {
    const decided = state === "approved" || state === "rejected";
    steps.push({
      _id: nextStep++,
      request: request._id,
      userId,
      order,
      state,
      comment,
      askedAt: state === "queued" ? undefined : ago(Math.max(days - order, 0)),
      decidedAt: decided ? ago(Math.max(days - order - 0.5, closed ?? 0)) : undefined,
    });
  }
}

/**
 * Мария Белова (её глазами открыт предпросмотр) подала заявки во всех статусах: закупка прошла первого из двух,
 * об отпуске бот не смог написать, командировку согласовали оба, удалённую работу отклонили с причиной.
 * Ей на согласование три заявки, ещё три она уже решила. Остальные видны только в разделе «Все заявки»:
 * доступ ждёт шестой день, в закупке Дарьи согласующего заменили.
 */
sample({ _id: 1, author: "1", type: 5, title: "Закупка", emoji: "🛒", text: "Ноутбук для нового менеджера, выходит с первого числа", sum: 189_990, mode: "chain", status: "pending" }, 2, [
  ["4", "approved", "Бюджет на технику в этом квартале есть"],
  ["7", "waiting"],
]);
sample({ _id: 2, author: "1", type: 1, title: "Отпуск", emoji: "🌴", text: "Билеты уже куплены", startsOn: day(14), endsOn: day(27), mode: "chain", status: "pending" }, 1, [["8", "waiting"]]);
sample({ _id: 3, author: "1", type: 4, title: "Командировка", emoji: "✈️", text: "Выставка в Казани", startsOn: day(-20), endsOn: day(-17), sum: 48_000, mode: "all", status: "approved" }, 30, [
  ["2", "approved"],
  ["4", "approved", "Суточные по норме, билеты через тревел-агента"],
], 28);
sample({ _id: 4, author: "1", type: 3, title: "Удалённая работа", emoji: "🏠", startsOn: day(-9), endsOn: day(-5), mode: "chain", status: "rejected" }, 12, [
  ["2", "rejected", "На этой неделе запуск у клиента, нужны все в офисе. Давайте со следующей."],
], 11);
sample({ _id: 5, author: "1", title: "Оплатить курс по переговорам", emoji: CUSTOM_EMOJI, text: "Два дня, очно, 34 500 ₽", mode: "chain", status: "canceled" }, 40, [
  ["8", "skipped"],
  ["7", "skipped"],
], 39);
sample({ _id: 6, author: "1", title: "Сменить тариф телефонии", emoji: CUSTOM_EMOJI, text: "Минут не хватает к двадцатым числам", mode: "any", status: "pending" }, 0.2, [
  ["7", "waiting"],
  ["4", "waiting"],
]);
sample({ _id: 7, author: "5", type: 1, title: "Отпуск", emoji: "🌴", text: "Свадьба сестры в Казани, билеты уже купил. Задачи на эти дни передал Льву Ковалёву.", startsOn: day(20), endsOn: day(26), mode: "chain", status: "pending" }, 3, [
  ["1", "waiting"],
  ["8", "queued"],
]);
sample(
  {
    _id: 8,
    author: "2",
    type: 5,
    title: "Закупка",
    emoji: "🛒",
    text: "Годовая подписка на сервис видеозвонков для всего отдела внедрения с записью встреч и расшифровкой. Старый договор заканчивается в конце месяца, продлевать на прежних условиях поставщик отказался.",
    sum: 1_250_000,
    mode: "chain",
    status: "pending",
  },
  1,
  [
    ["1", "waiting"],
    ["4", "queued"],
    ["7", "queued"],
  ]
);
sample({ _id: 9, author: "6", type: 2, title: "Отгул", emoji: "☀️", startsOn: day(2), endsOn: day(2), mode: "any", status: "pending" }, 0.1, [
  ["1", "waiting"],
  ["5", "waiting"],
]);
sample({ _id: 10, author: "3", type: 1, title: "Отпуск", emoji: "🌴", startsOn: day(40), endsOn: day(53), mode: "chain", status: "pending" }, 5, [
  ["1", "approved"],
  ["8", "waiting"],
]);
sample({ _id: 11, author: "5", type: 5, title: "Закупка", emoji: "🛒", text: "Кресло с подголовником", sum: 64_000, mode: "chain", status: "rejected" }, 9, [
  ["1", "rejected", "Дорого. Найдите вариант до 30 000 ₽ и подайте заново."],
  ["4", "skipped"],
  ["7", "skipped"],
], 8);
sample({ _id: 12, author: "4", type: 2, title: "Отгул", emoji: "☀️", text: "Приём у врача", startsOn: day(-3), endsOn: day(-3), mode: "any", status: "approved" }, 6, [
  ["1", "approved"],
  ["5", "skipped"],
], 6);
sample({ _id: 13, author: "6", type: 6, title: "Доступ к системе", emoji: "🔑", text: "CRM, роль менеджера: веду клиентов Тимура, пока он в отпуске", mode: "any", status: "pending" }, 6, [["3", "waiting"]]);
sample({ _id: 14, author: "5", type: 4, title: "Командировка", emoji: "✈️", text: "Встреча с заказчиком в Новосибирске", startsOn: day(9), endsOn: day(11), sum: 72_500, mode: "all", status: "pending" }, 2, [
  ["2", "approved"],
  ["4", "waiting"],
]);
sample({ _id: 15, author: "8", type: 5, title: "Закупка", emoji: "🛒", text: "Подарки сотрудникам к Новому году", sum: 96_000, mode: "chain", status: "pending" }, 4, [
  ["3", "replaced"],
  ["5", "waiting"],
  ["4", "queued"],
  ["7", "queued"],
]);
steps.find((s) => s.request === 2)!.undelivered = true; // бот не смог написать Дарье
steps.filter((s) => s.request === 15 && s.userId === "5").forEach((s) => (s.order = 0)); // Тимур встал на место Льва Ковалёва

let nextRequest = 16;
let custom = true;

const stepsOf = (request: number) => steps.filter((s) => s.request === request).sort((a, b) => a.order - b.order || a._id - b._id);

function rowOf(request: Request) {
  const route = stepsOf(request._id).filter((s) => s.state !== "replaced");
  const waiting = route.filter((s) => s.state === "waiting");
  return {
    id: request._id,
    title: request.title,
    emoji: request.emoji,
    text: request.text,
    startsOn: request.startsOn,
    endsOn: request.endsOn,
    sum: request.sum,
    status: request.status,
    created: request._creationTime,
    closedAt: request.closedAt,
    author: request.author,
    authorName: nameOf(request.author),
    authorPhoto: photoOf(request.author),
    waits: waiting.map((s) => nameOf(s.userId)),
    done: route.filter((s) => s.state === "approved").length,
    total: route.length,
    undelivered: waiting.some((s) => s.undelivered),
  };
}

const ask = (step: Step) => Object.assign(step, { state: "waiting", askedAt: Date.now() });

function finish(request: Request, status: string): void {
  Object.assign(request, { status, closedAt: Date.now() });
  for (const step of stepsOf(request._id)) if (step.state === "waiting" || step.state === "queued") step.state = "skipped";
}

/** То же правило, что на сервере: отказ закрывает заявку, «любой из» решает первым ответом, цепочка зовёт следующего. */
function settle(id: number, userId: string, approve: boolean, comment?: string) {
  const request = requests.find((r) => r._id === id);
  const route = request ? stepsOf(id) : [];
  if (!request || !route.some((s) => s.userId === userId)) return notFound();
  const mine = route.find((s) => s.userId === userId && s.state === "waiting");
  if (request.status !== "pending" || !mine) return fail("closed", "По этой заявке решения от вас не нужно", 409);
  Object.assign(mine, { state: approve ? "approved" : "rejected", comment: comment?.trim() || undefined, decidedAt: Date.now() });
  const rest = route.filter((s) => s !== mine);
  const next = rest.find((s) => s.state === "queued");
  if (!approve) finish(request, "rejected");
  else if (request.mode === "any") finish(request, "approved");
  else if (rest.some((s) => s.state === "waiting")) return;
  else if (next) ask(next);
  else finish(request, "approved");
}

/** Заявка как её отдаёт `requests.get`, или null, если сотруднику её не видно. Её же берёт виджет заявки. */
const requestFor = (id: number, actor: Actor) => {
  const request = requests.find((r) => r._id === id);
  const route = request ? stepsOf(id) : [];
  if (!request || (request.author !== actor.id && !isAdmin(actor) && !route.some((s) => s.userId === actor.id))) return null;
  const pending = request.status === "pending";
  const type = types.find((t) => t._id === request.type);
  return {
    ...rowOf(request),
    mode: request.mode,
    type: type && !type.hidden ? type._id : undefined,
    custom: request.type === undefined,
    steps: route.map((s) => ({
      id: s._id,
      userId: s.userId,
      name: nameOf(s.userId),
      photo: photoOf(s.userId),
      title: person(s.userId)?.title,
      state: s.state,
      comment: s.comment,
      decidedAt: s.decidedAt,
      undelivered: s.state === "waiting" && !!s.undelivered,
    })),
    isAuthor: request.author === actor.id,
    canDecide: pending && route.some((s) => s.userId === actor.id && s.state === "waiting"),
    canReplace: pending && isAdmin(actor),
  };
};

export default definePreview(api, {
  actor: { id: "1", role: "admin", audiences: ["managers"] },
  data: {
    people: {
      me: (_args, { actor }) => ({ id: actor.id, isAdmin: isAdmin(actor), manager: isManager(actor) }),
      list: () => staff.map((s) => ({ id: s.userId, name: s.name, src: photoOf(s.userId), description: s.title })).sort((a, b) => a.name.localeCompare(b.name, "ru")),
      refresh: () => {}, // в Пачке запускает обновление списка сотрудников, здесь они уже в примерах
    },
    types: {
      list: ({ manage }, { actor }) => {
        if (manage && !isManager(actor)) return notAdmin();
        return types
          .map((t) => ({ ...t, route: t.approvers.filter((userId) => manage || userId !== actor.id) }))
          .filter((t) => manage || (!t.hidden && t.route.length > 0))
          .map((t) => ({
            id: t._id,
            title: t.title,
            emoji: t.emoji,
            hint: t.hint,
            dates: t.dates,
            sum: t.sum,
            mode: t.mode,
            hidden: !!t.hidden,
            approvers: t.route.map((userId) => ({ id: userId, name: nameOf(userId) })),
          }));
      },
      create: ({ title, emoji }, { actor }) => {
        if (!isManager(actor)) return notAdmin();
        if (!title.trim() || title.trim().length > LIMITS.title) return fail("bad_title", `Название от 1 до ${LIMITS.title} символов`);
        if (!EMOJIS.includes(emoji)) return fail("bad_emoji", "Выберите значок из списка");
        types.push({ _id: nextType, title: title.trim(), emoji, dates: false, sum: false, mode: "chain", approvers: [] });
        return nextType++;
      },
      update: ({ id, title, emoji, hint, dates, sum, mode, hidden }, { actor }) => {
        if (!isManager(actor)) return notAdmin();
        const type = types.find((t) => t._id === id);
        if (!type) return fail("not_found", "Тип заявки не найден", 404);
        if (title !== undefined && (!title.trim() || title.trim().length > LIMITS.title)) return fail("bad_title", `Название от 1 до ${LIMITS.title} символов`);
        if (mode !== undefined && !Object.hasOwn(MODES, mode)) return fail("bad_mode", "Выберите порядок согласования");
        Object.assign(type, {
          ...(title !== undefined && { title: title.trim() }),
          ...(emoji !== undefined && { emoji }),
          ...(hint !== undefined && { hint: hint.trim() || undefined }),
          ...(dates !== undefined && { dates }),
          ...(sum !== undefined && { sum }),
          ...(mode !== undefined && { mode }),
          ...(hidden !== undefined && { hidden: hidden || undefined }),
        });
      },
      setApprovers: ({ id, userIds }, { actor }) => {
        if (!isManager(actor)) return notAdmin();
        const type = types.find((t) => t._id === id);
        if (!type) return fail("not_found", "Тип заявки не найден", 404);
        if (userIds.length > LIMITS.approvers) return fail("too_many", `Согласующих не больше ${LIMITS.approvers}`);
        type.approvers = [...userIds];
      },
      remove: ({ id }, { actor }) => {
        if (!isManager(actor)) return notAdmin();
        const i = types.findIndex((t) => t._id === id);
        if (i >= 0) types.splice(i, 1);
      },
      seed: (_args, { actor }) => {
        if (!isManager(actor)) return notAdmin();
        if (types.length === 0) for (const type of STARTER) types.push({ _id: nextType++, ...type, mode: "chain", approvers: [] });
      },
    },
    card: {
      request: ({ id }, { actor }) => {
        const request = requestFor(id, actor);
        return request ? { blocks: requestBlocks(request) } : notFound();
      },
    },
    requests: {
      mine: (_args, { actor }) => requests.filter((r) => r.author === actor.id).sort((a, b) => b._creationTime - a._creationTime).map(rowOf),
      all: (_args, { actor }) => (isManager(actor) ? [...requests].sort((a, b) => b._creationTime - a._creationTime).map(rowOf) : notAdmin()),
      // Один список по отбору: свои, на моём согласовании или все. Ждущие моего решения сверху
      list: ({ whose }, { actor }) => {
        if (whose === "all" && !isManager(actor)) return notAdmin();
        const chosen =
          whose === "mine" ? requests.filter((r) => r.author === actor.id) : whose === "approve" ? requests.filter((r) => steps.some((st) => st.request === r._id && st.userId === actor.id && ["waiting", "approved", "rejected"].includes(st.state))) : [...requests];
        const toDecide = (r: Request) => steps.some((st) => st.request === r._id && st.userId === actor.id && st.state === "waiting");
        return chosen
          .sort((a, b) => b._creationTime - a._creationTime)
          .map((r) => ({ ...rowOf(r), toDecide: toDecide(r) }))
          .sort((a, b) => Number(b.toDecide) - Number(a.toDecide));
      },
      get: ({ id }, { actor }) => requestFor(id, actor) ?? notFound(),
      create: (args, { actor }) => {
        const text = args.text?.trim() || undefined;
        let fields: Pick<Request, "type" | "title" | "emoji" | "startsOn" | "endsOn" | "sum" | "mode">;
        let route: string[];
        if (args.type !== undefined) {
          const type = types.find((t) => t._id === args.type);
          if (!type || type.hidden) return fail("bad_type", "Такой заявки больше нет, выберите другую");
          route = type.approvers.filter((userId) => userId !== actor.id);
          if (route.length === 0) return fail("no_approver", "Эту заявку согласуете только вы. Подайте свою и выберите согласующего.");
          if (type.dates) {
            if (!args.startsOn || !args.endsOn || !isDate(args.startsOn) || !isDate(args.endsOn)) return fail("bad_dates", "Укажите даты");
            if (args.endsOn < args.startsOn) return fail("bad_dates", "Дата окончания раньше даты начала");
            if (daysIn(args.startsOn, args.endsOn) > LIMITS.days) return fail("bad_dates", "Период не длиннее года");
          }
          if (type.sum && (!Number.isInteger(args.sum) || args.sum! < 1 || args.sum! > LIMITS.sum)) return fail("bad_sum", "Сумма в рублях, без копеек");
          if (!type.dates && !type.sum && !text) return fail("bad_text", "Напишите, что нужно");
          fields = { type: type._id, title: type.title, emoji: type.emoji, startsOn: type.dates ? args.startsOn : undefined, endsOn: type.dates ? args.endsOn : undefined, sum: type.sum ? args.sum : undefined, mode: type.mode };
        } else {
          if (!custom) return fail("bad_type", "Подать можно только типовую заявку");
          const title = (args.title ?? "").trim();
          if (!title || title.length > LIMITS.title) return fail("bad_title", `Название от 1 до ${LIMITS.title} символов`);
          route = args.approvers ?? [];
          if (route.length === 0) return fail("bad_approver", "Выберите, кто согласует");
          if (route.includes(actor.id)) return fail("bad_approver", "Свою заявку согласовать нельзя");
          fields = { title, emoji: CUSTOM_EMOJI, mode: args.mode ?? "chain" };
        }
        const id = nextRequest++;
        requests.push({ _id: id, _creationTime: Date.now(), author: actor.id, ...fields, text, status: "pending" });
        for (const [order, userId] of route.entries()) {
          const step: Step = { _id: nextStep++, request: id, userId, order, state: "queued" };
          steps.push(fields.mode !== "chain" || order === 0 ? ask(step) : step);
        }
        return id;
      },
      cancel: ({ id }, { actor }) => {
        const request = requests.find((r) => r._id === id);
        if (!request || request.author !== actor.id) return notFound();
        if (request.status !== "pending") return fail("closed", "По заявке уже есть решение", 409);
        finish(request, "canceled");
      },
    },
    approvals: {
      decide: ({ request, approve, comment }, { actor }) => {
        if (!approve && !comment?.trim()) return fail("bad_comment", "Напишите причину: её увидит автор заявки");
        return settle(request, actor.id, approve, comment);
      },
      replace: ({ id, userId }, { actor }) => {
        if (!isManager(actor)) return notAdmin();
        const step = steps.find((s) => s._id === id);
        const request = requests.find((r) => r._id === step?.request);
        if (!step || !request) return notFound();
        if (request.status !== "pending" || (step.state !== "waiting" && step.state !== "queued")) return fail("closed", "Этот согласующий уже ответил", 409);
        if (userId === request.author) return fail("bad_approver", "Свою заявку согласовать нельзя");
        if (stepsOf(request._id).some((s) => s.userId === userId && s.state !== "replaced")) return fail("bad_approver", "Этот сотрудник уже согласует заявку");
        const next: Step = { _id: nextStep++, request: step.request, userId, order: step.order, state: "queued" };
        steps.push(step.state === "waiting" ? ask(next) : next);
        step.state = "replaced";
      },
      resend: ({ request }, { actor }) => {
        if (requests.find((r) => r._id === request)?.author !== actor.id) return notFound();
        for (const step of stepsOf(request)) step.undelivered = undefined;
      },
    },
    settings: {
      get: () => ({ custom }),
      setCustom: ({ on }, { actor }) => {
        if (!isManager(actor)) return notAdmin();
        custom = on;
      },
    },
  },
  shots: [
    { path: "/requests", name: "requests" },
    { path: "/requests", name: "new", click: ["Новая заявка"] }, // выбор типа
    { path: "/requests", name: "form", click: ["Новая заявка", "Командировка"] }, // типовая: даты и сумма, согласующие уже известны
    { path: "/requests", name: "custom", click: ["Новая заявка", "Своя заявка"] },
    { path: "/requests/1", name: "request" }, // цепочка: первый согласовал, ждёт второго
    { path: "/requests/4", name: "rejected" }, // отказ с причиной и «Подать заново»
    { path: "/requests/2", name: "undelivered" }, // бот не смог написать согласующему
    { path: "/requests?whose=approve", name: "inbox" }, // на моём согласовании: ждущие решения сверху
    { path: "/requests/8?whose=approve", name: "decide" }, // заявка с кнопками решения: длинное имя и длинный текст
    { path: "/requests?whose=approve", name: "whose", click: ["Чьи заявки"] }, // отбор: мои, на моём согласовании, все
    { path: "/requests?whose=all", name: "all" },
    { path: "/requests?whose=all", name: "all-board", click: ["Доска"] }, // все заявки доской по статусам
    { path: "/requests/15?whose=all", name: "replaced" }, // согласующего заменили
    { path: "/settings", name: "settings" },
    { path: "/settings", name: "new-type", click: ["Тип"] },
    { path: "/settings/types/5", name: "type" }, // настройки типа: три согласующих по очереди
    { path: "/settings", name: "no-types", data: { types: { list: [] } } }, // «Добавить готовые типы»
    { path: "/requests", name: "empty", data: { requests: { list: [] } } }, // «Заявок пока нет»
    { path: "/requests", name: "loading", data: { requests: { list: pending } } },
    { path: "/requests", name: "error", data: { requests: { list: fail("forbidden", "Приложение доступно только сотрудникам", 403) } } },
    { path: "/requests", name: "employee", actor: { id: "6", role: "user" } }, // не ведёт заявки: без «Все заявки» в отборе и без «Настройки»
  ],
  // Одно сообщение бота с заявкой у согласующего и у автора
  widgets: [
    { fn: api.card.request, args: { id: 7 }, height: requestHeight({ steps: [], text: "Свадьба сестры в Казани, билеты уже купил. Задачи на эти дни передал Льву Ковалёву." }, true), path: "/requests/7?whose=approve", name: "request-approver", actor: { id: "1", role: "admin", audiences: ["managers"] } },
    { fn: api.card.request, args: { id: 7 }, height: requestHeight({ steps: [{ userId: "1", state: "waiting" }, { userId: "8", state: "queued" }] }, false), path: "/requests/7?whose=approve", name: "request-author", actor: { id: "5", role: "user" } },
  ],
});
