import { expect, test } from 'vitest';
import { scopeProblems } from '../src/scopes.ts';

test('скоупы для приложений проходят', () => {
  expect(scopeProblems({ bot: ['messages:create'], user: ['messages:read'] })).toStrictEqual([]);
  expect(scopeProblems(undefined)).toStrictEqual([]);
});

test('неизвестный скоуп с подсказкой похожих', () => {
  const [p] = scopeProblems({ bot: ['message:create'] });
  expect(p).toMatch(/^manifest\.pachca\.bot: скоупа message:create нет в API Пачки \(есть messages:/);
});

test('скоуп, который приложениям не выдаётся', () => {
  expect(scopeProblems({ bot: ['bot_self:write', 'webhooks:events:read'], user: ['drafts:read', 'apps:write'] })).toStrictEqual([
    'manifest.pachca.bot: скоуп bot_self:write не выдаётся приложениям',
    'manifest.pachca.bot: скоуп webhooks:events:read не выдаётся приложениям',
    'manifest.pachca.user: скоуп drafts:read не выдаётся приложениям',
    'manifest.pachca.user: скоуп apps:write не выдаётся приложениям',
  ]);
});
