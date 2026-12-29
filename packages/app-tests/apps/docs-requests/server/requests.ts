import { err, ok, type Result, type AppFailure, v, type Doc, type Id } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { query, mutation, type Ctx } from "../_generated/server";
import type schema from "../schema";
import { daysIn, isDate } from "../shared/dates";
import { CUSTOM_EMOJI, LIMITS, MODES } from "../shared/requests";
import { employee, isManager, manager } from "./lib/access";
import { finish, start, stepsOf } from "./lib/route";
import { isMember, membersOf } from "./people";
import { routeOf } from "./types";

type Request = Doc<typeof schema, "requests">;
type Reader = Ctx<{ db: { read: ["approvals", "people"] } }>;

/** Заявка для списка: кого она ждёт и сколько согласующих уже ответили. */
async function rowOf(ctx: Reader, request: Request) {
  const steps = (await stepsOf(ctx, request._id)).filter((s) => s.state !== "replaced");
  const waiting = steps.filter((s) => s.state === "waiting");
  const members = await membersOf(ctx, [request.author, ...waiting.map((s) => s.userId)]);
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
    authorName: members.get(request.author)!.name,
    authorPhoto: members.get(request.author)!.src,
    waits: waiting.map((s) => members.get(s.userId)!.name),
    done: steps.filter((s) => s.state === "approved").length,
    total: steps.length,
    // Бот не смог написать согласующему: автор видит это в списке и отправляет ещё раз
    undelivered: waiting.some((s) => s.undelivered),
  };
}

/** Свои заявки сотрудника. Открыта и внешнему API, поэтому ответ описан в returns: это контракт для чужих скриптов. */
export const mine = query({
  docs: "Заявки сотрудника, новые сверху, до 100",
  callers: { ui: true, api: true },
  db: { read: ["requests", "approvals", "people"] },
  args: {},
  returns: v.array(
    v.object({
      id: v.id("requests"),
      title: v.string(),
      emoji: v.string(),
      text: v.optional(v.string()),
      startsOn: v.optional(v.string()),
      endsOn: v.optional(v.string()),
      sum: v.optional(v.number()),
      status: v.string(),
      created: v.number(),
      closedAt: v.optional(v.number()),
      author: v.string(),
      authorName: v.string(),
      authorPhoto: v.optional(v.string()),
      waits: v.array(v.string()),
      done: v.number(),
      total: v.number(),
      undelivered: v.boolean(),
    })
  ),
  handler: async (ctx) => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    const { id } = employeeResult.value;
    const requests = await ctx.db.query("requests").withIndex("by_author", (q) => q.eq("author", id)).order("desc").take(100).unwrapOr([]);
    return ok(await Promise.all(requests.map((request) => rowOf(ctx, request))));
  },
});

/** Раздел администратора: все заявки пространства, чтобы увидеть, что и у кого застряло. */
export const all = query({
  docs: "Все заявки, новые сверху, до 200. Видят те, кто ведёт заявки",
  callers: { ui: true },
  db: { read: ["requests", "approvals", "people"] },
  args: {},
  handler: async (ctx) => {
    const managerResult = manager(ctx.actor);
    if (managerResult.isErr()) return err(managerResult.error);
    const requests = await ctx.db.query("requests").order("desc").take(200).unwrapOr([]);
    return ok(await Promise.all(requests.map((request) => rowOf(ctx, request))));
  },
});

/**
 * Один список заявок с отбором «чьи»: свои, те, где сотрудник согласующий (ждут его решения или он уже решил), или все у
 * тех, кто ведёт заявки. Строка та же, что у `mine`, плюс ждёт ли заявка решения этого сотрудника: такие сверху.
 */
export const list = query({
  docs: "Заявки по отбору: свои, на согласовании у сотрудника или все (кто ведёт заявки), новые сверху",
  callers: { ui: true },
  db: { read: ["requests", "approvals", "people"] },
  args: { whose: v.string() },
  handler: async (ctx, { whose }) => {
    const meResult = employee(ctx.actor);
    if (meResult.isErr()) return err(meResult.error);
    const me = meResult.value;
    let requests: Request[];
    if (whose === "mine") requests = await ctx.db.query("requests").withIndex("by_author", (q) => q.eq("author", me.id)).order("desc").take(100).unwrapOr([]);
    else if (whose === "approve") {
      const steps = (await Promise.all(["waiting", "approved", "rejected"].map((state) => ctx.db.query("approvals").withIndex("by_user", (q) => q.eq("userId", me.id).eq("state", state)).order("desc").take(100).unwrapOr([])))).flat();
      const ids = [...new Set(steps.map((s) => s.request))];
      requests = (await Promise.all(ids.map((id) => ctx.db.get("requests", id).unwrapOr(null)))).filter((r) => r !== null).sort((a, b) => b._creationTime - a._creationTime);
    } else if (whose === "all") {
      const managerResult = manager(ctx.actor);
      if (managerResult.isErr()) return err(managerResult.error);
      requests = await ctx.db.query("requests").order("desc").take(200).unwrapOr([]);
    } else return err({ code: "bad_whose", message: "Такого отбора нет" });
    const rows = await Promise.all(
      requests.map(async (request) => {
        const row = await rowOf(ctx, request);
        const mineToDecide = (await stepsOf(ctx, request._id)).some((s) => s.userId === me.id && s.state === "waiting");
        return { ...row, toDecide: mineToDecide };
      })
    );
    // Что ждёт моего решения, сверху
    return ok(rows.sort((a, b) => Number(b.toDecide) - Number(a.toDecide)));
  },
});

