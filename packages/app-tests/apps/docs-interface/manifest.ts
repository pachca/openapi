import { defineManifest } from "@pachca/app-sdk/server";

export default defineManifest({
  description: "Заявки сотрудников на закупку",
  fetch: ["api.example.com"],
  browser: ["cdn.example.com"],
  pachca: { bot: ["users:read"] },
});
