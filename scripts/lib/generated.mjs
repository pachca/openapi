// Every generator output of the repository, in one list: which files a
// generator writes, whether they are kept in git, which product ships them,
// which turbo task writes them and which hand-written files sit among them.
//
// Read in code by scripts/lib/products.mjs (the not-in-git outputs of each
// product, hashed by scripts/release-plan.mjs) and scripts/check-generated-sync.mjs
// (the committed outputs and the folders it checks after regenerating).
// .gitignore, .gitattributes, .dockerignore and turbo.json cannot import it:
// scripts/check-generated-list.mjs checks the files on disk after a build
// against this list and against each of them.
//
// Fields of an entry:
//   name      what it is, for messages
//   task      the turbo task that writes the files, `package#task`. Its
//             `outputs` in turbo.json must take every file inside the package
//             folder. Files outside it (AGENTS.md, the plugin files) cannot be
//             turbo outputs: they are committed, so a cache hit leaves the
//             committed copy, and check-generated-sync rebuilds with --force
//   product   the product in scripts/lib/products.mjs that ships the files, or
//             null (the spec, the docs site, the agent instructions)
//   git       true: committed, and marked `linguist-generated` in
//             .gitattributes. false: not in git, so .gitignore ignores the
//             files, .dockerignore keeps stale local copies out of the image,
//             and every job that needs them builds them
//   files     globs from the repository root: `*` and `?` stay inside a folder,
//             `**` spans folders
//   except    files inside the folders of `files` that this entry does not
//             write: hand-written ones (in git, not ignored, not turbo outputs,
//             not `linguist-generated`) or another entry's outputs
//   field     the generator writes only this JSON field: the file is otherwise
//             hand-written, so it is in git without `linguist-generated`
//   checkedBy 'test': the package's tests compare the files with the generator,
//             so check-generated-sync leaves them out