/** Заявку видят автор, её согласующие и те, кто ведёт заявки. Что из действий доступно, решает сервер: экран только показывает кнопки. */
export const get = query({
  docs: "Заявка целиком: поля, ход согласования и что с ней можно сделать",
  callers: { ui: true },
  db: { read: ["requests", "approvals", "people", "types"] },
  args: { id: v.id("requests") },
  handler: async (ctx, { id }) => {
    const meResult = employee(ctx.actor);
    if (meResult.isErr()) return err(meResult.error);
    const me = meResult.value;
    const request = await ctx.db.get("requests", id).unwrapOr(null);
    const steps = request ? await stepsOf(ctx, id) : [];
    if (!request || (request.author !== me.id && !isManager(me) && !steps.some((s) => s.userId === me.id))) {
      return err({ code: "not_found", status: 404, message: "Заявка не найдена" });
    }
    const members = await membersOf(ctx, [request.author, ...steps.map((s) => s.userId)]);
    const pending = request.status === "pending";
    const type = request.type ? await ctx.db.get("types", request.type).unwrapOr(null) : null;
    return ok({
      ...(await rowOf(ctx, request)),
      mode: request.mode,
      // «Подать заново» открывает ту же форму, если тип ещё есть; у своей заявки типа нет
      type: type && !type.hidden ? type._id : undefined,
      custom: !request.type,
      steps: steps.map((s) => ({
        id: s._id,
        userId: s.userId,
        name: members.get(s.userId)!.name,
        photo: members.get(s.userId)!.src,
        title: members.get(s.userId)!.title,
        state: s.state,
        comment: s.comment,
        decidedAt: s.decidedAt,
        undelivered: s.state === "waiting" && !!s.undelivered,
      })),
      isAuthor: request.author === me.id,
      canDecide: pending && steps.some((s) => s.userId === me.id && s.state === "waiting"),
      canReplace: pending && isManager(me),
    });
  },
});

const textOf = (text: string | undefined): Result<string | undefined, AppFailure> => {
  if ((text ?? "").trim().length > LIMITS.text) return err({ code: "bad_text", message: `Текст до ${LIMITS.text} символов` });
  return ok(text?.trim() || undefined);
};

/** Своя заявка включена, пока администратор её не выключил: строки настроек до первого изменения нет. */
export const customAllowed = async (ctx: Ctx<{ db: { read: ["settings"] } }>): Promise<boolean> =>
  (await ctx.db.query("settings").first().unwrapOr(null))?.custom ?? true;

/**
 * Типовую заявку сотрудник только заполняет: согласующих и порядок сервер берёт из настроек типа.
 * В своей заявке он называет их сам. Маршрут записан в заявке, поэтому правка типа уже поданных не трогает.
 */
