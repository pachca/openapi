import { defineManifest } from "@pachca/app-sdk/server";

export default defineManifest({
  description: "Дежурства: кто на смене и напоминание о своей",
  fetch: ["api.example.com"],
  pachca: {
    bot: ["messages:create", "users:read"],
    user: ["tasks:create"],
    events: ["message.new"],
  },
});
