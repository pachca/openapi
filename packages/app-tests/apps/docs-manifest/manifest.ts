import { defineManifest } from "@pachca/app-sdk/server";

export default defineManifest({
  description: "Доставка: статусы заказов, карта курьеров, ответы в чатах",
  fetch: ["api.example.com", "geo.example.com:8443"],
  browser: ["*.tiles.example.com", "fonts.example.com"],
  secrets: {
    DELIVERY_KEY: { host: "api.example.com", header: "Authorization", prefix: "Bearer " },
    GEO_KEY: { host: "geo.example.com:8443", query: "key" },
  },
  webhooks: {
    orderChanged: {
      signature: { header: "X-Signature", secret: "ORDER_SIGNATURE" },
      id: { json: "data.event.id" },
    },
    stockChanged: { allow: ["203.0.113.10", "198.51.100.0/24"] },
  },
  pachca: {
    bot: ["messages:create"],
    user: ["users:read"],
    events: ["message.new"],
  },
});
