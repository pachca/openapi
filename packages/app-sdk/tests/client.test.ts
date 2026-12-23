import { describe, expect, test } from 'vitest';
import fixture from '../contract/pachca-transport.json' with { type: 'json' };
import { pachcaClient, withDeclarations, type PachcaTransport, type TransportCall, type TransportSide } from '../src/client.ts';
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

const scopesOf = (side: string) => fixture.scopes[side as keyof typeof fixture.scopes];

for (const c of fixture.calls) {
  test(`pachca-transport.json: ${c.what}`, async () => {
    const { t, sent } = transport(c.reply);
    // Формат запросов к транспорту: файлы приложения объявлены (права на них проверяет rights.json)
    const run = method(pachcaClient(t, c.side as TransportSide, scopesOf(c.side), 'write'), c.method)(c.args);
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
    const e = (await method(pachcaClient(t, r.side as TransportSide, scopesOf(r.side)), r.method)().catch((x: unknown) => x)) as Error & {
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
    pachca: { bot: fixture.scopes.bot, user: fixture.scopes.user },
    handler: async (ctx: any, _args: unknown) => [typeof ctx.pachca.bot.chats.listChats, await ctx.pachca.bot.uploadFile('x')],
  });
  expect(def.kind).toBe('action');
  expect(await def.handler({ pachca: raw, actor: null }, {})).toStrictEqual(['function', { key: 'k', name: 'a.txt', size: 1, fileType: 'file' }]);
  expect(touched).toBe(0);
  const query = withDeclarations('a.get', { kind: 'query', handler: (ctx: any, _args: unknown) => ctx });
  expect(query.handler({ actor: null, pachca: raw }, {})).toStrictEqual({ actor: null, app: undefined });
});

describe('ctx.pachca.as: подключённые боты', () => {
  const reporter = { kind: 'bot', name: 'reporter', scopes: ['messages:create', 'chats:read'] };
  const duty = { kind: 'bot', name: 'duty', scopes: ['chats:read'] };
  const ctxOf = async (pachca: object, raw: object, app?: { id: string; url: string }): Promise<any> => {
    const def = withDeclarations('a.run', { kind: 'action', pachca, handler: async (ctx: any, _args: unknown) => ctx });
    return def.handler({ actor: null, app, pachca: raw } as never, {});
  };
  const send = { body: { message: { entityId: 7, content: 'Готово' } } };

  test('запрос уходит транспорту своего бота, клиент собирается один раз', async () => {
    const [one, two] = [transport({ status: 200, data: { data: {} } }), transport({ status: 200, data: { data: {} } })];
    const asked: string[] = [];
    const ctx = await ctxOf(
      { as: { reporter: ['messages:create'], duty: ['chats:read'] } },
      { as: (name: string) => (asked.push(name), name === 'reporter' ? one.t : two.t) }
    );
    expect(Object.keys(ctx.pachca)).toStrictEqual(['as']);
    await ctx.pachca.as(reporter).messages.createMessage(send);
    await ctx.pachca.as(reporter).messages.createMessage(send);
    await ctx.pachca.as(duty).chats.listChats();
    expect([one.sent.length, two.sent.length]).toStrictEqual([2, 1]);
    expect(asked).toStrictEqual(['reporter', 'duty']);
  });

  test('Пачка отказала токену в праве: команда подключения ведёт в это же приложение, а из копии в копию', async () => {
    const { t } = transport({ status: 403, data: { error: 'insufficient_scope' } });
    const ctx = await ctxOf({ as: { reporter: ['messages:create'] } }, { as: () => t }, { id: 'copyapp00001', url: 'https://app.pachca.com/app/copyapp00001' });
    const e = await ctx.pachca.as(reporter).messages.createMessage(send).catch((x: unknown) => x);
    expect(e).toMatchObject({ code: 'insufficient_scope', status: 403 });
    expect(e.message).toContain('npx pachca-app bot connect reporter --bot <id> --app copyapp00001');
  });

  test('бота нет в pachca.as: undeclared до запроса, скоуп из bot() без объявления функции не даёт права', async () => {
    const { t, sent } = transport({ status: 200 });
    const asked: string[] = [];
    const ctx = await ctxOf({ as: { reporter: ['messages:create'] } }, { as: (name: string) => (asked.push(name), t) });
    expect(() => ctx.pachca.as(duty)).toThrow('a.run: подключённого бота duty нет в объявлении функции, добавьте pachca: { as: { duty: ["…"] } }');
    expect(() => ctx.pachca.as(undefined)).toThrow('подключённого бота без имени нет в объявлении функции');
    const e = await ctx.pachca.as(reporter).chats.listChats().catch((x: unknown) => x);
    expect([e.code, e.message]).toStrictEqual(['scope_missing', 'ctx.pachca.as(reporter).chats.listChats: добавьте "chats:read" в pachca.as.reporter объявления функции']);
    expect([asked, sent]).toStrictEqual([['reporter'], []]);
  });

  test('имя с геттером читается один раз: проверенный бот и есть тот, к чьему транспорту обращаются', async () => {
    const asked: string[] = [];
    const ctx = await ctxOf({ as: { reporter: ['messages:create'] } }, { as: (name: string) => (asked.push(name), transport({ status: 200 }).t) });
    let n = 0;
    ctx.pachca.as({ get name() { return n++ ? 'duty' : 'reporter'; } });
    expect(asked).toStrictEqual(['reporter']);
  });

  test('отказ платформы доходит до функции с кодом', async () => {
    const { t } = transport(null);
    t.request = async () => {
      throw Object.assign(new Error('Бот reporter не подключён к приложению'), { code: 'bot_not_connected' });
    };
    const ctx = await ctxOf({ as: { reporter: ['messages:create'] } }, { as: () => t });
    const e = await ctx.pachca.as(reporter).messages.createMessage(send).catch((x: unknown) => x);
    expect([e instanceof PachcaError, e.code]).toStrictEqual([false, 'bot_not_connected']);
  });

  test('платформа без подключённых ботов: понятная ошибка, остальные стороны работают', async () => {
    const { t, sent } = transport({ status: 200, data: { data: {} } });
    const ctx = await ctxOf({ bot: ['messages:create'], as: { reporter: ['messages:create'] } }, { bot: t });
    await ctx.pachca.bot.messages.createMessage(send);
    expect(sent).toHaveLength(1);
    expect(() => ctx.pachca.as(reporter)).toThrow('a.run: платформа пока не выполняет вызовы от подключённых ботов (ctx.pachca.as)');
  });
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
