import { expect, test } from 'vitest';
import { listProblems, scopeProblems } from '../src/scopes.ts';

test('скоупы для приложений проходят', () => {
  expect(scopeProblems({ bot: ['messages:create'], user: ['messages:read'] })).toStrictEqual([]);
  expect(scopeProblems(undefined)).toStrictEqual([]);
});

test('неизвестный скоуп с подсказкой похожих', () => {
  const [p] = scopeProblems({ bot: ['message:create'] });
  expect(p).toMatch(/^pachca\.bot: скоупа message:create нет в API Пачки \(есть messages:/);
});

test('скоуп, который приложениям не выдаётся', () => {
  expect(scopeProblems({ bot: ['bot_self:write', 'webhooks:events:read'], user: ['drafts:read', 'apps:write'] })).toStrictEqual([
    'pachca.bot: скоуп bot_self:write не выдаётся приложениям',
    'pachca.bot: скоуп webhooks:events:read не выдаётся приложениям',
    'pachca.user: скоуп drafts:read не выдаётся приложениям',
    'pachca.user: скоуп apps:write не выдаётся приложениям',
  ]);
});

test('скоупы подключённого бота: тот же каталог, место называет вызывающий', () => {
  expect(listProblems('подключённый бот reporter: scopes', ['messages:create', 'chats:read'])).toStrictEqual([]);
  expect(listProblems('подключённый бот reporter: scopes', ['users:create', 'message:create'])).toStrictEqual([
    'подключённый бот reporter: scopes: скоуп users:create не выдаётся приложениям',
    expect.stringMatching(/^подключённый бот reporter: scopes: скоупа message:create нет в API Пачки \(есть messages:/),
  ]);
});

// Каталог для платформы: по нему прокси Пачки проверяет скоуп запроса по объявлению точки входа, клиенту SDK в сборке он не
// доверяет. Строится из той же таблицы методов, что клиент SDK; UPDATE_CONTRACT=1 перезаписывает его.
test('contract/pachca-scopes.json совпадает с таблицей методов клиента', async () => {
  const fs = await import('node:fs');
  const ops = (await import('../src/generated/ops.json', { with: { type: 'json' } })).default as Record<string, { method: string; path: string; scope: string; botOnly?: boolean }>;
  const known = (await import('../src/generated/scopes.json', { with: { type: 'json' } })).default as Record<string, boolean>;
  const file = new URL('../contract/pachca-scopes.json', import.meta.url);
  const want = {
    _comment:
      'Скоупы API Пачки (scopes: true, если выдаётся приложениям) и методы API Пачки для приложений: имя метода клиента SDK, HTTP-метод, шаблон пути ({параметр} это один сегмент), скоуп и botOnly (метод только для бота). ' +
      'Прокси платформы проверяет по нему, что у точки входа есть скоуп запроса, и отклоняет путь не из каталога. Строится из src/generated/ops.json.',
    ops: Object.entries(ops)
      .map(([name, o]) => ({ name, method: o.method, path: o.path, scope: o.scope, ...(o.botOnly ? { botOnly: true } : {}) }))
      .sort((a, b) => (a.path + ' ' + a.method).localeCompare(b.path + ' ' + b.method)),
    scopes: Object.fromEntries(Object.entries(known).sort(([a], [b]) => a.localeCompare(b))),
  };
  if (process.env.UPDATE_CONTRACT === '1') fs.writeFileSync(file, JSON.stringify(want, null, 1) + '\n');
  expect(JSON.parse(fs.readFileSync(file, 'utf8'))).toStrictEqual(want);
});
