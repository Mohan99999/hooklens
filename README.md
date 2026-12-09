# HookLens

Webhook delivery, observability and reliability platform: register endpoints, publish events, deliver them asynchronously through a queue and worker, inspect every attempt, retry and replay failures.

Status: Phase 1 (foundation) runs in Docker; awaiting review. See `docs/implementation-status.md`.

Stack: TypeScript, Node.js, Hono, React with TanStack Start, Tailwind CSS, PostgreSQL, Drizzle ORM, Redis and BullMQ, Vitest, Docker Compose (local), Neon + Render free tier (planned deployment).

## Run locally
```bash
cp .env.example .env                       # then set JWT_ACCESS_SECRET and SECRET_ENCRYPTION_KEY (openssl rand -hex 32)
set -a; source .env; set +a                # for running on the host; Compose reads .env itself
pnpm install
docker compose up -d postgres redis      # databases only
pnpm db:migrate                          # needs DATABASE_URL (export it or use your shell's env)
pnpm dev:api        # http://localhost:3000/health/ready
pnpm dev:worker
pnpm --filter @hooklens/web dev   # http://localhost:5173
```
Whole stack in containers (web, API, worker, migrations): `docker compose --profile app up --build`, then open http://localhost:5173. Stop with `docker compose --profile app down`.

If port 3000 or 5173 is taken, set `API_PORT` / `WEB_PORT`, e.g. `API_PORT=3100 docker compose --profile app up --build`.

## Checks
```bash
pnpm lint && pnpm typecheck && pnpm build && pnpm test
```

## Layout
`apps/api` Hono API, `apps/worker` BullMQ worker, `apps/web` TanStack Start dashboard, `packages/shared` Zod schemas and types, `docs/` specification and plans.

Nothing is claimed as implemented until it is built and tested.
