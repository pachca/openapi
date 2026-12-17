#!/usr/bin/env node
/**
 * Gate for the updates feed: every `content/updates/<date>.md`.
 *
 * An entry is written once per release, by the release PR (`release/<date>` into develop) or a
 * hotfix, and sums up everything since the last one (docs/releases.md). A task PR only fixes an
 * entry already there (a typo, a link, a method name): scripts/release-plan.mjs fails a task that
 * adds, removes or renames an entry or adds paragraphs to one, by taskFeedProblems below. This
 * check keeps the rules of docs/updates-format.md that a script can see.
 *
 * Errors (exit 1), on every entry:
 * - frontmatter with `date` and `title`, `date` equal to the file name; no `## …` headings and no
 *   `---` rules in the body (rule 1); a file of the folder that is not `.md`, which the site skips;
 * - a method link `[Name](METHOD /path)`: GET, POST, PUT or DELETE, an operation the spec has, no
 *   backticks in the text, and the text equal to the method's name on the site (rule 4); a method
 *   link inside code, which the site replaces there too;
 * - what a public text does not say, in the title too: a comparison of Pachca clients, internal
 *   task numbers and trackers, internal words (FORBIDDEN);
 * - the old behaviour and compatibility (rule 9): «Раньше …», «как и раньше», «обратно совместимо».
 *
 * Warnings (`!`, exit code unchanged), only on the entries added since the base, on all of them
 * with --all: a long entry or paragraph, more than two names in backticks (rule 5), packages in
 * the text (the release blocks show them), a column of more than 10 methods (rule 3), a method
 * page linked by its address instead of `[Name](METHOD /path)`. An entry already out is not
 * rewritten, so its warnings are not shown.
 *
 * The method name is the title of the method's page: `generateTitle` in lib/openapi/mapper.ts
 * (`summary`, else the first line of `description`), over the operations lib/openapi/parser.ts
 * reads. A link is read with the regexp of lib/openapi/resolve-links.ts, which renders it, its text
 * with line breaks taken as spaces, as the page shows it. The other checks skip code blocks and
 * inline code.
 *
 * Usage: node scripts/check-updates.mjs [--all] [--base <ref>] [--root <dir>]
 *   --base  the warnings take the entries added since the merge-base of this ref and HEAD,
 *           uncommitted ones included. Default: UPDATES_BASE, else origin/$GITHUB_BASE_REF in a
 *           pull request, else origin/develop. Without git or the ref there are no warnings; the
 *           errors are checked all the same
 *   --all   warnings on every entry
 *   --root  the checkout to read, the repository of this script by default
 * Tests: scripts/test-check-updates.mjs.
 */

import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import matter from 'gray-matter';
import yaml from 'js-yaml';

const ROOT = resolve(import.meta.dirname, '../../..');
export const UPDATES_DIR = 'apps/docs/content/updates';
const SPEC = 'packages/spec/openapi.yaml';

/**
 * Thresholds of the warnings, by the 86 entries up to December 2026 counted as here: words of the
 * text, without link addresses and without the method links, which rule 3 lists as long as needed.
 * An entry: median 67, 75% under 126; in November, the short summaries this feed aims at, median
 * 131 and 9 of 11 entries up to 180, while the long ones of October and December are 187–650. A
 * paragraph: median 20, 95% up to 54, and the 7 over 60 are all retellings of October–December.
 */
export const MAX_WORDS = 180;
export const MAX_PARAGRAPH_WORDS = 60;
export const MAX_CODE_NAMES = 2;
export const MAX_METHOD_COLUMN = 10;

/**
 * Methods of rule 4. The site renders PATCH too, but the API has no PATCH operation, so such a
 * link is a dead badge: it is taken only once the spec has a PATCH operation, and then checked
 * like the others.
 */
const METHODS = ['GET', 'POST', 'PUT', 'DELETE'];
const SITE_METHODS = [...METHODS, 'PATCH'];

const word = (pattern, flags = 'giu') =>
  new RegExp(`(?<![\\p{L}\\p{N}])(?:${pattern})(?![\\p{L}\\p{N}])`, flags);

