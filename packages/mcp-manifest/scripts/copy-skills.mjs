#!/usr/bin/env node
/**
 * Copies the knowledge skills of the Pachca plugin into `skills/` of the
 * package, for a server that serves them over MCP (the Skills extension,
 * `io.modelcontextprotocol/skills`).
 *
 * A knowledge skill is a folder of `plugins/pachca/skills` with a `SKILL.md`
 * whose frontmatter has no `disable-model-invocation: true`: commands run only
 * when a person calls them and stay in the plugin. Each skill goes with its
 * `SKILL.md` and the Markdown files that `SKILL.md` links to, nothing else: a
 * client reads them as resources and runs nothing. `skills/README.md` of the
 * plugin is not a skill and stays out. The docs build
 * (apps/docs/scripts/skills/generate.ts) refuses a skill with any other file.
 *
 * `knowledgeSkillFiles()` is what scripts/check-mcp-manifest.mjs compares the
 * built folder with.
 *
 * Usage: node scripts/copy-skills.mjs (from packages/mcp-manifest)
 */

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const PKG_DIR = path.join(import.meta.dirname, '..');
const SOURCE_DIR = path.join(PKG_DIR, '..', '..', 'plugins', 'pachca', 'skills');
const OUT_DIR = path.join(PKG_DIR, 'skills');

/** Files under a folder, as `/`-paths relative to it, dotfiles left out. */
function listFiles(dir, base = dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name.startsWith('.')) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...listFiles(p, base));
    else if (e.isFile()) out.push(path.relative(base, p).split(path.sep).join('/'));
  }
  return out.sort();
}

/**
 * The files the package carries: `<skill>/<path>` → absolute source path, for
 * every knowledge skill of the plugin.
 */
export function knowledgeSkillFiles(sourceDir = SOURCE_DIR) {
  const files = new Map();
  for (const e of fs
    .readdirSync(sourceDir, { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name))) {
    if (!e.isDirectory() || e.name.startsWith('.')) continue;
    const dir = path.join(sourceDir, e.name);
    const skillMdPath = path.join(dir, 'SKILL.md');
    if (!fs.existsSync(skillMdPath)) continue;
    const skillMd = fs.readFileSync(skillMdPath, 'utf8');
    const frontmatter = skillMd.match(/^---\n([\s\S]*?)\n---\n/)?.[1] ?? '';
    if (/^disable-model-invocation:\s*true\s*$/m.test(frontmatter)) continue;
    for (const file of listFiles(dir)) {
      if (file !== 'SKILL.md' && !(file.endsWith('.md') && skillMd.includes(`](${file}`))) continue;
      files.set(`${e.name}/${file}`, path.join(dir, file));
    }
  }
  return files;
}

function copy() {
  const files = knowledgeSkillFiles();
  fs.rmSync(OUT_DIR, { recursive: true, force: true });
  for (const [rel, abs] of files) {
    const out = path.join(OUT_DIR, ...rel.split('/'));
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.copyFileSync(abs, out);
  }
  const skills = new Set([...files.keys()].map((rel) => rel.split('/')[0]));
  console.log(`skills/: ${skills.size} skills, ${files.size} files`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) copy();
