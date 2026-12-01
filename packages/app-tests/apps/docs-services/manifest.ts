import { defineManifest } from "@pachca/app-sdk/server";

export default defineManifest({
  description: "Контакты из CRM и курсы валют",
  fetch: ["crm.example.com", "api.example.com"],
  secrets: {
    CRM_KEY: { host: "crm.example.com", header: "Authorization", prefix: "Bearer " },
    RATES_KEY: { host: "api.example.com", query: "api_key" },
  },
  pachca: {},
});
