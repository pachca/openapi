import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { parse } from 'yaml';
import { generateApps, type AppsSpec } from '../../generator/src/apps.ts';

const read = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8');

test('src/generated собран генератором из текущей packages/spec/openapi.yaml (иначе bun run generate)', () => {
  const { source, ops, scopes } = generateApps(parse(read('../../spec/openapi.yaml')) as AppsSpec);
  expect(read('../src/generated/pachca.ts')).toBe(source);
  expect(JSON.parse(read('../src/generated/ops.json'))).toStrictEqual(ops);
  expect(JSON.parse(read('../src/generated/scopes.json'))).toStrictEqual(scopes);
});
