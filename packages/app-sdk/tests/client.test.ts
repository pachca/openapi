import { ok } from '../src/server.ts';
import { expect, test } from 'vitest';
import fixture from '../contract/pachca-transport.json' with { type: 'json' };
import { pachcaClient, withDeclarations, type PachcaTransport, type TransportCall } from '../src/client.ts';
import { PachcaError } from '../src/pachca.ts';
import { errors, same } from './contract.ts';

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
      const e = (await run.then((x:any) => x.error)) as PachcaError;
      same('pachca-transport.json', `${c.method}: ошибка`, [e instanceof PachcaError, e.status, e.code, e.message, e.retryAfter], [true, c.error.status, c.error.code, 'message' in c.error ? c.error.message : e.message, c.error.retryAfter]);
    } else {
      same('pachca-transport.json', `${c.method}: результат`, (await run as any).value ?? null, c.result);
    }
    same('pachca-transport.json', `${c.method}: запрос транспорту`, sent, [c.request]);
  });
}

for (const r of fixture.refusals) {
  test(`pachca-transport.json: отказ до запроса, ${r.what}`, async () => {
    const { t, sent } = transport({ status: 200 });
    const e = (await Promise.resolve(method(pachcaClient(t, r.side as 'bot' | 'user', fixture.scopes[r.side as 'bot' | 'user']), r.method)()).catch((x: unknown) => x)) as Error & {
      code: string;
    };
    same('pachca-transport.json', `${r.method}: отказ`, [e.code, e.message], [r.code, r.message]);
    expect(sent).toStrictEqual([]);
  });
}

test('uploadFile и saveFile: срок повтора из ответа платформы', async () => {
  const { t } = transport({ status: 200 });
  const limited = () => Promise.reject(Object.assign(new Error('x'), { name: 'PachcaError', status: 429, body: { error: 'too_many_requests' }, retryAfter: 30 }));
  const client = pachcaClient({ ...t, uploadFile: limited, saveFile: limited }, 'bot', ['uploads:write', 'files:read'], 'write') as any;
  for (const run of [client.uploadFile('x'), client.saveFile({ id: 1 })]) {
    expect((await run).error).toMatchObject({ status: 429, code: 'too_many_requests', retryAfter: 30 });
  }
});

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
    handler: async (ctx: any, _args: unknown) => ok([typeof ctx.pachca.bot.chats.listChats, (await ctx.pachca.bot.uploadFile('x')).value]),
  });
  expect(def.kind).toBe('action');
  expect(await def.handler({ pachca: raw, actor: null }, {})).toStrictEqual({ok:true,value:['function', { key: 'k', name: 'a.txt', size: 1, fileType: 'file' }]});
  expect(touched).toBe(0);
  const query = withDeclarations('a.get', { kind: 'query', handler: (ctx: any, _args: unknown) => ok(ctx) });
  expect(await query.handler({ actor: null, pachca: raw }, {})).toStrictEqual({ok:true,value:{ actor: null, app: undefined }});
});

test('pachca-transport.json: стороны ctx.pachca от платформы', () => {
  same('pachca-transport.json', 'методы транспорта', Object.keys(transport(null).t).sort(), fixture.transport);
});

test('ответ Пачки с ошибкой у файловых методов платформы становится PachcaError', async () => {
  const { t } = transport({ status: 200 });
  t.uploadFile = async () => {
    throw Object.assign(new Error('Пачка ответила 403'), { name: 'PachcaError', status: 403, body: { errors: [{ code: 'forbidden', message: 'нельзя' }] } });
  };
  const e = (await (pachcaClient(t, 'bot', fixture.scopes.bot, 'read').uploadFile as (f: string) => Promise<unknown>)('x').then((x:any) => x.error)) as PachcaError;
  expect([e instanceof PachcaError, e.status, e.code, e.message]).toStrictEqual([true, 403, 'forbidden', 'нельзя']);
});

test('отказ платформы доходит до кода функции своим кодом и текстом, это не PachcaError', async () => {
  const { _comment, ...codes } = errors.pachca;
  expect(Object.keys(codes)).toEqual(expect.arrayContaining(['platform_bot_not_connected', 'platform_bot_scope_missing']));
  for (const code of Object.keys(codes)) {
    const { t } = transport({ status: 200 });
    const refused = Object.assign(new Error(`Бот quiz: ${code}`), { code });
    t.request = async () => {
      throw refused;
    };
    const quiz = pachcaClient(t, 'bot', fixture.scopes.bot);
    const e = await Promise.resolve(method(quiz, 'messages.createMessage')({ body: { message: { entityId: 7, content: 'привет' } } })).then((x:any) => x.error, (x: unknown) => x);
    expect(e, code).toBe(refused);
    expect(e instanceof PachcaError, code).toBe(false);
  }
});
