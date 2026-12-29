// ctx.job в сборке: описания следующей работы и исход обработчика (contract/job-outcomes.json).
import { describe, expect, test, vi } from 'vitest';
import errors from '../contract/errors.json' with { type: 'json' };
import fixture from '../contract/job-outcomes.json' with { type: 'json' };
import { app, bindApps, registerContracts, type RegisteredFunction } from '../src/apps.ts';
import { artifactProblems, type BuiltApp, type BuiltHandler } from '../src/app.ts';
import { withDeclarations } from '../src/client.ts';
import { problemText } from '../src/problems.ts';
import { http, objectSchema, ok, v } from '../src/server.ts';
import { same } from './contract.ts';

type Tree = unknown;
type Case = { name: string; fn: string; step: string | null; return?: Tree; outcome?: unknown; code?: string };
type Ctx = Record<string, any>;
const functions = fixture.app.functions as unknown as BuiltApp['functions'];
const cases = (list: unknown) => (list as Case[]).map((c) => [c.name, c] as const);

const analystApp = app({ id: fixture.app.apps.analyst.id });
registerContracts({ [fixture.app.apps.analyst.id]: fixture.app.apps.analyst.functions as unknown as Record<string, RegisteredFunction> });
bindApps({ analystApp }, { analyst: fixture.app.apps.analyst.id });
const other = (fn: string) => fn.split('.').reduce((o: any, key) => o[key], analystApp);

const invalid = (message: string) => Object.assign(new Error(message), { code: 'platform_invalid_transition' });
/** Обёртка платформы: `raw.job` отдаёт замороженные описания, исход получается из того, что вернул обработчик. */
function platform() {
  type Described = { kind: 'next' | 'call'; args: Record<string, unknown>; [key: string]: unknown };
  const made = new WeakMap<object, Described>();
  const describe = (d: Described) => {
    if (!Number.isInteger(d.delay) || (d.delay as number) < 0) throw invalid('delay');
    const value = Object.freeze({});
    made.set(value, d);
    return value;
  };
  const of = (v: unknown) => (typeof v === 'object' && v !== null ? made.get(v) : undefined);
  const plain = (v: unknown): void => {
    if (of(v)) throw invalid('описание внутри данных');
    if (typeof v === 'object' && v !== null) Object.values(v).forEach(plain);
  };
  return {
    job: {
      ...fixture.info,
      next: (step: string, args: Record<string, unknown>, { delay }: { delay: number }) => describe({ kind: 'next', step, args, delay }),
      call: (target: object, args: Record<string, unknown>, { delay }: { delay: number }) => describe({ kind: 'call', ...target, args, delay }),
    },
    outcome(kind: string, value: unknown) {
      const d = of(value);
      if (!d) return plain(value), { kind: 'result', value: (value as { value: unknown }).value };
      if (kind !== 'job') throw invalid('переход не из задания');
      const calls = Object.entries(d.args).filter(([, v]) => of(v)?.kind === 'call');
      if (d.kind === 'call' || calls.length === 0) return plain(d.args), { ...d };
      const [[field, call]] = calls as [[string, unknown]];
      const { [field]: _, ...args } = d.args;
      const { kind: __, ...target } = of(call)!;
      plain(args);
      plain(target.args);
      return { ...d, args, call: { field, ...target } };
    },
  };
}

/** Значение, которое вернул бы код: `$next` и `$call` зовут `ctx.job`. */
function returned(ctx: Ctx, tree: Tree): unknown {
  if (Array.isArray(tree)) return tree.map((x) => returned(ctx, x));
  if (typeof tree !== 'object' || tree === null) return tree;
  const { $next: next, $call: call } = tree as { $next?: [string, Tree, object?]; $call?: [string | { side: string; fn: string }, Tree, object?] };
  if ('ok' in tree && tree.ok === true && 'value' in tree) return ok(returned(ctx, tree.value));
  if (next) return ctx.job.next(next[0], returned(ctx, next[1]), next[2]);
  if (!call) return Object.fromEntries(Object.entries(tree).map(([k, v]) => [k, returned(ctx, v)]));
  const [to, args, options] = call;
  if (typeof to === 'object' && to.fn === 'http.fetch') {
    const input = args as { body: string };
    return ctx.job.call(http.fetch, { ...input, body: Uint8Array.from(Buffer.from(input.body, 'base64')) }, options);
  }
  const job = typeof to === 'string' ? { _name: to } : to.fn.split('.').reduce((o: any, key) => o[key], ctx.apps(analystApp)[to.side]);
  return ctx.job.call(job, returned(ctx, args), options);
}

