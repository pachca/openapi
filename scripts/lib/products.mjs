// Published products and where their code and changelogs live. Shared by
// scripts/check-changelog-sync.mjs (the gate: code changed ↔ release declared)
// and scripts/release-plan.mjs (the same question answered by comparing
// regenerated checkouts). See check-changelog-sync.mjs for what each field means.

export const PACKAGES = [
  {
    product: 'cli',
    label: 'CLI',
    dirs: ['packages/cli'],
    // All changelog files — excluded from "code change" detection.
    ownChangelogs: ['packages/cli/CHANGELOG.md', 'packages/cli/src/data/changelog.json'],
    // SOURCE changelogs only — adding a version here declares a new release.
    // `CHANGELOG.md` is generated from `changelog.json` by patch-manifest.js
    // so a diff there alone is a sync-fix, not a new release declaration.
    sourceChangelogs: ['packages/cli/src/data/changelog.json'],
    versionSource: { file: 'packages/cli/src/data/changelog.json', type: 'json' },
  },
  {
    product: 'n8n',
    label: 'n8n',
    dirs: ['integrations/n8n'],
    ownChangelogs: ['integrations/n8n/CHANGELOG.md'],
    // n8n keeps its CHANGELOG.md by hand — no separate source.
    sourceChangelogs: ['integrations/n8n/CHANGELOG.md'],
    versionSource: { file: 'integrations/n8n/CHANGELOG.md', type: 'md' },
  },
  {
    product: 'generator',
    label: 'generator',
    dirs: ['packages/generator', 'packages/openapi-parser'],
    ownChangelogs: [],
    sourceChangelogs: [],
  },
  {
    product: 'sdk',
    label: 'SDK',
    dirs: ['sdk'],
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
    ownChangelogs: [],
    sourceChangelogs: [],
    versionSource: { file: 'apps/docs/scripts/skills/plugin-version.json', type: 'record' },
  },
  {
    // Not on the portal: the version is in package.json and the history in
    // CHANGELOG.md (see `selfVersioned` in the header). The package keeps
    // committed copies of the manifest and its schema that the build makes
    // from packages/spec (check-generated-sync holds them equal), so a changed
    // manifest is a change here and needs a new CHANGELOG entry.
    product: 'mcp-manifest',
    label: 'mcp-manifest',
    dirs: ['packages/mcp-manifest'],
    // The server that runs the manifest is on the portal as product `mcp`: a new
    // manifest version needs a release entry there with the same version.
    portalProduct: 'mcp',
    selfVersioned: {
      changelog: 'packages/mcp-manifest/CHANGELOG.md',
      packageJson: 'packages/mcp-manifest/package.json',
    },
  },
];
