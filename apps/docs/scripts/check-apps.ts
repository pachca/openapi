/**
 * Build gate for the «Приложения» pages: what they name exists in the code.
 *
 * The reference blocks are made from the code (generate-apps-reference.ts), the
 * prose around them is written by hand and names the same things. Checked here,
 * in the pages of content/guides/apps and the prompts they show:
 *   - every page is in the menu and every menu item is a page;
 *   - every reference block stands on exactly one page;
 *   - code in TypeScript comes from the compiled examples (<AppSource>);
 *   - commands, flags, members of `ctx`, API methods, hooks and the style variables of
 *     the components are real, and so are the flags of `npm create @pachca/app`;
 *   - every ready app taken with `--from <имя>` is in packages/create-app/examples.json;
 *   - the version of the CLI and of Node is the one the SDK asks for;
 *   - an icon of a card is in the icon map (a card shows nothing for an unknown one);
 *   - words the section does not use.
 */
import * as fs from 'fs';
import * as path from 'path';
import * as yaml from 'js-yaml';
import matter from 'gray-matter';
import { appSourceKey, appsTags } from '../lib/apps-reference';
import { APPS_SECTIONS } from '../lib/tabs-config';
import { OPTIONS as CREATE_OPTIONS } from '../../../packages/create-app/src/options';

const DOCS = path.resolve(__dirname, '..');
const PAGES = path.join(DOCS, 'content/guides/apps');
const SDK = path.resolve(DOCS, '../../packages/app-sdk');
const UI = path.resolve(DOCS, '../../packages/app-react/src/ui');

const { blocks, versions } = JSON.parse(
  fs.readFileSync(path.join(DOCS, 'data/apps-reference.json'), 'utf-8')
) as { blocks: Record<string, string>; versions: { cli: string; node: string[] } };
const texts = yaml.load(fs.readFileSync(path.join(DOCS, 'data/apps-reference.yaml'), 'utf-8')) as {
  commands: Record<string, unknown>;
  flags: Record<string, unknown>;
  ctx: Record<string, unknown>;
  exports: Record<string, { public: string[] }>;
};
const contract = JSON.parse(
  fs.readFileSync(path.join(SDK, 'contract/ctx.json'), 'utf-8')
) as Record<string, string[]>;
const ops = JSON.parse(
  fs.readFileSync(path.join(SDK, 'src/generated/ops.json'), 'utf-8')
) as Record<string, unknown>;
/** Ready apps of `npm create @pachca/app -- --from <имя>`. */
const examples = new Set(
  (
    JSON.parse(
      fs.readFileSync(path.resolve(DOCS, '../../packages/create-app/examples.json'), 'utf-8')
    ) as { name: string }[]
  ).map((e) => e.name)
);

const errors: string[] = [];

// ---- the menu ---------------------------------------------------------------

const files = fs.readdirSync(PAGES).filter((f) => f.endsWith('.mdx'));
const menu = APPS_SECTIONS.flatMap((s) => s.items.map((i) => path.basename(i.path)));
for (const f of files) {
  if (!menu.includes(f.slice(0, -4))) {
    errors.push(
      `content/guides/apps/${f}: нет в меню, добавьте в APPS_SECTIONS (lib/tabs-config.ts)`
    );
  }
}
for (const page of menu) {
  if (!files.includes(`${page}.mdx`)) errors.push(`lib/tabs-config.ts: нет страницы ${page}.mdx`);
}

// ---- pages and prompts ------------------------------------------------------

const hooks = new Set([
  ...texts.exports['@pachca/app-react'].public.filter((n) => n.startsWith('use')),
  ...(fs.readFileSync(path.join(UI, 'index.ts'), 'utf-8').match(/\buse[A-Z]\w+/g) ?? []),
]);
const REACT = new Set([
  ...['useState', 'useEffect', 'useMemo', 'useRef', 'useCallback'],
  ...['useNavigate', 'useParams', 'useSearch', 'useRouter'],
]);
const members: Record<string, Set<string>> = {
  db: new Set(contract['db.writer']),
  files: new Set(contract['files.writer']),
  scheduler: new Set(contract.scheduler),
  app: new Set(contract.app),
  actor: new Set(contract.actor),
};
const ctxTop = new Set(Object.keys(texts.ctx).map((k) => k.split('.')[0]));
const flags = new Set(Object.keys(texts.flags).map((f) => (f.length === 1 ? `-${f}` : `--${f}`)));
flags.add('-f').add('-h').add('-v');
/** A flag named on its own may also be one of `npm create @pachca/app`: `--from`, `--list`. */
const loneFlags = new Set([...flags, ...Object.keys(CREATE_OPTIONS).map((f) => `--${f}`)]);
/** Style variables of the components: `--pachca-primary` in the text is not a flag of a command. Declared or read with
 * `var(…)`: `--pachca-controls-*` are set by the components' script, the styles only read them. */
