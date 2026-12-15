import { describe, expect, test } from 'vitest';
import fixture from '../contract/declarations.json' with { type: 'json' };
import { artifactProblems, builtDb, type BuiltApp, type BuiltFunction } from '../src/app.ts';
import { typecheck } from './tsc.ts';

/** Случай это `app.json` сборки с именем. */
type Case = BuiltApp & { name: string };
type Bad = { name: string; problem: string; typed?: boolean; base: string; patch: Record<string, unknown> & { functions?: Record<string, unknown> } };
const ok = fixture.ok as unknown as Case[];
const bad = fixture.bad as unknown as Bad[];

/** Слияние по правилу фикстуры: объекты по ключам, массивы и значения заменяют, null удаляет ключ. */
function merge(base: unknown, patch: unknown): unknown {
  if (patch === null || typeof patch !== 'object' || Array.isArray(patch)) return patch;
  const out: Record<string, unknown> = base && typeof base === 'object' && !Array.isArray(base) ? { ...(base as Record<string, unknown>) } : {};
  for (const [k, v] of Object.entries(patch)) {
    if (v === null) delete out[k];
    else out[k] = merge(out[k], v);
  }
  return out;
}

const byName = new Map(ok.map((c) => [c.name, c]));
/** Плохой случай целиком: его ok-случай с изменением. */
function applied(b: Bad): Case {
  const base = byName.get(b.base);
  if (!base) throw new Error(`${b.name}: ok-случая «${b.base}» нет`);
  return { ...(merge(base, b.patch) as Case), name: b.name };
}
/** Функция, которую меняет изменение: первая из patch, иначе первая в случае. */
function changed(b: Bad, c: Case): [string, BuiltFunction] {
  const name = Object.entries(b.patch.functions ?? {}).find(([, v]) => v !== null)?.[0] ?? Object.keys(c.functions)[0]!;
  return [name, c.functions[name]!];
}

const problemsOf = ({ name: _, ...app }: Case) => artifactProblems(app, fixture.tables);

describe('declarations.json: загрузка версии принимает', () => {
  test.each(ok.map((c) => [c.name, c] as const))('%s', (_, c) => {
    expect(problemsOf(c)).toEqual([]);
  });
});

describe('declarations.json: загрузка версии отклоняет', () => {
  test.each(bad.map((b) => [b.name, b] as const))('%s', (_, b) => {
    const problems = problemsOf(applied(b));
    expect(problems.some((p) => p.includes(b.problem)), `${b.problem}\n${problems.join('\n')}`).toBe(true);
  });
  test('изменение одно: patch меняет одну функцию или одну часть app.json', () => {
    for (const b of bad) {
      const fns = Object.entries(b.patch.functions ?? {});
      const parts = Object.keys(b.patch).filter((k) => k !== 'functions');
      // Переименование это удаление и новая функция, добавление нескольких одинаковых функций это одно изменение счётчика
      const kinds = new Set(fns.map(([, v]) => (v === null ? 'removed' : 'set')));
      expect(fns.length === 0 || parts.length === 0, b.name).toBe(true);
      expect(parts.length <= 1, b.name).toBe(true);
      for (const p of parts) expect(['db', 'audiences', 'connections', 'connectors', 'browser'], b.name).toContain(p);
      if (fns.length > 1) expect(kinds.has('removed') || new Set(fns.map(([, v]) => JSON.stringify(v))).size === 1, b.name).toBe(true);
    }
  });
});

