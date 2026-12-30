import type { Actor, Doc } from "@pachca/app-sdk/server";
import type { Ctx } from "../../_generated/server";
import type schema from "../../schema";
import { LIMITS } from "../../shared/plans";
import { membersOf } from "../people";

type Newcomer = Doc<typeof schema, "newcomers">;
type Db = Ctx<{ db: { read: ["tasks", "people"] } }>;

/** Шаги плана по порядку. */
export const tasksOf = (ctx: Ctx<{ db: { read: ["tasks"] } }>, newcomer: Newcomer) =>
  ctx.db.query("tasks").withIndex("by_newcomer", (q) => q.eq("newcomer", newcomer._id)).take(LIMITS.steps).unwrapOr([]);

/** Отмечать шаги может сам новичок и его наставник. */
export const canCheck = (actor: Actor, newcomer: Newcomer): boolean => actor.id === newcomer.userId || actor.id === newcomer.mentor;

/** План новичка для экрана: имена новичка, наставника и того, кто отметил шаг. */
export async function planOf(ctx: Db, actor: Actor, newcomer: Newcomer) {
  const tasks = await tasksOf(ctx, newcomer);
  const members = await membersOf(ctx, [newcomer.userId, newcomer.mentor, ...tasks.flatMap((t) => (t.doneBy ? [t.doneBy] : []))]);
  const person = (id: string) => ({ id, name: members.get(id)!.name, photo: members.get(id)!.src });
  return {
    id: newcomer._id,
    startsOn: newcomer.startsOn,
    template: newcomer.template,
    newcomer: person(newcomer.userId),
    mentor: person(newcomer.mentor),
    canCheck: canCheck(actor, newcomer),
    tasks: tasks.map((t) => ({
      id: t._id,
      stage: t.stage,
      title: t.title,
      minutes: t.minutes,
      text: t.text,
      done: t.done,
      // Шаг отметил не сам новичок: на экране видно кто
      doneBy: t.doneBy && t.doneBy !== newcomer.userId ? members.get(t.doneBy)!.name : undefined,
    })),
  };
}
