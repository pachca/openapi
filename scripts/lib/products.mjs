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
//   dirs             the product's files, as git pathspecs: everything tracked
//                    under them, plus all its outputs on disk (every entry of
//                    the product in scripts/lib/generated.mjs, kept in git or
//                    not), is what release-plan hashes after regenerating each
//                    checkout. They name what can change what users get: the
//                    files that ship, and the files that shape what ships, the
//                    ones outside the product folder included (the SwiftPM
//                    manifest, the JitPack recipe, the plugin marketplaces).
//                    `:(exclude)` leaves out a file only when it neither ships
//                    nor can change a shipped artifact unseen: tests, test and
//                    lint configs, read-only checks, and the npm-workspace
//                    scripts of the Go, Kotlin and Swift SDKs, which run only
//                    before commit R, and R takes only listed outputs. A script
//                    that runs in a publish build stays (the CLI and n8n
//                    generators, the Python and C# SDK scripts): it could write
//                    straight into dist/ or bin/, which ship and are never
//                    hashed. What acts only when publishing is not hashed
//                    either: the publish workflows (Node, .NET and Python
//                    versions, pack and publish flags), release-commit.mjs, and
//                    the toolchain versions in bun.lock that compile dist/
//   bundles          workspaces whose runtime dependencies the product inlines
//                    into what it ships: release-plan hashes their versions in
//                    bun.lock, so a lockfile-only bump of one needs a release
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
//   npmAlso          the other npm packages of the same release, under the same
//                    version: the daily registry check asks npm for each
//   ownChangelogs    the package's own changelogs, left out of the build hash:
//                    they record a release rather than change the code. The
//                    release itself is declared in releases.json
//   prereleases      the publish gate accepts X.Y.Z-beta.N for the product
//                    (check-release --allow-prerelease): release-plan then lets
//                    a declared beta go out without a build change, because a
//                    beta tries the publishing, not the code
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

import { readFileSync } from 'node:fs';
import { notInGit, stampedFields } from './generated.mjs';

// The ready apps that @pachca/create-app ships in dist/examples
// (`npm create @pachca/app -- --from <name>`): the same list drives its build.
const EXAMPLES = JSON.parse(readFileSync(new URL('../../packages/create-app/examples.json', import.meta.url), 'utf8'));

