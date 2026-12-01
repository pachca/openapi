import { defineManifest } from "@pachca/app-sdk/server";

export default defineManifest({
  description: "Заявки: каждый видит свои, руководитель все",
  pachca: { bot: ["users:read"] },
});
