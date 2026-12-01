import { defineManifest } from "@pachca/app-sdk/server";

export default defineManifest({
  description: "Заявки на отпуск, отгул и удалённую работу с согласованием в Пачке",
  pachca: {
    bot: ["messages:create", "messages:update", "users:read"],
    events: ["button.click"],
  },
});
