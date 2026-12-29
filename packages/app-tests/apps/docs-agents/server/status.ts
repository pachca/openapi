import { type Result, type AppFailure, ok, err } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { query, pachcaEvent } from "../_generated/server";

export const failed = query({
  docs: "Пять последних упавших заданий",
  db: { read: ["_scheduled"] },
  args: {},
  handler: (ctx) =>
    ctx.db
      .query("_scheduled")
      .withIndex("by_state", (q) => q.eq("state", "failed"))
      .order("desc")
      .take(5),
});

export const onMessage = pachcaEvent({
  docs: "Отвечает на «/status» списком упавших заданий (только в копии)",
  match: { event: "message.new", addressing: ["direct", "mention", "reply", "none"] },
  pachca: { bot: ["messages:create"] },
  calls: [internal.status.failed],
  handler: async (ctx, event): Promise<Result<null, AppFailure>> => {
    // Только в копии: в рабочем приложении состояние заданий не показываем
    if (import.meta.env.MODE === "production" || event.content !== "/status") return ok();
    const jobsResult = await ctx.runQuery(internal.status.failed, {});
    if (jobsResult.isErr()) return err(jobsResult.error);
    const jobs = jobsResult.value;
    const lines = jobs.map((job) => `${job.fn}: ${job.errorCode}, ${job.error}`);
    const createMessageResult = await ctx.pachca.bot.messages.createMessage({
      body: {
        message: {
          entityType: "discussion",
          entityId: event.chat_id,
          content: lines.join("\n") || "Упавших заданий нет",
        },
      },
    });
    if (createMessageResult.isErr()) return err(createMessageResult.error);
    return ok();
  },
});
