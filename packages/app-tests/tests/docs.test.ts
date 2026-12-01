import { build, check } from '@pachca/app-sdk/build';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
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

  // Вид и имена сотрудников у примеров общие. Пример берут целиком, поэтому копии лежат в каждом и не расходятся.
  const shared = ['src/ui/ui.css', 'src/ui/Avatar.tsx', 'src/ui/Dialog.tsx', 'src/useMe.ts', 'src/errors.ts', 'server/people.ts'];
  test.each(shared)('общий файл %s', (file) => {
    const same = names.map((name) => join(app(name), file)).filter((path) => existsSync(join(path.slice(0, -file.length), 'src/ui')) && existsSync(path));
    expect(same.length).toBeGreaterThan(1);
    for (const path of same) expect(readFileSync(path, 'utf8'), path).toBe(readFileSync(same[0]!, 'utf8'));
  });
});
