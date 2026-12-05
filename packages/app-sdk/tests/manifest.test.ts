import { describe, expect, test } from 'vitest';
import fixture from '../contract/declarations.json' with { type: 'json' };
import { artifactProblems, builtDb, type BuiltFunctions, type BuiltManifest } from '../src/manifest.ts';
import { typecheck } from './tsc.ts';

type Case = { name: string; manifest?: BuiltManifest; functions: BuiltFunctions; problem?: string; typed?: boolean };
const ok = fixture.ok as unknown as Case[];
const bad = fixture.bad as unknown as Case[];

describe('declarations.json: загрузка версии принимает', () => {
  test.each(ok.map((c) => [c.name, c] as const))('%s', (_, c) => {
    expect(artifactProblems(c.manifest ?? {}, c.functions, fixture.tables)).toEqual([]);
  });
});

describe('declarations.json: загрузка версии отклоняет', () => {
  test.each(bad.map((c) => [c.name, c] as const))('%s', (_, c) => {
    const problems = artifactProblems(c.manifest ?? {}, c.functions, fixture.tables);
    expect(problems.some((p) => p.includes(c.problem!)), `${c.problem}\n${problems.join('\n')}`).toBe(true);
  });
});

describe('declarations.json: typed: false не компилируется', () => {
  const typed = bad.filter((c) => c.typed === false);
  const names = [...new Set([...ok, ...bad].flatMap((c) => Object.keys(c.functions)))];
  const header = [
    'import { createFunctions, defineSchema, defineTable, v } from "../../src/server.ts";',
    'import type { PachcaApi } from "../../src/generated/pachca.ts";',
    `const schema = defineSchema({ ${fixture.tables.filter((t) => !t.startsWith('_')).map((t) => `${t}: defineTable({ text: v.string() })`).join(', ')} });`,
    `const fns = createFunctions<typeof schema, PachcaApi, ${names.map((n) => JSON.stringify(n)).join(' | ')}>();`,
  ];
  const cases = typed.map((c, i) => {
    const [, f] = Object.entries(c.functions)[0]!;
    const { kind, ...decl } = f;
    // Поля явно, как их пишет автор: spread линтер запрещает, а проверку лишних полей TypeScript делает только у литерала
    const fields = Object.entries(decl).map(([k, v]) => `${k}: ${JSON.stringify(v)}`).join(', ');
    return [`export const case${i} = fns.${kind}({ ${fields}, args: {}, handler: async () => {} });`];
  });
  const t = typecheck('declarations', header, cases);
  test('заголовок компилируется', () => expect(t.outside, t.output).toEqual([]));
  test.each(typed.map((c, i) => [c.name, i] as const))('%s', (_, i) => {
    expect(t.errors(i).length, t.output).toBeGreaterThan(0);
  });
  test('то же объявление без нарушения компилируется', () => {
    const fine = typecheck('declarations-ok', header, [
      ['export const a = fns.query({ docs: "x", callers: { iframe: true }, db: { read: ["notes"] }, files: "read", args: {}, handler: async () => {} });'],
      ['export const b = fns.action({ docs: "x", callers: { api: true }, who: { roles: ["admin"] }, pachca: { user: ["chats:read"], bot: ["messages:create"] }, fetch: ["api.example.com"], calls: ["a.get"], args: {}, handler: async () => {} });'],
      ['export const c = fns.internalMutation({ docs: "x", db: { write: ["notes"] }, files: "write", calls: ["notes.send"], args: {}, handler: async () => {} });'],
    ]);
    expect([...fine.outside, ...fine.errors(0), ...fine.errors(1), ...fine.errors(2)], fine.output).toEqual([]);
  });
});

test('db ставится таблицам, вебхукам и событиям', () => {
  expect(builtDb({}, ['_scheduled'])).toBe(false);
  expect(builtDb({}, ['notes', '_scheduled'])).toBe(true);
  expect(builtDb({ 'a.on': { kind: 'pachcaEvent', event: 'message.new' } }, [])).toBe(true);
  expect(builtDb({ 'h.x': { kind: 'webhook' } }, [])).toBe(true);
});
