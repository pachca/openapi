import { build, check, TEMPLATE_DIR } from '@pachca/app-sdk/build';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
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

  // Имена сотрудников у примеров общие. Пример берут целиком, поэтому копии лежат в каждом. У опроса свой membersOf, с тегами: он в server/lib/polls.ts.
  const common = (name: string, file: string) =>
    readFileSync(join(app(name), file), 'utf8').replace(/export type Member = [\s\S]*?\nexport async function membersOf[\s\S]*?\n\}\n\n/, '');
  const withPeople = names.filter((name) => existsSync(join(app(name), 'src/useMe.ts')));
  test.each(['src/useMe.ts', 'server/people.ts'])('общий файл %s', (file) => {
    expect(withPeople.length).toBeGreaterThan(1);
    const source = common(withPeople[0]!, file);
    for (const name of withPeople) expect(common(name, file), name).toBe(source);
  });

  // Страница «Папка приложения» говорит, что эти файлы остаются как есть
  test.each(['src/main.tsx', 'src/styles.css'])('docs-quickstart: %s из заготовки', (file) => {
    expect(readFileSync(join(app('docs-quickstart'), file), 'utf8')).toBe(readFileSync(join(TEMPLATE_DIR, file), 'utf8'));
  });
});

// Готовые приложения для `npm create @pachca/app -- --from`: папка из списка create-app, с примерами для preview
test('примеры create-app: папки docs-* с preview.ts', () => {
  const list = JSON.parse(readFileSync(fileURLToPath(new URL('../../create-app/examples.json', import.meta.url)), 'utf8')) as { name: string; dir: string }[];
  expect(list.length).toBeGreaterThan(0);
  for (const { name, dir } of list) {
    expect(dir, name).toBe(`docs-${name}`);
    expect(names, name).toContain(dir);
    expect(existsSync(join(app(dir), 'preview.ts')), name).toBe(true);
  }
});