/** What a public text of the feed does not say. */
const FORBIDDEN = [
  {
    pattern: word(
      '(?:веб|web)[- ]?(?:верси|клиент|интерфейс|приложени|version|client|interface)\\p{L}*|' +
        '(?:в|во|на)\\s+веб[еу]|браузерн\\p{L}*\\s+верси\\p{L}*'
    ),
    message:
      'клиенты Пачки в записи не сравнивают: напишите, где это видно («на компьютере», ' +
      '«в мобильном приложении»)',
  },
  {
    // The same prefixes as LEAKS in scripts/skills/generate.ts.
    pattern: word('(?:BAK|WEB|PRO|ST|SEC|DES|AGT|DEVP)-\\d+', 'gu'),
    message: 'номер внутренней задачи в открытом тексте: уберите его',
  },
  {
    pattern: word('Linear', 'gu'),
    message: 'внутренний трекер в открытом тексте: уберите',
  },
  {
    pattern: word('прод(?:а|е|у|ом)?|prod'),
    message: 'внутреннее слово: напишите, что изменение уже работает, или уберите',
  },
  {
    pattern: word('б[эе]кенд\\p{L}*|backend'),
    message: 'внутреннее слово: пишите «API» или «Пачка»',
  },
];

/**
 * Rule 9: a feed of news does not tell the old behaviour. «Раньше срока», «не раньше 10:00»,
 * «Раньше, чем…» and «Ранее созданные токены» (what the change applies to) are fine.
 */
const OLD_BEHAVIOUR = [
  {
    // «Раньше» or «Ранее» that starts a sentence or a list item.
    pattern:
      /(?:^|[.!?…][»"*_)]*\s+|^\s*(?:[-*+]|\d+[.)])\s+)((?:Раньше|Ранее)(?![\p{L}\p{N}])(?!,?\s+(?:срока|чем|времени)(?![\p{L}\p{N}]))(?!\s+\p{L}*(?:нн|вш|ющ|ущ|ащ|ящ)(?:ые|ый|ая|ое|ых|ым|ыми|ую|ой|ого|ому|ий|ие|их|им|ими|ее|его|ему|ей)(?![\p{L}\p{N}])))/gmu,
    message: 'прежнее поведение в записи не описывают (правило 9): оставьте, что появилось и зачем',
  },
  {
    pattern: word('как\\s+(?:и\\s+)?раньше'),
    message: 'прежнее поведение в записи не описывают (правило 9): опишите, как работает сейчас',
  },
  {
    pattern: word('обратн\\p{L}*\\s+совместим\\p{L}*'),
    message:
      'оговорки о совместимости в записи не пишут (правило 9): если совместимость неочевидна и ' +
      'важна, это нюанс для гайда',
  },
];

/** Packages the release blocks of the page show (docs/updates-format.md, «Пакеты»). */
const PACKAGES = [
  ['CLI', word('CLI', 'gu')],
  ['SDK', word('SDK', 'gu')],
  ['n8n', word('n8n', 'gu')],
  ['MCP', word('MCP', 'gu')],
  ['плагин', word('плагин\\p{L}*')],
  ['генератор', word('генератор\\p{L}*')],
];

/** The link of lib/openapi/resolve-links.ts, with any method word, to name a wrong one. */
const METHOD_LINK = /\[([^\]]+)\]\(([A-Za-z]+)\s+(\/[^)]+)\)/g;
/** The very regexp of lib/openapi/resolve-links.ts: what the site replaces, in code too. */
const SITE_LINK = /\[([^\]]+)\]\((GET|POST|PUT|DELETE|PATCH)\s+(\/[^)]+)\)/g;
/** Words a task may add to an entry already there, fixing it: a method name, a typo. */
export const MAX_TASK_GROWTH = 20;
/** A method page by its address, /api/<section>/<action>: the pages of content/api are one segment. */
const PAGE_LINK =
  /\[([^\]]+)\]\(((?:https:\/\/dev\.pachca\.com)?\/api\/[a-z0-9-]+\/[a-z0-9-]+)(?:#[^)\s]*)?\)/g;
const ANY_LINK = /\[([^\]]*)\]\([^)]*\)/g;
const CODE_SPAN = /(`+)((?:(?!\n\s*\n)[\s\S])+?)\1(?!`)/g;
const LIST_ITEM = /^\s{0,3}(?:[-*+]|\d+[.)])\s+/;

