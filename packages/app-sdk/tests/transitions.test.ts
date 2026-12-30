// Переходы заданий в check: потерянные next и call, шаги без перехода, циклы без итога и то, чего из кода не видно.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, test } from 'vitest';
import type { BuiltFunctions } from '../src/app.ts';
import { lintSources } from '../src/build/lint.ts';
import { transitionReport } from '../src/build/transitions.ts';
import { problemText } from '../src/problems.ts';

const root = fileURLToPath(new URL('./.transitions/', import.meta.url));
let n = 0;
afterAll(() => rmSync(root, { recursive: true, force: true }));

const HEAD = 'import { v } from "@pachca/app-sdk/server"; import { internal } from "../_generated/api"; import { crmApp } from "../apps"; import { job, type Ctx } from "../_generated/server";';

type Steps = Record<string, string>;

/** Задание `m.f` на второй строке файла, шаг на строку. Обработчики это тела `async (ctx, args) => { … }`. */
async function analyze(entry: string, steps: Steps = {}, rest = '') {
  const dir = join(root, String(n++));
  mkdirSync(join(dir, 'server'), { recursive: true });
  const body = (code: string) => `handler: async (ctx, args) => { ${code} }`;
  const declared = Object.entries(steps).map(([name, code]) => `${name}: { docs: "x", type: "action", args: {}, ${body(code)} },`);
  writeFileSync(
    join(dir, 'server/m.ts'),
    [HEAD, `export const f = job({ docs: "x", type: "action", returns: v.null(), args: {}, ${body(entry)}, steps: {`, ...declared, '} });', rest].join('\n')
  );
  const lint = await lintSources(dir, ['server/m.ts']);
  const functions: BuiltFunctions = { 'm.f': { kind: 'job', type: 'action', steps: Object.fromEntries(Object.keys(steps).map((s) => [s, { type: 'action' as const }])) } };
  const report = transitionReport(lint.flows, functions, (at) => lint.usage.get(at)?.escaped);
  const text = (list: typeof report.problems) => list.map((p) => problemText(p, lint.places.locate));
  return { problems: text(report.problems), warnings: text(report.warnings), flows: lint.flows };
}
const clean = { problems: [], warnings: [] };
const strip = ({ problems, warnings }: Awaited<ReturnType<typeof analyze>>) => ({ problems, warnings });

describe('верные переходы', () => {
  const ok: [string, string, Steps][] = [
    ['сразу итог', 'return null;', {}],
    ['шаги по порядку', 'return ctx.job.next("load", {});', { load: 'return ctx.job.next("save", {});', save: 'return null;' }],
    ['стрелка без тела', 'const go = () => ctx.job.next("save", {}); return go();', { save: 'return null;' }],
    ['выбор шага', 'return args.done ? ctx.job.next("save", {}) : ctx.job.next("wait", {});', { save: 'return null;', wait: 'return null;' }],
    ['выбор имени шага', 'return ctx.job.next(args.done ? "save" : "wait", {});', { save: 'return null;', wait: 'return null;' }],
    ['переход через переменную', 'let step; if (args.done) step = ctx.job.next("save", {}); else step = ctx.job.next("wait", {}); return step;', { save: 'return null;', wait: 'return null;' }],
    ['переход из try и switch', 'try { switch (args.kind) { case 1: return ctx.job.next("save", {}); default: return null; } } catch { return ctx.job.next("wait", {}); }', { save: 'return null;', wait: 'return null;' }],
    ['переход из своей функции', 'async function go() { return ctx.job.next("save", {}); } return await go();', { save: 'return null;' }],
    ['переход из функции на месте', 'return (async () => { return ctx.job.next("save", {}); })();', { save: 'return null;' }],
    ['переход после обещания', 'return ctx.fetch("https://a.example.com/").then(() => ctx.job.next("save", {}));', { save: 'return null;' }],
    ['итог вложенного задания', 'return ctx.job.call(internal.m.g, {});', {}],
    ['вложенное задание в поле', 'return ctx.job.next("save", { sum: ctx.job.call(ctx.apps(crmApp).user.sales.collect, {}), month: args.month });', { save: 'return null;' }],
    ['вложенное задание в поле через переменные', 'const sum = ctx.job.call(internal.m.g, {}); const next = { sum }; return ctx.job.next("save", { ...next, month: 1 });', { save: 'return null;' }],
    ['повтор шага с выходом', 'return ctx.job.next("poll", {});', { poll: 'if (args.done) return null; return ctx.job.next("poll", {}, { delay: 5000 });' }],
    ['цикл из двух шагов с выходом в одном', 'return ctx.job.next("load", {});', { load: 'return ctx.job.next("save", {});', save: 'return args.more ? ctx.job.next("load", {}) : null;' }],
    ['шаг, который ведёт во вложенное задание', 'return ctx.job.next("save", {});', { save: 'return ctx.job.call(internal.m.g, {});' }],
  ];
  test.each(ok)('%s', async (_, entry, steps) => {
    expect(strip(await analyze(entry, steps))).toEqual(clean);
  });
});