export const PACKAGES = [
  {
    product: 'cli',
    label: 'CLI',
    dirs: [
      'packages/cli',
      ':(exclude)packages/cli/tests',
      ':(exclude)packages/cli/vitest.config.ts',
      ':(exclude)packages/cli/scripts/check-commands-coverage.mjs',
      ':(exclude)packages/cli/scripts/check-hand-written.mjs',
    ],
    untracked: notInGit('cli'),
    npm: '@pachca/cli',
    // `CHANGELOG.md` is generated from `changelog.json` by patch-manifest.js.
    ownChangelogs: ['packages/cli/CHANGELOG.md', 'packages/cli/src/data/changelog.json'],
    versionSource: { file: 'packages/cli/src/data/changelog.json', type: 'json' },
  },
  {
    product: 'n8n',
    label: 'n8n',
    // docs/ and examples/ are in the package `files`: they ship.
    dirs: [
      'integrations/n8n',
      ':(exclude)integrations/n8n/tests',
      ':(exclude)integrations/n8n/vitest.config.mjs',
      ':(exclude)integrations/n8n/eslint.config.mjs',
      ':(exclude)integrations/n8n/changelog.json',
      ':(exclude)integrations/n8n/scripts/freeze-v1.ts',
      ':(exclude)integrations/n8n/scripts/lint-scan.mjs',
    ],
    untracked: notInGit('n8n'),
    npm: 'n8n-nodes-pachca',
    // Kept by hand: no separate source.
    ownChangelogs: ['integrations/n8n/CHANGELOG.md'],
    versionSource: { file: 'integrations/n8n/CHANGELOG.md', type: 'md' },
  },
  {
    product: 'generator',
    label: 'generator',
    dirs: [
      'packages/generator',
      'packages/openapi-parser',
      ':(exclude)packages/generator/tests',
      ':(exclude)packages/generator/vitest.config.ts',
    ],
    // `bun build --packages=bundle` inlines the parser and its js-yaml.
    bundles: ['packages/generator', 'packages/openapi-parser'],
    untracked: notInGit('generator'),
    npm: '@pachca/generator',
    ownChangelogs: [],
  },
  {
    product: 'sdk',
    label: 'SDK',
    // Package.swift is the manifest SwiftPM reads at the version tag,
    // jitpack.yml the recipe JitPack builds the Kotlin SDK with, and the go
    // command puts LICENSE into the Go module. The package.json of the Go,
    // Kotlin and Swift folders run only before commit R, which takes only
    // listed outputs. Those of Python and C# stay: publish-py and publish-cs
    // run them at the tag and upload generated/dist and bin/Release by glob.
    // The READMEs of Go, Kotlin and Swift ship in no artifact. Tests and the
    // build files of the examples stay: they run before commit R in the tree
    // whose ignored outputs R takes.
    dirs: [
      'sdk',
      'Package.swift',
      'jitpack.yml',
      'LICENSE',
      ':(exclude)sdk/go/package.json',
      ':(exclude)sdk/kotlin/package.json',
      ':(exclude)sdk/swift/package.json',
      ':(exclude)sdk/go/README.md',
      ':(exclude)sdk/kotlin/README.md',
      ':(exclude)sdk/swift/README.md',
      ':(exclude)sdk/examples-location.json',
      ':(exclude)sdk/typescript/examples',
      ':(exclude)sdk/go/examples',
      ':(exclude)sdk/kotlin/examples',
      ':(exclude)sdk/swift/examples/Sources',
      ':(exclude,glob)sdk/csharp/examples/*.cs',
    ],
    // All six languages. An SDK release commits their code on commit R, the
    // target of the version tags (scripts/release-commit.mjs).
    untracked: notInGit('sdk'),
    // One version for all six languages: npm, PyPI and NuGet get it together.
    npm: '@pachca/sdk',
    prereleases: true,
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
    // Hosts read the marketplaces from main together with the plugin.
    dirs: [
      'plugins/pachca',
      ':(exclude)plugins/pachca/evals',
      '.claude-plugin/marketplace.json',
      '.agents/plugins/marketplace.json',
      '.cursor-plugin/marketplace.json',
    ],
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
    // server.json is the MCP Registry entry, published with an mcp release.
    dirs: ['packages/mcp-manifest', 'server.json'],
    untracked: notInGit('mcp'),
    npm: '@pachca/mcp-manifest',
    // Repeats the version of the `mcp` entry, in English.
    ownChangelogs: ['packages/mcp-manifest/CHANGELOG.md'],
    versionSource: [
      { file: 'packages/mcp-manifest/CHANGELOG.md', type: 'md' },
      { files: ['packages/mcp-manifest/package.json', 'server.json'], type: 'manifest' },
    ],
  },
  {
    // @pachca/app-sdk, @pachca/app-react and @pachca/create-app go out as one
    // release under one number: the top `apps` entry. The packages keep 0.0.0
    // in git, apps.yml writes the version into all three before packing. The
    // examples of packages/create-app/examples.json ship inside create-app, so
    // an edit to one of those app-tests folders is an `apps` build change.
    // What `pachca-app check`, `build` and `preview` leave in them is not.
    // The screen blocks of docs-components ship inside app-react (dist/blocks),
    // copied by its build, so an edit to one of them is an `apps` change too.
    product: 'apps',
    label: 'apps',
    dirs: [
      'packages/app-sdk',
      'packages/app-react',
      'packages/create-app',
      ...EXAMPLES.map((e) => `packages/app-tests/apps/${e.dir}`),
      'packages/app-tests/apps/docs-components/src/blocks',
      ':(exclude)packages/app-sdk/tests',
      ':(exclude)packages/app-sdk/vitest.config.ts',
      ':(exclude)packages/app-react/tests',
      ':(exclude)packages/app-react/vitest.config.ts',
      ':(exclude,glob)packages/app-tests/apps/*/_generated/**',
      ':(exclude,glob)packages/app-tests/apps/*/.preview/**',
    ],
    untracked: notInGit('apps'),
    npm: '@pachca/app-sdk',
    npmAlso: ['@pachca/app-react', '@pachca/create-app'],
    prereleases: true,
    ownChangelogs: [],
  },
];
