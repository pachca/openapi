import { build, check } from '@pachca/app-sdk/build';
import type { OrderedQuery, PaginationOptions } from '@pachca/app-sdk/server';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';
import { filled } from '../apps/docs-components/server/lib/pages.js';
import { app, copy } from './apps.js';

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

// Готовые приложения для `npm create @pachca/app -- --from`: папка из списка create-app, с примерами для preview
test('примеры create-app: папки docs-* с preview.ts', () => {
  expect(examples.length).toBeGreaterThan(0);
  for (const { name, dir } of examples) {
    expect(dir, name).toBe(`docs-${name}`);
    expect(names, name).toContain(dir);
    expect(existsSync(join(app(dir), 'preview.ts')), name).toBe(true);
  }
});

// filled из «Показать ещё»: сколько строк на странице, не зависит от того, где кончились прочитанные части, иначе чужая запись
// убирала бы строки с экрана
test('страница с отбором в коде: строк ровно столько, сколько просили, и ни одна не пропущена', async () => {
  const rows = Array.from({ length: 50 }, (_, i) => i + 1);
  const list = {
    // Курсор это номер последней прочитанной строки
    paginate: async ({ numItems, cursor, endCursor }: PaginationOptions) => {
      const start = Number(cursor ?? 0);
      const end = endCursor === undefined ? start + numItems : Number(endCursor);
      return { page: rows.slice(start, end), isDone: endCursor === undefined && end >= rows.length, continueCursor: String(end) };
    },
  } as OrderedQuery<number>;
  const fits = (n: number) => n % 3 !== 0;

  const pages: number[][] = [];
  const read = async (cursor: string | null): Promise<void> => {
    const { page, isDone, continueCursor } = await filled(list, { numItems: 5, cursor }, fits);
    // Та же страница с закреплённым концом: так её перечитывает экран, когда загрузил следующую
    const pinned = await filled(list, { numItems: 5, cursor, endCursor: continueCursor }, fits);
    expect(pinned).toEqual({ page, isDone: false, continueCursor });
    pages.push(page);
    if (!isDone) await read(continueCursor);
  };
  await read(null);
  expect(pages.flat()).toEqual(rows.filter(fits));
  expect(pages.map((page) => page.length)).toEqual([5, 5, 5, 5, 5, 5, 4]);
});
