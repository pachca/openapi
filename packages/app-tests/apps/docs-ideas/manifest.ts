import { defineManifest } from "@pachca/app-sdk/server";

export default defineManifest({
  description: "Доска идей с голосами",
  pachca: { bot: ["users:read"] },
});