/** `n` with the Russian form of the noun: plural(5, 'слово', 'слова', 'слов') → «5 слов». */
export function plural(n, one, few, many) {
  const [d, dd] = [n % 10, n % 100];
  if (d === 1 && dd !== 11) return `${n} ${one}`;
  if (d >= 2 && d <= 4 && (dd < 12 || dd > 14)) return `${n} ${few}`;
  return `${n} ${many}`;
}

/** The page title of an operation, as `generateTitle` in lib/openapi/mapper.ts makes it. */
export function titleOf(operation, method, path) {
  if (operation.summary) return operation.summary;
  if (operation.description) return String(operation.description).split('\n')[0].trim();
  const id = operation.operationId || `${method}_${path}`;
  const parts = id.split('_');
  return (parts.length > 1 ? parts[1] : id).replace(/([A-Z])/g, ' $1').trim();
}

/** `METHOD /path` → title of the method's page, from the spec the site renders. */
export function loadOperations(specFile) {
  const spec = yaml.load(readFileSync(specFile, 'utf8'));
  const operations = new Map();
  for (const [path, item] of Object.entries(spec.paths ?? {})) {
    for (const [method, operation] of Object.entries(item ?? {})) {
      const upper = method.toUpperCase();
      if (!SITE_METHODS.includes(upper) || !operation || typeof operation !== 'object') continue;
      operations.set(`${upper} ${path}`, titleOf(operation, upper, path));
    }
  }
  return operations;
}

/** The text with the given ranges (sorted, apart) blanked out: same length, new lines kept. */
function blank(text, ranges) {
  let out = '';
  let at = 0;
  for (const [start, end] of ranges) {
    if (start < at) continue;
    out += text.slice(at, start) + text.slice(start, end).replace(/[^\n]/g, ' ');
    at = end;
  }
  return out + text.slice(at);
}

