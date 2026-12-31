import { type Result, type AppFailure, err, ok, PachcaError } from "@pachca/app-sdk/server";
import { pachcaEvent } from "../_generated/server";

export const onCallStarted = pachcaEvent({
  docs: "Включает запись, как только в чате с ботом начался видеозвонок",
  match: { event: "video_call.started" },
  pachca: { bot: ["video_calls:record"] },
  handler: async (ctx, event): Promise<Result<null, AppFailure>> => {
    const started = await ctx.pachca.bot.chats.startVideoCallRecording({ path: { videoRoomId: event.video_room_id } });
    // 409: запись уже идёт или ещё останавливается
    if (started.isErr() && !(started.error instanceof PachcaError && started.error.status === 409)) return err(started.error);
    return ok();
  },
});
