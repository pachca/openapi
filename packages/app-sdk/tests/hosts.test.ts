import assert from "node:assert/strict";
import { test } from "vitest";
import { readFileSync } from "node:fs";
import { connection } from "../src/rights.ts";
import { browserHostError, browserHostProblems } from "../src/hosts.ts";
import { artifactProblems, type BuiltApp } from "../src/app.ts";
import declarations from "../contract/declarations.json" with { type: "json" };

const cases = JSON.parse(readFileSync(new URL("../contract/browser-hosts.json", import.meta.url), "utf8")) as {
  ok: string[]; bad: string[]; pachca: string[]; openApi: string[]; notPachca: string[];
};

test("browser: те же хосты подходят и отклоняются, что у платформы", () => {
  for (const h of cases.ok) assert.equal(browserHostError(h), null, h);
  for (const h of cases.bad) assert.equal(browserHostProblems([h]).length, 1, JSON.stringify(h));
});

test("browser: ошибка называет хост и причину, регистр не важен", () => {
  assert.deepEqual(browserHostProblems(["https://tiles.example.com"]), ['browser.ts: "https://tiles.example.com": без схемы: только хост']);
  assert.match(browserHostProblems(["*.com"])[0]!, /первого уровня/);
  assert.match(browserHostProblems(["*"])[0]!, /любой хост/);
  assert.deepEqual(browserHostProblems(["Tiles.Example.com", undefined as never].filter(Boolean)), []);
  assert.deepEqual(browserHostProblems(undefined), []);
  assert.equal(browserHostProblems(Array.from({ length: 21 }, (_, i) => `h${i}.example.com`)).length, 1);
});

/** Сборка с одним хостом: действие ходит на него через ctx.fetch, хост же подключение с ключом. */
function withHost(host: string, connection: boolean): BuiltApp {
  const base = (declarations.ok as unknown as (BuiltApp & { name: string })[]).find((c) => c.name === "действие с подключением и пользователем")!;
  const { name: _, ...app } = structuredClone(base);
  app.connections = connection ? { [host]: app.connections!["api.example.com"]! } : {};
  app.functions["a.run"]!.fetch = [host];
  return app;
}

/** То же, но хост принадлежит коннектору: вход сотрудника, не ключ. */
function withConnector(host: string): BuiltApp {
  const app = withHost(host, false);
  app.connectors = { sentry: { hosts: [host] } };
  return app;
}

test("хосты Пачки: ни browser.ts, ни fetch, ни подключение, ни коннектор, кроме открытого API в fetch и подключении, как у платформы", () => {
  for (const h of cases.pachca) {
    assert.deepEqual(browserHostProblems([h]), [`browser.ts: "${h}": это API Пачки, в него функция ходит через ctx.pachca`], h);
    if (h.startsWith("*.")) continue; // в fetch масок нет вовсе
    assert.ok(artifactProblems(withHost(h, false), declarations.tables).some((p) => p.includes(`fetch: "${h}": это API Пачки`)), h);
    assert.ok(artifactProblems(withHost(h, true), declarations.tables).some((p) => p.includes(`подключение ${h}: это API Пачки`)), h);
    assert.ok(artifactProblems(withConnector(h), declarations.tables).some((p) => p.includes(`коннектор sentry: hosts: "${h}": это API Пачки`)), h);
  }
  assert.ok(cases.openApi.length > 0);
  for (const h of cases.openApi) {
    assert.deepEqual(browserHostProblems([h]), [`browser.ts: "${h}": это API Пачки, в него функция ходит через ctx.pachca`], h);
    assert.deepEqual(artifactProblems(withHost(h, false), declarations.tables), [], h);
    assert.deepEqual(artifactProblems(withHost(h, true), declarations.tables), [], h);
    assert.ok(artifactProblems(withConnector(h), declarations.tables).some((p) => p.includes(`коннектор sentry: hosts: "${h}": это API Пачки`)), h);
  }
  for (const h of cases.notPachca) {
    assert.deepEqual(browserHostProblems([h]), [], h);
    if (h.startsWith("*.")) continue;
    assert.deepEqual(artifactProblems(withHost(h, true), declarations.tables), [], h);
    assert.deepEqual(artifactProblems(withConnector(h), declarations.tables), [], h);
  }
});

test("подключение с несколькими заголовками", () => {
  const host = "bi.example.com";
  const app = withHost(host, false);
  const headers = [
    { header: "Authorization", secret: "BASIC", prefix: "Basic " },
    { header: "X-API-Key", secret: "KEY" },
  ];
  app.connections = { [host]: connection({ host, headers }) };
  assert.deepEqual(artifactProblems(app, declarations.tables), []);
  for (const bad of [
    { header: "authorization", secret: "OTHER" },
    { header: "Host", secret: "OTHER" },
    { header: "X-Other", secret: "KEY" },
    { header: "X-Other", secret: "OTHER", prefix: "\n" },
  ]) {
    app.connections = { [host]: { headers: [...headers, bad] } };
    assert.ok(artifactProblems(app, declarations.tables).length);
  }
  const many = Array.from({ length: 21 }, (_, i) => ({ header: `X-Key-${i}`, secret: `KEY_${i}` }));
  app.connections = { [host]: { headers: many.slice(0, 20) } };
  assert.deepEqual(artifactProblems(app, declarations.tables), []);
  app.connections = { [host]: { headers: many } };
  assert.ok(artifactProblems(app, declarations.tables).includes("ключей подключений больше 20"));
});