describe('ошибки записи', () => {
  test('шага нет', async () => {
    const r = await analyze('return ctx.job.next("sav", {});', { save: 'return null;' });
    expect(r.problems).toEqual(['server/m.ts:2: m.f: шага sav нет: у задания есть save']);
  });
  test('шагов у задания нет', async () => {
    expect((await analyze('return ctx.job.next("save", {});')).problems).toEqual(['server/m.ts:2: m.f: шага save нет: у задания нет steps']);
  });
  const misplaced: [string, string, RegExp][] = [
    ['вложенное задание глубже поля', 'return ctx.job.next("save", { report: { sum: ctx.job.call(internal.m.g, {}) } });', /^server\/m\.ts:2: ctx\.job\.call стоит внутри массива или вложенного объекта\. Вложенное задание возвращают само/],
    ['вложенное задание в массиве', 'return ctx.job.next("save", { sums: [ctx.job.call(internal.m.g, {})] });', /внутри массива или вложенного объекта/],
    ['вложенное задание вместо аргументов', 'return ctx.job.next("save", ctx.job.call(internal.m.g, {}));', /на месте всех аргументов ctx\.job\.next/],
    ['вложенное задание во вложенном', 'return ctx.job.call(internal.m.g, { sum: ctx.job.call(internal.m.h, {}) });', /в аргументах ctx\.job\.call/],
    ['вложенное задание внутри итога', 'return { sum: ctx.job.call(internal.m.g, {}) };', /внутри итога/],
    ['переход в аргументах перехода', 'return ctx.job.next("save", { then: ctx.job.next("save", {}) });', /ctx\.job\.next стоит в поле then аргументов: переход возвращают сам/],
    ['два вложенных задания', 'return ctx.job.next("save", { a: ctx.job.call(internal.m.g, {}), b: ctx.job.call(internal.m.h, {}) });', /вложенных заданий в аргументах ctx\.job\.next 2 \(a, b\), а можно одно/],
    ['два вложенных задания через переменную', 'const next: any = {}; next.a = ctx.job.call(internal.m.g, {}); next.b = ctx.job.call(internal.m.h, {}); return ctx.job.next("save", next);', /2 \(a, b\), а можно одно/],
  ];
  test.each(misplaced)('%s', async (_, entry, text) => {
    const steps: Steps = entry.includes('"save"') ? { save: 'return null;' } : {};
    const r = await analyze(entry, steps);
    expect(r.problems).toHaveLength(1);
    expect(r.problems[0]).toMatch(text);
    expect(r.warnings).toEqual([]);
  });
});

describe('потерянные переходы', () => {
  const lostNext = 'server/m.ts:2: m.f: переход к шагу save не возвращён, и его не будет. Напишите return ctx.job.next("save", …)';
  const lost: [string, string][] = [
    ['без return', 'ctx.job.next("save", {}); return null;'],
    ['с await', 'await ctx.job.next("save", {}); return null;'],
    ['в переменной', 'const step = ctx.job.next("save", {}); return null;'],
    ['в функции, итог которой не нужен', 'const go = async () => ctx.job.next("save", {}); await go(); return null;'],
    ['в функции, которую не вызвали', 'function go() { return ctx.job.next("save", {}); } return null;'],
    ['в ветке', 'if (args.done) ctx.job.next("save", {}); return null;'],
  ];
  // Шаг недостижим из-за той же ошибки: второе предупреждение о нём лишнее
  test.each(lost)('%s', async (_, entry) => {
    expect(strip(await analyze(entry, { save: 'return null;' }))).toEqual({ problems: [], warnings: [lostNext] });
  });
  test('вложенное задание', async () => {
    expect((await analyze('ctx.job.call(internal.m.g, {}); return null;')).warnings).toEqual([
      'server/m.ts:2: m.f: вложенное задание m.g не возвращено, и оно не запустится. Вложенное задание возвращают само (return ctx.job.call(…)) или прямо в поле аргументов ctx.job.next',
    ]);
  });
  test('место шага, а не начала задания', async () => {
    const r = await analyze('return ctx.job.next("load", {});', { load: 'ctx.job.next("save", {}); return null;', save: 'return null;' });
    expect(r.warnings).toEqual(['server/m.ts:3: m.f, шаг load: переход к шагу save не возвращён, и его не будет. Напишите return ctx.job.next("save", …)']);
  });
});

