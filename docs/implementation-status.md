# Implementation status

| Phase | Status |
|---|---|
| 0 Planning | done |
| 1 Foundation | API, worker, Postgres, Redis verified in Docker; web container added and checked in headless Chrome; awaiting review |
| 2 Auth and organizations | all 5 steps built; awaiting review |
| 3 Endpoints and API keys | all 5 steps built; awaiting review |
| 4-10 | not started |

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

## Phase 2, step 1 (2026-12-08)
- Tables `users`, `organizations`, `organization_members` (role `admin`), `refresh_tokens`; `schema_info` dropped (migrations 0001, 0002).
- Checked by hand on a scratch database: duplicate email, uppercase email, wrong role and duplicate membership are rejected; deleting a user removes the membership. Not yet automated.
- Applied to the local development database.

## Phase 2, step 2 (2026-12-08)
- `POST /api/v1/auth/register` and `/login`: Argon2id, JWT access cookie (15 min), hashed refresh token (7 days), 10 attempts per minute per IP, 503 if Redis is unavailable.
- 7 integration tests in `apps/api/tests/auth.test.ts`; they are SKIPPED unless `TEST_DATABASE_URL` is set.
- Not built yet: auth middleware, `me`, refresh, logout, organization routes, web forms.
- API now requires `JWT_ACCESS_SECRET` (32+ characters).
- Migrations 0000-0002 also applied to the Neon database named in the local `.env` (it had no tables before).

## Phase 2, step 3 (2026-12-08)
- Auth middleware, `GET /auth/me`, `POST /auth/refresh` (rotation, reuse cancels the login), `POST /auth/logout`.
- Refresh and logout require the dashboard `Origin`. Requests for one login are serialised with a Postgres advisory lock.
- The lock's protection against a revoke/rotate race is not covered by a dedicated test.
- Refresh has no rate limit. Each rotation gives a new 7 days, so an active login has no absolute maximum age. Old token rows are not yet cleaned up.
- Not built yet: organization routes and isolation tests (step 4), web forms (step 5).

## Phase 2, step 4 (2026-12-09)
- `GET` and `POST /api/v1/organizations`, `GET /api/v1/organizations/:orgId`; `requireMembership` middleware answers 404 to non-members.
- 5 isolation tests; removing the user condition from the membership query makes 2 of them fail.
- API test files now run one at a time (`apps/api/vitest.config.ts`) because they share a database.
- Limits: no pagination on the organization list, no limit on how many organizations a user creates, no rename or delete.
- Not built yet: web register, login and organization switching (step 5).

## Phase 2, step 5 (2026-12-09)
- Register and login pages, guarded dashboard, logout, organization switcher and creation.
- `apps/web/src/lib/session.ts`: one shared refresh, then one retry; Web Locks between tabs.
- 5 unit tests for the session logic. A headless Chrome journey (redirect, validation, register, switch, reload, expired access token, logout, login) passed; it was a one-off script and is NOT in the repository.
- Not verified: two real tabs refreshing together, narrow (phone) layout, keyboard-only use.
- No page to rename or delete an organization. Selected organization only labels the page until Phase 3 adds data.

## Phase 3, step 1 (2026-12-09)
- Tables `webhook_endpoints`, `endpoint_event_subscriptions`, `api_keys` (migration 0003, additions only).
- Checked by hand on a scratch database: duplicate subscription, duplicate key hash and unknown organization are rejected; deleting an organization removes its rows.
- Applied to the local development database. NOT applied to Neon.

## Phase 3, step 2 (2026-12-09)
- `apps/api/src/lib/destination.ts`: scheme, credential, length and resolved-address checks; 52 test cases.
- Used by the endpoint API since step 3. NOT complete SSRF protection: no check at connection time, no redirect handling (Phase 5).
- Lives in the API app; the worker will need it in Phase 5, so it must move to a server-only shared package then.
- A lookup that times out is refused, but the underlying system lookup is not cancelled.

## Phase 3, step 3 (2026-12-09)
- Endpoint create, list, view, update, soft delete and secret rotation under `/api/v1/organizations/:orgId/endpoints`.
- Signing secrets: AES-256-GCM, bound to the endpoint id, shown only at creation and rotation.
- Limits: 50 endpoints per organization (safe under concurrency), 30 writes per minute per user.
- API now requires `SECRET_ENCRYPTION_KEY`. No way to re-encrypt existing secrets under a new key.
- No pagination on the list (bounded by the limit of 50). Migration 0003 is not applied to Neon.
- Not built yet: API keys (step 4), dashboard pages (step 5).

## Phase 3, step 4 (2026-12-09)
- API key create, list and revoke under `/api/v1/organizations/:orgId/api-keys`; only the SHA-256 hash and a short prefix are stored.
- At most 20 active keys per organization; revoked rows are kept and have no cleanup.
- Keys cannot yet be USED to authenticate anything: that and `last_used_at` arrive in Phase 4.
- Not built yet: dashboard pages (step 5).

## Phase 3, step 5 (2026-12-09)
- Dashboard pages: endpoints (list, create, detail, edit, enable/disable, delete, rotate secret) and API keys (create, copy, revoke).
- Navigation also shown on narrow screens.
- A headless Chrome journey passed against a host run of the current code (one-off script, NOT in the repository). The web Docker image builds.
- Not verified: the Copy button's clipboard write, keyboard-only use, the full new stack in Docker Compose.
- Not shown, because deliveries do not exist yet: success rate, failure count, last delivery, history, test endpoint.
