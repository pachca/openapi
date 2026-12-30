import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test, vi } from 'vitest';
import type { BuiltFunction } from '../src/app.ts';
import { inferErrors, unusedResults } from '../src/build/errors.ts';
import { withDeclarations } from '../src/client.ts';
import { fetchArgs, nextArgs, operation, outcome, stepArgs } from '../src/outcomes.ts';
import { err, ok, v, type AppFailure, type Result } from '../src/server.ts';

test('ошибка платформы передаётся по ссылке, скопированная или подменённая не принимается', async () => {
  const original = Object.assign(new Error('Нет места'), { code: 'platform_quota_exceeded', status: 422 });
  const result = await operation(Promise.reject(original));
  expect(result.isErr()).toBe(true);
  expect(outcome(result)).toEqual({ ok: false, error: original });
  expect(() => outcome(err({ code: original.code, message: original.message }))).toThrow('зарезервирован');
  original.code = 'platform_consent_required';
  expect(() => outcome(result)).toThrow('зарезервирован');
  expect(outcome(err({ code: 'consent_required', message: 'Отказ приложения' }))).toMatchObject({ error: { code: 'consent_required' } });
  expect(outcome(ok())).toEqual({ ok: true, value: null });
  expect(() => outcome({ ok: true, value: 1 })).toThrow('должен вернуть');
});

test('программные ошибки и отказ вложенной функции с одноимённым кодом', async () => {
  const fault = { code: 'platform_invalid_args', message: 'Неверное значение' };
  await expect(Promise.resolve(operation(Promise.reject(fault)))).rejects.toBe(fault);
  const own = { ...fault, code: 'invalid_args' };
  expect((await operation(Promise.reject(own), 'function')).isErr()).toBe(true);
});

test('отложенный HTTP переносит байты и восстанавливает Response даже при HTTP 500', async () => {
  const req = fetchArgs({ url: 'https://api.example.com', body: new Uint8Array([0, 255]), timeout: 500 });
  expect(req).toMatchObject({ body: 'AP8=', timeout: 500 });
  const fields = { answer: v.result(v.fetchResponse()) };
  expect(fields.answer.schema).toEqual({ type: 'result', value: { type: 'fetchResponse' } });
  const data = { answer: { ok: true, value: { status: 500, headers: [['x-id', '1']], body: 'AP8=' } }, extra: { ok: false } };
  const args = stepArgs(fields, data) as { answer: Result<Response, AppFailure>; extra: unknown };
  expect(args.extra).toEqual({ ok: false });
  const response = args.answer._unsafeUnwrap();
  expect(response.ok).toBe(false);
  expect(response.headers.get('X-Id')).toBe('1');
  expect(new Uint8Array(await response.arrayBuffer())).toEqual(new Uint8Array([0, 255]));
  const timeout = { answer: { ok: false, error: { code: 'platform_timeout', message: 'Истёк срок' } } };
  expect(nextArgs(stepArgs(fields, timeout))).toEqual(timeout);
});

test('только операция с rollback: false передаёт флаг платформе', async () => {
  const insert = vi.fn(async () => 1);
  const create = vi.fn(async () => 's1');
  const wrapped = withDeclarations('log.add', {
    kind: 'mutation', db: { write: ['history'] }, schedules: { user: ['jobs.run'] },
    handler: async (ctx) => {
      await ctx.db.insert('history', {});
      await ctx.db.insert('history', {}, { rollback: false });
      return ctx.schedules.create({ as: 'user', handler: 'jobs.run' }, { rollback: false });
    },
  });
  expect(await wrapped.handler({ db: { insert }, schedules: { create } }, {})).toEqual({ ok: true, value: 's1' });
  expect(insert.mock.calls).toEqual([['history', {}, undefined], ['history', {}, { rollback: false }]]);
  expect(create).toHaveBeenCalledWith({ as: 'user', handler: 'jobs.run' }, { rollback: false });
});

test('подсказки ошибок из типов обработчика, помощника и шагов, без перехваченных ошибок', () => {
  const dir = mkdtempSync(fileURLToPath(new URL('./.infer-errors-', import.meta.url)));
  try {
    mkdirSync(join(dir, 'server'));
    mkdirSync(join(dir, '_generated'));
    writeFileSync(join(dir, '_generated/tsconfig.server.json'), JSON.stringify({ extends: '../../../tsconfig.json', include: ['../server/*.ts'] }));
    writeFileSync(join(dir, 'server/list.ts'), `
      import { ok, err, type Result, type AppFailure } from '../../../src/server.ts';
      function helper(): Result<number, AppFailure<'helper'>> { return err({ code: 'helper', message: 'Нет' }) }
      declare function job(def: unknown): unknown;
      const execute = job({
        handler: async () => {
          const ignored = err({ code: 'ignored', message: 'Нет' });
          if (ignored.isOk()) return err({ code: 'quoted', message: 'Нет' });
          return helper();
        },
        steps: { save: { handler() { return err({ code: 'step', message: 'Нет' }); } } },
      });
      export { execute as run };
      export const direct = job({ handler: () => err({ code: 'direct', message: 'Нет' }) });
      function notAnExport() { const run = job({ handler: () => err({ code: 'nested', message: 'Нет' }) }) }
    `);
    writeFileSync(join(dir, 'server/alias.ts'), 'export { run as renamed } from "./list.ts";');
    const fn = { callers: { api: true } } as BuiltFunction;
    const alias = { callers: { api: true } } as BuiltFunction;
    const direct = { callers: { api: true } } as BuiltFunction;
    inferErrors(dir, { 'list.run': fn, 'alias.renamed': alias, 'list.direct': direct });
    expect(direct.errors).toEqual(['direct']);
    expect(alias.errors).toEqual(['helper', 'quoted', 'step']);
    expect(fn.errors).toEqual(['helper', 'quoted', 'step']);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('check видит пропущенные Result, await, map, Promise.all и локальную переменную, но не спорит с разбором, присваиванием и возвратом', () => {
  const dir = mkdtempSync(fileURLToPath(new URL('./.unused-', import.meta.url)));
  try {
    mkdirSync(join(dir, 'src'));
    mkdirSync(join(dir, '_generated'));
    writeFileSync(join(dir, '_generated/tsconfig.json'), JSON.stringify({ extends: '../../../tsconfig.json', include: ['../src/*.ts'] }));
    writeFileSync(join(dir, 'src/list.ts'), `import { ok, type ResultAsync } from '../../../src/server.ts';
      declare function save(): ResultAsync<number, Error>;
      async function run() {
        ok(1);
        save();
        await save();
        save().map(String);
        const lost = await save();
        const used = await save();
        if (used.isErr()) return used;
        let again = await save();
        while (again.isErr()) again = await save();
        if (again.value) again = await save(); else again = ok(1);
        const many = await Promise.all([save(), save()]);
        many.reverse();
        await Promise.all([1, 2].map(() => save()));
        await Promise.all([save(), 1]);
        return save();
      }`);
    expect(unusedResults(dir).map((text) => text.split(':')[1])).toEqual(['4', '5', '6', '7', '8', '16', '17']);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
