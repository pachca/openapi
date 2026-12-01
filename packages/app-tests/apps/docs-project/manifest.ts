import { defineManifest } from "@pachca/app-sdk/server";
import { CRM_HOST } from "./server/lib/crm-host";

export default defineManifest({
  description: "Заказы клиентов",
  fetch: [CRM_HOST],
  pachca: {},
});
