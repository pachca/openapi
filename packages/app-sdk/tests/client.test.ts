import { describe, expect, test } from 'vitest';
import fixture from '../contract/pachca-transport.json' with { type: 'json' };
import { declaredCtx, pachcaClient, withDeclarations, type PachcaTransport, type TransportCall } from '../src/client.ts';
import { PachcaError } from '../src/pachca.ts';
import { same } from './contract.ts';

function transport(reply: unknown) {
  const sent: TransportCall[] = [];
  const t: PachcaTransport = {
    request: async (c) => {
      sent.push(c);
      return reply as Awaited<ReturnType<PachcaTransport['request']>>;
    },
    uploadFile: async () => ({ key: 'k', name: 'a.txt', size: 1, fileType: 'file' }),
    saveFile: async () => ({ id: 'f' as never, name: 'a.txt', size: 1, contentType: 'text/plain' }),
  };
  return { t, sent };
}

const method = (client: Record<string, unknown>, name: string) => {
  const [s, m] = name.split('.') as [string, string];
  return (client[s] as Record<string, (a?: unknown) => Promise<unknown>>)[m]!;
};

for (const c of fixture.calls) {
  test(`pachca-transport.json: ${c.what}`, async () => {
    const { t, sent } = transport(c.reply);
    // Формат запросов к транспорту: файлы приложения объявлены (права на них проверяет rights.json)
    const run = method(pachcaClient(t, c.side as 'bot' | 'user', fixture.scopes[c.side as 'bot' | 'user'], 'write'), c.method)(c.args);
    if (c.error) {
      const e = (await run.catch((x: unknown) => x)) as PachcaError;
      same('pachca-transport.json', `${c.method}: ошибка`, [e instanceof PachcaError, e.status, e.code, e.message], [true, c.error.status, c.error.code, 'message' in c.error ? c.error.message : e.message]);
    } else {
      same('pachca-transport.json', `${c.method}: результат`, (await run) ?? null, c.result);
    }
    same('pachca-transport.json', `${c.method}: запрос транспорту`, sent, [c.request]);
  });
}

for (const r of fixture.refusals) {
  test(`pachca-transport.json: отказ до запроса, ${r.what}`, async () => {
    const { t, sent } = transport({ status: 200 });
    const e = (await method(pachcaClient(t, r.side as 'bot' | 'user', fixture.scopes[r.side as 'bot' | 'user']), r.method)().catch((x: unknown) => x)) as Error & {
      code: string;
    };
    same('pachca-transport.json', `${r.method}: отказ`, [e.code, e.message], [r.code, r.message]);
    expect(sent).toStrictEqual([]);
  });
}

test('profile:read у пользователя есть, если объявление даёт ему любые права', async () => {
  const { t, sent } = transport({ status: 200, data: { data: { id: 1 } } });
  await method(pachcaClient(t, 'user', ['chats:read']), 'profile.getProfile')();
  expect(sent).toHaveLength(1);
});

test('withDeclarations: ctx.pachca из транспорта, сторона собирается при обращении, файловые методы платформы', async () => {
  const { t } = transport({ status: 200 });
  let touched = 0;
  const raw = {
    bot: t,
    get user(): PachcaTransport {
      touched++;
      throw new Error('ctx.pachca.user недоступен');
    },
  };
  const def = withDeclarations('a.run', {
    kind: 'action',
    files: 'read',
    pachca: fixture.scopes,
    handler: async (ctx: any, _args: unknown) => [typeof ctx.pachca.bot.chats.listChats, await ctx.pachca.bot.uploadFile('x')],
  });
  expect(def.kind).toBe('action');
  expect(await def.handler({ pachca: raw, actor: null }, {})).toStrictEqual(['function', { key: 'k', name: 'a.txt', size: 1, fileType: 'file' }]);
  expect(touched).toBe(0);
  const query = withDeclarations('a.get', { kind: 'query', handler: (ctx: any, _args: unknown) => ctx });
  expect(query.handler({ actor: null, pachca: raw }, {})).toStrictEqual({ actor: null, app: undefined });
});

test('pachca-transport.json: стороны ctx.pachca от платформы', () => {
  same('pachca-transport.json', 'методы транспорта', Object.keys(transport(null).t).sort(), fixture.transport);
});

