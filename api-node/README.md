# api-node

The Node.js/TypeScript implementation of the Promptful API: REST parity with [`api/`](../api/)
plus a GraphQL API. What it is and why: [SPEC.md](SPEC.md). Decisions: [docs/adr/](docs/adr/).
Lessons and learning notes: [learn/](learn/).

## Requirements

Node 26 (`nvm use` reads `.nvmrc`) and pnpm 11.

## Commands

```bash
pnpm install
pnpm dev            # runs src/main.ts directly with --watch, logs prettified by pino-pretty
pnpm test           # Vitest
pnpm typecheck      # tsc --noEmit (src + test)
pnpm lint           # Oxlint, type-aware (catches un-awaited promises)
pnpm format         # Prettier
pnpm build          # tsc → dist/
pnpm start          # node dist/main.js (what production runs)

docker build -t api-node .
docker run --rm -p 8000:8000 api-node
```

## Configuration

Environment variables, validated at startup (`src/config.ts`). A `.env` file is loaded in `pnpm dev`.

| Variable              | Default   |                                                                                 |
| --------------------- | --------- | ------------------------------------------------------------------------------- |
| `PORT`                | `8000`    |                                                                                 |
| `HOST`                | `0.0.0.0` |                                                                                 |
| `LOG_LEVEL`           | `info`    | `fatal` `error` `warn` `info` `debug` `trace` `silent`                          |
| `SHUTDOWN_TIMEOUT_MS` | `8000`    | Hard limit for graceful shutdown; keep it below the orchestrator's kill timeout |

## Endpoints so far

|                |                                                |
| -------------- | ---------------------------------------------- |
| `GET /healthz` | Liveness: 200 while the process is up          |
| `GET /readyz`  | Readiness: 200, or 503 once shutdown has begun |
