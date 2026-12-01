import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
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

export function scaffold(dir: string, options: { name: string }): void {
  const files: [string, string][] = [];
  const walk = (src: string, dst: string) => {
    for (const f of readdirSync(src)) {
      if (statSync(join(src, f)).isDirectory()) walk(join(src, f), join(dst, f));
      else files.push([join(src, f), join(dst, RENAME[f] ?? f)]);
    }
  };
  walk(TEMPLATE_DIR, dir);
  const taken = files.filter(([, dst]) => existsSync(dst)).map(([, dst]) => relative(dir, dst));
  if (taken.length) throw new Error(`в папке ${dir} уже есть ${taken.join(', ')}`);
  const js = JSON.stringify(options.name).slice(1, -1);
  const html = options.name.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
  for (const [src, dst] of files) {
    mkdirSync(dirname(dst), { recursive: true });
    if (relative(TEMPLATE_DIR, src) === AGENTS) {
      writeFileSync(dst, `${agentsBlock()}\n${NOTES}`);
      continue;
    }
    writeFileSync(dst, readFileSync(src, 'utf8').replaceAll('__NAME__', dst.endsWith('.html') ? html : js));
  }
}
