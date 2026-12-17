#!/usr/bin/env node
//
// Release gate: a published product's build changed ↔ a release is declared.
//
// Generated outputs (the TypeScript, Python and C# SDK, the CLI commands, the
// MCP manifest copies) are not in git, so the diff of committed
// files cannot tell whether a change touches a product: a spec change alone
// changes no committed file of the CLI, yet changes the CLI that gets
// published. This script compares what each product is built from instead:
//
//   1. Check out the base and the head commit in two temporary worktrees.
//   2. In each: `bun install --frozen-lockfile`, then regenerate every output
//      (scripts/lib/regenerate.mjs, without the docs site).
//   3. Per product (scripts/lib/products.mjs): hash its tracked files and all
//      its outputs on disk, kept in git or not (its entries in
//      scripts/lib/generated.mjs, the list of generated paths), after
//      regeneration ("build"), leaving out its
//      changelogs and version fields, which declare a release rather than
//      change the code. The hash of the committed files before regeneration
//      ("committed") is shown for reference only: a committed output that
//      drifted from its generator is check-generated-sync's concern.
//   4. Decide whether the change declares a release, by the product's top
//      entry in releases.json, the version the publish gate ships: a top
//      version the base does not have declares one. The base's top version
//      declares one only for a product on npm, while npm does not have it yet
//      (an earlier publish failed, or the package waits for its first
//      publish): the change then goes out with it. The plugin has no registry
//      and hosts take it from main, so its versions in main are out. A line
//      added to an entry the base has, a moved date and a backfilled entry
//      declare nothing: a changed build under a version that is out would
//      never reach users.
//      A declared pre-release X.Y.Z-beta.N of a product the publish gate takes
//      pre-releases of (`prereleases` in products.mjs) needs no build change:
//      it tries the publishing.
//
// Fails when a product's build changed without a release declared, or a
// release is declared without a build change, or npm did not answer when it
// had to be asked (fail closed: rerun). Also fails, on the head, when an
// untracked file under a product is neither one of its not-in-git outputs nor
// build noise (a new output missing from the list would otherwise go unseen),
// or when .gitignore covers a tracked file inside an output path (a
// hand-written file there would then be left out of git by accident).
// scripts/check-generated-list.mjs checks the rest of the list on the current
// checkout: .gitignore, .gitattributes, .dockerignore and the turbo outputs.
//
// The report is a table plus the changed files of each product (up to 20).
// Then what users get, which a pull request diff does not show because none of
// it is in git (scripts/lib/surface.mjs reads it from both regenerated
// checkouts): the operations, schemas and MCP tools that the spec and the
// manifest add, change or remove; the CLI commands, with the changed flags
// and args named; the methods, with their signatures, and the types of the
// TypeScript SDK; the operations of the n8n node; the docs pages whose source
// changed. Each list stops at 40 lines and says how many more there are. The
// report goes to stdout and, in GitHub Actions, to the job summary. A rebuilt
// bun.lock that changes what a generator writes changes the build too, and
// needs a release like any other change.
//
// The updates feed (apps/docs/content/updates) gets one entry per release,
// written by the release PR or a hotfix (docs/releases.md). So a task fails
// when it adds, removes or renames an entry there, or adds paragraphs, list
// items or more than a few words to one (taskFeedProblems in
// apps/docs/scripts/check-updates.mjs): what changed for users goes into the
// description of its pull request, and fixing an entry already there (a typo,
// a link, a method name) is fine. The plan of a release or hotfix pull request
// (not promote, not a run with --head) gets the section «Для записи в ленту»,
// the material for its entry: the pull requests merged since the base, the
// products whose build changed, and the entries added or changed since the
// base, with their words and the problems check-updates finds; the warnings
// only on the entry of this release, an added one or one dated as its
// releases or today (a hotfix adds to the entry of a release of the same day).
// It warns, without failing, when the release changes what users see and has
// no entry (the site then shows the release blocks of the date without a
// title or text, which a release with nothing to tell needs), when it has more
// than one, and when the date of the entry is not the date of the releases it
// declares.
//
// Usage: node scripts/release-plan.mjs [--base <ref>] [--head <ref>] [--keep <dir>]
//   --base  origin/main by default; the plan starts from the merge-base of it
//           and the head. `--base HEAD` regenerates the same commit twice:
//           every row must then be "—" (the generators are deterministic)
//   --head  defaults to HEAD. Outside CI, uncommitted changes and new files
//           that are not ignored count too: the plan then reads a temporary
//           commit of the working tree on top of HEAD, so it can run before
//           the commit, as the standard loop in AGENTS.md has it
//   --keep  copy each product's files and the spec, its English version and
//           the manifest after regeneration to <dir>/base and <dir>/head, to
//           read the generated diff with `diff -r`
//   --strict  accepted for compatibility: the gate always fails on a mismatch
//   --task  a task PR into develop: builds may change and go out with the next
//           release, but no release may be declared (versions go into the
//           release PR). The default checks a release: every changed build
//           declared, nothing else
//   --auto  pick the base and the rule by the route of the current branch
//           (scripts/lib/route.mjs): hotfix/* and release/* against
//           origin/main, any other branch against origin/develop as a task,
//           back-merge/* none. Before develop exists, every branch is checked
//           against origin/main as a release. `bun run check:release-plan`

