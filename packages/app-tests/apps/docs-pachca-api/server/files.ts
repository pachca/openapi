import { type Result, type AppFailure, err, ok, v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { action, job, mutation } from "../_generated/server";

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

/** Вложения сообщения: читаем и сохраняем от имени сотрудника, поэтому чужого он не получит. По файлу на шаг, большим тоже хватит времени. */
export const keep = job({
  docs: "Сохраняет в приложение вложения сообщения от имени сотрудника и возвращает их число",
  type: "action",
  callers: { ui: true },
  files: "write", // saveFile пишет вложение в файлы приложения
  pachca: { user: ["messages:read", "files:read"] },
  args: { messageId: v.number() },
  returns: v.number(),
  handler: async (ctx, args) => {
    const message = await ctx.pachca.user.messages.getMessage({ path: { id: args.messageId } });
    if (message.isErr()) return err(message.error);
    const [id, ...rest] = message.value.data.files.map((file) => file.id);
    if (id === undefined) return ok(0);
    return ctx.job.next("attach", { rest, saved: 1, file: ctx.job.call(ctx.pachca.user.saveFile, { id }) });
  },
  steps: {
    attach: {
      docs: "Запоминает сохранённый файл и берёт следующий",
      type: "action",
      files: "write",
      pachca: { user: ["files:read"] },
      calls: [internal.files.add],
      args: {
        rest: v.array(v.number()),
        saved: v.number(),
        file: v.result(v.object({ id: v.file(), name: v.string(), size: v.number(), contentType: v.string() })),
      },
      handler: async (ctx, { rest, saved, file }) => {
        if (file.isErr()) return err(file.error);
        const added = await ctx.runMutation(internal.files.add, { file: file.value.id, name: file.value.name });
        if (added.isErr()) return err(added.error);
        const [id, ...others] = rest;
        if (id === undefined) return ok(saved);
        return ctx.job.next("attach", { rest: others, saved: saved + 1, file: ctx.job.call(ctx.pachca.user.saveFile, { id }) });
      },
    },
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