export const GENERATED = [
  {
    name: 'OpenAPI spec',
    task: '@pachca/spec#generate',
    product: null,
    git: false,
    files: ['packages/spec/openapi.yaml'],
  },
  {
    name: 'English spec',
    task: '@pachca/spec#overlay:apply',
    product: null,
    git: false,
    files: ['packages/spec/openapi.en.yaml'],
  },
  {
    name: 'MCP manifest',
    task: '@pachca/spec#generate-mcp',
    product: null,
    git: false,
    files: ['packages/spec/mcp-manifest.json'],
  },
  {
    // The schema is a copy of the hand-written packages/spec/mcp-manifest.schema.json,
    // skills/ a copy of the plugin's knowledge skills (scripts/copy-skills.mjs), so
    // a changed knowledge skill is a changed mcp build too.
    name: 'MCP manifest package copies',
    task: '@pachca/mcp-manifest#build',
    product: 'mcp',
    git: false,
    files: [
      'packages/mcp-manifest/mcp-manifest.json',
      'packages/mcp-manifest/mcp-manifest.schema.json',
      'packages/mcp-manifest/skills/**',
    ],
  },
  {
    // The top-level src/commands/*.ts are hand-written too, outside these globs.
    name: 'CLI commands',
    task: '@pachca/cli#generate-cli',
    product: 'cli',
    git: false,
    files: ['packages/cli/src/commands/*/*.ts'],
    except: [
      'packages/cli/src/commands/auth/*.ts',
      'packages/cli/src/commands/config/*.ts',
      'packages/cli/src/commands/bots/listen-events.ts',
      'packages/cli/src/commands/messages/watch.ts',
    ],
  },
  {
    name: 'CLI data and README',
    task: '@pachca/cli#generate-cli',
    product: 'cli',
    git: false,
    files: ['packages/cli/src/data/*.json', 'packages/cli/README.md'],
    // changelog.json is hand-written, commands.json is the CLI build's.
    except: ['packages/cli/src/data/changelog.json', 'packages/cli/src/data/commands.json'],
  },
  {
    name: 'CLI build outputs',
    task: '@pachca/cli#build',
    product: 'cli',
    git: false,
    files: [
      'packages/cli/src/data/commands.json',
      'packages/cli/oclif.manifest.json',
      'packages/cli/CHANGELOG.md',
    ],
  },
  {
    // In git: n8n's community package scanner lints the source of the commit
    // that npm provenance records for the published version, downloaded from
    // GitHub, and fails a node whose credentials or node files are missing
    // there. CI regenerates them and check-generated-sync holds them equal.
    name: 'n8n node',
    task: 'n8n-nodes-pachca#generate-n8n',
    product: 'n8n',
    git: true,
    files: ['integrations/n8n/nodes/**', 'integrations/n8n/credentials/**'],
    except: [
      'integrations/n8n/nodes/Pachca/GenericFunctions.ts',
      'integrations/n8n/nodes/Pachca/V1/**',
      'integrations/n8n/nodes/Pachca/*.svg',
      'integrations/n8n/credentials/*.svg',
    ],
  },
  {
    // src/index.ts next to it is hand-written.
    name: 'TypeScript SDK',
    task: '@pachca/sdk#generate',
    product: 'sdk',
    git: false,
    files: ['sdk/typescript/src/generated/**'],
  },
  {
    name: 'apps API client',
    task: '@pachca/app-sdk#generate',
    product: 'apps',
    git: false,
    files: ['packages/app-sdk/src/generated/**'],
  },
  {
    name: 'Python SDK',
    task: '@pachca/python#generate',
    product: 'sdk',
    git: false,
    files: ['sdk/python/generated/**'],
    except: [
      'sdk/python/generated/pachca/py.typed',
      'sdk/python/generated/pyproject.toml',
      'sdk/python/generated/README.md',
      'sdk/python/generated/.gitignore',
    ],
  },
  {
    name: 'C# SDK',
    task: '@pachca/csharp#generate',
    product: 'sdk',
    git: false,
    files: ['sdk/csharp/generated/**'],
    except: ['sdk/csharp/generated/Pachca.csproj', 'sdk/csharp/generated/README.md'],
  },
  {
    // Go modules, SwiftPM and JitPack install the Go, Kotlin and Swift SDKs
    // from the repository by the version tag, and the tag points at commit R
    // (sdk.yml): the release commit plus its generated code. Out of git on the
    // branches, like the other SDKs.
    name: 'Go SDK',
    task: '@pachca/go#generate',
    product: 'sdk',
    git: false,
    files: ['sdk/go/generated/**'],
    except: ['sdk/go/generated/go.mod'],
  },
  {
    name: 'Kotlin SDK',
    task: '@pachca/kotlin#generate',
    product: 'sdk',
    git: false,
    files: ['sdk/kotlin/generated/**'],
    except: [
      'sdk/kotlin/generated/build.gradle.kts',
      'sdk/kotlin/generated/settings.gradle.kts',
      'sdk/kotlin/generated/gradlew',
      'sdk/kotlin/generated/gradlew.bat',
      'sdk/kotlin/generated/gradle/**',
    ],
  },
  {
    name: 'Swift SDK',
    task: '@pachca/swift#generate',
    product: 'sdk',
    git: false,
    files: ['sdk/swift/generated/**'],
  },
  {
    // apps/docs/scripts/generate-llms.ts and scripts/skills/generate.ts. The
    // images, the n8n workflow examples, the icons and the search engines'
    // verification files in public/ are hand-written.
    name: 'docs site artifacts',
    task: '@pachca/docs#generate-llms',
    product: null,
    git: false,
    files: [
      'apps/docs/public/*.md',
      'apps/docs/public/llms*.txt',
      'apps/docs/public/pachca.postman_collection.json',
      'apps/docs/public/api/**',
      'apps/docs/public/guides/**',
      'apps/docs/public/updates/**',
      'apps/docs/public/skills/**',
      'apps/docs/public/.well-known/skills/**',
      'apps/docs/public/.well-known/agent-skills/**',
    ],
  },
  {
    // apps/docs/scripts/generate-apps-reference.ts, from packages/app-sdk and
    // packages/app-react, the texts in apps/docs/data/apps-reference.yaml and the
    // code of the examples the pages show.
    name: 'apps reference of the docs',
    task: '@pachca/docs#generate-apps-reference',
    product: null,
    git: false,
    files: ['apps/docs/data/apps-reference.json'],
  },
  {
    name: 'agent instructions',
    task: '@pachca/docs#generate-llms',
    product: null,
    git: true,
    files: ['AGENTS.md'],
  },
  {
    name: 'plugin eval tool schemas',
    task: '@pachca/docs#generate-llms',
    product: null,
    git: true,
    files: ['plugins/pachca/evals/mocks/pachca/_tools.json'],
  },
  {
    // From the top plugin entry in apps/docs/data/releases.json.
    name: 'plugin version',
    task: '@pachca/docs#generate-llms',
    product: 'plugin',
    git: true,
    field: 'version',
    files: [
      'plugins/pachca/plugin.json',
      'plugins/pachca/.claude-plugin/plugin.json',
      'plugins/pachca/.codex-plugin/plugin.json',
      'plugins/pachca/.cursor-plugin/plugin.json',
    ],
  },
  {
    // `cd packages/generator && npm run regen-snapshots`
    name: 'generator test snapshots',
    task: '@pachca/generator#update-snapshots',
    product: 'generator',
    git: true,
    checkedBy: 'test',
    files: ['packages/generator/tests/*/snapshots/**'],
  },
];

