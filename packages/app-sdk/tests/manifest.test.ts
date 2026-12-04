import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "vitest";
import { builtDb, manifestProblems, manifestWarnings, type BuiltFunctions, type BuiltManifest } from "../src/manifest.ts";

type Case = { name: string; manifest: BuiltManifest; functions: BuiltFunctions };
const cases = JSON.parse(readFileSync(new URL("../contract/manifest-refusals.json", import.meta.url), "utf8")) as { ok: Case[]; bad: Case[] };

test("манифест: check принимает и отклоняет то же, что платформа при загрузке версии", () => {
  for (const c of cases.ok) assert.deepEqual(manifestProblems(c.manifest, c.functions), [], c.name);
  for (const c of cases.bad) assert.ok(manifestProblems(c.manifest, c.functions).length > 0, c.name);
});

test("манифест: сборка ставит db таблицам, вебхукам и событиям, а db: false оставляет", () => {
  assert.equal(builtDb({}, ["_scheduled"]), true);
  assert.equal(builtDb({ pachca: { events: ["message.new"] } }, []), true);
  assert.equal(builtDb({ webhooks: { orders: { allow: ["10.0.0.1"] } } }, []), true);
  assert.equal(builtDb({ fetch: ["api.example.com"] }, []), undefined);
  assert.equal(builtDb({ db: false, pachca: { events: ["message.new"] } }, []), false);
});

test("манифест: ошибка называет вебхук и причину", () => {
  const [p] = manifestProblems({ db: true, webhooks: { orders: { allow: ["10.0.0.0/8"] } } }, { "items.list": { kind: "query" } });
  assert.equal(p, "манифест: webhooks.orders: нужна ровно одна функция webhook с именем orders (найдено 0)");
});

// Правила и пределы платформы: internal/manifest/manifest.go, Normalize
const fns: BuiltFunctions = { "items.list": { kind: "query" } };
const key = { host: "api.example.com", header: "Authorization" };
const withSecrets = (secrets: BuiltManifest["secrets"]): BuiltManifest => ({ fetch: ["api.example.com", "api.example.com:8443"], secrets });
const hooks = (w: NonNullable<BuiltManifest["webhooks"]>[string]): [BuiltManifest, BuiltFunctions] => [
  { db: true, webhooks: { orders: w } },
  { "hooks.orders": { kind: "webhook" } },
];
const many = <T>(n: number, make: (i: number) => T) => Array.from({ length: n }, (_, i) => make(i));

test("манифест: хосты, ключи и пределы, которые платформа примет", () => {
  const ok: BuiltManifest[] = [
    {},
    { description: "я".repeat(200) },
    { description: "😀".repeat(200) },
    { fetch: ["api.example.com", " API.example.com:8443 ", "localhost", "10.0.0.1", "a..b"] },
    { fetch: many(20, (i) => `h${i}.example.com`) },
    withSecrets({ A: key, B: { host: "api.example.com", header: "X-Key", prefix: "Bearer " }, C: { host: "API.example.com", query: "key" }, D: { host: "api.example.com", query: "filter[key]" } }),
    withSecrets({ A: key, B: { ...key, host: "api.example.com:8443" } }),
    { ...withSecrets({ A: { host: "api.example.com", path: "/bot{key}" } }), proxy: { secret: "PROXY_URL", hosts: ["api.example.com"] } },
    { public: ["/", "/docs/*", "/a/b.html"] },
  ];
  for (const m of ok) assert.deepEqual(manifestProblems(m, fns), [], JSON.stringify(m));
  for (const w of [
    { signature: { header: "X-Signature", secret: "ORDERS_SECRET" }, id: { json: "data.event.id" } },
    { allow: many(20, (i) => `10.0.0.${i}`), id: { header: "X-Event-Id" } },
  ]) assert.deepEqual(manifestProblems(...hooks(w)), []);
});

