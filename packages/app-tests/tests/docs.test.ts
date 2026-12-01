import { build, check } from '@pachca/app-sdk/build';
import { readdirSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { app, copy } from './apps.js';

// Код страниц «Приложения» на dev.pachca.com берётся из этих приложений (<AppSource>): что не собирается, на страницу не попадёт.
const names = readdirSync(app('.')).filter((n) => n.startsWith('docs-'));

describe.concurrent('примеры документации', () => {
  test.each(names)('%s', async (name) => {
    const dir = copy(name, `docs-${name}`);
    expect(await check(dir)).toEqual({ ok: true, problems: [] });
    await build(dir, { skipCheck: true, log: () => {} });
  });
});
