# Implementation status

| Phase | Status |
|---|---|
| 0 Planning | done |
| 1 Foundation | API, worker, Postgres, Redis verified in Docker; web container added and checked in headless Chrome; awaiting review |
| 2-10 | not started |

## Phase 1: what exists (verified 2026-11-27)
- pnpm workspace: apps/api, apps/worker, apps/web, packages/shared.
- API: env validation (fails fast, never prints values), request IDs (malformed incoming ids replaced), JSON logger with secret redaction, one error envelope, CORS allowlist, `/health` and `/health/ready` (timeouts, driver errors hidden), graceful shutdown.
- Drizzle set up; one throwaway migration (`schema_info`), applied to a real database on 2026-12-08.
- Worker: starts, connects to Postgres and Redis, shuts down cleanly; no processing yet.
- Web: TanStack Start + Tailwind v4 + TanStack Query status page reading `/health/ready` with loading, error and ok states.
- Docker: Dockerfile (api, worker targets) and docker-compose.yml written.

## Checks run
`pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm test`: all passed (shared 3, api 11, web 3 tests).

## Verified live (2026-12-08)
- lint, typecheck, build, tests pass (shared 3, api 11, web 4).
- `docker compose --profile app up --build`: migration exits 0, API and worker start, `/health/ready` returns 200.
- Host run: `/health/ready` returns 503 when Redis or Postgres is stopped (each tested separately), and 200 after Postgres restarts. API and worker exit 0 on SIGTERM.

- Full stack with web: status page shows Ready, and Degraded with Redis stopped (headless Chrome). API sends the CORS allow-origin header to the web origin and not to another origin.

## Fixed on 2026-12-08
- Dashboard switched to a light theme and unbuilt sidebar links removed (spec section 20).
- API build wrote `dist/src/server.js` while start script and Dockerfile expected `dist/server.js` (added `apps/api/tsconfig.build.json`).
- API crashed when Postgres stopped (no `error` listener on the pool); same listener added to the worker.
- Compose ports now bind to 127.0.0.1 only; API host port set with `API_PORT`.

## Not done / not verified
- Web container uses `vite preview` (local only); production serving is a Phase 9 decision.
- No automated test for the two bugs above.
- shadcn/ui components are present but have not been reviewed line by line.
- pnpm warns that `pnpm.onlyBuiltDependencies` in apps/web has no effect there.
- Node 26 locally; images use Node 22 LTS.
