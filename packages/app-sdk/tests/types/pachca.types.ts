import type { PachcaClientOf, PachcaDownload, PachcaFileInput, PachcaOp, PachcaSavedFile, PachcaUploadedFile, SideFilesOf } from "../../src/pachca.ts";
import type { FileId } from "../../src/server.ts";

/** Стороны ctx.pachca по скоупам объявления, как их собирает PachcaCtx. */
type Sides<Api, Bot extends string, User extends string> = {
  bot: PachcaClientOf<Api, Bot, "bot", "stub"> & SideFilesOf<Bot, "bot">;
  user: PachcaClientOf<Api, User | "profile:read", "user", "stub"> & SideFilesOf<User | "profile:read", "user">;
};

type Api = {
  messages: {
    createMessage: PachcaOp<"messages:create", false, { body: { content: string } }, { id: number }>;
    addLinkPreviews: PachcaOp<"link_previews:write", true, { path: { id: number } }, void>;
  };
  files: {
    downloadFile: PachcaOp<"files:read", false, { path: { id: number } }, PachcaDownload>;
  };
  profile: {
    updateProfileAvatar: PachcaOp<"profile_avatar:write", false, { body: { image: PachcaFileInput } }, { imageUrl: string }>;
  };
};

declare const full: Sides<Api, "messages:create" | "uploads:write" | "link_previews:write" | "files:read" | "profile_avatar:write", "messages:create" | "uploads:write">;
declare const bare: Sides<Api, "messages:create", never>;
declare const none: Sides<Api, never, never>;

export async function scopes() {
  const file: PachcaUploadedFile = await full.bot.uploadFile("3f2a4c1e-0b6d-4f10-9a52-6f6a3a0f1c11");
  await full.bot.messages.createMessage({ body: { content: file.name } });
  await full.bot.messages.addLinkPreviews({ path: { id: 1 } });
  await full.user.messages.createMessage({ body: { content: "x" } });

  // @ts-expect-error без uploads:write в pachca.bot метод заглушка
  await bare.bot.uploadFile("3f2a4c1e-0b6d-4f10-9a52-6f6a3a0f1c11");
  // @ts-expect-error без скоупа метод API заглушка
  await bare.bot.messages.addLinkPreviews({ path: { id: 1 } });
  // @ts-expect-error без объявления у бота нет скоупов
  await none.bot.uploadFile("3f2a4c1e-0b6d-4f10-9a52-6f6a3a0f1c11");
  await full.user.uploadFile({ data: new Uint8Array([1]), name: "a.bin" });
  // @ts-expect-error без files:read в pachca.user
  await full.user.saveFile({ id: 1 });
  // @ts-expect-error метод только для бота у пользователя отсутствует
  await full.user.messages.addLinkPreviews({ path: { id: 1 } });
}

type Hint<F> = F extends (hint: infer H) => never ? H : never;
export const hint: Hint<typeof bare.bot.uploadFile> = 'добавьте "uploads:write" в pachca.bot объявления функции';

export async function files(id: FileId, stream: ReadableStream<Uint8Array>) {
  const f: PachcaDownload = await full.bot.files.downloadFile({ path: { id: 7 } });
  const bytes: ArrayBuffer = await f.arrayBuffer();
  const size: number | null = f.size;
  await full.bot.profile.updateProfileAvatar({ body: { image: id } });
  await full.bot.profile.updateProfileAvatar({ body: { image: { data: stream, name: "a.png", contentType: "image/png" } } });
  // @ts-expect-error у байтов нужно имя
  await full.bot.profile.updateProfileAvatar({ body: { image: { data: bytes } } });
  const saved: PachcaSavedFile = await full.bot.saveFile({ id: 7, target: "thumb" });
  const fileId: FileId = saved.id;
  // @ts-expect-error неизвестный вариант target
  await full.bot.saveFile({ id: 7, target: "raw" });
  return [size, fileId];
}

import type { PachcaApi } from "../../src/generated/pachca.ts";
declare const real: Sides<PachcaApi, "messages:create", "chats:read">;
void real.bot.messages.createMessage({ body: { message: { entityId: 1, content: "Готово" } } });
void real.user.chats.listChats({ query: { limit: 50 } });
// @ts-expect-error скоупа chats:read у бота нет
void real.bot.chats.listChats({});
