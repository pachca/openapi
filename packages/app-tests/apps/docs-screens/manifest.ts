import { defineManifest } from "@pachca/app-sdk/server";

export default defineManifest({
  description: "Типовые экраны: список, форма, доска, таблица, сводка, карточка, настройки",
  pachca: { bot: ["messages:create", "users:read"] },
});
