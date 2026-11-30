# Contributors

## How to Contribute

1. Fork the repository
2. Create a feature branch from `develop`: every change lands there, and `main` holds what is released
3. Make your changes, without a version or a changelog entry: the next release declares them
4. Run `npx turbo build && npx turbo check` to verify
5. Submit a pull request into `develop` (the repository's `CONTRIBUTING.md` has the whole flow)

## Project Structure

```text
integrations/n8n/
├── scripts/                    # Generator code
│   ├── generate-n8n.ts             # Main generator (~1000 lines)
│   ├── freeze-v1.ts                # Captures V1 snapshot from npm
│   └── utils.ts                    # Body field extraction helpers
├── nodes/Pachca/               # Node files
│   ├── Pachca.node.ts              # VersionedNodeType wrapper (generated)
│   ├── SharedRouter.ts             # Shared router with V1→V2 translation (generated)
│   ├── PachcaTrigger.node.ts       # Trigger node (generated)
│   ├── *.node.json                 # Codex files: category and docs link (generated)
│   ├── GenericFunctions.ts         # Utilities (hand-written)
│   ├── pachca.svg, pachca.dark.svg # Node icons (hand-written)
│   ├── V1/
│   │   ├── PachcaV1.node.ts        # Frozen V1 class
│   │   └── *Description.ts         # 12 frozen V1 descriptions
│   └── V2/                         # Generated, icons copied from nodes/Pachca
│       ├── PachcaV2.node.ts        # Generated V2 class
│       └── *Description.ts         # Generated V2 descriptions, Form included
├── credentials/                # PachcaApi.credentials.ts (generated), icons (hand-written)
├── icons/                      # Node icons (SVG adaptive + PNG)
├── tests/                      # Unit + contract tests (vitest)
├── e2e/                        # Playwright E2E tests
├── examples/                   # Example workflow JSON files
├── docs/                       # Documentation
└── changelog.json              # Version history
```

## Key Guidelines

- **Do not manually edit generated files** — modify the generator instead
- **V1/ files keep old workflows working** — never change a parameter `name`, option `value`, default, nesting or `displayOptions` there. Labels, descriptions, option order and UI hints follow the n8n community scanner. `V1/pachca.svg` and `V1/pachca.dark.svg` are icon copies the scanner needs
- **GenericFunctions.ts** and the svg icons are hand-written — edit directly. The rest of `nodes/` (except the frozen `V1/`) and `credentials/PachcaApi.credentials.ts` is generated and committed: change `scripts/generate-n8n.ts`, regenerate with `npx turbo run generate-n8n --filter=n8n-nodes-pachca` (it builds the parser and the spec first) and commit the result. n8n's community package scanner lints the source of the release commit on GitHub, so the node must be in git
- **Always run tests** after changes: `npx turbo run test --filter=n8n-nodes-pachca` (generates the node first), or `cd integrations/n8n && npx vitest run` on a generated node
- **Follow n8n conventions**: `bun run lint` runs ESLint with `@n8n/node-cli` rules, and `bun run lint:scan` runs the check n8n's community package scanner runs after publish (no `eslint-disable`, V1 included; CI runs it on every pull request that touches the node)
- **Update changelog.json** when making changes that warrant a release

## Generated vs Hand-Written

The generator (`scripts/generate-n8n.ts`) reads the OpenAPI spec and produces:

- VersionedNodeType wrapper (`Pachca.node.ts`) with V1/V2 class references
- Shared router (`SharedRouter.ts`) with V1 name translation maps and route table
- V2 resource descriptions with operations, parameters, and routing, the Form resource with its visual builder included
- Trigger node (`PachcaTrigger.node.ts`) with the events from the webhook payload schemas
- Codex files (`Pachca.node.json`, `PachcaTrigger.node.json`) and copies of the node icons in `V2/`
- Credential type with fields and authentication

All of it is committed: `npx turbo build` writes it, CI checks that the committed copy matches the generator, and n8n's community package scanner lints it at the release commit.

Hand-written files handle logic that can't be expressed declaratively:

- Cursor-based pagination with retry
- S3 two-stage file upload
- Webhook signature verification
- Form template resolution
- Button layout transformation
- Error message extraction and formatting
- 5xx/429 retry with exponential backoff and jitter

## Maintainers

- [Pachca](https://github.com/pachca) — API specification and node generator

## License

MIT License — see [LICENSE](../LICENSE) for details.
