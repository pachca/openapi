import { defineManifest } from "@pachca/app-sdk/server";

export default defineManifest({
  description: "Идеи сотрудников: предложить в чате, поддержать кнопкой",
  pachca: {
    bot: ["messages:create", "messages:update", "views:write"],
    events: ["message.new", "button.click", "view.submit"],
  },
});
