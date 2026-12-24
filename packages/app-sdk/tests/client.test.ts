import { expect, test } from 'vitest';
import fixture from '../contract/pachca-transport.json' with { type: 'json' };
import { pachcaClient, withDeclarations, type PachcaTransport, type TransportCall } from '../src/client.ts';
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
      const message = 'message' in c.error ? c.error.message : e.message;
      const retryAfter = 'retryAfter' in c.error ? c.error.retryAfter : undefined;
      same('pachca-transport.json', `${c.method}: ошибка`, [e instanceof PachcaError, e.status, e.code, e.message, e.retryAfter], [true, c.error.status, c.error.code, message, retryAfter]);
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
  expect([e instanceof PachcaError, e.status, e.code, e.message, e.retryAfter]).toStrictEqual([true, 403, 'forbidden', 'нельзя', undefined]);
});

test('срок из Retry-After у файловых методов платформы доходит до retryAfter', async () => {
  const { t } = transport({ status: 200 });
  t.uploadFile = t.saveFile = async () => {
    throw Object.assign(new Error('Пачка ответила 429'), { name: 'PachcaError', status: 429, body: { errors: [{ code: 'rate_limit', message: 'часто' }] }, retryAfter: 7 });
  };
  const bot = pachcaClient(t, 'bot', fixture.scopes.bot, 'write') as Record<'uploadFile' | 'saveFile', (a: unknown) => Promise<unknown>>;
  for (const run of [() => bot.uploadFile('x'), () => bot.saveFile({ id: 1 })]) {
    const e = (await run().catch((x: unknown) => x)) as PachcaError;
    expect([e instanceof PachcaError, e.status, e.code, e.retryAfter]).toStrictEqual([true, 429, 'rate_limit', 7]);
  }
});
