import { defineManifest } from "@pachca/app-sdk/server";

export default defineManifest({
  description: "Задачи команды",
  fetch: ["api.example.com"],
  pachca: { bot: ["messages:create"], user: ["messages:read"] },
  webhooks: { deals: { signature: { header: "X-Signature", secret: "DEALS_SECRET" }, id: { json: "id" } } },
});