describe('declarations.json: typed: false не компилируется', () => {
  const typed = bad.filter((b) => b.typed === false).map((b) => ({ b, c: applied(b) }));
  // ok с одной функцией: то же объявление в коде компилируется
  const single = ok.filter((c) => Object.keys(c.functions).length === 1);
  const all = [...ok, ...bad.map(applied)];
  const names = [...new Set(all.flatMap((c) => Object.keys(c.functions)))];
  const audiences = [...new Set(all.flatMap((c) => [...Object.keys(c.audiences ?? {}), ...Object.values(c.functions).flatMap((f) => f.audiences ?? [])]))]
    .filter((a) => /^[A-Za-z_]\w*$/.test(a));
  const header = [
    'import { audience, createFunctions, defineSchema, defineTable, v } from "../../src/server.ts";',
    'import type { PachcaApi } from "../../src/generated/pachca.ts";',
    `const schema = defineSchema({ ${fixture.tables.filter((t) => !t.startsWith('_')).map((t) => `${t}: defineTable({ text: v.string() })`).join(', ')} });`,
    `const fns = createFunctions<typeof schema, PachcaApi, ${names.map((n) => JSON.stringify(n)).join(' | ')}>();`,
    ...audiences.map((a) => `const ${a} = audience({ name: ${JSON.stringify(a)}, docs: ${JSON.stringify(a)} });`),
    `void [${audiences.join(', ')}];`,
  ];
  /** Объявление, как его пишет автор: настройки вебхука прямо в объявлении, тип события первым аргументом pachcaEvent, аудитории по имени, returns значением v. */
  const code = ([, f]: [string, BuiltFunction], i: number) => {
    const { kind, webhook, event, audiences: aud, returns, ...decl } = f;
    const signature = webhook?.signature && { from: 'custom', ...webhook.signature };
    // Поля явно, как их пишет автор: spread линтер запрещает, а проверку лишних полей TypeScript делает только у литерала
    const fields = [
      ...Object.entries({ ...decl, ...webhook, ...(signature ? { signature } : {}), ...(kind === 'pachcaEvent' ? {} : event === undefined ? {} : { event }) }).map(([k, v]) => `${k}: ${JSON.stringify(v)}`),
      ...(aud ? [`audiences: [${aud.join(', ')}]`] : []),
      ...(returns ? ['returns: v.number()'] : []),
    ].join(', ');
    const result = returns ? '1' : '{}';
    const tail = kind === 'webhook' || kind === 'pachcaEvent' ? `handler: async () => ${result}` : `args: {}, handler: async () => ${result}`;
    const call = kind === 'pachcaEvent' ? `fns.pachcaEvent(${JSON.stringify(event)}, ` : `fns.${kind}(`;
    return [`export const case${i} = ${call}{ ${fields ? `${fields}, ` : ''}${tail} });`];
  };
  const t = typecheck('declarations', header, [...typed.map(({ b, c }) => changed(b, c)), ...single.map((c) => Object.entries(c.functions)[0]!)].map(code));
  test('заголовок компилируется', () => expect(t.outside, t.output).toEqual([]));
  test.each(typed.map(({ b }, i) => [b.name, i] as const))('%s', (_, i) => {
    expect(t.errors(i).length, t.output).toBeGreaterThan(0);
  });
  test.each(single.map((c, i) => [c.name, typed.length + i] as const))('ok компилируется: %s', (_, i) => {
    expect(t.errors(i), t.output).toEqual([]);
  });
  test('то же объявление без нарушения компилируется', () => {
    const fine = typecheck('declarations-ok', header, [
      ['export const a = fns.query({ docs: "x", callers: { ui: true }, db: { read: ["notes"] }, files: "read", args: {}, handler: async () => {} });'],
      ['export const b = fns.action({ docs: "x", callers: { api: true }, audiences: [planners], returns: v.number(), pachca: { user: ["chats:read"], bot: ["messages:create"] }, fetch: ["api.example.com"], calls: ["a.get"], args: {}, handler: async () => 1 });'],
      ['export const c = fns.internalMutation({ docs: "x", db: { write: ["notes"] }, files: "write", calls: ["notes.send"], args: {}, handler: async () => {} });'],
      ['export const d = fns.pachcaEvent("button.click", { docs: "x", audiences: [planners, admins], calls: ["t.save"], handler: async () => {} });'],
    ]);
    expect([...fine.outside, ...fine.errors(0), ...fine.errors(1), ...fine.errors(2), ...fine.errors(3)], fine.output).toEqual([]);
  });
});

test('db ставится таблицам, вебхукам и событиям', () => {
  expect(builtDb({}, ['_scheduled'])).toBe(false);
  expect(builtDb({}, ['notes', '_scheduled'])).toBe(true);
  expect(builtDb({ 'a.on': { kind: 'pachcaEvent', event: 'message.new' } }, [])).toBe(true);
  expect(builtDb({ 'h.x': { kind: 'webhook' } }, [])).toBe(true);
});