export const create = mutation({
  docs: "Подаёт заявку: типовую по id типа или свою с названием и согласующими. Бот пишет тем, чьё решение нужно первым.",
  callers: { ui: true, api: true },
  db: { read: ["types", "approvers", "people", "settings"], write: ["requests", "approvals"] },
  schedules: { bot: [internal.notify.ask, internal.notify.close, internal.notify.result] },
  args: {
    type: v.optional(v.id("types")),
    title: v.optional(v.string()),
    text: v.optional(v.string()),
    startsOn: v.optional(v.string()).describe("Первый день, ГГГГ-ММ-ДД"),
    endsOn: v.optional(v.string()).describe("Последний день, ГГГГ-ММ-ДД"),
    sum: v.optional(v.number()),
    approvers: v.optional(v.array(v.string())),
    mode: v.optional(v.string()),
  },
  returns: v.id("requests"),
  handler: async (ctx, args): Promise<Result<Id<"requests">, AppFailure>> => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    const { id: author } = employeeResult.value;
    const textResult = textOf(args.text);
    if (textResult.isErr()) return err(textResult.error);
    const text = textResult.value;
    let fields: Pick<Request, "type" | "title" | "emoji" | "startsOn" | "endsOn" | "sum" | "mode">;
    let route: string[];

    if (args.type !== undefined) {
      const type = await ctx.db.get("types", args.type).unwrapOr(null);
      if (!type || type.hidden) return err({ code: "bad_type", message: "Такой заявки больше нет, выберите другую" });
      route = (await routeOf(ctx, type._id)).map((r) => r.userId).filter((userId) => userId !== author);
      if (route.length === 0) return err({ code: "no_approver", message: "Эту заявку согласуете только вы. Подайте свою и выберите согласующего" });
      if (type.dates) {
        if (!args.startsOn || !args.endsOn || !isDate(args.startsOn) || !isDate(args.endsOn)) return err({ code: "bad_dates", message: "Укажите даты" });
        if (args.endsOn < args.startsOn) return err({ code: "bad_dates", message: "Дата окончания раньше даты начала" });
        if (daysIn(args.startsOn, args.endsOn) > LIMITS.days) return err({ code: "bad_dates", message: "Период не длиннее года" });
      }
      if (type.sum && (!Number.isInteger(args.sum) || args.sum! < 1 || args.sum! > LIMITS.sum)) {
        return err({ code: "bad_sum", message: "Сумма в рублях, без копеек" });
      }
      if (!type.dates && !type.sum && !text) return err({ code: "bad_text", message: "Напишите, что нужно" });
      fields = {
        type: type._id,
        title: type.title,
        emoji: type.emoji,
        startsOn: type.dates ? args.startsOn : undefined,
        endsOn: type.dates ? args.endsOn : undefined,
        sum: type.sum ? args.sum : undefined,
        mode: type.mode,
      };
    } else {
      if (!(await customAllowed(ctx))) return err({ code: "bad_type", message: "Подать можно только типовую заявку" });
      const title = (args.title ?? "").trim();
      if (!title || title.length > LIMITS.title) return err({ code: "bad_title", message: `Название от 1 до ${LIMITS.title} символов` });
      route = args.approvers ?? [];
      if (route.length === 0) return err({ code: "bad_approver", message: "Выберите, кто согласует" });
      if (route.length > LIMITS.approvers) return err({ code: "bad_approver", message: `Согласующих не больше ${LIMITS.approvers}` });
      if (new Set(route).size !== route.length) return err({ code: "bad_approver", message: "Сотрудник согласует один раз" });
      if (route.includes(author)) return err({ code: "bad_approver", message: "Свою заявку согласовать нельзя" });
      for (const userId of route) {
        if (!(await isMember(ctx, userId))) return err({ code: "bad_approver", message: "Согласующим может быть только сотрудник" });
      }
      const mode = args.mode ?? "chain";
      if (!Object.hasOwn(MODES, mode)) return err({ code: "bad_mode", message: "Выберите порядок согласования" });
      fields = { title, emoji: CUSTOM_EMOJI, mode };
    }

    const idResult = await ctx.db.insert("requests", { author, ...fields, text, status: "pending" });
    if (idResult.isErr()) return err(idResult.error);
    const id = idResult.value;
    const startResult = await start(ctx, id, route, fields.mode);
    if (startResult.isErr()) return err(startResult.error);
    return ok(id);
  },
});

export const cancel = mutation({
  docs: "Отзывает свою заявку, пока по ней нет решения. Бот убирает кнопки у согласующих",
  callers: { ui: true },
  db: { write: ["requests", "approvals"] },
  schedules: { bot: [internal.notify.ask, internal.notify.close, internal.notify.result] },
  args: { id: v.id("requests") },
  handler: async (ctx, { id }): Promise<Result<null, AppFailure>> => {
    const meResult = employee(ctx.actor);
    if (meResult.isErr()) return err(meResult.error);
    const me = meResult.value;
    const request = await ctx.db.get("requests", id).unwrapOr(null);
    if (!request || request.author !== me.id) return err({ code: "not_found", status: 404, message: "Заявка не найдена" });
    if (request.status !== "pending") return err({ code: "closed", status: 409, message: "По заявке уже есть решение" });
    const finishResult = await finish(ctx, id, "canceled", await stepsOf(ctx, id));
    if (finishResult.isErr()) return err(finishResult.error);
    return ok();
  },
});

export const byId = query({
  docs: "Заявка с ходом согласования и именами: её читают сообщения бота",
  db: { read: ["requests", "approvals", "people"] },
  args: { id: v.id("requests") },
  handler: async (ctx, { id }) => {
    const request = await ctx.db.get("requests", id).unwrapOr(null);
    if (!request) return ok(null);
    const steps = await stepsOf(ctx, id);
    const members = await membersOf(ctx, [request.author, ...steps.map((s) => s.userId)]);
    return ok({ ...request, authorName: members.get(request.author)!.name, steps: steps.map((s) => ({ ...s, name: members.get(s.userId)!.name })) });
  },
});