/** Ranges of the fenced code blocks, fences included. */
function fenceRanges(text) {
  const ranges = [];
  let fence = null;
  let start = 0;
  let offset = 0;
  for (const line of text.split('\n')) {
    const opening = line.match(/^\s{0,3}(`{3,}|~{3,})/);
    if (opening && !fence) {
      fence = opening[1];
      start = offset;
    } else if (fence && line.trim().startsWith(fence)) {
      ranges.push([start, offset + line.length]);
      fence = null;
    }
    offset += line.length + 1;
  }
  if (fence) ranges.push([start, text.length]);
  return ranges;
}

const rangesOf = (regexp, text) =>
  [...text.matchAll(regexp)].map((m) => [m.index, m.index + m[0].length]);
const inside = (index, ranges) => ranges.some(([start, end]) => index >= start && index < end);

/** Words a reader reads: link texts without the addresses, code without its backticks. */
export function countWords(markdown) {
  return markdown
    .replace(ANY_LINK, '$1')
    .split(/\s+/)
    .filter((token) => /[\p{L}\p{N}]/u.test(token)).length;
}

/** Paragraphs and list items of the lines: `{ line, end, text, item }`, line indexes. */
function blocks(lines) {
  const out = [];
  let current = null;
  lines.forEach((line, index) => {
    if (!line.trim()) {
      current = null;
      return;
    }
    const item = LIST_ITEM.test(line);
    if (!current || item) {
      current = { line: index, end: index, text: line, item };
      out.push(current);
    } else {
      current.text += `\n${line}`;
      current.end = index;
    }
  });
  return out;
}

/**
 * Errors and warnings of one entry. `file` is its path from the repository root, `text` its
 * content, `operations` the map of loadOperations. No warnings unless `warnings`.
 * Returns `{ file, title, date, words, blocks, errors, warnings }`: `blocks` counts paragraphs
 * and list items, each problem is `{ line, message }`.
 */
export function checkEntry({ file, text }, { operations, warnings: warnOn = true }) {
  const errors = [];
  const warnings = [];
  const error = (line, message) => errors.push({ line, message });
  const warn = (line, message) => warnOn && warnings.push({ line, message });
  const lines = text.split('\n');

  // Frontmatter, read by gray-matter as lib/updates-parser.ts reads it.
  let bodyStart = 0;
  let title = null;
  let titleLine = 1;
  const date = basename(file).replace(/\.md$/, '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    error(1, `имя файла — дата записи, ГГГГ-ММ-ДД.md, а не ${basename(file)}`);
  }
  if (!/^---\s*$/.test(lines[0] ?? '')) {
    error(1, `нет frontmatter: в начале файла строки ---, date: '${date}', title: '…' и снова ---`);
  } else {
    const end = lines.findIndex((line, i) => i > 0 && /^---\s*$/.test(line));
    bodyStart = end === -1 ? lines.length : end + 1;
    let data = {};
    try {
      data = matter(text).data;
    } catch (e) {
      error(1, `frontmatter не читается: ${e.message.split('\n')[0]}`);
    }
    const lineOf = (key) =>
      lines.findIndex((line, i) => i < bodyStart && line.startsWith(`${key}:`)) + 1 || 1;
    if (data.date === undefined || data.date === null || data.date === '') {
      error(1, `нет date во frontmatter: date: '${date}'`);
    } else {
      // An unquoted date is a Date for js-yaml: lib/updates-parser.ts reads it the same way.
      const given =
        data.date instanceof Date ? data.date.toISOString().slice(0, 10) : String(data.date);
      if (given !== date) {
        error(lineOf('date'), `date '${given}' не совпадает с именем файла: date: '${date}'`);
      }
    }
    if (!data.title || !String(data.title).trim()) {
      error(1, 'нет title во frontmatter: заголовок записи о главном изменении');
    } else {
      title = String(data.title);
      titleLine = lineOf('title');
    }
  }

  // The body without code blocks: below, only prose is read.
  const body = lines.slice(bodyStart).join('\n');
  const prose = blank(body, fenceRanges(body));
  const proseLines = prose.split('\n');
  const codeSpans = rangesOf(CODE_SPAN, prose);
  const lineAt = (index) => bodyStart + prose.slice(0, index).split('\n').length;

  proseLines.forEach((line, i) => {
    const at = bodyStart + i + 1;
    if (/^\s{0,3}#{1,6}(\s|$)/.test(line)) {
      error(
        at,
        'заголовок в теле: заголовок записи — title во frontmatter, части делят абзацы (правило 1)'
      );
    } else if (/^\s{0,3}([-*_])(\s*\1){2,}\s*$/.test(line)) {
      error(at, 'разделитель --- в теле: части записи делят абзацы и «Ещё изменения:» (правило 1)');
    } else if (/^\s{0,3}=+\s*$/.test(line) && proseLines[i - 1]?.trim()) {
      error(at, 'строка === делает заголовок из строки над ней: уберите её (правило 1)');
    }
  });

  // resolve-links.ts replaces a method link everywhere, inline code and code blocks included:
  // the reader would see the markup it makes instead of the code.
  const inCode = (at, found) =>
    error(
      at,
      `${found}: ссылку на метод сайт заменяет и внутри кода, и код покажет не то, что написано: ` +
        'уберите её из кода или запишите без скобок'
    );
  for (const m of prose.matchAll(SITE_LINK)) {
    if (inside(m.index, codeSpans)) inCode(lineAt(m.index), m[0]);
  }
  for (const [start, end] of fenceRanges(body)) {
    for (const m of body.slice(start, end).matchAll(SITE_LINK)) {
      inCode(lineAt(start + m.index), m[0]);
    }
  }

  const methodsInSpec = new Set([...operations.keys()].map((key) => key.split(' ')[0]));
  for (const m of prose.matchAll(METHOD_LINK)) {
    if (inside(m.index, codeSpans)) continue;
    const [, label, method, path] = m;
    // The page shows a line break of the text as a space.
    const text = label.replace(/\s+/g, ' ').trim();
    const at = lineAt(m.index);
    // resolve-links.ts turns `[Текст](GET /guides/…)` into an ordinary link to the guide.
    if (SITE_METHODS.includes(method) && path.startsWith('/guides/')) {
      warn(at, `метод перед адресом гайда сайт отбрасывает: пишите [${text}](${path})`);
      continue;
    }
    if (!METHODS.includes(method) && !(method === 'PATCH' && methodsInSpec.has('PATCH'))) {
      error(
        at,
        `${method} ${path}: в ссылке на метод GET, POST, PUT или DELETE заглавными, как на странице метода (правило 4)`
      );
      continue;
    }
    const name = operations.get(`${method} ${path}`);
    if (name === undefined) {
      error(
        at,
        `${method} ${path}: такого метода нет в спеке, сверьте метод и путь со страницей метода`
      );
    } else if (text.includes('`')) {
      error(
        at,
        `код в тексте ссылки на метод: бейдж метода сайт рисует сам, пишите [${name}](${method} ${path}) (правило 4)`
      );
    } else if (text !== name) {
      error(
        at,
        `«${text}» — не название метода: пишите [${name}](${method} ${path}), название без склонения ` +
          '(правило 4)'
      );
    }
  }

  // The title is public text too: one line, without code.
  const titleText = title ? title.replace(/\s+/g, ' ') : '';
  for (const { pattern, message } of [...FORBIDDEN, ...OLD_BEHAVIOUR]) {
    for (const m of prose.matchAll(pattern)) {
      const found = m[1] ?? m[0];
      const index = m.index + m[0].lastIndexOf(found);
      if (inside(index, codeSpans)) continue;
      error(lineAt(index), `«${found.replace(/\s+/g, ' ')}» — ${message}`);
    }
    for (const m of titleText.matchAll(pattern)) {
      error(titleLine, `«${(m[1] ?? m[0]).replace(/\s+/g, ' ')}» в title — ${message}`);
    }
  }

  // The method links are left out: a list of methods is as long as the change (rule 3).
  const proseWords = (t) => countWords(t.replace(METHOD_LINK, ''));
  const words = proseWords(prose);
  const parts = blocks(proseLines);
  if (!warnOn) return { file, title, date, words, blocks: parts.length, errors, warnings };

  if (words > MAX_WORDS) {
    warn(
      1,
      `в записи ${plural(words, 'слово', 'слова', 'слов')}, больше ${MAX_WORDS}: запись — короткая сводка, ` +
        'одно-два предложения на изменение, подробности в гайде, имена полей на странице метода'
    );
  }
  for (const block of parts) {
    const n = proseWords(block.text);
    if (n > MAX_PARAGRAPH_WORDS) {
      warn(
        bodyStart + block.line + 1,
        `в ${block.item ? 'пункте' : 'абзаце'} ${plural(n, 'слово', 'слова', 'слов')}, больше ` +
          `${MAX_PARAGRAPH_WORDS}: оставьте, что появилось и зачем, остальное в гайд`
      );
    }
  }

  const names = [];
  for (const [start, end] of codeSpans) {
    const name = prose
      .slice(start, end)
      .replace(/^`+|`+$/g, '')
      .trim();
    if (!names.some((n) => n.name === name)) names.push({ name, index: start });
  }
  if (names.length > MAX_CODE_NAMES) {
    const shown = names.slice(0, 4).map((n) => `\`${n.name}\``);
    warn(
      lineAt(names[MAX_CODE_NAMES].index),
      `в обратных кавычках ${plural(names.length, 'имя', 'имени', 'имён')} (${shown.join(', ')}` +
        `${names.length > 4 ? ', …' : ''}): имена полей и параметров видны на странице метода, ` +
        `в записи не больше ${MAX_CODE_NAMES} (правило 5)`
    );
  }

  // Packages: words of the text itself, without code and links (a guide may be called «CLI»).
  const plainText = blank(
    prose,
    [...codeSpans, ...rangesOf(ANY_LINK, prose)].sort((a, b) => a[0] - b[0])
  );
  for (const [label, pattern] of PACKAGES) {
    if (title && new RegExp(pattern.source, pattern.flags.replace('g', '')).test(title)) continue;
    const m = plainText.matchAll(pattern).next().value;
    if (!m) continue;
    warn(
      lineAt(m.index),
      `${label} в тексте: что вышло в пакетах, страница показывает блоками выпусков из ` +
        'releases.json, запись это не пересказывает. Если пакет — главная новость, он в title'
    );
  }

  // A column of methods: list items with a method link in a row, blank lines between them too.
  let run = null;
  const flush = () => {
    if (run && run.count > MAX_METHOD_COLUMN) {
      warn(
        bodyStart + run.line + 1,
        `столбик из ${plural(run.count, 'метода', 'методов', 'методов')}: больше ${MAX_METHOD_COLUMN} ` +
          'пишут одним абзацем через запятую (правило 3)'
      );
    }
    run = null;
  };
  for (const block of parts) {
    if (block.item && /\[[^\]]+\]\([A-Z]+\s+\//.test(block.text)) {
      const goesOn = run && proseLines.slice(run.end + 1, block.line).every((l) => !l.trim());
      if (!goesOn) {
        flush();
        run = { line: block.line, count: 0 };
      }
      run.count++;
      run.end = block.end;
    } else flush();
  }
  flush();

  for (const m of prose.matchAll(PAGE_LINK)) {
    if (inside(m.index, codeSpans)) continue;
    const text = m[1].trim();
    const found = [...operations].filter(([, name]) => name === text).map(([key]) => key);
    warn(
      lineAt(m.index),
      `страница метода обычной ссылкой (${m[2]}): пишите ` +
        (found.length === 1
          ? `[${text}](${found[0]})`
          : '[Название](METHOD /path), название и путь — на странице метода')
    );
  }

  return { file, title, date, words, blocks: parts.length, errors, warnings };
}

const git = (args, cwd) =>
  execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    maxBuffer: 64 * 1024 * 1024,
  });