test('ответ Пачки с ошибкой у файловых методов платформы становится PachcaError', async () => {
  const { t } = transport({ status: 200 });
  t.uploadFile = async () => {
    throw Object.assign(new Error('Пачка ответила 403'), { name: 'PachcaError', status: 403, body: { errors: [{ code: 'forbidden', message: 'нельзя' }] } });
  };
  const e = (await (pachcaClient(t, 'bot', fixture.scopes.bot, 'read').uploadFile as (f: string) => Promise<unknown>)('x').catch((x: unknown) => x)) as PachcaError;
  expect([e instanceof PachcaError, e.status, e.code, e.message]).toStrictEqual([true, 403, 'forbidden', 'нельзя']);
});

describe('расписания и ctx.run', () => {
  const ref = (name: string) => ({ _name: name });
  /** ctx функции `m.f` и вызовы планировщика, которые дошли до платформы. */
  function scheduler(kind: string, calls: string[] = [], run?: unknown) {
    const sent: [string, ...unknown[]][] = [];
    const methods = ['runAfter', 'runAt', 'cancel', 'create', 'update', 'pause', 'resume', 'remove'];
    const raw = {
      actor: null, app: { id: 'a', url: 'u' }, run,
      scheduler: Object.fromEntries(methods.map((m) => [m, (...a: unknown[]) => (sent.push([m, ...a]), Promise.resolve(1))])),
    };
    const ctx = declaredCtx('m.f', { kind, calls } as Parameters<typeof declaredCtx>[1], raw as unknown as Parameters<typeof declaredCtx>[2]) as any;
    return { ctx, sent };
  }
  const every = { minutes: 5 };

  test('create передаёт расписание целиком, функция из calls', async () => {
    const { ctx, sent } = scheduler('mutation', ['m.a']);
    await ctx.scheduler.create({ name: 'digest-1', title: 'Сводка', as: 'user', run: ref('m.a'), args: { n: 1 }, every, missed: 'last' });
    expect(sent).toEqual([['create', { name: 'digest-1', title: 'Сводка', as: 'user', run: { _name: 'm.a' }, args: { n: 1 }, every, missed: 'last' }]]);
  });
  test('create и update с функцией не из calls: undeclared, до платформы не доходит', () => {
    const { ctx, sent } = scheduler('mutation', ['m.a']);
    expect(() => ctx.scheduler.create({ name: 's', as: 'bot', run: ref('m.b'), args: {}, every })).toThrow(expect.objectContaining({ code: 'undeclared' }));
    expect(() => ctx.scheduler.create({ name: 's', as: 'bot', args: {}, every })).toThrow(expect.objectContaining({ code: 'undeclared' }));
    expect(() => ctx.scheduler.update(1, { as: 'bot', run: ref('m.b'), args: {} })).toThrow(expect.objectContaining({ code: 'undeclared' }));
    expect(sent).toEqual([]);
  });
  test('update без run меняет остальное, с run передаёт проверенную ссылку', async () => {
    const { ctx, sent } = scheduler('mutation', ['m.a']);
    await ctx.scheduler.update(1, { title: null, every });
    await ctx.scheduler.update(1, { as: 'bot', run: ref('m.a'), args: { n: 2 } });
    expect(sent).toEqual([['update', 1, { title: null, every }], ['update', 1, { as: 'bot', run: { _name: 'm.a' }, args: { n: 2 } }]]);
    expect('run' in (sent[0]![2] as object)).toBe(false);
  });
  test('методы по номеру: с calls доходят, без calls undeclared', async () => {
    const some = scheduler('internalAction', ['m.a']);
    for (const m of ['pause', 'resume', 'remove']) await some.ctx.scheduler[m](7);
    expect(some.sent).toEqual([['pause', 7], ['resume', 7], ['remove', 7]]);
    const none = scheduler('internalAction');
    for (const m of ['update', 'pause', 'resume', 'remove']) expect(() => none.ctx.scheduler[m](7, {}), m).toThrow(expect.objectContaining({ code: 'undeclared' }));
    expect(none.sent).toEqual([]);
  });
  test('ctx.run: запуск из очереди как есть, без него и у виджета null, у запроса поля нет', () => {
    const run = { id: 5, runAt: 1000, startedAt: 1200, schedule: { id: 2, name: 'morning', timezone: 'Europe/Moscow' } };
    for (const kind of ['mutation', 'internalMutation', 'action', 'internalAction', 'job', 'webhook', 'pachcaEvent']) {
      expect(scheduler(kind, [], run).ctx.run, kind).toEqual(run);
      expect(scheduler(kind).ctx.run, kind).toBeNull();
    }
    expect(scheduler('widget', [], run).ctx.run).toBeNull();
    for (const kind of ['query', 'internalQuery']) expect('run' in scheduler(kind, [], run).ctx, kind).toBe(false);
  });
});
