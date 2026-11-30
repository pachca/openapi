#!/usr/bin/env node
//
// The list of generated paths (scripts/lib/generated.mjs) against the files
// that cannot import it: .gitignore, .gitattributes, .dockerignore and the
// task outputs in turbo.json. Checks the files on disk after a build, not the
// glob strings: what git ignores (`git check-ignore`), what is tracked
// (`git ls-files`), what .gitattributes marks (`git check-attr`), what the
// docker context leaves out and what turbo caches.
//
// Fails when:
//   - an entry matches no file (the build did not run, or the generator no
//     longer writes it), names a task that turbo.json or the package lacks, or
//     two entries claim one file;
//   - an output that is not in git is tracked, is not ignored by .gitignore, or
//     is missing from .dockerignore;
//   - a committed output is ignored, untracked, or not `linguist-generated`;
//   - a tracked file is ignored by .gitignore (re-include it with `!`), or is
//     `linguist-generated` without being a committed output in the list. An
//     output with `field` (the generator writes one JSON field, the rest is
//     hand-written) is committed and must stay unmarked;
//   - an ignored file sits in the folder of an output, yet no entry writes it
//     and it is not build noise: a new output the list does not know;
//   - a hand-written file among the outputs that are not in git is left out of
//     the docker context;
//   - an output inside its task's package folder is not among the task's
//     `outputs` in turbo.json (a cache hit would skip the generator), or a
//     hand-written file is (a cache hit would restore the cached copy over it).
//
// Run after `npx turbo build` (CI: after check-generated-sync, which rebuilds
// everything): `bun run check:generated-list`.

import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  foldersOf,
  GENERATED,
  globToRegExp,
  isNoise,
  matchesAny,
  noiseExcludes,
  pathsOf,
  writes,
} from './lib/generated.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const LIST = 'scripts/lib/generated.mjs';
const MAX_SHOWN = 10;

function git(args, input) {
  try {
    return execFileSync('git', args, {
      cwd: ROOT,
      input,
      encoding: 'utf8',
      maxBuffer: 256 * 1024 * 1024,
      stdio: ['pipe', 'pipe', 'pipe'],
    });
  } catch (error) {
    // check-ignore exits with 1 when no path is ignored.
    if (error.status === 1 && args[0] === 'check-ignore') return error.stdout ?? '';
    throw error;
  }
}
const nul = (text) => text.split('\0').filter(Boolean);
const lsFiles = (args) => nul(git(['ls-files', '-z', ...args]));

// ---- What is on disk, tracked, ignored and marked -------------------------

const tracked = new Set(lsFiles([]));
const candidates = [
  ...new Set(lsFiles(['--cached', '--others', '--', ...pathsOf(GENERATED), ...noiseExcludes])),
].filter((file) => !isNoise(file) && existsSync(path.join(ROOT, file)));

/** File → the .gitignore rule that ignores it, for the files given (by the rules alone). */
function ignoredBy(files) {
  const rules = new Map();
  if (files.length === 0) return rules;
  // -v -n -z: source, line, pattern and path for every path, the first three
  // empty when no rule matches. A `!` rule that matches means "not ignored".
  const raw = git(
    ['check-ignore', '--no-index', '-v', '-n', '-z', '--stdin'],
    files.join('\0')
  ).split('\0');
  for (let i = 0; i + 3 < raw.length; i += 4) {
    const [source, line, pattern, file] = raw.slice(i, i + 4);
    if (pattern && !pattern.startsWith('!')) rules.set(file, `${source}:${line} \`${pattern}\``);
  }
  return rules;
}

/** Files whose `linguist-generated` attribute is set, among the files given. */
function linguistGenerated(files) {
  const raw = git(['check-attr', '-z', '--stdin', 'linguist-generated'], files.join('\0')).split(
    '\0'
  );
  const set = new Set();
  for (let i = 0; i + 2 < raw.length; i += 3) {
    const [file, , value] = raw.slice(i, i + 3);
    if (value === 'set' || value === 'true') set.add(file);
  }
  return set;
}

/** A matcher for .dockerignore: the last rule that matches a path or one of its folders wins. */
function dockerignore() {
  const file = path.join(ROOT, '.dockerignore');
  const rules = [];
  for (let line of existsSync(file) ? readFileSync(file, 'utf8').split('\n') : []) {
    line = line.trim();
    if (!line || line.startsWith('#')) continue;
    const negate = line.startsWith('!');
    if (negate) line = line.slice(1).trim();
    line = path.posix.normalize(line).replace(/^\/+/, '').replace(/\/+$/, '');
    rules.push({ negate, re: globToRegExp(line) });
  }
  return (target) => {
    const parts = target.split('/');
    const paths = parts.map((_, i) => parts.slice(0, i + 1).join('/'));
    let excluded = false;
    for (const rule of rules) if (paths.some((p) => rule.re.test(p))) excluded = !rule.negate;
    return excluded;
  };
}

