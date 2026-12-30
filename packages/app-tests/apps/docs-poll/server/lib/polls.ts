import { type Result, type AppFailure, err, ok, type Doc, type Id } from "@pachca/app-sdk/server";
import type { Ctx } from "../../_generated/server";
import type schema from "../../schema";
import { LIMITS } from "../../shared/limits";

export async function pollOf(ctx: Ctx<{ db: { read: ["polls"] } }>, id: Id<"polls">): Promise<Result<Doc<typeof schema, "polls">, AppFailure>> {
  const poll = await ctx.db.get("polls", id).unwrapOr(null);
  if (!poll) return err({ code: "not_found", status: 404, message: "Опрос удалён или ещё не создан" });
  return ok(poll);
}

export const isOpen = (poll: Doc<typeof schema, "polls">): boolean => !poll.closedAt && (!poll.closesAt || poll.closesAt > Date.now());

/** Участвует ли сотрудник: опрос на всю команду или он среди приглашённых. */
export async function invited(ctx: Ctx<{ db: { read: ["invites"] } }>, poll: Doc<typeof schema, "polls">, userId: string): Promise<boolean> {
  if (poll.everyone) return true;
  return !!(await ctx.db.query("invites").withIndex("by_poll", (q) => q.eq("poll", poll._id).eq("userId", userId)).first().unwrapOr(null));
}

/** Id всех, чей голос ждёт опрос. */
export async function audienceOf(ctx: Ctx<{ db: { read: ["people", "invites"] } }>, poll: Doc<typeof schema, "polls">): Promise<string[]> {
  if (poll.everyone) return (await ctx.db.query("people").take(LIMITS.people).unwrapOr([])).map((person) => person.userId);
  return (await ctx.db.query("invites").withIndex("by_poll", (q) => q.eq("poll", poll._id)).take(LIMITS.invited + 1).unwrapOr([])).map((invite) => invite.userId);
}

/** Кто участвует и ещё не ответил. */
export async function waitingFor(ctx: Ctx<{ db: { read: ["votes", "people", "invites"] } }>, poll: Doc<typeof schema, "polls">): Promise<string[]> {
  const votes = await ctx.db.query("votes").withIndex("by_poll", (q) => q.eq("poll", poll._id)).take(LIMITS.people * 3).unwrapOr([]);
  const voted = new Set(votes.map((vote) => vote.userId));
  return (await audienceOf(ctx, poll)).filter((userId) => !voted.has(userId));
}

export interface Member {
  name: string;
  src?: string;
  tags?: string[];
}

/** Имя, фото и теги по id сотрудников. В записях лежит только id, поэтому переименование видно везде сразу. */
export async function membersOf(ctx: Ctx<{ db: { read: ["people"] } }>, userIds: string[]): Promise<Map<string, Member>> {
  const all = await ctx.db.query("people").take(LIMITS.people).unwrapOr([]);
  const known = new Map(all.map((p) => [p.userId, { name: p.name, src: p.photo, tags: p.tags ? p.tags.split("\n") : undefined }]));
  return new Map(userIds.map((id) => [id, known.get(id) ?? { name: "Сотрудник" }]));
}
