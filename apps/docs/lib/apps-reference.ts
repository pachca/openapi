/**
 * Reference blocks and code of the «Приложения» pages.
 *
 * data/apps-reference.json is made by scripts/generate-apps-reference.ts from the
 * code of packages/app-sdk and packages/app-react, the example apps of
 * packages/app-tests and the texts in data/apps-reference.yaml. A page names a
 * block, and expandAppsReference() puts its Markdown in place of the tag:
 *
 *   <AppRef id="exit-codes" />
 *   <AppSource app="docs-data" file="server/notes.ts" symbol="add" />
 *
 * It runs where a page is read (content-loader.ts, search/indexer.ts), so the
 * page, its .md twin, llms-full.txt and the search index get the same Markdown,
 * and neither tag needs a React component or a handler in mdx-expander.ts.
 */
import * as fs from 'fs';
import * as path from 'path';

interface AppsReference {
  blocks: Record<string, string>;
}

const FILE = path.join(process.cwd(), 'data', 'apps-reference.json');

let cached: { mtime: number; data: AppsReference } | null = null;

/** Throws when the file is missing: a page without its reference must not build. */
export function loadAppsReference(): AppsReference {
  if (!fs.existsSync(FILE)) {
    throw new Error(
      `${FILE} not found: run \`npx turbo run generate-apps-reference --filter=@pachca/docs\` first`
    );
  }
  const mtime = fs.statSync(FILE).mtimeMs;
  if (cached?.mtime !== mtime) {
    cached = { mtime, data: JSON.parse(fs.readFileSync(FILE, 'utf-8')) as AppsReference };
  }
  return cached.data;
}

/** A tag alone on its line. Attributes are plain strings. */
const TAG = /^[ \t]*<(AppRef|AppSource)((?:\s+[a-z]+="[^"]*")+)\s*\/>[ \t]*$/gm;

/** Key of a code block in the reference, as the generator writes it. */
export function appSourceKey(attrs: Record<string, string>): string {
  const part = attrs.symbol ?? (attrs.region ? `region ${attrs.region}` : '');
  const key = `source:${attrs.app}/${attrs.file}${part ? `#${part}` : ''}`;
  const options = [attrs.imports === 'no' ? 'no imports' : '', attrs.title ?? ''].filter(Boolean);
  return options.length > 0 ? `${key} (${options.join(', ')})` : key;
}

export function appsTags(
  content: string
): { tag: string; attrs: Record<string, string>; raw: string }[] {
  return [...content.matchAll(TAG)].map((m) => ({
    tag: m[1],
    attrs: Object.fromEntries([...m[2].matchAll(/([a-z]+)="([^"]*)"/g)].map((a) => [a[1], a[2]])),
    raw: m[0],
  }));
}

/** Replace every reference tag of a page with its Markdown. */
export function expandAppsReference(content: string): string {
  if (!content.includes('<AppRef') && !content.includes('<AppSource')) return content;
  const { blocks } = loadAppsReference();
  return content.replace(TAG, (raw) => {
    const [{ tag, attrs }] = appsTags(raw);
    const key = tag === 'AppRef' ? attrs.id : appSourceKey(attrs);
    const block = blocks[key];
    if (block === undefined)
      throw new Error(`apps reference has no block «${key}» (${raw.trim()})`);
    // A tag inside a <Step> is indented: the block keeps the indent, or the rest of
    // the step would read as a code block once the common indent is taken off.
    const indent = /^[ \t]*/.exec(raw)![0];
    return indent ? block.replace(/^(?=.)/gm, indent) : block;
  });
}
