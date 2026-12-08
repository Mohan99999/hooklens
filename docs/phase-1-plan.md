# Phase 1 plan: Foundation (for review, nothing implemented yet)

Goal: a running skeleton where `docker compose up` starts Postgres, Redis, the API, the worker and the web app, health endpoints report real dependency status, and checks (lint, typecheck, build, tests) pass. No product features yet.

## Decisions to confirm
1. Package manager: pnpm 9.15.9 (installed), pnpm workspaces. Node 26 is installed locally; pin the Docker images and `engines` to the current Node LTS and note the local difference.
2. Web framework: TanStack Start as the spec says. It is young and changes quickly, so I will check its current docs before scaffolding. Fallback if it blocks us: React + Vite + TanStack Router (needs your approval).
3. Local services: Docker Compose runs Postgres 16 and Redis 7. API, worker and web run from compose in a `dev` profile and can also run on the host with `pnpm dev` against the compose databases.
4. Nginx is dropped (Render terminates TLS; local dev needs no proxy). Deployment target: Neon + Render free, documented in architecture.md.
5. Auth is JWT (decided), built in Phase 2, not now.
6. Lint/format: ESLint + Prettier. Tests: Vitest.

## Steps (each ends with checks run and results reported)
1. Workspace: root package.json, pnpm-workspace.yaml, tsconfig.base.json, ESLint, Prettier, .editorconfig, .env.example.
2. packages/shared: Zod env schemas, `ApiResponse` envelope type `{success,data,error}`, constants.
3. apps/api (Hono): app.ts (app factory) and server.ts (listener), env validation at startup (fails fast), request-ID middleware, structured JSON logger with redaction list, consistent error handler, `GET /health` (process) and `GET /health/ready` (checks Postgres and Redis with timeouts), graceful shutdown.
4. Database: Drizzle config and client, one trivial migration (a `schema_info` table) only to prove the migration pipeline. Real schema design is reviewed before Phase 2 per the spec.
5. Redis connection module and a BullMQ queue instance, no job logic yet.
6. apps/worker: separate entry point, connects to Redis and Postgres, logs readiness, graceful shutdown, no processing yet.
7. apps/web: TanStack Start app, Tailwind, shadcn/ui init, one page that calls the API `/health/ready` and shows real status (loading, error and ok states).
8. Docker: multi-stage Dockerfiles for api, worker, web; docker-compose.yml with healthchecks and named volumes; no secrets committed.
9. Scripts: `pnpm dev`, `build`, `lint`, `typecheck`, `test`, `db:generate`, `db:migrate`.
10. Tests (Vitest): env validation, error-handler envelope, request-ID middleware, `/health` and `/health/ready` including a failing-dependency case.
11. Docs: README setup instructions, update architecture.md and implementation-status.md with what actually ran.

## Out of scope now
Auth, organizations, endpoints, events, deliveries, retries, dashboard pages, deployment.

## Definition of done
- `docker compose up` brings all services healthy; `/health/ready` is green and turns red when Redis or Postgres is stopped.
- `pnpm lint && pnpm typecheck && pnpm build && pnpm test` all pass, with output observed.
- README lets a fresh clone run the project.

## Risks
- Docker group not active in this session until you log out and back in (current blocker).
- Node 26 locally is newer than most images and libraries expect; some dependencies may warn.
- TanStack Start scaffold may differ from my memory; verify before generating.