/** The ref the warnings start from (see the header). */
export function baseRef(argv = process.argv, env = process.env) {
  const i = argv.indexOf('--base');
  if (i !== -1 && argv[i + 1]) return argv[i + 1];
  if (env.UPDATES_BASE) return env.UPDATES_BASE;
  if (env.GITHUB_BASE_REF) return `origin/${env.GITHUB_BASE_REF}`;
  return 'origin/develop';
}

/**
 * Entries added since the merge-base of `ref` and HEAD, uncommitted and untracked files included,
 * a renamed one among them (a new date): `{ files }`, paths from the repository root, or
 * `{ reason }` when git cannot tell. A changed entry is one already out: a task fixes a typo in it
 * and does not rewrite it, so the warnings leave it alone.
 */
export function addedEntries(root, ref) {
  try {
    const base = git(['merge-base', ref, 'HEAD'], root).trim();
    const added = git(
      ['diff', '--name-only', '--diff-filter=A', '--no-renames', '-z', base, '--', UPDATES_DIR],
      root
    );
    const untracked = git(
      ['ls-files', '--others', '--exclude-standard', '-z', '--', UPDATES_DIR],
      root
    );
    const files = `${added}\0${untracked}`.split('\0').filter((f) => f.endsWith('.md'));
    return { files: new Set(files) };
  } catch {
    return { reason: `git не нашёл общую базу с ${ref}` };
  }
}