describe('пути задания', () => {
  test('шаг, на который никто не переходит', async () => {
    const r = await analyze('return ctx.job.next("save", {});', { save: 'return null;', clean: 'return null;' });
    expect(r.warnings).toEqual(['server/m.ts:4: m.f: шаг clean недостижим от входа: на него нет перехода. Верните ctx.job.next("clean", …) или уберите шаг из steps']);
  });
  test('шаги, которые переходят только друг к другу', async () => {
    const r = await analyze('return null;', { load: 'return ctx.job.next("save", {});', save: 'return args.more ? ctx.job.next("load", {}) : null;' });
    expect(r.warnings).toEqual([
      'server/m.ts:3: m.f: шаг load недостижим от входа: на него переходит только save, а туда задание не попадает. Верните ctx.job.next("load", …) или уберите шаг из steps',
      'server/m.ts:4: m.f: шаг save недостижим от входа: на него переходит только load, а туда задание не попадает. Верните ctx.job.next("save", …) или уберите шаг из steps',
    ]);
  });
  test('цикл из одного шага', async () => {
    const r = await analyze('return ctx.job.next("poll", {});', { poll: 'return ctx.job.next("poll", {}, { delay: 1000 });' });
    expect(r.warnings).toEqual([
      'server/m.ts:3: m.f: цикл шагов без выхода: poll (server/m.ts:3) → poll. Итог здесь никто не возвращает, и задание остановит только общий срок. Верните итог, когда работа закончена',
    ]);
  });
  test('цикл из нескольких шагов назван один раз и по порядку', async () => {
    const r = await analyze('return ctx.job.next("a", {});', { a: 'return ctx.job.next("b", {});', b: 'if (args.bad) throw new Error("x"); return ctx.job.next("c", {});', c: 'return ctx.job.next("a", {});' });
    expect(r.warnings).toHaveLength(1);
    expect(r.warnings[0]).toContain('a (server/m.ts:3) → b (server/m.ts:4) → c (server/m.ts:5) → a.');
  });
});

describe('чего из кода не видно', () => {
  test('имя шага вычисляется: недостижимых шагов не называет', async () => {
    const r = await analyze('return ctx.job.next(args.step, {});', { save: 'return null;', wait: 'return null;' });
    expect(r.warnings).toEqual(['server/m.ts:2: m.f: имя шага в ctx.job.next вычисляется, проверить переход нельзя. Пишите имя строкой']);
  });
  test('имя шага постоянной файла видно', async () => {
    expect(strip(await analyze('return ctx.job.next(SAVE, {});', { save: 'return null;' }, 'const SAVE = "save" as const;'))).toEqual(clean);
  });
  test('ctx ушёл в функцию без типа', async () => {
    const r = await analyze('return go(ctx);', { save: 'return null;' }, 'declare function go(c: unknown): Promise<never>;');
    expect(r.warnings).toEqual(['server/m.ts:2: m.f: ctx передан функции без типа Ctx<…>: переходов в ней не видно, пути задания проверены не полностью']);
  });
  test('ctx ушёл в хелпер с типом: переходов в нём не бывает', async () => {
    const r = await analyze('await note(ctx); return ctx.job.next("save", {});', { save: 'return null;' }, 'const note = async (ctx: Ctx<{ fetch: ["a.example.com"] }>) => { await ctx.fetch("https://a.example.com/"); };');
    expect(strip(r)).toEqual(clean);
  });
  test('переход отдан другой функции', async () => {
    const r = await analyze('return wrap(ctx.job.next("save", {}));', { save: 'return null;' }, 'declare function wrap<T>(x: T): T;');
    expect(r.warnings).toEqual(['server/m.ts:2: m.f: переход к шагу save уходит в другой код, и вернётся ли он, не видно. Возвращайте его из обработчика']);
  });
  test('задание объявлено не в файле модуля', () => {
    const report = transitionReport(new Map(), { 'm.f': { kind: 'job', type: 'action', steps: { save: { type: 'action' } } } }, () => undefined);
    expect(report.warnings.map((p) => problemText(p))).toEqual(['m.f: переходы задания из кода не видны. Объявите его прямо в файле server/: export const задание = job({ … })']);
  });
});

test('переходы с целями и полем видны разбору', async () => {
  const { flows } = await analyze('return ctx.job.next("save", { sum: ctx.job.call(ctx.apps(crmApp).user.sales.collect, {}) });', { save: 'return ctx.job.call(internal.m.g, {});' });
  expect(flows.get('m.f')).toEqual({
    transitions: [
      { kind: 'next', to: 'save', at: 'server/m.ts:2', use: 'returned' },
      { kind: 'call', to: 'crm.sales.collect', at: 'server/m.ts:2', use: 'field', field: 'sum' },
    ],
    finishes: false, problems: [],
  });
  expect(flows.get('m.f, шаг save')).toEqual({ transitions: [{ kind: 'call', to: 'm.g', at: 'server/m.ts:3', use: 'returned' }], finishes: true, problems: [] });
});
