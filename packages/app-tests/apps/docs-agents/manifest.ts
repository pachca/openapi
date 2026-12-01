import { defineManifest } from "@pachca/app-sdk/server";

export default defineManifest({
  description: "Напоминает о дежурствах",
  pachca: { bot: ["messages:create"], events: ["message.new"] },
});
