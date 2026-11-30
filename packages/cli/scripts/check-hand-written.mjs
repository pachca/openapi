#!/usr/bin/env node
//
// Generated and hand-written commands share the section folders of
// src/commands. The generated ones are not in git: .gitignore ignores
// src/commands/*/*.ts and re-includes the hand-written ones by name, and the
// generate-cli task in turbo.json declares the same split as its `outputs`.
// This check keeps both lists in step with the files, by the marker that
// scripts/generate-cli.ts writes at the top of every command it makes:
//
//   - a generated file must be ignored by git, or it would be committed;
//   - a hand-written file must not be, or it would never reach git: the command
//     would vanish from every clean checkout and from the published package;
//   - a generated file must be a generate-cli output, or a turbo cache hit
//     would skip generation and leave it missing;
//   - a hand-written file must not be one, or a cache hit would restore the
//     cached copy over the edited file.
//
// Runs in `turbo check` after the CLI build (package script check-commands).
// Needs git: without a repository (the docs image has no .git) it skips.

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const COMMANDS = path.join(ROOT, 'src', 'commands');
const MARKER = 'Auto-generated from openapi.yaml';

const files = fs
  .readdirSync(COMMANDS, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .flatMap((entry) =>
    fs
      .readdirSync(path.join(COMMANDS, entry.name))
      .filter((file) => file.endsWith('.ts'))
      .map((file) => `src/commands/${entry.name}/${file}`),
  )
  .sort();

let ignored;
try {
  // --no-index judges by the rules alone, whether the file is tracked or not.
  const out = execFileSync('git', ['check-ignore', '--no-index', '--stdin', '-z'], {
    cwd: ROOT,
    input: files.join('\0'),
    encoding: 'utf8',
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  ignored = new Set(out.split('\0').filter(Boolean));
} catch (error) {
  if (error.status === 1) {
    ignored = new Set(); // exit 1: none of the files is ignored
  } else {
    console.log('[check-hand-written] skipped: no git repository here');
    process.exit(0);
  }
}

// The generate-cli outputs in turbo.json, matched the way turbo does: a file is
// an output when a pattern takes it and no `!` pattern gives it back.
const turbo = JSON.parse(fs.readFileSync(path.join(ROOT, '..', '..', 'turbo.json'), 'utf8'));
const outputs = turbo.tasks?.['generate-cli']?.outputs ?? [];
const toRegExp = (glob) =>
  new RegExp(
    `^${glob
      .replace(/[.+^${}()|[\]\\]/g, '\\$&')
      .replace(/\*\*/g, '\0')
      .replace(/\*/g, '[^/]*')
      .replace(/\0/g, '.*')}$`,
  );
const take = outputs.filter((o) => !o.startsWith('!')).map(toRegExp);
const giveBack = outputs.filter((o) => o.startsWith('!')).map((o) => toRegExp(o.slice(1)));
const isOutput = (file) => take.some((re) => re.test(file)) && !giveBack.some((re) => re.test(file));

const problems = [];
let generatedCount = 0;
for (const file of files) {
  const generated = fs.readFileSync(path.join(ROOT, file), 'utf8').includes(MARKER);
  if (generated) generatedCount++;
  if (generated && !ignored.has(file)) {
    problems.push(`${file} is generated, but .gitignore does not ignore it`);
  }
  if (!generated && ignored.has(file)) {
    problems.push(
      `${file} is hand-written, but .gitignore ignores it: add \`!/packages/cli/${file}\` there`,
    );
  }
  if (generated && !isOutput(file)) {
    problems.push(`${file} is generated, but not among the generate-cli outputs in turbo.json`);
  }
  if (!generated && isOutput(file)) {
    problems.push(
      `${file} is hand-written, but the generate-cli outputs in turbo.json take it: add \`!${file}\` there`,
    );
  }
}

if (problems.length > 0) {
  console.error('[check-hand-written] generated and hand-written commands are mixed up:\n');
  for (const problem of problems) console.error(`  - ${problem}`);
  console.error(
    `\nGenerated commands start with "// ${MARKER}". Hand-written ones in a generated` +
      '\nsection are re-included by name in .gitignore and excluded from the generate-cli' +
      '\noutputs in turbo.json.',
  );
  process.exit(1);
}

console.log(
  `[check-hand-written] ✓ ${generatedCount} generated commands ignored by git and declared as outputs, ` +
    `${files.length - generatedCount} hand-written ones in git`,
);