/**
 * Files of the feed folder from commit `base` to commit `head`, a rename taken as a removal and
 * an addition (a renamed entry is a new date): `[{ change: 'added'|'changed'|'removed', file }]`.
 * For scripts/release-plan.mjs, which knows the route of the change.
 */
export function entriesBetween(root, base, head) {
  const out = git(
    ['diff', '--name-status', '--no-renames', '-z', base, head, '--', UPDATES_DIR],
    root
  ).split('\0');
  const changes = { A: 'added', M: 'changed', D: 'removed', T: 'changed' };
  const entries = [];
  for (let i = 0; i + 1 < out.length; i += 2) {
    entries.push({ change: changes[out[i]] ?? 'changed', file: out[i + 1] });
  }
  return entries.sort((a, b) => a.file.localeCompare(b.file));
}

/** The renames git finds among the files of the feed folder from `base` to `head`: `[{ from, to }]`. */
export function renamesBetween(root, base, head) {
  const out = git(['diff', '--name-status', '-M', '-z', base, head, '--', UPDATES_DIR], root).split(
    '\0'
  );
  const renames = [];
  for (let i = 0; i < out.length; ) {
    const status = out[i];
    if (!status) break;
    if (/^[RC]/.test(status)) {
      if (status.startsWith('R')) renames.push({ from: out[i + 1], to: out[i + 2] });
      i += 3;
    } else i += 2;
  }
  return renames;
}

