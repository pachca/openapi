import { defineManifest } from "@pachca/app-sdk/server";

export default defineManifest({
  description: "Канбан-доска заявок на закупку",
  pachca: { bot: ["users:read"] },
});
