import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "vitest";
import { manifestProblems, type BuiltFunctions, type BuiltManifest } from "../src/manifest.ts";

type Case = { name: string; manifest: BuiltManifest; functions: BuiltFunctions };
const cases = JSON.parse(readFileSync(new URL("../contract/manifest-refusals.json", import.meta.url), "utf8")) as { ok: Case[]; bad: Case[] };

test("манифест: check принимает и отклоняет то же, что платформа при загрузке версии", () => {
  for (const c of cases.ok) assert.deepEqual(manifestProblems(c.manifest, c.functions), [], c.name);
  for (const c of cases.bad) assert.ok(manifestProblems(c.manifest, c.functions).length > 0, c.name);
});

test("манифест: ошибка называет вебхук и причину", () => {
  const [p] = manifestProblems({ db: true, webhooks: { orders: { allow: ["10.0.0.0/8"] } } }, { "items.list": { kind: "query" } });
  assert.equal(p, "манифест: webhooks.orders: нужна ровно одна функция webhook с именем orders (найдено 0)");
});