/**
 * What a task (a PR into develop) may not do to the feed: the release PR or a hotfix writes an
 * entry, the task tells its change in the description of its PR. It may fix an entry already
 * there (a typo, a link, a method name), but not add, remove or rename one, nor add paragraphs,
 * list items or more than MAX_TASK_GROWTH words to one: that is news of the task under a date
 * already out. `entries` come from entriesBetween, `renames` from renamesBetween, `textAt(side,
 * file)` gives the text of a file at 'base' or 'head', `baseRef` names the base in the advice.
 * Returns `[{ file, message }]`, by file.
 */
export function taskFeedProblems({ entries, renames = [], textAt, baseRef = 'origin/develop' }) {
  const problems = [];
  const renamed = new Set(renames.flatMap(({ from, to }) => [from, to]));
  for (const { from, to } of renames) {
    problems.push({
      file: to,
      message:
        `переименование записи \`${from}\`, которая уже есть в ленте: дату записи меняет только ` +
        `релизный PR или hotfix. Верните имя, \`mv ${to} ${from}\`, и \`date\` во frontmatter`,
    });
  }
  const measure = (side, file) =>
    checkEntry({ file, text: textAt(side, file) }, { operations: new Map(), warnings: false });
  for (const { change, file } of entries) {
    if (renamed.has(file)) continue;
    if (change === 'added') {
      problems.push({
        file,
        message:
          'запись в ленту пишет релизный PR (`release/<дата>` в `develop`) или hotfix, а не PR ' +
          'задачи. Опишите изменение для пользователя в описании PR и удалите файл (если он уже ' +
          `в коммите — \`git rm ${file}\`)`,
      });
    } else if (change === 'removed') {
      problems.push({
        file,
        message:
          'запись уже есть в ленте: удалить её может только релизный PR или hotfix. Верните ' +
          `файл: \`git checkout ${baseRef} -- ${file}\``,
      });
    } else if (file.endsWith('.md')) {
      const [before, after] = [measure('base', file), measure('head', file)];
      const more = [];
      if (after.blocks > before.blocks) {
        more.push(`абзацев и пунктов ${before.blocks} → ${after.blocks}`);
      }
      if (after.words - before.words > MAX_TASK_GROWTH) {
        more.push(`слов ${before.words} → ${after.words}`);
      }
      if (more.length) {
        problems.push({
          file,
          message:
            `в записи, которая уже есть в ленте, стало больше: ${more.join(', ')}. Новость ` +
            'задачи — в описание PR, её запишет релизный PR. В записи, которая уже есть, правят ' +
            'опечатку, ссылку, название метода',
        });
      }
    }
  }
  return problems.sort((a, b) => a.file.localeCompare(b.file));
}

/**
 * The pull requests of a list of commits, each its subject and, after a new line, its body: a
 * squash merge ends the subject with `(#N)`, a merge commit says `Merge pull request #N from …`
 * and has the title of the pull request as the first line of its body. `[{ number, title }]`,
 * `number` null for a commit that names none (one made in the release branch itself).
 */
