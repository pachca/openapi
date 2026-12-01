import { withPachca } from "../../src/client.ts";
import type { PachcaApi } from "../../src/generated/pachca.ts";
import type { PachcaSides } from "../../src/pachca.ts";
import { defineManifest, type ActionCtx, type BackgroundCtx, type ManifestInput } from "../../src/server.ts";

const full = defineManifest({
  description: "Отчёты",
  fetch: ["api.example.com"],
  browser: ["*.example.com"],
  secrets: {
    API_KEY: { host: "api.example.com", header: "Authorization", prefix: "Bearer " },
    MAP_KEY: { host: "api.example.com", query: "key" },
  },
  webhooks: {
    orders: { signature: { header: "X-Signature", secret: "ORDERS_SECRET" }, id: { json: "data.id" } },
    alerts: { allow: ["10.0.0.0/8"] },
  },
  pachca: { bot: ["messages:create"], events: ["message.new"] },
});
export const literals: {
  readonly fetch: readonly ["api.example.com"];
  readonly pachca: { readonly bot: readonly ["messages:create"]; readonly events: readonly ["message.new"] };
} = full;

declare const sides: PachcaSides<PachcaApi, typeof full>;
void sides.bot.messages.createMessage({ body: { message: { entityId: 1, content: "Готово" } } });
// @ts-expect-error скоупа chats:read в манифесте нет
void sides.bot.chats.listChats({});

// @ts-expect-error неизвестное событие
defineManifest({ pachca: { events: ["message.deleted"] } });

const common: ManifestInput = { fetch: ["api.example.com"] };
export const composed = [
  defineManifest({}),
  defineManifest(common),
  defineManifest({ ...common, description: "Отчёты" }),
  defineManifest({ fetch: [], secrets: undefined, pachca: undefined }),
  defineManifest({ ...common, ...{ team: "sales" }, pachca: { bot: ["messages:create"] } }),
  defineManifest({ secrets: Object.fromEntries(["A", "B"].map((n) => [n, { host: "api.example.com", header: "X-Key" }])) }),
];

const make = <const T extends ManifestInput>(manifest: T): T => defineManifest(manifest);
export const made: readonly ["api.example.com"] = make({ fetch: ["api.example.com"] }).fetch;

declare const fn: { kind: "query"; handler(ctx: never, args: unknown): unknown };
export const entries = [
  withPachca(fn, full),
  withPachca(fn, defineManifest({})),
  withPachca(fn, defineManifest({ description: "Отчёты" })),
  withPachca(fn, defineManifest({ fetch: ["api.example.com"] })),
  withPachca(fn, common),
];

export async function reply(ctx: ActionCtx, background: BackgroundCtx) {
  const r = await ctx.fetch("https://api.example.com");
  const total: string | null = r.headers.get("X-Total-Count");
  // @ts-expect-error тело запроса строка, поток не передать
  await background.fetch("https://api.example.com", { method: "POST", body: new ReadableStream() });
  return total;
}
