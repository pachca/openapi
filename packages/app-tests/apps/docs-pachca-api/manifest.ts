import { defineManifest } from "@pachca/app-sdk/server";

export default defineManifest({
  description: "Вызовы API Пачки от бота и от имени сотрудника",
  pachca: {
    bot: ["messages:create", "users:read", "uploads:write"],
    user: ["chats:read", "messages:read", "files:read"],
  },
});