/** Workspace packages: name → { dir, scripts }. */
function workspaces() {
  const root = JSON.parse(readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const packages = new Map();
  for (const pattern of root.workspaces ?? []) {
    let dirs = [''];
    for (const segment of pattern.split('/')) {
      dirs = dirs.flatMap((dir) => {
        if (segment !== '*') return [path.posix.join(dir, segment)];
        const abs = path.join(ROOT, dir);
        if (!existsSync(abs)) return [];
        return readdirSync(abs, { withFileTypes: true })
          .filter((entry) => entry.isDirectory() && entry.name !== 'node_modules')
          .map((entry) => path.posix.join(dir, entry.name));
      });
    }
    for (const dir of dirs) {
      const manifest = path.join(ROOT, dir, 'package.json');
      if (!existsSync(manifest)) continue;
      const { name, scripts = {} } = JSON.parse(readFileSync(manifest, 'utf8'));
      if (name) packages.set(name, { dir, scripts });
    }
  }
  return packages;
}

const turbo = JSON.parse(readFileSync(path.join(ROOT, 'turbo.json'), 'utf8')).tasks ?? {};
const packages = workspaces();

/** The turbo task that runs for `package#task`: its own definition, else the shared one. */
function turboTask(pkgName, task) {
  const key = `${pkgName}#${task}`;
  if (turbo[key]) return { key, config: turbo[key] };
  if (turbo[task]) return { key: task, config: turbo[task] };
  return null;
}

/** Whether a path inside the package folder is among the task's outputs. */
function inOutputs(config, rel) {
  const outputs = config.outputs ?? [];
  const take = outputs.filter((o) => !o.startsWith('!'));
  const giveBack = outputs.filter((o) => o.startsWith('!')).map((o) => o.slice(1));
  return matchesAny(take, rel) && !matchesAny(giveBack, rel);
}

// ---- Problems ------------------------------------------------------------

const problems = new Map(); // heading → lines
function report(heading, file, detail = '') {
  if (!problems.has(heading)) problems.set(heading, []);
  problems.get(heading).push(detail ? `${file} (${detail})` : file);
}

// The files of every entry.
const filesOf = new Map();
const owner = new Map();
for (const entry of GENERATED) {
  const files = candidates.filter((file) => writes(entry, file)).sort();
  filesOf.set(entry, files);
  if (files.length === 0) {
    report(
      `${LIST}: entries that match no file on disk. Run \`npx turbo build\` first; if the generator no longer writes them, remove the entry`,
      entry.name
    );
  }
  for (const file of files) {
    if (owner.has(file)) {
      report(
        `${LIST}: files claimed by two entries. Leave each file to one entry (\`except\` in the other)`,
        file,
        `${owner.get(file).name}, ${entry.name}`
      );
    } else {
      owner.set(file, entry);
    }
  }
  const [pkgName, task] = entry.task.split('#');
  const pkg = packages.get(pkgName);
  if (!pkg || !pkg.scripts[task] || !turboTask(pkgName, task)) {
    const why = !pkg
      ? 'no such package'
      : !pkg.scripts[task]
        ? 'the package has no such script'
        : 'turbo.json has no such task';
    report(`${LIST}: entries whose task does not run`, `${entry.name}: ${entry.task}`, why);
  }
}

const notInGit = GENERATED.filter((e) => !e.git).flatMap((e) => filesOf.get(e));
const committed = GENERATED.filter((e) => e.git && !e.field).flatMap((e) => filesOf.get(e));
const fields = GENERATED.filter((e) => e.git && e.field).flatMap((e) => filesOf.get(e));
const committedSet = new Set(committed);

// .gitignore: outputs not in git are ignored and untracked, committed ones are
// neither ignored nor missing, and no tracked file is ignored.
const ignored = ignoredBy([...notInGit, ...committed, ...fields]);
for (const file of notInGit) {
  if (tracked.has(file)) {
    report(
      `.gitignore: outputs that are not kept in git, but are tracked. Run \`git rm --cached\` on them, or add them to \`except\` of the entry in ${LIST} if they are hand-written`,
      file,
      owner.get(file).name
    );
  } else if (!ignored.has(file)) {
    report(
      '.gitignore: outputs that are not kept in git, but not ignored. Add a line for them to .gitignore',
      file,
      owner.get(file).name
    );
  }
}
for (const file of [...committed, ...fields]) {
  if (ignored.has(file)) {
    report(
      '.gitignore: committed outputs that .gitignore ignores. Re-include them with `!`',
      file,
      ignored.get(file)
    );
  } else if (!tracked.has(file)) {
    report(
      'git: committed outputs that are not in git. Commit them (or move the entry to `git: false`)',
      file,
      owner.get(file).name
    );
  }
}
// Outputs are reported above, with the fix that fits them.
const trackedIgnored = lsFiles(['-ci', '--exclude-standard']).filter((file) => !owner.has(file));
const trackedIgnoredRules = ignoredBy(trackedIgnored);
for (const file of trackedIgnored) {
  report(
    '.gitignore: tracked files that .gitignore ignores. Re-include them with `!`: a new file next to them would be left out of git',
    file,
    trackedIgnoredRules.get(file) ?? 'ignored'
  );
}
const generatedSet = new Set(owner.keys());
for (const file of lsFiles([
  '--others',
  '--ignored',
  '--exclude-standard',
  '--',
  ...foldersOf(GENERATED),
  ...noiseExcludes,
])) {
  if (isNoise(file) || generatedSet.has(file)) continue;
  report(
    `.gitignore: ignored files in an output folder that no entry of ${LIST} writes. Add them to the entry of their generator, or stop ignoring them`,
    file
  );
}

// .gitattributes: committed outputs are linguist-generated, nothing else is.
const marked = linguistGenerated([...new Set([...tracked, ...committed])]);
for (const file of committed) {
  if (!marked.has(file)) {
    report(
      '.gitattributes: committed outputs without `linguist-generated`. Add a line for them',
      file,
      owner.get(file).name
    );
  }
}
for (const file of marked) {
  if (!committedSet.has(file) && tracked.has(file)) {
    report(
      `.gitattributes: files marked \`linguist-generated\` that are not committed outputs in ${LIST}. Add \`-linguist-generated\` for them, or add them to the list`,
      file
    );
  }
}

// .dockerignore: outputs not in git stay out of the context, the hand-written
// files among them stay in.
const dockerExcludes = dockerignore();
for (const file of notInGit) {
  if (!dockerExcludes(file)) {
    report(
      '.dockerignore: outputs that are not kept in git, but reach the docker context. Add a line for them',
      file,
      owner.get(file).name
    );
  }
}
const notInGitEntries = GENERATED.filter((e) => !e.git);
const notInGitFolders = foldersOf(notInGitEntries);
const handWritten = [...tracked].filter(
  (file) =>
    !generatedSet.has(file) &&
    (notInGitFolders.some((folder) => file.startsWith(`${folder}/`)) ||
      notInGitEntries.some((e) => matchesAny(e.except, file)))
);
for (const file of handWritten) {
  if (dockerExcludes(file)) {
    report(
      '.dockerignore: hand-written files among the outputs that the docker context leaves out. Re-include them with `!`',
      file
    );
  }
}

// turbo.json: a task's outputs take every file it writes inside its package
// folder, and no hand-written file of any package.
for (const entry of GENERATED) {
  const [pkgName, task] = entry.task.split('#');
  const pkg = packages.get(pkgName);
  const resolved = pkg && turboTask(pkgName, task);
  if (!resolved) continue;
  for (const file of filesOf.get(entry)) {
    if (!file.startsWith(`${pkg.dir}/`)) continue; // outside the package: turbo cannot cache it
    if (!inOutputs(resolved.config, file.slice(pkg.dir.length + 1))) {
      report(
        'turbo.json: outputs missing from their task. Add them to its `outputs`, or a cache hit skips the generator and leaves them missing',
        file,
        resolved.key
      );
    }
  }
}
for (const [pkgName, pkg] of packages) {
  for (const task of Object.keys(pkg.scripts)) {
    const resolved = turboTask(pkgName, task);
    if (!resolved?.config.outputs?.length) continue;
    for (const file of tracked) {
      if (!file.startsWith(`${pkg.dir}/`) || committedSet.has(file)) continue;
      if (inOutputs(resolved.config, file.slice(pkg.dir.length + 1))) {
        report(
          'turbo.json: hand-written files among task outputs. Exclude them with `!`, or a cache hit restores the cached copy over them',
          file,
          `${resolved.key} in ${pkgName}`
        );
      }
    }
  }
}

// ---- Report ----------------------------------------------------------------

const outputs = generatedSet.size;
if (problems.size === 0) {
  console.log(
    `[check-generated-list] ✓ ${GENERATED.length} entries, ${outputs} generated files: ` +
      '.gitignore, .gitattributes, .dockerignore and the turbo outputs agree with the list'
  );
  process.exit(0);
}

console.error(
  `[check-generated-list] ✗ the files disagree with the list of generated paths (${LIST}):\n`
);
for (const [heading, lines] of problems) {
  console.error(`${heading}:`);
  for (const line of lines.slice(0, MAX_SHOWN)) console.error(`    ${line}`);
  if (lines.length > MAX_SHOWN) console.error(`    … and ${lines.length - MAX_SHOWN} more`);
  console.error('');
}
console.error(
  `The list says which files each generator writes and whether they are kept in git (see the top of ${LIST}).\n` +
    'Fix the file named in each heading, or the entry if the list is wrong.'
);
process.exit(1);
