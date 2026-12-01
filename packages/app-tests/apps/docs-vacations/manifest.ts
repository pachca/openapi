import { defineManifest } from "@pachca/app-sdk/server";

export default defineManifest({
  description: "Календарь отпусков: кто и когда отсутствует",
  pachca: { bot: ["users:read"] },
});
