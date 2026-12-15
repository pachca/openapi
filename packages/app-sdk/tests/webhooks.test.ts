import { describe, expect, test } from 'vitest';
import contract from '../contract/webhooks.json' with { type: 'json' };
import { buildSignature, signatureProblems, WEBHOOK_SERVICES } from '../src/webhooks.ts';
import { same } from './contract.ts';

describe('сервисы из signature.from', () => {
  test('список совпадает с webhooks.json, у каждого есть принятый и отклонённый запрос', () => {
    same('webhooks.json', 'сервисы', [...WEBHOOK_SERVICES].sort(), Object.keys(contract.services).sort());
    for (const from of WEBHOOK_SERVICES) expect(new Set(contract.samples.filter((s) => s.from === from).map((s) => s.ok)), from).toEqual(new Set([true, false]));
  });
  test.each(WEBHOOK_SERVICES)('%s раскрывается в схему', (from) => {
    const { signature, id, problem } = buildSignature({ from, secret: 'HOOK' });
    expect(problem).toBeUndefined();
    const want = contract.services[from] as { signature: object; id?: object };
    same('webhooks.json', from, { signature, id }, { signature: { ...want.signature, secret: 'HOOK' }, id: want.id });
    expect(signatureProblems(signature!, id !== undefined, '')).toEqual([]);
  });
});

test('custom уходит в сборку как написан, без from', () => {
  const scheme = { header: 'X-Sign', secret: 'HOOK', value: 'v0={hex}', signed: 'v0:{timestamp}:{body}', timestamp: { header: 'X-Time', tolerance: 300 } };
  expect(buildSignature({ from: 'custom', ...scheme }, { json: 'id' })).toEqual({ signature: scheme, id: { json: 'id' } });
});

test('id автора заменяет id сервиса, если не входит в подпись', () => {
  expect(buildSignature({ from: 'github', secret: 'HOOK' }, { json: 'after' }).id).toEqual({ json: 'after' });
  expect(buildSignature({ from: 'gitlab', secret: 'HOOK' }, { json: 'after' }).problem).toContain('уберите id');
});

test.each([
  ['прежняя запись', { header: 'X-Sign', secret: 'HOOK' }, 'Прежняя запись { header, secret }'],
  ['неизвестный сервис', { from: 'bitbucket', secret: 'HOOK' }, 'сервиса «bitbucket» нет'],
  ['имя из прототипа', { from: 'toString', secret: 'HOOK' }, 'сервиса «toString» нет'],
  ['правка схемы сервиса', { from: 'github', secret: 'HOOK', value: '{hex}' }, 'уберите value'],
  ['лишнее поле', { from: 'custom', secret: 'HOOK', header: 'X-Sign', value: '{hex}', algorithm: 'sha1' }, 'полей algorithm нет'],
])('отклоняется: %s', (_, declared, problem) => {
  const built = buildSignature(declared);
  expect(built.signature).toBeUndefined();
  expect(built.problem).toContain(problem);
});