export function pullRequests(commits) {
  return commits
    .map((commit) => commit.trim())
    .filter(Boolean)
    .map((commit) => {
      const [subject, ...body] = commit.split('\n');
      const squash = /^(.*?)\s*\(#(\d+)\)\s*$/.exec(subject);
      if (squash) return { number: Number(squash[2]), title: squash[1] };
      const merge = /^Merge pull request #(\d+) from \S+/.exec(subject);
      const first = body.map((line) => line.trim()).find(Boolean);
      if (merge) return { number: Number(merge[1]), title: first ?? subject };
      return { number: null, title: subject };
    });
}

/**
 * Checks the entries of a checkout. `root` is its root, `files` paths from it (every entry when
 * not given), `warnOn` the paths to warn on (every one when not given). Throws without the spec.
 * A file of the folder that is not `.md` is an error: lib/updates-parser.ts skips it.
 */
export function checkUpdates({ root = ROOT, files, warnOn } = {}) {
  const all = readdirSync(join(root, UPDATES_DIR), { withFileTypes: true }).filter((e) =>
    e.isFile()
  );
  const list =
    files ?? all.filter((e) => e.name.endsWith('.md')).map((e) => `${UPDATES_DIR}/${e.name}`);
  const specFile = join(root, SPEC);
  if (!existsSync(specFile)) {
    throw new Error(`нет ${SPEC}: соберите спеку, npx turbo run generate --filter=@pachca/spec`);
  }
  const operations = loadOperations(specFile);
  const stray = all
    .filter((e) => !e.name.endsWith('.md') && !e.name.startsWith('.'))
    .map((e) => ({
      file: `${UPDATES_DIR}/${e.name}`,
      title: null,
      date: null,
      words: 0,
      errors: [{ line: 1, message: 'сайт читает только файлы .md: назовите запись ГГГГ-ММ-ДД.md' }],
      warnings: [],
    }));
  return [
    ...stray,
    ...[...list]
      .sort()
      .filter((file) => existsSync(join(root, file)))
      .map((file) =>
        checkEntry(
          { file, text: readFileSync(join(root, file), 'utf8') },
          { operations, warnings: !warnOn || warnOn.has(file) }
        )
      ),
  ];
}

/** `✗ path:line: …` for the errors, then `! path:line: …` for the warnings, by line in a file. */
export function formatResults(results) {
  const lines = (sign, file, problems) =>
    [...problems]
      .sort((a, b) => a.line - b.line)
      .map((p) => `${sign} ${file}:${p.line}: ${p.message}`);
  return [
    ...results.flatMap((r) => lines('✗', r.file, r.errors)),
    ...results.flatMap((r) => lines('!', r.file, r.warnings)),
  ];
}

function main() {
  const all = process.argv.includes('--all');
  const i = process.argv.indexOf('--root');
  const root = i !== -1 && process.argv[i + 1] ? resolve(process.argv[i + 1]) : ROOT;
  const ref = baseRef();
  const added = all ? null : addedEntries(root, ref);
  let results;
  try {
    results = checkUpdates({ root, warnOn: all ? undefined : (added.files ?? new Set()) });
  } catch (e) {
    console.error(`✗ ${e.message}`);
    process.exit(1);
  }
  for (const line of formatResults(results)) {
    if (line.startsWith('✗')) console.error(line);
    else console.log(line);
  }
  const errors = results.reduce((n, r) => n + r.errors.length, 0);
  const warnings = results.reduce((n, r) => n + r.warnings.length, 0);
  const scope = all
    ? 'во всех записях (--all)'
    : added.files
      ? `в записях, добавленных с ${ref} (${added.files.size}); во всех — с --all`
      : `не проверялись: ${added.reason}`;
  if (errors > 0) {
    console.error(
      `\n✗ записи обновлений: ${results.length}, ошибок ${errors}. Предупреждений ${warnings} — ${scope}.\n` +
        '  Правила — docs/updates-format.md. Ошибки роняют проверку, предупреждения нет.'
    );
    process.exit(1);
  }
  console.log(
    `✓ записи обновлений: ${results.length}, ошибок нет. Предупреждений ${warnings} — ${scope}`
  );
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
