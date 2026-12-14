/** Хост сервиса заказов из .env: у копии проверочный, у рабочего приложения настоящий. Оба объявлены в fetch функции. */
export const CRM_HOST = (import.meta.env.VITE_CRM_HOST ?? "api.example.com") as "api.example.com" | "test.api.example.com";