/** Объявление из `app.json` как экспорт модуля: чужие функции ссылками, обработчик возвращает значение случая. */
function definition(f: BuiltHandler, handler: (ctx: Ctx) => unknown): any {
  const { apps, ...rest } = f;
  const { user, bot } = apps?.analyst ?? {};
  return { ...rest, args: {}, handler,  ...(apps ? { apps: { ...(user ? { user: user.map(other) } : {}), ...(bot ? { bot: bot.map(other) } : {}) } } : {}) };
}
async function run(c: Case): Promise<unknown> {
  const { job, outcome } = platform();
  let current: Ctx = {};
  const entry = (name: string, handler: (ctx: Ctx) => unknown): Ctx => {
    const { steps, ...f } = functions[name]!;
    return withDeclarations(name, { ...definition(f, handler), ...(steps ? { steps: Object.fromEntries(Object.entries(steps).map(([step, s]) => [step, definition(s, handler)])) } : {}) });
  };
  const kind = functions[c.fn]!.kind;
  // Обычной функции описание достаётся только из чужого запуска
  if (kind !== 'job') await entry('reports.build', (ctx) => { current = ctx; return ok(); }).handler({ job, apps: vi.fn() }, {});
  const def = entry(c.fn, (ctx) => returned(kind === 'job' ? ctx : current, c.return));
  const handler = c.step === null ? def.handler : def.steps[c.step].handler;
  return outcome(kind, await handler({ job: kind === 'job' ? job : undefined, apps: vi.fn() }, {}));
}

test('job-outcomes.json: приложение и поля запуска', () => {
  expect(artifactProblems({ ...(fixture.app as unknown as BuiltApp), db: true }, [])).toEqual([]);
  let seen: Ctx = {};
  withDeclarations('reports.collect', { kind: 'job', ...definition({ type: 'mutation' }, (ctx) => { seen = ctx; return ok(); }) }).handler({ job: platform().job }, {});
  const { next: _, call: __, ...info } = seen.job;
  same('job-outcomes.json', 'поля ctx.job', info, fixture.info);
  expect(Object.isFrozen(seen.job)).toBe(true);
});

test('HTTP-ответ в v.union с другой формой: отказ советует отдельный шаг', () => {
  const step = (field: Parameters<typeof v.result>[0]): BuiltApp => {
    const args = objectSchema({ reply: v.result(field) });
    return { functions: { 'm.run': { kind: 'job', type: 'action', docs: 'x', args: objectSchema({}), returns: v.null().schema, steps: { got: { type: 'mutation', docs: 'x', args } } } } } as unknown as BuiltApp;
  };
  const problems = (app: BuiltApp) => artifactProblems(app, []).map((p) => problemText(p));
  expect(problems(step(v.fetchResponse()))).toEqual([]);
  expect(problems(step(v.union(v.fetchResponse(), v.string())))).toEqual([expect.stringContaining('примите его отдельным шагом с полем v.result(v.fetchResponse())')]);
});

describe('job-outcomes.json: исход из значения, которое вернул код', () => {
  test.each(cases(fixture.ok))('%s', async (_, c) => {
    same('job-outcomes.json', c.name, await run(c), c.outcome);
  });
});

describe('job-outcomes.json: отказ до исполнения', () => {
  test.each(cases(fixture.bad.filter((c) => 'return' in c)))('%s', async (_, c) => {
    const e = await run(c).then(() => null, (x: unknown) => x as { code?: string });
    same('job-outcomes.json', c.name, e?.code, c.code);
  });
});

test('job-outcomes.json: у отказа одна причина и известный код', () => {
  const known = new Set([...errors.job.codes, ...Object.keys(errors.client), ...Object.keys(errors.function)]);
  for (const c of fixture.bad as Case[]) {
    expect('return' in c !== 'outcome' in c, c.name).toBe(true);
    expect(known.has(c.code!), `${c.name}: ${c.code}`).toBe(true);
    expect(functions[c.fn], c.name).toBeDefined();
  }
});

test('отказ называет шаг и цель, которых нет', async () => {
  const message = (c: Omit<Case, 'name'>) => run({ name: '', ...c }).then(() => '', (e: Error) => e.message);
  expect(await message({ fn: 'reports.build', step: null, return: { $next: ['publish', {}] } })).toBe('reports.build: шага publish у этого задания нет, есть poll, save, finish, receive');
  expect(await message({ fn: 'reports.notify', step: null, return: { $next: ['publish', {}] } })).toBe('reports.notify: шага publish у этого задания нет, есть только вход');
  expect(await message({ fn: 'reports.build', step: 'save', return: { $call: ['reports.notify', {}] } })).toBe(
    'reports.build, шаг save: задания reports.notify нет в объявлении функции, добавьте calls: [internal.reports.notify] или функцию другого приложения в apps',
  );
});
