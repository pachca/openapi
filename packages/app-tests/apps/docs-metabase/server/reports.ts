import { AppError, audience, connection, v } from "@pachca/app-sdk/server";
import { action, query } from "../_generated/server";

/** Ключ API из настроек Metabase. Группе ключа откройте только одну базу, а самой базе дайте пользователя, который умеет лишь читать. */
const metabaseApi = connection({ host: "bi.example.com", secret: "MB_KEY", header: "X-API-Key" });
const DATABASE = 2; // номер базы в Metabase
const MAX_ROWS = 200;

/** О чём можно спрашивать. Модель знает о данных только это. */
const TABLES = [
  { table: "orders", about: "Заказы. total в рублях, status бывает new, paid и canceled", columns: ["id", "created_at", "customer_id", "total", "status"] },
  { table: "customers", about: "Покупатели. city это город доставки", columns: ["id", "created_at", "name", "city"] },
];

export const analysts = audience({ name: "Аналитики", docs: "Кому можно выполнять запросы к данным" });

export const tables = query({
  docs: "Таблицы, к которым можно писать запросы. Самих данных не отдаёт",
  callers: { api: true },
  args: {},
  returns: v.array(
    v.object({ table: v.string().describe("Название"), about: v.string().describe("Что лежит в таблице"), columns: v.array(v.string()).describe("Столбцы") })
  ),
  handler: async () => TABLES,
});

export const sql = action({
  docs: "Выполняет запрос SELECT и отдаёт до 200 строк. На ошибку в запросе отвечает кодом bad_sql",
  callers: { api: true },
  audiences: [analysts],
  fetch: [metabaseApi],
  args: { sql: v.string().describe("Запрос SELECT") },
  returns: v.object({ columns: v.array(v.string()), rows: v.array(v.array(v.string())) }),
  handler: async (ctx, { sql }) => {
    const res = await ctx.fetch("https://bi.example.com/api/dataset", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ database: DATABASE, type: "native", native: { query: sql } }),
    });
    if (!res.ok) throw new Error(`Metabase ответил ${res.status}`);
    const { status, error, data } = (await res.json()) as { status: string; error?: string; data: { cols: { name: string }[]; rows: unknown[][] } };
    if (status !== "completed") throw new AppError(error ?? "Metabase не выполнил запрос", { code: "bad_sql" });
    return { columns: data.cols.map((col) => col.name), rows: data.rows.slice(0, MAX_ROWS).map((row) => row.map((cell) => String(cell ?? ""))) };
  },
});
