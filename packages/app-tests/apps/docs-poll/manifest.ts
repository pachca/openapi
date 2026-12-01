import { defineManifest } from "@pachca/app-sdk/server";

export default defineManifest({
  description: "Опрос команды с напоминанием тем, кто не ответил",
  pachca: { bot: ["users:read", "messages:create"] },
});
