// Published products and where their code, generated outputs and changelogs
// live. Shared by scripts/release-plan.mjs (the gate: a product's build changed
// ↔ a release is declared), scripts/check-changelog-sync.mjs (versions agree
// across the release entries and the packages' own changelogs) and
// scripts/check-registries.mjs (the daily check that the top version of each
// product with `npm` reached npm and its other registries). Every
// product declares a release with the top entry of its product in
// apps/docs/data/releases.json.
//
// Fields:
//   product          the product of its entries in apps/docs/data/releases.json,
//                    whose top entry declares the version
//   label            the name in reports
//   dirs             the product's files: everything tracked under them, plus
//                    all its outputs on disk (every entry of the product in
//                    scripts/lib/generated.mjs, kept in git or not), is what
//                    release-plan hashes after regenerating each checkout
//   untracked        the product's generated outputs that are not in git:
//                    its entries with `git: false` in scripts/lib/generated.mjs,
//                    the one list of generated paths. release-plan fails when
//                    an untracked file under `dirs` is neither one of them nor
//                    build noise, so a new output cannot slip past unseen
//   npm              the package on npm, where the publish gate ships the top
//                    version. A changed build under the base's top version
//                    passes release-plan only while npm does not have that
//                    version yet. None for the plugin: hosts read it from main,
//                    so a version in main is out, and a change needs a new one.
//                    Only products with `npm` get the daily registry check,
//                    which takes their publish workflow from the workflow that
//                    runs scripts/check-release.mjs for the product
//   ownChangelogs    the package's own changelogs, left out of the build hash:
//                    they record a release rather than change the code. The
//                    release itself is declared in releases.json
//   versionSource    the package's own files that repeat that version, one
//                    `{file | files, type}` or a list of them. `type` is `json`
//                    (the top entry of a JSON changelog), `md` (the top
//                    `## X.Y.Z` heading of a markdown changelog) or `manifest`
//                    (the `version` field of a JSON file, which release-plan
//                    leaves out of the build hash). check-changelog-sync fails
//                    when one of them says another version or none. `stamped`:
//                    the docs build writes the version there, never by hand
//   stepFromBase     no registry and so no check-release: a new latest version
//                    in releases.json must be exactly one semver step above the
//                    latest one at the base, checked by check-changelog-sync

import { notInGit, stampedFields } from './generated.mjs';

export const PACKAGES = [
  {
    product: 'cli',
    label: 'CLI',
    dirs: ['packages/cli'],
    untracked: notInGit('cli'),
    npm: '@pachca/cli',
    // `CHANGELOG.md` is generated from `changelog.json` by patch-manifest.js.
    ownChangelogs: ['packages/cli/CHANGELOG.md', 'packages/cli/src/data/changelog.json'],
    versionSource: { file: 'packages/cli/src/data/changelog.json', type: 'json' },
  },
  {
    product: 'n8n',
    label: 'n8n',
    dirs: ['integrations/n8n'],
    untracked: notInGit('n8n'),
    npm: 'n8n-nodes-pachca',
    // Kept by hand: no separate source.
    ownChangelogs: ['integrations/n8n/CHANGELOG.md'],
    versionSource: { file: 'integrations/n8n/CHANGELOG.md', type: 'md' },
  },
  {
    product: 'generator',
    label: 'generator',
    dirs: ['packages/generator', 'packages/openapi-parser'],
    untracked: notInGit('generator'),
    npm: '@pachca/generator',
    ownChangelogs: [],
  },
  {
    product: 'sdk',
    label: 'SDK',
    dirs: ['sdk'],
    // All six languages. An SDK release commits their code on commit R, the
    // target of the version tags (scripts/release-commit.mjs).
    untracked: notInGit('sdk'),
    // One version for all six languages: npm, PyPI and NuGet get it together.
    npm: '@pachca/sdk',
    ownChangelogs: [],
  },
  {
    // The plugin is not published to a registry: hosts read it from this
    // repository. Its version is declared by hand like every product's, as the
    // top entry with product `plugin` in releases.json, and the docs build
    // writes it into the four host manifests. Hosts take what is in main, so
    // every plugin version in main is out, and a changed plugin needs a new
    // top version: a line added to an entry already in main declares nothing
    // (no `npm`). The eval suite under evals/ is not part of the plugin.
    product: 'plugin',
    label: 'plugin',
    dirs: ['plugins/pachca', ':(exclude)plugins/pachca/evals'],
    untracked: notInGit('plugin'),
    ownChangelogs: [],
    // The four host manifests: the `plugin version` entry of the list.
    versionSource: { files: stampedFields('plugin', 'version'), type: 'manifest', stamped: true },
    stepFromBase: true,
  },
  {
    // @pachca/mcp-manifest. Its releases are those of the server that runs the
    // manifest, product `mcp` on the portal: the top `mcp` entry declares the
    // package version, as for every product, and the publish job writes it into
    // package.json before packing. The English history in CHANGELOG.md ships in
    // the tarball, and package.json and server.json at the repository root (the
    // MCP Registry entry) carry the version in git too. The manifest and its
    // schema are copied by the build from packages/spec and are not in git, so
    // a changed manifest shows up as a changed build here.
    product: 'mcp',
    label: 'mcp-manifest',
    dirs: ['packages/mcp-manifest'],
    untracked: notInGit('mcp'),
    npm: '@pachca/mcp-manifest',
    // Repeats the version of the `mcp` entry, in English.
    ownChangelogs: ['packages/mcp-manifest/CHANGELOG.md'],
    versionSource: [
      { file: 'packages/mcp-manifest/CHANGELOG.md', type: 'md' },
      { files: ['packages/mcp-manifest/package.json', 'server.json'], type: 'manifest' },
    ],
  },
];
