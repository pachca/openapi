import { defineManifest } from "@pachca/app-sdk/server";

export default defineManifest({
  description: "Бронирование переговорных",
  pachca: { bot: ["messages:create"] },
});
