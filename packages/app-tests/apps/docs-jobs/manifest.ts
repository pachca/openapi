import { defineManifest } from "@pachca/app-sdk/server";

export default defineManifest({
  description: "Письма, напоминания и ежедневная сводка",
  fetch: ["api.example.com"],
  secrets: { API_KEY: { host: "api.example.com", header: "Authorization", prefix: "Bearer " } },
  pachca: { bot: ["messages:create", "users:read"] },
});
