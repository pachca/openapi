import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { expect, onTestFinished, test } from 'vitest';
import { moveMaps } from '../src/build/maps.ts';

function folder(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), 'app-maps-'));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
  for (const [f, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, f)), { recursive: true });
    writeFileSync(join(dir, f), text);
  }
  return dir;
}
const map = (sources: (string | null)[]) => JSON.stringify({ version: 3, file: 'index-a.js', sources, sourcesContent: sources.map(() => 'код'), names: ['save'], mappings: 'AAAA' });

test('карты: из статики в dist/maps, пути от папки приложения, без исходников и папок компьютера', () => {
  const dir = folder({
    'src/main.tsx': '',
    'public/vendor.js.map': '{}',
    'dist/static/vendor.js.map': '{}',
    'dist/static/index.html': '',
    'dist/static/assets/index-a.js': '',
  });
  const sources = [
    join(dir, 'src/main.tsx'), join(dir, '_generated/api.ts'), join(dir, 'node_modules/.bun/react@19.0.0/node_modules/react/index.js'),
    join(dir, '../ui/Button.tsx'), join(dir, 'dist/static/assets/\0vite/preload-helper.js'), null,
  ];
  writeFileSync(join(dir, 'dist/static/assets/index-a.js.map'), map(sources));
  const said: string[] = [];
  moveMaps(dir, join(dir, 'dist'), (m) => void said.push(m));
  expect(JSON.parse(readFileSync(join(dir, 'dist/maps/assets/index-a.js.map'), 'utf8'))).toEqual({
    version: 3,
    sources: ['src/main.tsx', 'node_modules/api.ts', 'node_modules/react/index.js', 'node_modules/Button.tsx', 'node_modules/vite', 'node_modules/vite'],
    names: [],
    mappings: 'AAAA',
  });
  expect(readdirSync(join(dir, 'dist/static/assets'))).toEqual(['index-a.js']);
  expect(existsSync(join(dir, 'dist/static/vendor.js.map'))).toBe(true); // карта автора из public/ остаётся файлом статики
  expect(existsSync(join(dir, 'dist/maps/vendor.js.map'))).toBe(false);
  expect(said).toEqual([]);
});

test('карты больше предела: сборка без них и предупреждение', () => {
  const dir = folder({ 'dist/static/assets/index-a.js.map': map(['/app/src/main.tsx']) });
  const said: string[] = [];
  moveMaps(dir, join(dir, 'dist'), (m) => void said.push(m), 10);
  expect(existsSync(join(dir, 'dist/maps'))).toBe(false);
  expect(readdirSync(join(dir, 'dist/static/assets'))).toEqual([]);
  expect(said).toEqual([expect.stringContaining('карты исходников фронта больше')]);
});
