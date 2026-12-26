import { build, check } from '@pachca/app-sdk/build';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';
import { app, copy, json } from './apps.js';
import { REPORTS, reportsContract } from './reports.js';

// Код страниц «Приложения» на dev.pachca.com берётся из этих приложений (<AppSource>): что не собирается, на страницу не попадёт.
const names = readdirSync(app('.')).filter((n) => n.startsWith('docs-'));
// Готовые приложения для `npm create @pachca/app -- --from`
const examples = JSON.parse(readFileSync(fileURLToPath(new URL('../../create-app/examples.json', import.meta.url)), 'utf8')) as { name: string; dir: string }[];

describe.concurrent('примеры документации', () => {
  test.each(names)('%s', async (name) => {
    const dir = copy(name, `docs-${name}`);
    const options = name === 'docs-app-calls' ? {
      loadContract: async (id: string) => {
        expect(id).toBe(REPORTS);
        return reportsContract('docs-reports-contract');
      },
    } : {};
    expect(await check(dir, options)).toEqual({ ok: true, problems: [] });
    await build(dir, { ...options, skipCheck: true, log: () => {} });
    if (name === 'docs-app-calls') {
      const { apps } = json(dir, 'app.json');
      expect(apps.reports.id).toBe(REPORTS);
      expect(apps.reports.functions['sales.month']).toMatchObject({ kind: 'query', returns: { type: 'object' } });
      // Итог задания ждут через ctx.job.call, поэтому контракт описывает и его.
      expect(apps.reports.functions['sales.refresh']).toMatchObject({ kind: 'job', returns: { type: 'object' } });
    }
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
