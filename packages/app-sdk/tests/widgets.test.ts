import { widgetDateError } from "../src/preview/widget-date.ts";
import { expect, test } from 'vitest';
import fixture from '../contract/widget.json' with { type: 'json' };
import { typecheck } from './tsc.ts';

// Форму ответа проверяют типы SDK и платформа. Здесь типы, платформа сверяет свою проверку по тому же файлу.
type Case = { name: string; result: unknown; typed?: false };
const cases: Case[] = [...fixture.ok, ...(fixture.bad.filter((b) => 'typed' in b) as Case[])];
const t = typecheck(
  'widgets',
  ['import type { WidgetResult } from "../../src/server.ts";'],
  cases.map((c, i) => [`export const case${i}: WidgetResult = ${JSON.stringify(c.result)};`])
);

test('заголовок компилируется', () => expect(t.outside, t.output).toEqual([]));
test.each(fixture.ok.map((c, i) => [c.name, i] as const))('ответ компилируется: %s', (_, i) => {
  expect(t.errors(i), t.output).toEqual([]);
});
test.each(cases.slice(fixture.ok.length).map((c, i) => [c.name, fixture.ok.length + i] as const))('ответ не компилируется: %s', (_, i) => {
  expect(t.errors(i).length, t.output).toBeGreaterThan(0);
});

test.each(fixture.ok)("preview принимает даты: $name", ({ result }) => {
  expect(widgetDateError(result)).toBeUndefined();
});
test.each(fixture.bad.filter((c) => c.problem.includes(".date:")))("preview отклоняет дату: $name", ({ result, problem }) => {
  expect(widgetDateError(result)).toContain(problem);
});
test.each(["2026-12-17T10:30:60Z", "2026-12-17T10:30+24:00", "2026-12-17T10:30+01:60", "2026-02-29T23:59:59Z"])("preview отклоняет %s", (date) => {
  expect(widgetDateError({ blocks: [{ type: "steps", items: [{ date }] }] })).toContain(".date:");
});
