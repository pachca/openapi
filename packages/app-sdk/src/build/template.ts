import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const TEMPLATE_DIR = fileURLToPath(new URL('../../template', import.meta.url));

const AGENTS = 'AGENTS.md';
const START = '<!-- pachca-app:start -->';
const END = '<!-- pachca-app:end -->';
const NOTES = `
## Заметки этого приложения

Текст между метками \`pachca-app\` выше обновляют \`npx pachca-app check\` и \`build\` из установленного \`@pachca/app-sdk\`,
правки в нём пропадут. Правила и договорённости этого приложения пишите здесь.
`;

function agentsBlock(): string {
  return `${START}\n${readFileSync(join(TEMPLATE_DIR, AGENTS), 'utf8').trimEnd()}\n${END}`;
}

/** Обновляет часть `AGENTS.md` папки между метками по установленному SDK; текст вне меток остаётся. */
export function syncAgents(dir: string): void {
  const path = join(dir, AGENTS);
  if (!existsSync(path)) return;
  const cur = readFileSync(path, 'utf8');
  const block = agentsBlock();
  const s = cur.indexOf(START);
  const e = cur.indexOf(END, s);
  const next = s >= 0 && e >= 0 ? cur.slice(0, s) + block + cur.slice(e + END.length) : `${block}\n\n${cur}`;
  if (next !== cur) writeFileSync(path, next);
}

// npm не публикует файл `.gitignore` из пакета, поэтому в шаблоне он без точки
const RENAME: Record<string, string> = { gitignore: '.gitignore' };

/** Что в папке приложения не код: сгенерированное, собранное, снимки и зависимости. */
const NOT_SOURCE = new Set(['_generated', 'dist', '.preview', 'node_modules']);
/** Файлы проекта из заготовки, которых может не быть в примере. */
const TSCONFIGS = ['tsconfig.json', 'server/tsconfig.json'];
/** Их кладут `create` и заготовка, из примера они не берутся. */
const OWN = new Set(['package.json', AGENTS]);

export interface ScaffoldOptions {
  /** Название приложения: `<title>` в `index.html`. */
  name: string;
  /**
   * Готовое приложение вместо заготовки: его файлы как есть (без `_generated`, `dist`, `.preview`, `node_modules` и файлов
   * с точки), а из заготовки только `.gitignore`, `AGENTS.md` и недостающие `tsconfig.json`.
   */
  example?: { dir: string; name: string };
}

/** Файлы папки относительными путями через `/`: без папок `NOT_SOURCE` и имён с точки, если `source`. */
function tree(root: string, source: boolean, rel = ''): string[] {
  const found: string[] = [];
  for (const f of readdirSync(join(root, rel)).sort()) {
    if (source && (NOT_SOURCE.has(f) || f.startsWith('.'))) continue;
    const p = rel ? `${rel}/${f}` : f;
    if (statSync(join(root, p)).isDirectory()) found.push(...tree(root, source, p));
    else found.push(p);
  }
  return found;
}

const escapeHtml = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

export function scaffold(dir: string, options: ScaffoldOptions): void {
  const { example } = options;
  const template = tree(TEMPLATE_DIR, false);
  // откуда, куда относительно папки приложения, из примера ли
  const files: [string, string, boolean][] = example
    ? [
        ...tree(example.dir, true)
          .filter((f) => !OWN.has(f))
          .map((f): [string, string, boolean] => [join(example.dir, f), f, true]),
        ...template
          .filter((f) => f === 'gitignore' || f === AGENTS || (TSCONFIGS.includes(f) && !existsSync(join(example.dir, f))))
          .map((f): [string, string, boolean] => [join(TEMPLATE_DIR, f), RENAME[f] ?? f, false]),
      ]
    : template.map((f) => [join(TEMPLATE_DIR, f), f.split('/').map((s) => RENAME[s] ?? s).join('/'), false]);
  const taken = files.filter(([, rel]) => existsSync(join(dir, rel))).map(([, rel]) => rel);
  if (taken.length) throw new Error(`в папке ${dir} уже есть ${taken.join(', ')}`);
  const js = JSON.stringify(options.name).slice(1, -1);
  const html = escapeHtml(options.name);
  // В примере название только в `<title>` экрана: корневого `index.html`, а без него `public/index.html`
  const page = ['index.html', 'public/index.html'].find((f) => files.some(([, rel, own]) => own && rel === f));
  for (const [src, rel, own] of files) {
    const dst = join(dir, rel);
    mkdirSync(dirname(dst), { recursive: true });
    if (rel === AGENTS) writeFileSync(dst, `${agentsBlock()}\n${NOTES}${example ? exampleNote(example.name) : ''}`);
    else if (own && rel === page) writeFileSync(dst, readFileSync(src, 'utf8').replace(/<title>[^<]*<\/title>/i, () => `<title>${html}</title>`));
    else if (own) copyFileSync(src, dst);
    else writeFileSync(dst, readFileSync(src, 'utf8').replaceAll('__NAME__', dst.endsWith('.html') ? html : js));
  }
}

const exampleNote = (name: string) => `
Начато с примера \`${name}\` (\`npm create @pachca/app@latest <папка> -- --from ${name}\`). Описание в \`manifest.ts\` пока от примера: впишите своё до первой загрузки. Примеры ответов для \`npx pachca-app preview\` в \`preview.ts\`.
`;