const variables = new Set(
  [
    ...fs
      .readFileSync(path.join(UI, 'css/00-tokens.css'), 'utf-8')
      .matchAll(/(--pachca-[a-z-]+)\s*[:,)]/g),
  ].map((m) => m[1])
);

/** Words of the section: what to write instead. */
const WORDS: [RegExp, string][] = [
  [/iframe/i, 'фрейм'],
  [/кастомн/i, 'приложение, без «кастомное»'],
  [/(?<![а-яё])бет[аеуы](?![а-яё])|бета-/i, 'раздел включают пространству по запросу'],
  [/(?<![а-яё])рамк[аеиу]/i, 'фрейм'],
  [/(?<![а-яё])апп[аыу]?(?![а-яё])|мини-приложени/i, 'приложение'],
  [/паблиш|запаблиш|опубликова(ть|ли|на) верси/i, 'загрузить версию'],
];

function commandsIn(text: string, at: string) {
  for (const m of text.matchAll(/pachca-app\s+([a-z][a-z-]*)((?:\s+[^`|&;\n]*)?)/g)) {
    if (!(m[1] in texts.commands)) errors.push(`${at}: команды pachca-app ${m[1]} нет`);
    for (const f of m[2].matchAll(/(?<=\s|^)(--?[a-z][a-z-]*)/g)) {
      if (!flags.has(f[1])) errors.push(`${at}: у pachca-app нет флага ${f[1]}`);
    }
  }
}

function ctxIn(codeText: string, at: string) {
  // `ctx.pachca.as(reporter)` has the same methods as `ctx.pachca.bot`: the bot in the brackets does not matter here
  const plain = codeText.replace(/\bctx\.pachca\.as\([^)]*\)/g, 'ctx.pachca.as');
  for (const m of plain.matchAll(
    /\bctx\.([A-Za-z]+)(?:\??\.([A-Za-z]+))?(?:\.([A-Za-z]+))?(?:\.([A-Za-z]+))?/g
  )) {
    const [, top, second, third, fourth] = m;
    if (!ctxTop.has(top)) errors.push(`${at}: в ctx нет ${top}`);
    else if (top === 'pachca') {
      if (second && !['bot', 'user', 'as'].includes(second))
        errors.push(`${at}: в ctx.pachca нет ${second}`);
      else if (third && fourth && !(`${third}.${fourth}` in ops)) {
        errors.push(`${at}: метода ${third}.${fourth} нет в ctx.pachca`);
      } else if (third && !fourth && !['uploadFile', 'saveFile'].includes(third)) {
        if (!Object.keys(ops).some((o) => o.startsWith(`${third}.`))) {
          errors.push(`${at}: раздела ${third} нет в ctx.pachca`);
        }
      }
    } else if (second && members[top] && !members[top].has(second)) {
      errors.push(`${at}: в ctx.${top} нет ${second}`);
    }
  }
}

function check(file: string, body: string, prompt = false) {
  let fenceLang: string | null = null;
  let mermaid = false;
  body.split('\n').forEach((line, i) => {
    const at = `${file}:${i + 1}`;
    const fence = /^\s*```(\w*)/.exec(line);
    if (fence) {
      fenceLang = fenceLang === null ? fence[1] || 'text' : null;
      if (fenceLang && /^(ts|tsx|typescript|js|jsx)$/.test(fenceLang)) {
        errors.push(`${at}: код на TypeScript берётся из собираемого примера через <AppSource>`);
      }
      return;
    }
    if (/<Mermaid/.test(line)) mermaid = true;
    commandsIn(line, at);
    for (const m of line.matchAll(/--from[ =]([a-z][\w-]*)/g)) {
      if (!examples.has(m[1].replace(/^docs-/, ''))) {
        errors.push(
          `${at}: примера ${m[1]} нет в packages/create-app/examples.json, есть: ${[...examples].join(', ')}`
        );
      }
    }
    ctxIn(line, at);
    for (const m of line.matchAll(/\b(use[A-Z]\w+)/g)) {
      if (!hooks.has(m[1]) && !REACT.has(m[1])) errors.push(`${at}: хука ${m[1]} нет`);
    }
    for (const m of line.matchAll(/(?<![\w.-])(20\d\d\.\d{1,2}\.\d+)(?![\w.-])/g)) {
      if (m[1] !== versions.cli) {
        errors.push(`${at}: версия ${m[1]}, а SDK просит CLI ${versions.cli}`);
      }
    }
    for (const m of line.matchAll(/Node(?:\.js)?\s+(\d+(?:\.\d+)+)/g)) {
      if (!versions.node.includes(m[1])) {
        errors.push(`${at}: Node ${m[1]}, а SDK просит ${versions.node.join(' или ')}`);
      }
    }
    if (fenceLang === null && !mermaid && !line.startsWith('related:')) {
      // A flag named on its own, without the command before it.
      for (const m of line.matchAll(/`(--[a-z][a-z-]*)[^`]*`/g)) {
        if (!loneFlags.has(m[1]) && !variables.has(m[1])) {
          errors.push(
            `${at}: у pachca-app и npm create нет флага ${m[1]}, в стилях компонентов нет переменной`
          );
        }
      }
      const prose = line.replace(/`[^`]*`/g, '');
      for (const [word, instead] of WORDS) {
        const m = word.exec(prose);
        if (m) errors.push(`${at}: «${m[0]}», пишите: ${instead}`);
      }
      if (/; /.test(prose)) errors.push(`${at}: точка с запятой в тексте, разбейте на предложения`);
      if (/, —/.test(prose)) errors.push(`${at}: запятая с тире, перестройте фразу`);
      if (!prompt && /^#{2,6} .*(`|—|→|\+)/.test(line)) {
        errors.push(`${at}: в заголовке нет кода, тире, стрелок и плюса`);
      }
    }
    if (/\/>\s*$/.test(line)) mermaid = false;
  });
}

const used = new Map<string, string[]>();
const iconMap = /const iconMap[^{]*\{([^}]*)\}/.exec(
  fs.readFileSync(path.join(DOCS, 'components/mdx/cards.tsx'), 'utf-8')
);
const cardIcons = new Set(iconMap?.[1].match(/\w+/g));

for (const f of files) {
  const raw = fs.readFileSync(path.join(PAGES, f), 'utf-8');
  const at = `content/guides/apps/${f}`;
  const { data } = matter(raw);
  if (!data.title || !data.description) errors.push(`${at}: нужны title и description`);
  check(at, raw);
  for (const [, icon] of raw.matchAll(/\sicon="([^"]+)"/g)) {
    if (!cardIcons.has(icon)) errors.push(`${at}: иконки ${icon} нет в components/mdx/cards.tsx`);
  }
  const tags = appsTags(raw);
  if ((raw.match(/<App(Ref|Source)\b/g) ?? []).length !== tags.length) {
    errors.push(`${at}: AppRef и AppSource стоят отдельной строкой, значения в двойных кавычках`);
  }
  for (const { tag, attrs } of tags) {
    const key = tag === 'AppRef' ? attrs.id : appSourceKey(attrs);
    if (!(key in blocks)) errors.push(`${at}: нет блока ${key}`);
    if (tag === 'AppRef') used.set(key, [...(used.get(key) ?? []), f]);
  }
}
for (const [key, pages] of used) {
  if (pages.length > 1) errors.push(`блок ${key} стоит на ${pages.join(' и ')}: у факта один дом`);
}
for (const key of Object.keys(blocks)) {
  if (!key.startsWith('source:') && !used.has(key)) {
    errors.push(`блок ${key} не стоит ни на одной странице раздела`);
  }
}

// The page «Компоненты» has no reference of each component: its table names every public component
// and function of @pachca/app-react/ui, and names nothing else in its first column.
const uiNames = [
  ...fs
    .readFileSync(path.join(UI, 'index.ts'), 'utf-8')
    .matchAll(/export\s+(type\s+)?\{([^}]*)\}/g),
]
  .filter((m) => !m[1])
  .flatMap((m) => m[2].split(','))
  .map((n) => n.trim())
  .filter((n) => n && !n.startsWith('type '))
  .map((n) => n.split(/\s+as\s+/).pop()!);
const componentsPage = fs.readFileSync(path.join(PAGES, 'components.mdx'), 'utf-8');
const written = componentsPage
  .split('\n')
  .filter((l) => l.startsWith('| `'))
  .flatMap((l) => [...l.split('|')[1].matchAll(/`([^`]+)`/g)].map((m) => m[1]));
// A function is written with brackets (`toast()`) and a component without: that is how a reader who
// does not write code tells what is put on the screen from what is called.
for (const name of written) {
  const called = name.endsWith('()');
  if (/^[a-z]/.test(name) && !called)
    errors.push(`components.mdx: \`${name}\` это функция, в таблице пишите \`${name}()\``);
  if (/^[A-Z]/.test(name) && called)
    errors.push(`components.mdx: \`${name}\` это компонент, в таблице пишите без скобок`);
}
const listed = new Set(written.map((name) => name.replace(/\(\)$/, '')));
for (const name of uiNames) {
  if (!listed.has(name)) errors.push(`components.mdx: в таблице компонентов нет \`${name}\``);
}
for (const name of listed) {
  if (!uiNames.includes(name))
    errors.push(`components.mdx: \`${name}\` нет в @pachca/app-react/ui`);
}

const PROMPTS = path.join(DOCS, 'content/prompts');
for (const f of fs.readdirSync(PROMPTS).filter((n) => n.startsWith('app-'))) {
  check(`content/prompts/${f}`, fs.readFileSync(path.join(PROMPTS, f), 'utf-8'), true);
}

if (errors.length > 0) {
  console.error(`✗ раздел «Приложения», мест: ${errors.length}\n  - ${errors.join('\n  - ')}`);
  process.exit(1);
}
console.log(`✓ раздел «Приложения»: страниц ${files.length}, блоков справочника ${used.size}`);
