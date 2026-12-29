import { type Result, type AppFailure, err, ok, type Doc, type Id } from "@pachca/app-sdk/server";
import type { Ctx } from "../../_generated/server";
import type schema from "../../schema";

export type Board = Doc<typeof schema, "boards">;

export async function boardOf(ctx: Ctx<{ db: { read: ["boards"] } }>, id: Id<"boards">): Promise<Result<Board, AppFailure>> {
  const board = await ctx.db.get("boards", id).unwrapOr(null);
  if (!board) return err({ code: "not_found", status: 404, message: "Доску удалили или она ещё не создана" });
  return ok(board);
}
