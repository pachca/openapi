import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve, sep } from 'node:path';
import { appPath, walk } from './files.js';

/** Предел платформы на карты исходников одной версии. */
const MAPS_MAX_BYTES = 5 << 20;

/**
 * Убирает карты исходников фронта из `dist/static` в `dist/maps`: по ним журнал приложения называет файл и строку ошибки экрана,
 * а браузеру они не отдаются. В карте остаются пути и места, без текста исходников и имён.
 */
export function moveMaps(dir: string, dist: string, log: (m: string) => void, max = MAPS_MAX_BYTES): void {
  const staticDir = join(dist, 'static');
  const name = sourceName(dir);
  const maps = new Map<string, string>();
  let total = 0;
  for (const f of walk(staticDir)) {
    if (!f.endsWith('.js.map') || existsSync(join(dir, 'public', f))) continue; // карту из public/ положил автор
    const file = join(staticDir, f);
    const { version, sources, mappings } = JSON.parse(readFileSync(file, 'utf8')) as { version: number; sources: (string | null)[]; mappings: string };
    rmSync(file);
    const map = JSON.stringify({ version, sources: sources.map((s) => name(s)), names: [], mappings });
    maps.set(f, map);
    total += Buffer.byteLength(map);
  }
  if (total > max) {
    log(`карты исходников фронта больше ${max >> 20} МБ и не загружены: место ошибки экрана в журнале будет в собранном файле, а не в src/`);
    return;
  }
  for (const [f, map] of maps) {
    const file = join(dist, 'maps', f);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, map);
  }
}

/**
 * Файл приложения путём от его папки, остальное как файл библиотеки: такие места журнал пропускает. Папок компьютера автора в карте
 * не остаётся. На входе полные пути, их ставит `buildFront`.
 */
function sourceName(dir: string): (source: string | null) => string {
  const inside = appPath(dir);
  const libs = `${sep}node_modules${sep}`;
  return (source) => {
    if (!source || source.includes('\0')) return 'node_modules/vite';
    const abs = resolve(source);
    const lib = abs.lastIndexOf(libs);
    return inside(abs) ?? `node_modules/${lib < 0 ? basename(abs) : abs.slice(lib + libs.length).split(sep).join('/')}`;
  };
}
