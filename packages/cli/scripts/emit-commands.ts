/**
 * D2 — emit src/data/commands.json for the docs Commands page.
 *
 * Runs AFTER `oclif manifest` (oclif.manifest.json must exist). Reuses the
 * SAME normalization as the `introspect` command (src/lib/manifest.ts):
 * one parsing logic, one data source (oclif.manifest.json). The docs read
 * the JSON via a cwd-relative path — no cross-package TS import.
 *
 * Usage: bun scripts/emit-commands.ts
 */
import * as fs from 'node:fs';
import * as path from 'node:path';
import { BaseCommand } from '../src/base-command.js';
import { groupCommandsBySection, type ManifestCommands } from '../src/lib/manifest.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const manifestPath = path.join(ROOT, 'oclif.manifest.json');
const outPath = path.join(ROOT, 'src', 'data', 'commands.json');

if (!fs.existsSync(manifestPath)) {
  // commands.json is not in git: without it the docs commands page would be
  // built from a stale local copy or fail later, far from the cause.
  console.error('  ✗ commands.json not generated: oclif.manifest.json not found (run `oclif manifest` first)');
  process.exit(1);
}

const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8')) as {
  commands?: ManifestCommands;
};
const commands = manifest.commands ?? {};
const baseFlagNames = new Set(Object.keys(BaseCommand.baseFlags));
// Descriptions too: a command that redefines a global flag with its own meaning
// keeps it in its own list instead of being silently dropped.
const baseFlagDescriptions = new Map(
  Object.entries(BaseCommand.baseFlags as Record<string, { description?: string }>).map(
    ([name, def]) => [name, def.description ?? ''],
  ),
);
const sections = groupCommandsBySection(commands, baseFlagNames, baseFlagDescriptions);

// Atomic write: docs build may read this file concurrently (turbo runs the
// docs build in parallel with no ordering dependency). tmp + rename so a
// concurrent reader sees either the old complete file or the new one,
// never a partially written one.
const tmpPath = `${outPath}.tmp`;
fs.writeFileSync(tmpPath, JSON.stringify(sections, null, 2));
fs.renameSync(tmpPath, outPath);
console.log(
  `  Generated commands.json (${sections.length} sections, ${Object.keys(commands).length} commands)`,
);
