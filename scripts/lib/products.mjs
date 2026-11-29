// Published products and where their code, generated outputs and changelogs
// live. Shared by scripts/release-plan.mjs (the gate: a product's build changed
// ↔ a release is declared) and scripts/check-changelog-sync.mjs (versions
// agree across the release entries and the packages' own changelogs).
//
// Fields:
//   dirs             the product's files: everything tracked under them, plus
//                    its `untracked` outputs, is what release-plan hashes
//   untracked        generated outputs under `dirs` that are not in git
//                    (gitignored and made by the build). release-plan hashes
//                    them after regenerating each checkout and fails when an
//                    ignored file under `dirs` is neither listed here nor build
//                    noise, so a new output cannot slip past unseen. Hand-written
//                    files inside these paths stay in git.
//   ownChangelogs    files that declare a release rather than change the code,
//                    left out of the build hash
//   sourceChangelogs the changelogs whose new entry declares a release (a
//                    generated changelog changing alone declares nothing)
//   versionSource    where the package's own latest version is read, which must
//                    equal its latest entry in apps/docs/data/releases.json
//   selfVersioned    released outside the portal: CHANGELOG.md declares a
//                    release, package.json carries the version
//   portalProduct    the portal product whose entry must carry the same version

export const PACKAGES = [
  {
    product: 'cli',
    label: 'CLI',
    dirs: ['packages/cli'],
    // Every file under src/commands except the hand-written ones (auth/,
    // config/, bots/listen-events.ts and the top-level commands), and every
    // file under src/data except changelog.json, which stay in git.
    untracked: [
      'packages/cli/src/commands',
      'packages/cli/src/data',
      'packages/cli/README.md',
      'packages/cli/oclif.manifest.json',
      'packages/cli/CHANGELOG.md',
    ],
    ownChangelogs: ['packages/cli/CHANGELOG.md', 'packages/cli/src/data/changelog.json'],
    // `CHANGELOG.md` is generated from `changelog.json` by patch-manifest.js,
    // so a diff there alone is a sync-fix, not a new release declaration.
    sourceChangelogs: ['packages/cli/src/data/changelog.json'],
    versionSource: { file: 'packages/cli/src/data/changelog.json', type: 'json' },
  },
  {
    product: 'n8n',
    label: 'n8n',
    dirs: ['integrations/n8n'],
    // Except nodes/Pachca/GenericFunctions.ts, nodes/Pachca/V1/** and the svg
    // icons, which are hand-written and stay in git.
    untracked: ['integrations/n8n/nodes', 'integrations/n8n/credentials'],
    ownChangelogs: ['integrations/n8n/CHANGELOG.md'],
    // n8n keeps its CHANGELOG.md by hand: no separate source.
    sourceChangelogs: ['integrations/n8n/CHANGELOG.md'],
    versionSource: { file: 'integrations/n8n/CHANGELOG.md', type: 'md' },
  },
  {
    product: 'generator',
    label: 'generator',
    dirs: ['packages/generator', 'packages/openapi-parser'],
    untracked: [],
    ownChangelogs: [],
    sourceChangelogs: [],
  },
  {
    product: 'sdk',
    label: 'SDK',
    dirs: ['sdk'],
    // TypeScript, Python and C#. Except the hand-written pyproject.toml,
    // pachca/py.typed, README.md, .gitignore and Pachca.csproj in them. The
    // Go, Kotlin and Swift outputs stay in git.
    untracked: ['sdk/typescript/src/generated', 'sdk/python/generated', 'sdk/csharp/generated'],
    ownChangelogs: [],
    sourceChangelogs: [],
  },
  {
    // The plugin is not published to a registry: hosts read it from this
    // repository. Its version is set by the docs build (one patch above the one
    // in main once the plugin files change) and recorded in plugin-version.json,
    // so a changed plugin needs a release entry with that version. The eval
    // suite under evals/ is not part of the plugin.
    product: 'plugin',
    label: 'plugin',
    dirs: ['plugins/pachca', ':(exclude)plugins/pachca/evals'],
    untracked: [],
    ownChangelogs: [],
    sourceChangelogs: [],
    versionSource: { file: 'apps/docs/scripts/skills/plugin-version.json', type: 'record' },
  },
  {
    // Not on the portal: the version is in package.json and the history in
    // CHANGELOG.md. The manifest and its schema are copied by the build from
    // packages/spec and are not in git, so a changed manifest shows up as a
    // changed build here and needs a new CHANGELOG entry.
    product: 'mcp-manifest',
    label: 'mcp-manifest',
    dirs: ['packages/mcp-manifest'],
    untracked: [
      'packages/mcp-manifest/mcp-manifest.json',
      'packages/mcp-manifest/mcp-manifest.schema.json',
    ],
    // The server that runs the manifest is on the portal as product `mcp`: a new
    // manifest version needs a release entry there with the same version.
    portalProduct: 'mcp',
    selfVersioned: {
      changelog: 'packages/mcp-manifest/CHANGELOG.md',
      packageJson: 'packages/mcp-manifest/package.json',
    },
  },
];
