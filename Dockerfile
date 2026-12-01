# The build runs Node tools as well as Bun ones (tsx for the n8n node generator,
# which fails under Bun), so the builder is the Node image of CI with the Bun
# binary of the same version as the runner. The runner needs only Bun.
FROM node:20.20.2-bookworm-slim AS builder
COPY --from=oven/bun:1.3.4 /usr/local/bin/bun /usr/local/bin/bun
WORKDIR /app

COPY bun.lock package.json turbo.json ./
COPY apps/docs/package.json apps/docs/package.json
COPY packages/spec/package.json packages/spec/package.json
COPY packages/cli/package.json packages/cli/package.json
COPY packages/openapi-parser/package.json packages/openapi-parser/package.json
COPY packages/generator/package.json packages/generator/package.json
# Every workspace of bun.lock: with a manifest missing, --frozen-lockfile sees a
# different workspace set and refuses to install.
COPY packages/mcp-manifest/package.json packages/mcp-manifest/package.json
COPY packages/app-sdk/package.json packages/app-sdk/package.json
COPY packages/app-react/package.json packages/app-react/package.json
COPY packages/app-tests/package.json packages/app-tests/package.json
COPY packages/create-app/package.json packages/create-app/package.json
COPY integrations/n8n/package.json integrations/n8n/package.json
COPY sdk/typescript/package.json sdk/typescript/package.json
COPY sdk/python/package.json sdk/python/package.json
COPY sdk/go/package.json sdk/go/package.json
COPY sdk/kotlin/package.json sdk/kotlin/package.json
COPY sdk/swift/package.json sdk/swift/package.json
COPY sdk/csharp/package.json sdk/csharp/package.json

RUN bun install --frozen-lockfile

COPY . .

RUN bun x turbo check --filter=@pachca/docs
RUN bun x turbo build --filter=@pachca/docs

FROM oven/bun:1.3.4 AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000
ENV HOST=0.0.0.0

COPY --from=builder /app/apps/docs/.next/standalone ./
COPY --from=builder /app/apps/docs/.next/static ./apps/docs/.next/static
COPY --from=builder /app/apps/docs/public ./apps/docs/public

EXPOSE 3000

CMD ["bun", "run", "apps/docs/server.js"]