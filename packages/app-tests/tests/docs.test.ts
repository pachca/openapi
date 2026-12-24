import { build, check } from '@pachca/app-sdk/build';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';
import { app, copy, json } from './apps.js';

// Код страниц «Приложения» на dev.pachca.com берётся из этих приложений (<AppSource>): что не собирается, на страницу не попадёт.
const names = readdirSync(app('.')).filter((n) => n.startsWith('docs-'));
// Готовые приложения для `npm create @pachca/app -- --from`
const examples = JSON.parse(readFileSync(fileURLToPath(new URL('../../create-app/examples.json', import.meta.url)), 'utf8')) as { name: string; dir: string }[];

describe.concurrent('примеры документации', () => {
  test.each(names)('%s', async (name) => {
    const dir = copy(name, `docs-${name}`);
    expect(await check(dir)).toEqual({ ok: true, problems: [] });
    await build(dir, { skipCheck: true, log: () => {} });
  });

  // Общие файлы готовых приложений. Пример берут целиком, поэтому копии лежат в каждом, где файл есть, и должны совпадать.
  // У опроса свой membersOf, с тегами: он в server/lib/polls.ts. В access.ts общее до isAdmin, ниже права своего приложения.
  // people.ts сверяется там, где есть useMe.ts: у заявок и доски свой список сотрудников.
  const common = (name: string, file: string) => {
    const text = readFileSync(join(app(name), file), 'utf8').replace(/export type Member = [\s\S]*?\nexport async function membersOf[\s\S]*?\n\}\n\n/, '');
    return file === 'server/lib/access.ts' ? text.slice(0, text.indexOf('\n', text.indexOf('export const isAdmin')) + 1) : text;
  };
  test.each(['src/useMe.ts', 'server/people.ts', 'src/Comments.tsx', 'server/lib/access.ts', 'shared/dates.ts', 'shared/words.ts', 'src/useChats.ts', 'src/main.tsx', 'src/styles.css', 'browser.ts', 'tsconfig.json', 'server/tsconfig.json'])(
    'общий файл %s',
    (file) => {
      const withFile = examples.map((e) => e.dir).filter((dir) => existsSync(join(app(dir), file === 'server/people.ts' ? 'src/useMe.ts' : file)));
      expect(withFile.length).toBeGreaterThan(1);
      const source = common(withFile[0]!, file);
      for (const name of withFile) expect(common(name, file), name).toBe(source);
    }
  );
});

// Документация показывает оба приложения: контракт в папке одного это функции другого
test.each([
  ['docs-app-calls', 'reports', 'docs-reports'],
  ['docs-model-jobs', 'metabase', 'docs-metabase'],
])('контракт %s/apps/%s.json совпадает с функциями %s', async (caller, binding, called) => {
  const dir = copy(called, `${called}-contract`);
  await build(dir, { skipCheck: true, log: () => {} });
  const { functions } = json(dir, 'app.json') as { functions: Record<string, { kind: string; docs: string; args: unknown; returns?: unknown; callers?: { api?: boolean } }> };
  const open = Object.entries(functions).filter(([, f]) => f.callers?.api);
  // Вызов задания возвращает его номер, поэтому `returns` в контракте нет
  const contract = Object.fromEntries(open.map(([name, { kind, docs, args, returns }]) => [name, { kind, docs, args, ...(kind === 'job' ? {} : { returns }) }]));
  expect(JSON.parse(readFileSync(join(app(caller), `apps/${binding}.json`), 'utf8')).functions).toEqual(contract);
});

// Готовые приложения для `npm create @pachca/app -- --from`: папка из списка create-app, с примерами для preview
test('примеры create-app: папки docs-* с preview.ts', () => {
  expect(examples.length).toBeGreaterThan(0);
  for (const { name, dir } of examples) {
    expect(dir, name).toBe(`docs-${name}`);
    expect(names, name).toContain(dir);
    expect(existsSync(join(app(dir), 'preview.ts')), name).toBe(true);
  }
});
