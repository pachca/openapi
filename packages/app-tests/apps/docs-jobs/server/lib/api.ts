import { connection } from "@pachca/app-sdk/server";

/** Почта и платежи: ключ API_KEY платформа сама добавит в каждый запрос к хосту. */
export const exampleApi = connection({ host: "api.example.com", secret: "API_KEY", header: "Authorization", prefix: "Bearer " });
