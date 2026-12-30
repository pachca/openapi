import { ok as success } from "../../src/server.ts";
// Загрузка и временный файл с экрана идут только через функцию загрузки приложения: она принимает описание файла
// (`UploadRequest`) и возвращает сессию `generateUploadUrl`. Встроенной нет. Проверяет tsc --noEmit.
import type { PachcaApi } from "../../src/generated/pachca.ts";
import type { Pachca } from "../../src/index.ts";
import { createFunctions, defineSchema, defineTable, v, type ApiFromModules } from "../../src/server.ts";

const schema = defineSchema({ notes: defineTable({ text: v.string() }) });
const { query, mutation, action } = createFunctions<typeof schema, PachcaApi>();
const file = { filename: v.string(), size: v.number(), contentType: v.string() };

const upload = action({
  docs: "Загрузка картинки", callers: { ui: true }, files: "write", args: file,
  handler: async (ctx, f) => ctx.files.generateUploadUrl(f),
});
const uploadInTx = mutation({
  docs: "Загрузка в транзакции", callers: { ui: true }, files: "write", args: { ...file, checksum: v.optional(v.string()) },
  handler: async (ctx, f) => ctx.files.generateUploadUrl(f),
});
const temporary = action({
  docs: "Временный файл", callers: { ui: true }, files: "write", args: file,
  handler: async (ctx, f) => ctx.files.generateUploadUrl({ ...f, temporary: true }),
});
const withExtra = action({
  docs: "Требует лишнее поле", callers: { ui: true }, files: "write", args: { ...file, claimId: v.number() },
  handler: async (ctx, f) => ctx.files.generateUploadUrl(f),
});
const notSession = action({ docs: "Не сессия", callers: { ui: true }, args: file, handler: async () => success("x") });
const list = query({ docs: "Список", callers: { ui: true }, args: file, handler: async () => success(null) });

type Api = ApiFromModules<{ files: { upload: typeof upload; uploadInTx: typeof uploadInTx; temporary: typeof temporary; withExtra: typeof withExtra; notSession: typeof notSession; list: typeof list } }>;
declare const api: Api;
declare const pachca: Pachca;
declare const f: File;
declare const blob: Blob;

export async function allowed() {
  await pachca.files.upload(api.files.upload, f, { onProgress: () => {} });
  await pachca.files.upload(api.files.uploadInTx, f);
  await pachca.download(api.files.temporary, blob, { filename: "a.csv" });
  await pachca.download("/_files/x?sig=a&dl=1");
}

export async function refused() {
  // @ts-expect-error без функции загрузки загрузки нет
  await pachca.files.upload(f);
  // @ts-expect-error функция требует поле, которого в описании файла нет
  await pachca.files.upload(api.files.withExtra, f);
  // @ts-expect-error функция возвращает не сессию
  await pachca.files.upload(api.files.notSession, f);
  // @ts-expect-error запрос не открывает загрузку
  await pachca.files.upload(api.files.list, f);
  // @ts-expect-error Blob без функции загрузки
  await pachca.download(blob, { filename: "a.csv" });
  // @ts-expect-error у Blob нужно имя
  await pachca.download(api.files.temporary, blob);
}