import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  UPDATES_DIR,
  checkEntry,
  entriesBetween,
  loadOperations,
  plural,
  pullRequests,
  renamesBetween,
  taskFeedProblems,
} from '../apps/docs/scripts/check-updates.mjs';
import { npmHasVersion, releasesForProduct } from './lib/declarations.mjs';
import { GENERATED, isNoise, noiseExcludes, pathsOf, writes } from './lib/generated.mjs';
import { PACKAGES } from './lib/products.mjs';
import { localRoute, planOf } from './lib/route.mjs';
import { NOT_FETCHED, developState } from './lib/develop.mjs';
import { regenerate } from './lib/regenerate.mjs';
import {
  CLI_MANIFEST,
  ENDPOINTS,
  N8N_DIR,
  SDK_DIR,
  code,
  describeParts,
  diffItems,
  docsPages,
  plain,
  surface,
} from './lib/surface.mjs';

function arg(name) {
  const i = process.argv.indexOf(name);
  return i === -1 ? undefined : process.argv[i + 1];
}

const KEEP = arg('--keep') ? path.resolve(arg('--keep')) : null;
const MAX_FILES = 20;
const sh = (cmd, cwd) => execSync(cmd, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const list = (cmd, cwd) => sh(cmd, cwd).split('\0').filter(Boolean);
const quoted = (paths) => paths.map((p) => `'${p}'`).join(' ');

/**
 * A commit of the working tree on top of HEAD (staged and unstaged changes and
 * new files that are not ignored), or null when the tree is clean. Built with
 * a copy of the index: the branch, the real index and the files stay as they
 * are, and the commit is left dangling for git gc.
 */
function workingTreeCommit() {
  if (sh('git status --porcelain') === '') return null;
  const tmp = mkdtempSync(path.join(tmpdir(), 'release-plan-index-'));
  const env = {
    ...process.env,
    GIT_INDEX_FILE: path.join(tmp, 'index'),
    GIT_AUTHOR_NAME: 'release-plan',
    GIT_AUTHOR_EMAIL: 'release-plan@localhost',
    GIT_COMMITTER_NAME: 'release-plan',
    GIT_COMMITTER_EMAIL: 'release-plan@localhost',
  };
  const git = (cmd) => execSync(cmd, { env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  try {
    // From the real index, not HEAD: files taken out of git with `git rm
    // --cached` stay on disk, and `git add -A` would not drop them again.
    copyFileSync(path.resolve(sh('git rev-parse --git-path index')), env.GIT_INDEX_FILE);
    git('git add -A');
    const tree = git('git write-tree');
    return git(`git commit-tree ${tree} -p HEAD -m "release-plan: working tree"`);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

let TASK = process.argv.includes('--task');
let autoBase;
if (process.argv.includes('--auto')) {
  const branch = sh('git branch --show-current');
  const develop = developState();
  if (develop === 'remote-only') {
    console.error(`[release-plan] ${NOT_FETCHED}`);
    process.exit(1);
  }
  const route = localRoute(branch, develop === 'fetched');
  const plan = planOf(route);
  if (!plan) {
    console.log(`[release-plan] ${branch}: route ${route}, no release plan (a back-merge carries main's versions)`);
    process.exit(0);
  }
  autoBase = plan.base;
  TASK = plan.mode === 'task';
  console.error(`[release-plan] ${branch}: route ${route}, against ${autoBase}${TASK ? ', as a task (no versions)' : ''}`);
}

const dirty = !arg('--head') && !process.env.CI ? workingTreeCommit() : null;
if (dirty) console.error('[release-plan] head: HEAD plus the uncommitted changes and new files in the working tree');
const head = dirty ?? sh(`git rev-parse ${arg('--head') ?? 'HEAD'}`);
const baseRef = arg('--base') ?? autoBase ?? 'origin/main';
const base = (() => {
  try {
    return sh(`git merge-base ${baseRef} ${head}`);
  } catch {
    // No common ancestor: compare with the ref itself.
    return sh(`git rev-parse ${baseRef}`);
  }
})();
const ROOT = sh('git rev-parse --show-toplevel');
/** Files of the updates feed from base to head: a task may fix one, never add or remove one. */
const feedEntries = entriesBetween(ROOT, base, head);
/** A pull request is checked, not promote or a look at another head: the feed section is for its author. */
const PR_RUN = !arg('--head') && (!process.env.CI || process.env.GITHUB_EVENT_NAME === 'pull_request');

/** Whether a file is one of the product's not-in-git outputs (scripts/lib/generated.mjs). */
const isOutput = (pkg, file) => pkg.untracked.some((entry) => writes(entry, file));

/**
 * Every generator output of a product, kept in git or not. The list comes from
 * the head, and the base may keep an output on the other side of git (the n8n
 * node went back into git): looking for all of them on disk in both checkouts
 * compares the same files, so moving an output into or out of git is no change.
 */
const allOutputs = (pkg) => GENERATED.filter((entry) => entry.product === pkg.product);

/** Product files in a checkout: tracked under its dirs, plus its outputs on disk that git does not track. */
function productFiles(dir, pkg) {
  const tracked = list(`git ls-files -z -- ${quoted(pkg.dirs)}`, dir);
  const entries = allOutputs(pkg);
  // Without --exclude-standard, `--others` lists ignored files too.
  const outputs = entries.length
    ? list(`git ls-files -z --others -- ${quoted([...pathsOf(entries), ...noiseExcludes])}`, dir).filter((f) =>
        entries.some((entry) => writes(entry, f)),
      )
    : [];
  return [...new Set([...tracked, ...outputs])].sort();
}

/** Files that carry the version in a `version` field (`manifest` in `versionSource`). */
function versionFields(pkg) {
  return new Set(
    [pkg.versionSource ?? []]
      .flat()
      .filter((source) => source.type === 'manifest')
      .flatMap((source) => source.files ?? [source.file]),
  );
}

/** Content with the version field dropped from a file that repeats the declared version. */
function normalized(file, content, pkg) {
  if (!versionFields(pkg).has(file)) return content;
  try {
    const json = JSON.parse(content.toString('utf8'));
    delete json.version;
    return Buffer.from(JSON.stringify(json));
  } catch {
    return content;
  }
}

/**
 * The bun.lock entries a product inlines into what it ships (`bundles` in
 * scripts/lib/products.mjs): the runtime dependencies of those workspaces and
 * theirs, as the checkout's bun.lock pins them, one `name@version integrity`
 * line each. A lockfile-only bump of one of them changes the published bundle
 * while no source file changes. Null for a product that bundles nothing.
 */
function bundledLock(dir, pkg) {
  if (!pkg.bundles?.length) return null;
  // bun.lock is JSON with trailing commas. A lockfile it cannot read throws:
  // the plan fails rather than miss a change.
  const lock = JSON.parse(readFileSync(path.join(dir, 'bun.lock'), 'utf-8').replace(/,(\s*[}\]])/g, '$1'));
  const lines = new Set();
  const visited = new Set();
  const deps = (entry) => Object.keys({ ...entry?.dependencies, ...entry?.optionalDependencies });
  // A nested version sits under `<parent>/<name>`, the hoisted one under `<name>`.
  const visit = (name, parent) => {
    const key = parent && lock.packages[`${parent}/${name}`] ? `${parent}/${name}` : name;
    const entry = lock.packages[key];
    if (!entry || visited.has(key)) return;
    visited.add(key);
    lines.add(`${entry[0]} ${entry.at(-1)}`);
    for (const dep of deps(entry[2])) visit(dep, key);
  };
  for (const workspace of pkg.bundles) for (const dep of deps(lock.workspaces[workspace])) visit(dep, null);
  return [...lines].sort().join('\n');
}

/** File → content hash of a product's files in a checkout. */
function productDigest(dir, pkg) {
  const skip = new Set(pkg.ownChangelogs);
  const files = new Map();
  for (const file of productFiles(dir, pkg)) {
    if (skip.has(file)) continue;
    const abs = path.join(dir, file);
    if (!existsSync(abs)) continue;
    files.set(file, createHash('sha256').update(normalized(file, readFileSync(abs), pkg)).digest('hex'));
  }
  const bundled = bundledLock(dir, pkg);
  if (bundled !== null) files.set('bun.lock (bundled dependencies)', createHash('sha256').update(bundled).digest('hex'));
  return files;
}

const sameDigest = (a, b) => a.size === b.size && [...a].every(([file, hash]) => b.get(file) === hash);

function changedFiles(before, after) {
  const changes = [];
  for (const [file, hash] of after) {
    if (!before.has(file)) changes.push(`added ${file}`);
    else if (before.get(file) !== hash) changes.push(`changed ${file}`);
  }
  for (const file of before.keys()) if (!after.has(file)) changes.push(`removed ${file}`);
  return changes.sort((a, b) => a.slice(a.indexOf(' ')).localeCompare(b.slice(b.indexOf(' '))));
}

/** Problems with the generated outputs of a regenerated checkout (see the header). */
function outputProblems(dir) {
  const problems = [];
  for (const pkg of PACKAGES) {
    const stray = list(`git ls-files -z --others -- ${quoted([...pkg.dirs, ...noiseExcludes])}`, dir).filter(
      (f) => !isNoise(f) && !isOutput(pkg, f),
    );
    if (stray.length) {
      problems.push(
        `${pkg.label}: untracked file(s) after regeneration that are not listed as outputs: ${stray.slice(0, 5).join(', ')}.\n` +
          '      Add them to the entry of the generator that writes them in scripts/lib/generated.mjs, or commit them.',
      );
    }
    if (pkg.untracked.length) {
      const covered = list(`git ls-files -z -ci --exclude-standard -- ${quoted(pathsOf(pkg.untracked))}`, dir);
      if (covered.length) {
        problems.push(
          `${pkg.label}: .gitignore covers tracked file(s) inside generated output paths: ${covered.slice(0, 5).join(', ')}.\n` +
            '      Ignore the generated files and re-include the hand-written ones with `!`.',
        );
      }
    }
  }
  return problems;
}

/**
 * Whether the change from base to head declares a release of the product (see
 * step 4 in the header). npm is asked only when the build changed and the top
 * version is the base's: `pending` when npm does not have it yet, `npm: null`
 * when npm did not answer.
 */
function declared(pkg, buildChanged) {
  const known = releasesForProduct(base, pkg.product).map((r) => r.version);
  const top = releasesForProduct(head, pkg.product)[0]?.version ?? null;
  if (top !== null && !known.includes(top)) return { written: true, top };
  if (!buildChanged || !pkg.npm || top === null || top !== known[0]) return { written: false, top };
  const npm = npmHasVersion(pkg.npm, top);
  return { written: false, pending: npm === false, npm, top };
}

const active = new Set();

function removeWorktree(dir) {
  try {
    sh(`git worktree remove --force '${dir}'`);
  } catch {
    rmSync(dir, { recursive: true, force: true });
    sh('git worktree prune');
  }
  active.delete(dir);
}

// Ctrl-C or a cancelled CI job: remove the temporary worktrees before leaving.
for (const [signal, code] of [
  ['SIGINT', 130],
  ['SIGTERM', 143],
]) {
  process.on(signal, () => {
    for (const dir of [...active]) removeWorktree(dir);
    process.exit(code);
  });
}

// Not a product, but what most of them are built from: kept for `diff -r` too.
const SPEC_FILES = ['packages/spec/openapi.yaml', 'packages/spec/openapi.en.yaml', 'packages/spec/mcp-manifest.json'];

function keep(dir, label, digests) {
  const root = path.join(KEEP, label);
  rmSync(root, { recursive: true, force: true });
  const files = [...Object.values(digests).flatMap((d) => [...d.keys()]), ...SPEC_FILES];
  for (const file of files) {
    if (!existsSync(path.join(dir, file))) continue;
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    copyFileSync(path.join(dir, file), path.join(root, file));
  }
}

/** `METHOD /path` → the method's name on the site, from the regenerated spec, or null without it. */
function specOperations(dir) {
  try {
    return loadOperations(path.join(dir, 'packages/spec/openapi.yaml'));
  } catch {
    return null;
  }
}

/** Checks out `sha`, records the committed files, regenerates, records the build. */
function snapshot(sha, label) {
  const dir = mkdtempSync(path.join(tmpdir(), `release-plan-${label}-`));
  rmSync(dir, { recursive: true, force: true });
  sh(`git worktree add --detach '${dir}' ${sha}`);
  active.add(dir);
  try {
    const git = Object.fromEntries(PACKAGES.map((p) => [p.product, productDigest(dir, p)]));
    console.error(`[release-plan] ${label} ${sha.slice(0, 8)}: installing and regenerating…`);
    execSync('bun install --frozen-lockfile', { cwd: dir, stdio: ['ignore', 'pipe', 'pipe'] });
    regenerate({ cwd: dir, docs: false, stdio: 'pipe' });
    const build = Object.fromEntries(PACKAGES.map((p) => [p.product, productDigest(dir, p)]));
    if (KEEP) keep(dir, label, build);
    const problems = label === 'head' ? outputProblems(dir) : [];
    const operations = label === 'head' ? specOperations(dir) : null;
    return { git, build, problems, surface: surface(dir), operations };
  } finally {
    removeWorktree(dir);
  }
}

let before;
let after;
try {
  before = snapshot(base, 'base');
  after = snapshot(head, 'head');
} catch (e) {
  const out = [e.stdout, e.stderr].filter(Boolean).map(String).join('\n').slice(-4000);
  console.error(`[release-plan] could not regenerate: ${e.message}\n${out}`);
  process.exit(1);
}

const yes = (b) => (b ? 'yes' : '—');
const rows = [];
const details = [];
let mismatches = 0;
/** Labels of the products whose build changed, and the new top release entries: for the feed. */
const changedProducts = [];
const declaredReleases = [];
for (const pkg of PACKAGES) {
  const p = pkg.product;
  const build = !sameDigest(before.build[p], after.build[p]);
  const git = !sameDigest(before.git[p], after.git[p]);
  // A task never declares: npm is not asked, and a changed build waits for the release PR.
  const { written, pending, npm, top } = declared(pkg, TASK ? false : build);
  let verdict = 'ok';
  if (TASK) {
    if (written) verdict = `a task declares no release: ${top} goes into the release PR (release/* into develop)`;
    else if (build) verdict = 'ok, goes out with the next release';
  } else if (build && pending) verdict = `ok, goes out with ${top}, not on npm yet`;
  else if (build && !written) {
    verdict = 'needs a release entry';
    if (npm === true) verdict += `: ${top} on top is on npm already, declare the next version`;
    else if (npm === null) verdict += ` (npm did not answer: if ${top} on top is not on npm yet, rerun)`;
    else if (!pkg.npm && top !== null) verdict += `: ${top} on top is in main already, declare the next version`;
  } else if (!build && written) {
    // A release of what its pre-release already shipped (X.Y.Z after
    // X.Y.Z-beta.N) changes no build: the beta was the check before it.
    const baseTop = releasesForProduct(base, pkg.product)[0]?.version ?? '';
    verdict = baseTop.startsWith(`${top}-beta.`)
      ? `ok, releases ${baseTop} as ${top}`
      : pkg.prereleases && /-beta\.[1-9]\d*$/.test(top)
        ? `ok, the pre-release ${top} tries the publishing`
        : 'release entry without a build change';
  }
  if (!verdict.startsWith('ok')) mismatches++;
  if (build) changedProducts.push(pkg.label);
  if (written) {
    const entry = releasesForProduct(head, pkg.product)[0];
    if (entry?.date) declaredReleases.push({ label: pkg.label, version: top, date: entry.date });
  }
  const declaredCell = pending ? `${top}, not on npm yet` : yes(written);
  rows.push(`| ${pkg.label} | ${yes(build)} | ${declaredCell} | ${verdict} | ${yes(git)} |`);
  if (build) {
    const changes = changedFiles(before.build[p], after.build[p]);
    details.push(
      `**${pkg.label}**: ${changes.length} file(s)`,
      '',
      ...changes.slice(0, MAX_FILES).map((c) => `- ${c.replace(/ (.*)$/, ' `$1`')}`),
      ...(changes.length > MAX_FILES ? [`- … and ${changes.length - MAX_FILES} more`] : []),
      '',
    );
  }
}

const problems = after.problems;
const MAX_ITEMS = 40;
/** The first MAX_ITEMS lines, and a line that says how many more there are. */
const capped = (lines) => [
  ...lines.slice(0, MAX_ITEMS),
  ...(lines.length > MAX_ITEMS ? [`- … and ${lines.length - MAX_ITEMS} more`] : []),
];
/** A report section, or nothing when no line changed. */
const section = (title, intro, lines) => (lines.length ? ['', `#### ${title}`, '', intro, '', ...capped(lines)] : []);

const view = { before: before.surface, after: after.surface };
/** Diff lines of one reader, or a line saying why it was not compared. */
function compared(name, file, line) {
  const [was, now] = [view.before[name], view.after[name]];
  if (!was || !now) {
    const missing = [!was && 'base', !now && 'head'].filter(Boolean).join(' and ');
    return [`- not compared: ${code(file)} is missing or could not be read in the ${missing}`];
  }
  return diffItems(was, now).map(line);
}
/** `- added <what>: <label>`, `- changed <what>: <parts>`, `- removed <what>`. */
const itemLine =
  (noun) =>
  ({ change, key, item, parts }) => {
    const what = change === 'added' ? plain(item.label) : change === 'changed' ? describeParts(parts) : '';
    return `- ${change} ${noun}${code(key)}${what ? `: ${what}` : ''}`;
  };
/** A method or function by its signature; a type, class or constant by name. */
function sdkLine({ change, key, item, old, parts }) {
  const [kind, ...rest] = key.split(' ');
  const name = rest.join(' ');
  const shown = item.label ?? name;
  if (change !== 'changed') return `- ${change} ${kind} ${code(shown)}`;
  if (item.label && old.label && item.label !== old.label)
    return `- changed ${kind} ${code(item.label)}, was ${code(old.label)}`;
  return `- changed ${kind} ${code(shown)}: ${describeParts(parts) || (item.label ? 'body' : 'declaration')}`;
}

const api = view.before.api && view.after.api ? changedFiles(view.before.api, view.after.api) : null;
let pageLines;
let changedPages = [];
try {
  const { pages, unknown } = docsPages({ base, head, cwd: ROOT, ...view });
  changedPages = pages.map(({ page }) => page);
  pageLines = [
    ...pages.map(({ change, page, url, sources }) => `- ${change} [${page}](${url}): ${sources.join(', ')}`),
    ...unknown.map((operation) => `- operation ${code(operation)}: no page in ${code(ENDPOINTS)}`),
  ];
} catch (e) {
  pageLines = [`- not compared: ${plain(e.message)}`];
}

const NEW_ENTRY = code(`${UPDATES_DIR}/<дата>.md`);
/** What a task may not do to the feed (see the header): each problem fails the plan. */
const feedProblems = TASK
  ? taskFeedProblems({
      entries: feedEntries,
      renames: renamesBetween(ROOT, base, head),
      textAt: (side, file) => sh(`git show ${side === 'base' ? base : head}:'${file}'`),
      baseRef,
    }).map(({ file, message }) => `${code(file)}: ${message}`)
  : [];

/** The material for the entry of a release (see the header). */
function feedSection() {
  const out = ['', '#### Для записи в ленту', ''];
  out.push(
    `Запись пишет этот PR: один файл ${NEW_ENTRY} датой этого PR (день вливания), заголовок о главном, мелочи в ` +
      '«Ещё изменения:», пакеты не пересказываются. Правила — `docs/updates-format.md`, проверка — ' +
      '`bun run check:updates`. Из чего писать:',
  );

  // Squash merges carry `(#N)`, a pull request merged as it is leaves `Merge pull request #N`.
  const tip = dirty ? `${head}^` : head;
  // One record a commit: the subject, then the body, which holds the title of a merged pull request.
  const commits = (args) => sh(`git log ${args} --format=%s%n%b%x1e ${base}..${tip}`).split('\x1e');
  const merged = pullRequests(commits('')).filter((pr) => pr.number);
  const titles = new Map(merged.reverse().map((pr) => [pr.number, pr.title]));
  const numbers = [...titles.keys()].reverse();
  const loose = pullRequests(commits('--first-parent')).filter((pr) => !pr.number && !/^Merge /.test(pr.title));
  out.push(
    '',
    `Влито PR с ${baseRef}: ${numbers.length}.`,
    '',
    ...capped([
      ...numbers.map((n) => `- #${n} ${plain(titles.get(n))}`),
      ...loose.map((pr) => `- без PR: ${plain(pr.title)}`),
    ]),
  );
  if (numbers.length) {
    out.push(
      '',
      'Что изменилось для пользователей, говорят описания этих PR:',
      '',
      '```bash',
      `for n in ${numbers.join(' ')}; do gh pr view "$n" --json number,title,body --jq '"## #\\(.number) \\(.title)\\n\\n\\(.body)\\n"'; done`,
      '```',
    );
  }

  out.push(
    '',
    changedProducts.length
      ? `Что получат пользователи: сборка изменилась у ${changedProducts.join(', ')} (таблица выше), что именно — ` +
          'разделы «API and MCP tools», «CLI commands», «TypeScript SDK», «n8n node» и «Docs pages» выше.'
      : 'Сборка продуктов не изменилась. Страницы сайта, у которых поменялся источник, — в разделе «Docs pages» выше.',
  );

  out.push('', `Записи в ленте с ${baseRef}:`, '');
  if (!feedEntries.length) out.push('- новых и изменённых нет');
  // The entry of this release: an added one, or one dated as its releases or today, which a hotfix
  // on the day of a release adds to. Any other change fixes an entry already out.
  const now = new Date();
  const today = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
  const ownDate = (date) => date === today || declaredReleases.some((release) => release.date === date);
  const own = [];
  for (const { change, file } of feedEntries) {
    if (change === 'removed' || !file.endsWith('.md')) {
      out.push(`- ${change} ${code(file)}`);
      continue;
    }
    if (!after.operations) {
      out.push(`- ${change} ${code(file)}: не проверена, спека головы не прочиталась`);
      continue;
    }
    const isOwn = change === 'added' || ownDate(path.basename(file, '.md'));
    const text = sh(`git show ${head}:'${file}'`);
    const result = checkEntry({ file, text }, { operations: after.operations, warnings: isOwn });
    if (isOwn) own.push(result);
    const title = result.title ? ` «${plain(result.title)}»` : '';
    const fix = isOwn ? '' : ' (правка записи, которая уже вышла: только ошибки)';
    out.push(`- ${change} ${code(file)}${title}, ${plural(result.words, 'слово', 'слова', 'слов')}${fix}`);
    for (const [sign, list] of [
      ['✗', result.errors],
      ['!', result.warnings],
    ]) {
      for (const p of [...list].sort((a, b) => a.line - b.line)) {
        out.push(`  - ${sign} строка ${p.line}: ${plain(p.message)}`);
      }
    }
  }

  const notes = [];
  const userVisible = changedProducts.length > 0 || changedPages.some((page) => !page.startsWith('/updates'));
  if (!own.length && userVisible) {
    notes.push(
      `Записи этого выпуска в ленте нет, а он меняет то, что видят пользователи: напишите ${NEW_ENTRY} датой ` +
        'этого PR (`docs/releases.md`, «Как выпустить релиз»). Без неё сайт покажет блоки выпусков этой даты без ' +
        'заголовка и текста. Если пользователям сообщить нечего, запись не нужна.',
    );
  }
  if (own.length > 1) {
    notes.push(`Записей этого выпуска ${own.length}: на выпуск одна запись, сведите их в одну датой этого PR.`);
  }
  const dates = new Set(own.map((entry) => entry.date));
  if (dates.size) {
    const apart = declaredReleases.filter((release) => !dates.has(release.date));
    for (const date of new Set(apart.map((release) => release.date))) {
      const which = apart.filter((release) => release.date === date).map((r) => `${r.label} ${r.version}`);
      notes.push(
        `Выпуски датой ${date} (${which.join(', ')}) встанут на сайте отдельно от записи датой ` +
          `${[...dates].join(', ')}: у записи и у записей выпусков в \`releases.json\` одна дата, день вливания ` +
          'этого PR (релизного или hotfix).',
      );
    }
  }
  if (notes.length) out.push('', ...notes.map((note) => `! ${note}`));
  return out;
}

const report = [
  `### Release plan ${base.slice(0, 8)}…${head.slice(0, 8)}`,
  '',
  TASK
    ? `A task against ${baseRef}: builds may change and go out with the next release, no release is declared here.`
    : `A release against ${baseRef}: every changed build declares its release, and nothing else does.`,
  '',
  '| Product | Build changed | Release declared | Verdict | Committed files changed |',
  '| --- | --- | --- | --- | --- |',
  ...rows,
  '',
  'Build: the product regenerated from sources, which decides the verdict. Committed files: for reference only.',
  ...(details.length ? ['', '#### Changed build files', '', ...details] : []),
  ...section(
    'API and MCP tools',
    'What changes in the regenerated `packages/spec/openapi.yaml` and `packages/spec/mcp-manifest.json`. Neither file is in git, so a pull request diff does not show it.',
    api
      ? api.map((c) => `- ${c.replace(/ (.*)$/, ' `$1`')}`)
      : ['- not compared: the spec or the manifest could not be read'],
  ),
  ...section(
    'CLI commands',
    `Commands of the regenerated ${code(CLI_MANIFEST)}. A changed command names the flags, args and fields that changed.`,
    compared('cli', CLI_MANIFEST, itemLine('')),
  ),
  ...section(
    'TypeScript SDK',
    `What the regenerated ${code(SDK_DIR)} exports: the methods of the client's services, with their signatures, and the types, classes, functions and constants.`,
    compared('sdk', SDK_DIR, sdkLine),
  ),
  ...section(
    'n8n node',
    `Operations of the regenerated node in ${code(N8N_DIR)}, by resource, with their parameters.`,
    compared('n8n', N8N_DIR, itemLine('operation ')),
  ),
  ...section(
    'Docs pages',
    'Pages of the site whose source changed: a file or a prompt in `apps/docs/content`, an entry in `apps/docs/data/releases.json`, an operation, or a schema the operation shows. Pages that changed only through a schema come last. A page that renders the spec through a component, such as the models or the limits, is listed only when its own file changed.',
    pageLines,
  ),
  ...(problems.length ? ['', '#### Generated outputs', '', ...problems.map((x) => `- ${x}`)] : []),
  ...(feedProblems.length ? ['', '#### Запись в ленту', '', ...feedProblems.map((x) => `- ${x}`)] : []),
  ...(TASK || !PR_RUN ? [] : feedSection()),
]
  .join('\n')
  // One blank line between blocks: each product's file list ends with one.
  .replace(/\n{3,}/g, '\n\n');

console.log(report);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${report}\n`);
if (KEEP) console.error(`[release-plan] regenerated product files kept: diff -r '${KEEP}/base' '${KEEP}/head'`);
if (feedProblems.length > 0) {
  console.error(
    '\n✗ release plan failed: a task into develop adds, removes or renames no entry of the updates feed\n' +
      '  (apps/docs/content/updates) and adds no paragraph to one: the release PR or a hotfix writes the entry.\n' +
      '  Tell what changed for users in the pull request description.\n' +
      '  See docs/releases.md, «Ветки и релиз».',
  );
}
if (mismatches > 0 || problems.length > 0) {
  console.error(
    TASK
      ? '\n✗ release plan failed: a task into develop declares no release, the release PR (release/* into\n' +
          '  develop) does. See docs/releases.md.'
      : '\n✗ release plan failed: every change to what a product is built from needs a release entry, and every\n' +
          '  release entry needs such a change. See docs/releases.md.',
  );
  process.exit(1);
}
if (feedProblems.length > 0) process.exit(1);
