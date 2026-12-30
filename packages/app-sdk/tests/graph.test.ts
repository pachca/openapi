// Граф прав и вызовов против полного перебора: на случайных приложениях из шести функций правила находят ровно то, что есть.
import { describe, expect, test } from 'vitest';
import { artifactProblems, type BuiltApp, type BuiltFunction, type BuiltHandler } from '../src/app.ts';
import type { Place, Problem } from '../src/problems.ts';

/** Генератор случайных чисел с зерном: упавшее приложение можно повторить. */
function random(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

const KINDS = ['action', 'mutation', 'job'] as const;

/** Приложение: виды и связи случайны, но разрешены правилами вида, личное право бывает у функции и у шага. */
function app(seed: number): BuiltApp & { functions: Record<string, BuiltFunction> } {
  const next = random(seed);
  const chance = (p: number) => next() < p;
  const names = ['m.a', 'm.b', 'm.c', 'm.d', 'm.e', 'm.f'];
  const kinds = Object.fromEntries(names.map((n) => [n, KINDS[Math.floor(next() * KINDS.length)]!]));
  const jobs = names.filter((n) => kinds[n] === 'job');
  const handler = (kind: string): BuiltHandler => {
    const targets = kind === 'mutation' ? [] : names.filter((n) => (kinds[n] === 'mutation' || (kind === 'job' && kinds[n] === 'job')) && chance(0.35));
    const plans = kind === 'job' ? {} : { user: jobs.filter(() => chance(0.2)), bot: jobs.filter(() => chance(0.2)) };
    return {
      docs: 'x', ...(kind === 'job' ? { type: 'action' } : {}), args: {}, calls: targets,
      ...(kind !== 'mutation' && chance(0.2) ? { pachca: { user: ['chats:read'] } } : {}),
      ...(plans.user?.length || plans.bot?.length ? { schedules: { ...(plans.user?.length ? { user: plans.user } : {}), ...(plans.bot?.length ? { bot: plans.bot } : {}) } } : {}),
    };
  };
  const functions = Object.fromEntries(
    names.map((n): [string, BuiltFunction] => {
      const kind = kinds[n]!;
      const steps = kind === 'job' && chance(0.5) ? { steps: { one: handler(kind), two: handler(kind) }, returns: { type: 'null' as const } } : {};
      return [n, { kind, ...handler(kind), ...(kind === 'action' ? { callers: { ui: true } } : {}), ...steps }];
    })
  );
  return { db: true, functions };
}

const handlers = (f: BuiltFunction): BuiltHandler[] => [f, ...Object.values(f.steps ?? {})];
const isPersonal = (f: BuiltFunction) => handlers(f).some((h) => h.pachca?.user?.length || h.schedules?.user?.length);
/** Расстояния по всем парам (Флойд — Уоршелл): другой способ, чем обход в ширину у правил. */
function distances(names: string[], edges: (f: string) => string[]) {
  const d = new Map(names.map((a) => [a, new Map(names.map((b) => [b, a === b ? 0 : edges(a).includes(b) ? 1 : Infinity]))]));
  for (const k of names) for (const a of names) for (const b of names) d.get(a)!.set(b, Math.min(d.get(a)!.get(b)!, d.get(a)!.get(k)! + d.get(k)!.get(b)!));
  return d;
}
const chainOf = (p: Problem) => p.text.filter((x): x is Place => typeof x !== 'string');
const functionOf = (at: string) => at.split(',')[0]!;
const plain = (p: Problem) => p.text.filter((x) => typeof x === 'string').join('');

describe('правила графа находят то же, что полный перебор', () => {
  const seeds = Array.from({ length: 400 }, (_, i) => i + 1);

  test('личные права до бота: есть отказ, когда есть путь, и назван кратчайший', () => {
    let refused = 0;
    for (const seed of seeds) {
      const { functions } = app(seed);
      const names = Object.keys(functions);
      const from = (f: string) => handlers(functions[f]!).flatMap((h) => [...(h.calls ?? []), ...(h.schedules?.user ?? [])]);
      const d = distances(names, from);
      const nearest = (f: string) => Math.min(...names.filter((x) => isPersonal(functions[x]!)).map((x) => d.get(f)!.get(x)!));
      const found = artifactProblems({ db: true, functions }, []).filter((p) => plain(p).includes('бот её не запустит'));
      const expected = Object.entries(functions).flatMap(([fn, f]) => handlers(f).flatMap((h, i) => (h.schedules?.bot ?? []).filter((to) => nearest(to) < Infinity).map((to) => `${fn}${i ? `/${i}` : ''} ${to}`)));
      expect(found.length, `приложение ${seed}`).toBe(expected.length);
      refused += found.length;
      for (const p of found) {
        const chain = chainOf(p).map((x) => functionOf(x.at));
        expect(chain[0], `приложение ${seed}`).toBe(p.place!.item);
        expect(chain.length - 1, `приложение ${seed}`).toBe(nearest(p.place!.item!));
        chain.slice(1).forEach((to, i) => expect(from(chain[i]!), `приложение ${seed}`).toContain(to));
        expect(isPersonal(functions[chain.at(-1)!]!)).toBe(true);
      }
    }
    expect(refused).toBeGreaterThan(50);
  });

  test('циклы ctx.job.call: есть отказ, когда есть цикл, и назван настоящий', () => {
    let looped = 0;
    for (const seed of seeds) {
      const { functions } = app(seed);
      const jobs = Object.keys(functions).filter((f) => functions[f]!.kind === 'job');
      const from = (f: string) => handlers(functions[f]!).flatMap((h) => (h.calls ?? []).filter((to) => jobs.includes(to)));
      const d = distances(jobs, from);
      const inLoop = (f: string) => from(f).some((to) => d.get(to)!.get(f)! < Infinity);
      const found = artifactProblems({ db: true, functions }, []).filter((p) => p.text[0] === 'цикл ctx.job.call: ');
      expect(found.length > 0, `приложение ${seed}`).toBe(jobs.some(inLoop));
      looped += found.length;
      for (const p of found) {
        const chain = chainOf(p).map((x) => functionOf(x.name ?? x.at));
        expect(chain[0]).toBe(chain.at(-1));
        chain.slice(1).forEach((to, i) => expect(from(chain[i]!), `приложение ${seed}`).toContain(to));
        expect(new Set(chain.slice(1)).size, `приложение ${seed}`).toBe(chain.length - 1);
      }
      // Каждое задание из цикла названо или стоит в одном цикле с названным
      const named = new Set(found.flatMap((p) => chainOf(p).map((x) => functionOf(x.at))));
      for (const f of jobs.filter(inLoop)) expect([...named].some((x) => d.get(f)!.get(x)! < Infinity && d.get(x)!.get(f)! < Infinity), `приложение ${seed}: ${f}`).toBe(true);
    }
    expect(looped).toBeGreaterThan(30);
  });

  test('порядок функций и вызовов не меняет ни отказы, ни длину цепочек', () => {
    for (const seed of seeds.slice(0, 150)) {
      const { functions } = app(seed);
      const flip = (h: BuiltHandler) => ({ ...h, ...(h.calls ? { calls: [...h.calls].reverse() } : {}) });
      const reversed = Object.fromEntries(
        Object.entries(functions).reverse().map(([n, f]) => [n, { ...f, ...flip(f), ...(f.steps ? { steps: Object.fromEntries(Object.entries(f.steps).map(([s, h]) => [s, flip(h)])) } : {}) } as BuiltFunction])
      );
      const bot = (fns: Record<string, BuiltFunction>) =>
        artifactProblems({ db: true, functions: fns }, []).filter((p) => plain(p).includes('бот её не запустит')).map((p) => `${p.place!.at} ${p.place!.item} ${chainOf(p).length}`).sort();
      expect(bot(reversed), `приложение ${seed}`).toEqual(bot(functions));
    }
  });
});
