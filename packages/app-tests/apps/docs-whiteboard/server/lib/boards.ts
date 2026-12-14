import { AppError, type Doc, type Id } from "@pachca/app-sdk/server";
import type { Ctx } from "../../_generated/server";
import type schema from "../../schema";

export type Board = Doc<typeof schema, "boards">;

export async function boardOf(ctx: Ctx<{ db: { read: ["boards"] } }>, id: Id<"boards">): Promise<Board> {
  const board = await ctx.db.get("boards", id);
  if (!board) throw new AppError("Доску удалили или она ещё не создана", { code: "not_found", status: 404 });
  return board;
}
