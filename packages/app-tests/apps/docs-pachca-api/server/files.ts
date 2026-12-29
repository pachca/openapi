import { type Result, type AppFailure, err, ok, v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { action, mutation } from "../_generated/server";

// Апостроф перед =, +, - и @: иначе табличная программа примет имя за формулу
const cell = (text = "") => `"${text.replace(/^[=+\-@]/, "'$&").replaceAll('"', '""')}"`;

/** Выгрузка: файл собран в коде и уходит сообщением бота тому, кто попросил. */
export const report = action({
  docs: "Присылает администратору от бота CSV-файл со списком сотрудников. Выгружает администратор",
  callers: { ui: true },
  pachca: { bot: ["uploads:write", "messages:create"] },
  calls: [internal.employees.all],
  args: {},
  handler: async (ctx): Promise<Result<null, AppFailure>> => {
    if (ctx.actor?.role !== "owner" && ctx.actor?.role !== "admin") {
      return err({ code: "forbidden", status: 403, message: "Список выгружает администратор пространства" });
    }
    const peopleResult = await ctx.runQuery(internal.employees.all, {});
    if (peopleResult.isErr()) return err(peopleResult.error);
    const people = peopleResult.value;
    const rows = [["Имя", "Должность", "Отдел"], ...people.map((p) => [p.name, p.title, p.department])];
    // \uFEFF в начале: так табличная программа прочитает кириллицу
    const data = `\uFEFF${rows.map((row) => row.map(cell).join(";")).join("\r\n")}`;
    const fileResult = await ctx.pachca.bot.uploadFile({ data, name: "employees.csv", contentType: "text/csv" });
    if (fileResult.isErr()) return err(fileResult.error);
    const file = fileResult.value;
    const createMessageResult = await ctx.pachca.bot.messages.createMessage({
      body: { message: { entityType: "user", entityId: Number(ctx.actor.id), content: "Список сотрудников", files: [file] } },
    });
    if (createMessageResult.isErr()) return err(createMessageResult.error);
    return ok();
  },
});

/** Вложения сообщения: читаем и сохраняем от имени сотрудника, поэтому чужого он не получит. */
export const keep = action({
  docs: "Сохраняет в приложение вложения сообщения от имени сотрудника и возвращает их число",
  callers: { ui: true },
  files: "write", // saveFile пишет вложение в файлы приложения
  pachca: { user: ["messages:read", "files:read"] },
  calls: [internal.files.add],
  args: { messageId: v.number() },
  handler: async (ctx, args): Promise<Result<number, AppFailure>> => {
    if (!ctx.actor) return err({ code: "unauthorized", status: 401, message: "Откройте приложение в Пачке" });
    const getMessageResult = await ctx.pachca.user.messages.getMessage({ path: { id: args.messageId } });
    if (getMessageResult.isErr()) return err(getMessageResult.error);
    const { data: message } = getMessageResult.value;
    for (const { id } of message.files) {
      const savedResult = await ctx.pachca.user.saveFile({ id });
      if (savedResult.isErr()) return err(savedResult.error);
      const saved = savedResult.value;
      const runMutationResult = await ctx.runMutation(internal.files.add, { file: saved.id, name: saved.name });
      if (runMutationResult.isErr()) return err(runMutationResult.error);
    }
    return ok(message.files.length);
  },
});

export const add = mutation({
  docs: "Запоминает сохранённый файл за сотрудником",
  db: { write: ["files"] },
  args: { file: v.file(), name: v.string() },
  handler: async (ctx, args) => {
    if (!ctx.actor) return err({ code: "unauthorized", status: 401, message: "Откройте приложение в Пачке" });
    const insertResult = await ctx.db.insert("files", { ...args, owner: ctx.actor.id });
    if (insertResult.isErr()) return err(insertResult.error);
    return ok();
  },
});
