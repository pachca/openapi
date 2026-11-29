#!/usr/bin/env node
//
// Release gate: a published product's build changed ↔ a release is declared.
//
// Generated outputs (the TypeScript, Python and C# SDK, the CLI commands, the
// n8n node, the MCP manifest copies) are not in git, so the diff of committed
// files cannot tell whether a change touches a product: a spec change alone
// changes no committed file of the CLI, yet changes the CLI that gets
// published. This script compares what each product is built from instead:
//
//   1. Check out the base and the head commit in two temporary worktrees.
//   2. In each: `bun install --frozen-lockfile`, then regenerate every output
//      (scripts/lib/regenerate.mjs, without the docs site).
//   3. Per product (scripts/lib/products.mjs): hash its tracked files and its
//      `untracked` outputs after regeneration ("build"), leaving out its
//      changelogs and version fields, which declare a release rather than
//      change the code. The hash of the committed files before regeneration
//      ("committed") is shown for reference only: a committed output that
//      drifted from its generator is check-generated-sync's concern.
//   4. Decide whether the change declares a release (scripts/lib/declarations.mjs):
//      backfilled entries and moved dates do not count, a self-versioned package
//      needs a changelog version its base did not have, unless the top version
//      is not on npm yet (pending: the change goes out with it).
//
// Fails when a product's build changed without a release declared, or a
// release is declared without a build change. Also fails, on the head, when an
// untracked file under a product is neither one of its `untracked` outputs nor
// build noise (a new output missing from the list would otherwise go unseen),
// or when .gitignore covers a tracked file inside an output path (a
// hand-written file there would then be left out of git by accident).
//
// The report is a table plus the changed files of each product (up to 20) and
// the operations, schemas and MCP tools that the regenerated spec and manifest
// add, change or remove (neither is in git, so a pull request diff does not
// show them). It goes to stdout and, in GitHub Actions, to the job summary. A rebuilt bun.lock
// that changes what a generator writes changes the build too, and needs a
// release like any other change.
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

import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  changelogVersions,
  contentChangedBeyondDate,
  declaresRelease,
  npmHasVersion,
  releasesForProduct,
  showFile,
} from './lib/declarations.mjs';
import { PACKAGES } from './lib/products.mjs';
import { regenerate } from './lib/regenerate.mjs';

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

const dirty = !arg('--head') && !process.env.CI ? workingTreeCommit() : null;
if (dirty) console.error('[release-plan] head: HEAD plus the uncommitted changes and new files in the working tree');
const head = dirty ?? sh(`git rev-parse ${arg('--head') ?? 'HEAD'}`);
const baseRef = arg('--base') ?? 'origin/main';
const base = (() => {
  try {
    return sh(`git merge-base ${baseRef} ${head}`);
  } catch {
    // No common ancestor: compare with the ref itself.
    return sh(`git rev-parse ${baseRef}`);
  }
})();

// Untracked files that installing and building leave under product folders.
const NOISE_DIRS = new Set([
  'node_modules',
  'dist',
  '.turbo',
  '__pycache__',
  '.pytest_cache',
  'bin',
  'obj',
  'build',
  '.build',
  '.gradle',
]);
const isNoise = (file) =>
  file.split('/').some((segment) => NOISE_DIRS.has(segment)) ||
  file.endsWith('.tsbuildinfo') ||
  path.basename(file) === '.DS_Store';
const inOutputs = (pkg, file) => {
  const f = file.replace(/\/$/, '');
  return pkg.untracked.some((u) => f === u || f.startsWith(`${u}/`));
};

/** Product files in a checkout: tracked under its dirs, plus its untracked outputs on disk. */
function productFiles(dir, pkg) {
  const tracked = list(`git ls-files -z -- ${quoted(pkg.dirs)}`, dir);
  // Without --exclude-standard, `--others` lists ignored files too.
  const outputs = pkg.untracked.length
    ? list(`git ls-files -z --others -- ${quoted(pkg.untracked)}`, dir).filter((f) => !isNoise(f))
    : [];
  return [...new Set([...tracked, ...outputs])].sort();
}