test("манифест: хосты, ключи и пределы, которые платформа отклонит", () => {
  const bad: [BuiltManifest, RegExp][] = [
    [{ description: "я".repeat(201) }, /description: больше 200 символов/],
    [{ fetch: ["https://api.example.com"] }, /fetch: "https:\/\/api\.example\.com": нужен точный хост/],
    [{ fetch: ["api.example.com/v1"] }, /нужен точный хост/],
    [{ fetch: ["*.example.com"] }, /нужен точный хост/],
    [{ fetch: [""] }, /нужен точный хост/],
    [{ fetch: ["api.example.com:"] }, /нужен точный хост/],
    [{ fetch: many(21, (i) => `h${i}.example.com`) }, /fetch: больше 20 хостов/],
    [withSecrets({ api_key: key }), /secrets\.api_key: имя это/],
    [withSecrets({ ["A".repeat(65)]: key }), /имя это/],
    [withSecrets({ A: { host: "api.example.com" } }), /secrets\.A: нужно ровно одно место ключа/],
    [withSecrets({ A: { ...key, query: "key" } }), /нужно ровно одно место ключа/],
    [withSecrets({ A: { ...key, header: "Bad Header" } }), /header «Bad Header» не подходит/],
    [withSecrets({ A: { ...key, header: "Host" } }), /header «Host» не подходит/],
    [withSecrets({ A: { ...key, prefix: "x".repeat(33) } }), /prefix это до 32/],
    [withSecrets({ A: { ...key, prefix: "Ключ " } }), /prefix это до 32/],
    [withSecrets({ A: { host: "api.example.com", query: "a b" } }), /query «a b» не подходит/],
    [withSecrets({ A: { host: "api.example.com", query: "key", prefix: "x" } }), /prefix бывает только у header/],
    [withSecrets({ A: { host: "api.example.com", path: "/bot" } }), /path «\/bot» не подходит/],
    [withSecrets({ A: { host: "api.example.com", path: "/{key}/.." } }), /не подходит/],
    [withSecrets({ A: { host: "api.example.com", path: "/{key}", prefix: "x" } }), /prefix бывает только у header/],
    [withSecrets({ A: { host: "api.example.com", path: "/a{key}" }, B: { host: "api.example.com", path: "/b{key}" } }), /secrets\.B: то же место/],
    [{ fetch: ["api.example.com"], proxy: { secret: "proxy", hosts: ["api.example.com"] } }, /proxy: secret это имя секрета/],
    [{ fetch: ["api.example.com"], proxy: { secret: "PROXY_URL", hosts: [] } }, /proxy: нужен hosts/],
    [{ fetch: ["api.example.com"], proxy: { secret: "PROXY_URL", hosts: ["b.example.com"] } }, /proxy: хост «b\.example\.com» не объявлен/],
    [{ ...withSecrets({ A: key }), proxy: { secret: "A", hosts: ["api.example.com"] } }, /секрет A уже ключ подключения/],
    [withSecrets({ A: key, B: { ...key, header: "AUTHORIZATION" } }), /secrets\.B: то же место того же хоста, что у secrets\.A/],
    [withSecrets(Object.fromEntries(many(21, (i) => [`K${i}`, { host: "api.example.com", header: `X-${i}` }]))), /secrets: больше 20 ключей/],
    [{ public: ["docs"] }, /public: "docs": нужен путь от корня/],
    [{ public: ["/a/../b"] }, /нужен путь от корня/],
  ];
  for (const [m, why] of bad) assert.match(manifestProblems(m, fns).join("\n"), why, JSON.stringify(m));
  const badHooks: [Parameters<typeof hooks>[0], RegExp][] = [
    [{ signature: { secret: "ORDERS_SECRET" } }, /signature\.header/],
    [{ signature: { header: "X-Signature", secret: "orders" } }, /signature\.secret/],
    [{ allow: ["10.0.0.1"], id: {} }, /id: нужно ровно одно/],
    [{ allow: ["10.0.0.1"], id: { header: "X-Id", json: "id" } }, /id: нужно ровно одно/],
    [{ allow: ["10.0.0.1"], id: { header: "X Id" } }, /id\.header/],
    [{ allow: ["10.0.0.1"], id: { json: "data..id" } }, /id\.json/],
    [{ allow: many(21, (i) => `10.0.0.${i}`) }, /allow: больше 20 адресов/],
  ];
  for (const [w, why] of badHooks) assert.match(manifestProblems(...hooks(w)).join("\n"), why, JSON.stringify(w));
  const names = many(11, (i) => `hook${i}`);
  const eleven = manifestProblems(
    { db: true, webhooks: Object.fromEntries(names.map((n) => [n, { allow: ["10.0.0.1"] }])) },
    Object.fromEntries(names.map((n) => [`hooks.${n}`, { kind: "webhook" }]))
  );
  assert.deepEqual(eleven, ["манифест: webhooks: больше 10 вебхуков"]);
});

// Платформа лишних полей не читает, а записи в манифесте требует только от событий: internal/manager/artifact.go, validate
test("манифест: функция webhook без записи и неизвестные поля это предупреждения, версию платформа примет", () => {
  const warned: [BuiltManifest, BuiltFunctions, string[]][] = [
    [{ db: true }, { "hooks.orders": { kind: "webhook" } }, ["hooks.orders: обрабатывает вебхук «orders», которого нет в webhooks манифеста: платформа его не вызовет"]],
    [{ team: "a", pachca: { usr: [] }, secrets: undefined } as BuiltManifest, fns, ["манифест: поля team нет, платформа его не читает", "манифест: поля pachca.usr нет, платформа его не читает"]],
    [withSecrets({ A: { ...key, prefx: "x" } as typeof key }), fns, ["манифест: поля secrets.A.prefx нет, платформа его не читает"]],
    [...hooks({ allow: ["10.0.0.1"], note: "CRM" } as { allow: string[] }), ["манифест: поля webhooks.orders.note нет, платформа его не читает"]],
  ];
  for (const [m, f, texts] of warned) {
    assert.deepEqual(manifestProblems(m, f), []);
    assert.deepEqual(manifestWarnings(m, f), texts);
  }
  for (const c of cases.ok) assert.deepEqual(manifestWarnings(c.manifest, c.functions), [], c.name);
  assert.deepEqual(manifestWarnings(...hooks({ allow: ["10.0.0.1"], signature: { header: "X", secret: "S" }, id: { json: "id" } })), []);
});