// What installing, building and running tools leave next to the outputs.
// Ignored by .gitignore too, but none of it is a generator output.
const NOISE_DIRS = new Set([
  'node_modules',
  'dist',
  '.turbo',
  '.next',
  '__pycache__',
  '.pytest_cache',
  '.mypy_cache',
  'bin',
  'obj',
  'build',
  '.build',
  '.gradle',
  '.kotlin',
]);

/**
 * Pathspecs that keep the NOISE_DIRS out of a `git ls-files --others` listing,
 * which lists ignored files too: a large node_modules would otherwise flood it.
 */
export const noiseExcludes = [...NOISE_DIRS].map((dir) => `:(exclude,glob)**/${dir}/**`);

/** A build or tool leftover, not an output: see NOISE_DIRS. */
export function isNoise(file) {
  const segments = file.replace(/\/$/, '').split('/');
  const name = segments.at(-1);
  return (
    segments.some((s) => NOISE_DIRS.has(s) || s.endsWith('.egg-info')) ||
    name === '.DS_Store' ||
    /\.(tsbuildinfo|pyc|tmp)$/.test(name)
  );
}

// A glob as a regular expression over paths with `/`: `*` and `?` stay inside
// a folder, `**` spans any number of them (`a/**` is everything under a,
// `**/b` is b at any depth). turbo reads its `outputs` the same way.
export function globToRegExp(glob) {
  let re = '';
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    const atSegmentStart = i === 0 || glob[i - 1] === '/';
    if (c === '*' && glob[i + 1] === '*' && atSegmentStart && glob[i + 2] === '/') {
      re += '(?:.*/)?';
      i += 2;
    } else if (c === '*' && glob[i + 1] === '*' && atSegmentStart && i + 2 === glob.length) {
      re += '.*';
      i += 1;
    } else if (c === '*') {
      re += '[^/]*';
    } else if (c === '?') {
      re += '[^/]';
    } else {
      re += c.replace(/[.+^${}()|[\]\\]/g, '\\$&');
    }
  }
  return new RegExp(`^${re}$`);
}

const compiled = new Map();
const regExp = (glob) => {
  if (!compiled.has(glob)) compiled.set(glob, globToRegExp(glob));
  return compiled.get(glob);
};

/** Whether a path matches one of the globs. */
export const matchesAny = (globs, file) => (globs ?? []).some((glob) => regExp(glob).test(file));

/** Whether the entry writes the file (a path from the repository root). */
export const writes = (entry, file) =>
  !isNoise(file) && matchesAny(entry.files, file) && !matchesAny(entry.except, file);

/**
 * The folder a glob lives in: the path before its first segment with a
 * wildcard, or null for a plain file path.
 */
export function folderOf(glob) {
  const segments = glob.split('/');
  const wild = segments.findIndex((s) => /[*?]/.test(s));
  return wild === -1 ? null : segments.slice(0, wild).join('/');
}

/** The folders the entries' globs live in, deduplicated. */
export const foldersOf = (entries) =>
  [
    ...new Set(entries.flatMap((e) => e.files.map(folderOf)).filter((f) => f !== null && f !== '')),
  ].sort();

/**
 * Paths to list with `git ls-files` to find the entries' files: the folders of
 * their globs and their plain file paths. Filter the result with `writes`.
 */
export const pathsOf = (entries) => [
  ...new Set([
    ...foldersOf(entries),
    ...entries.flatMap((e) => e.files.filter((f) => folderOf(f) === null)),
  ]),
];

/** A glob as a git pathspec, so `*` stays inside a folder as it does here. */
export const pathspec = (glob) => `:(glob)${glob}`;

/** The not-in-git outputs of a product. */
export const notInGit = (product) => GENERATED.filter((e) => e.product === product && !e.git);

/** The files where the generator writes only this field, for a product. */
export const stampedFields = (product, field) =>
  GENERATED.filter((e) => e.product === product && e.field === field).flatMap((e) => e.files);