/** Files that declare a release rather than change the code. */
function declarationFiles(pkg) {
  return new Set([...(pkg.ownChangelogs ?? []), ...(pkg.selfVersioned ? [pkg.selfVersioned.changelog] : [])]);
}

/** Content with version fields dropped where a version is written by hand or by the build. */
function normalized(file, content, pkg) {
  const dropVersion =
    file === pkg.selfVersioned?.packageJson || (pkg.product === 'plugin' && path.basename(file) === 'plugin.json');
  if (!dropVersion) return content;
  try {
    const json = JSON.parse(content.toString('utf8'));
    delete json.version;
    return Buffer.from(JSON.stringify(json));
  } catch {
    return content;
  }
}

/** File → content hash of a product's files in a checkout. */
function productDigest(dir, pkg) {
  const skip = declarationFiles(pkg);
  const files = new Map();
  for (const file of productFiles(dir, pkg)) {
    if (skip.has(file)) continue;
    const abs = path.join(dir, file);
    if (!existsSync(abs)) continue;
    files.set(file, createHash('sha256').update(normalized(file, readFileSync(abs), pkg)).digest('hex'));
  }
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
    const stray = list(`git ls-files -z --others --directory -- ${quoted(pkg.dirs)}`, dir).filter(
      (f) => !isNoise(f) && !inOutputs(pkg, f),
    );
    if (stray.length) {
      problems.push(
        `${pkg.label}: untracked file(s) after regeneration that are not listed as outputs: ${stray.slice(0, 5).join(', ')}.\n` +
          '      Add the output path to `untracked` of the product in scripts/lib/products.mjs, or commit the file.',
      );
    }
    if (pkg.untracked.length) {
      const covered = list(`git ls-files -z -ci --exclude-standard -- ${quoted(pkg.untracked)}`, dir);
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
 * Whether the change from base to head declares a release of the product. For
 * a self-versioned package also whether its top version is still unreleased
 * (`pending`), and `npm: null` when npm could not be asked.
 */
function declared(pkg, buildChanged) {
  if (pkg.selfVersioned) {
    const top = changelogVersions(showFile(head, pkg.selfVersioned.changelog))[0] ?? null;
    const known = changelogVersions(showFile(base, pkg.selfVersioned.changelog));
    const written = top !== null && !known.includes(top);
    let npm;
    if (buildChanged && !written && top !== null && top === known[0]) {
      const name = JSON.parse(showFile(head, pkg.selfVersioned.packageJson) ?? '{}').name;
      npm = name ? npmHasVersion(name, top) : null;
    }
    return { written, pending: npm === false, npm, top };
  }
  const own = (pkg.sourceChangelogs ?? []).some(
    (file) => sh(`git diff --name-only ${base} ${head} -- '${file}'`) !== '' && contentChangedBeyondDate(base, head, file),
  );
  const entries = declaresRelease(releasesForProduct(base, pkg.product), releasesForProduct(head, pkg.product));
  return { written: own || entries, pending: false };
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

const digestOf = (text) => createHash('sha256').update(text).digest('hex');

/**
 * The API and the MCP tools of a regenerated checkout, item → content hash:
 * each operation and each component of packages/spec/openapi.yaml, each tool
 * and each top-level rule of packages/spec/mcp-manifest.json. Neither file is
 * in git, so the report lists what changed in them for review. It never
 * decides the verdict, and a file it cannot read gives no items.
 */
function contract(dir) {
  const items = new Map();
  const spec = path.join(dir, 'packages/spec/openapi.yaml');
  if (existsSync(spec)) {
    // tsp writes block YAML with two-space indents: a path at 2, its methods
    // at 4; a component group at 2 under `components:`, its members at 4.
    let section = null;
    let group = null;
    let key = null;
    let lines = [];
    const flush = () => {
      if (key) items.set(key, digestOf(lines.join('\n')));
      key = null;
      lines = [];
    };
    for (const line of readFileSync(spec, 'utf8').split('\n')) {
      const top = /^([^\s#][^:]*):/.exec(line);
      const second = /^ {2}(\S[^:]*):\s*$/.exec(line);
      const third = /^ {4}(\S[^:]*):\s*$/.exec(line);
      if (top) {
        flush();
        section = top[1];
        continue;
      }
      if ((section === 'paths' || section === 'components') && second) {
        flush();
        group = second[1];
        continue;
      }
      if (section === 'paths' && third && /^(get|put|post|delete|patch|head|options)$/.test(third[1])) {
        flush();
        key = `operation ${third[1].toUpperCase()} ${group}`;
        continue;
      }
      if (section === 'components' && third) {
        flush();
        key = `${group === 'schemas' ? 'schema' : group} ${third[1]}`;
        continue;
      }
      if (key) lines.push(line);
    }
    flush();
  }
  const manifestFile = path.join(dir, 'packages/spec/mcp-manifest.json');
  if (existsSync(manifestFile)) {
    try {
      const { tools = [], generated_from: _, ...rules } = JSON.parse(readFileSync(manifestFile, 'utf8'));
      for (const tool of tools) items.set(`tool ${tool.name}`, digestOf(JSON.stringify(tool)));
      for (const [name, value] of Object.entries(rules)) items.set(`manifest ${name}`, digestOf(JSON.stringify(value)));
    } catch {
      // A manifest that does not parse fails its own build check.
    }
  }
  return items;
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
    return { git, build, problems, api: contract(dir) };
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
for (const pkg of PACKAGES) {
  const p = pkg.product;
  const build = !sameDigest(before.build[p], after.build[p]);
  const git = !sameDigest(before.git[p], after.git[p]);
  const { written, pending, npm, top } = declared(pkg, build);
  let verdict = 'ok';
  if (build && !written && pending) verdict = 'ok, goes out with the unreleased top version';
  else if (build && !written) {
    verdict = 'needs a release entry';
    if (npm === null) verdict += ` (npm did not answer: if ${top} on top of the CHANGELOG is not on npm yet, rerun)`;
  } else if (!build && written) verdict = 'release entry without a build change';
  if (!verdict.startsWith('ok')) mismatches++;
  rows.push(`| ${pkg.label} | ${yes(build)} | ${yes(written)} | ${verdict} | ${yes(git)} |`);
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
const MAX_API = 40;
const api = changedFiles(before.api, after.api);
const report = [
  `### Release plan ${base.slice(0, 8)}…${head.slice(0, 8)}`,
  '',
  '| Product | Build changed | Release declared | Verdict | Committed files changed |',
  '|---|---|---|---|---|',
  ...rows,
  '',
  'Build: the product regenerated from sources, which decides the verdict. Committed files: for reference only.',
  ...(details.length ? ['', '#### Changed build files', '', ...details] : []),
  ...(api.length
    ? [
        '',
        '#### API and MCP tools',
        '',
        'What changes in the regenerated `packages/spec/openapi.yaml` and `packages/spec/mcp-manifest.json`. Neither file is in git, so a pull request diff does not show it.',
        '',
        ...api.slice(0, MAX_API).map((c) => `- ${c.replace(/ (.*)$/, ' `$1`')}`),
        ...(api.length > MAX_API ? [`- … and ${api.length - MAX_API} more`] : []),
      ]
    : []),
  ...(problems.length ? ['', '#### Generated outputs', '', ...problems.map((x) => `- ${x}`)] : []),
].join('\n');

console.log(report);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${report}\n`);
if (KEEP) console.error(`[release-plan] regenerated product files kept: diff -r '${KEEP}/base' '${KEEP}/head'`);
if (mismatches > 0 || problems.length > 0) {
  console.error(
    '\n✗ release plan failed: every change to what a product is built from needs a release entry, and every\n' +
      '  release entry needs such a change. See docs/releases.md.',
  );
  process.exit(1);
}
