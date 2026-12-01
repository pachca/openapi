import { AppError, v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { action, internalMutation } from "../_generated/server";

// Апостроф перед =, +, - и @: иначе табличная программа примет имя за формулу
const cell = (text = "") => `"${text.replace(/^[=+\-@]/, "'$&").replaceAll('"', '""')}"`;

/** Выгрузка: файл собран в коде и уходит сообщением бота тому, кто попросил. */
export const report = action({
  args: {},
  handler: async (ctx): Promise<void> => {
    if (ctx.actor?.role !== "owner" && ctx.actor?.role !== "admin") {
      throw new AppError("Список выгружает администратор пространства", { code: "forbidden", status: 403 });
    }
    const people = await ctx.runQuery(internal.employees.all, {});
    const rows = [["Имя", "Должность", "Отдел"], ...people.map((p) => [p.name, p.title, p.department])];
    // \uFEFF в начале: так табличная программа прочитает кириллицу
    const data = `\uFEFF${rows.map((row) => row.map(cell).join(";")).join("\r\n")}`;
    const file = await ctx.pachca.bot.uploadFile({ data, name: "employees.csv", contentType: "text/csv" });
    await ctx.pachca.bot.messages.createMessage({
      body: { message: { entityType: "user", entityId: Number(ctx.actor.id), content: "Список сотрудников", files: [file] } },
    });
  },
});

/** Вложения сообщения: читаем и сохраняем от имени сотрудника, поэтому чужого он не получит. */
export const keep = action({
  args: { messageId: v.number() },
  handler: async (ctx, args): Promise<number> => {
    if (!ctx.actor) throw new AppError("Откройте приложение в Пачке", { code: "unauthorized", status: 401 });
    const { data: message } = await ctx.pachca.user.messages.getMessage({ path: { id: args.messageId } });
    for (const { id } of message.files) {
      const saved = await ctx.pachca.user.saveFile({ id });
      await ctx.runMutation(internal.files.add, { file: saved.id, name: saved.name });
    }
    return message.files.length;
  },
});

export const add = internalMutation({
  args: { file: v.file(), name: v.string() },
  handler: async (ctx, args) => {
    if (!ctx.actor) throw new AppError("Откройте приложение в Пачке", { code: "unauthorized", status: 401 });
    await ctx.db.insert("files", { ...args, owner: ctx.actor.id });
  },
});
