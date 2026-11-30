/**
 * Loaders for generated Pachca CLI data files.
 *
 * These JSON files are produced by the CLI build (packages/cli/scripts/generate-cli.ts
 * from BaseCommand.baseFlags, scripts/emit-commands.ts from the oclif manifest).
 * They are not in git: `turbo build` makes them before the docs. The docs read
 * them via a cwd-relative path, the same pattern lib/openapi/parser.ts uses for
 * packages/spec/openapi.yaml. No cross-package TS import.
 */
import * as fs from 'fs';
import * as path from 'path';

const CLI_DATA_DIR = path.join(process.cwd(), '..', '..', 'packages', 'cli', 'src', 'data');

export interface GlobalFlag {
  name: string;
  char?: string;
  type: 'boolean' | 'string';
  description: string;
  options?: string[];
  hidden: boolean;
}

/**
 * Throws when the file is missing: an empty fallback would build the commands
 * page and the global flags table empty without a word.
 */
function readJson<T>(file: string): T {
  const filePath = path.join(CLI_DATA_DIR, file);
  if (!fs.existsSync(filePath)) {
    throw new Error(
      `${filePath} not found: it is made by the CLI build, run \`npx turbo build --filter=@pachca/cli\` first`
    );
  }
  return JSON.parse(fs.readFileSync(filePath, 'utf-8')) as T;
}

/** Visible global flags (hidden ones excluded). */
export function getGlobalFlags(): GlobalFlag[] {
  return readJson<GlobalFlag[]>('global-flags.json').filter((f) => !f.hidden);
}

export interface CommandFlag {
  name: string;
  type: string;
  required: boolean;
  description: string;
  options?: string[];
}

export interface CommandArg {
  name: string;
  required: boolean;
  description: string;
}

export interface CliCommand {
  command: string;
  summary: string;
  method: string | null;
  path: string | null;
  scope: string | null;
  plan: string | null;
  args?: CommandArg[];
  flags: CommandFlag[];
}

export interface CliSection {
  section: string;
  commands: CliCommand[];
}

/**
 * All CLI commands grouped by section — generated from oclif.manifest.json
 * via the shared src/lib/manifest.ts normalization (same logic as
 * `pachca introspect`).
 */
export function getCliSections(): CliSection[] {
  return readJson<CliSection[]>('commands.json');
}
