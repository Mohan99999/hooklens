# Architecture (proposed, Phase 0)

Monorepo (pnpm workspaces), three runnable processes, no microservices:

- apps/web: React + TanStack Start dashboard
- apps/api: Hono REST API (auth, validation, orchestration, enqueue)
- apps/worker: BullMQ worker, outbound HTTP delivery, attempt recording
- packages/shared: Zod schemas, types, constants

PostgreSQL is the source of truth. Redis/BullMQ hold queue state only.

## Flow
Event in via POST /api/v1/events -> API key auth -> validate -> idempotency check -> one DB transaction writes event + one delivery per matching endpoint (+ outbox row) -> API returns 202 -> outbox publisher enqueues jobs -> worker claims delivery (guarded state update), sends signed request through an SSRF-safe client, records the attempt, marks succeeded or schedules retry -> exhausted deliveries stay visible and can be replayed.

## Key decisions to confirm
1. Auth: DECIDED 2026-11-27, JWT (user's choice). Short-lived access token plus a refresh token stored hashed in PostgreSQL so logout and revocation still work; httpOnly cookies, no tokens in localStorage. Details and trade-offs are documented in Phase 2.
2. Queue/DB consistency: transactional outbox plus a reconciliation sweep, because a DB commit and a Redis enqueue are not atomic.
3. SSRF: resolve DNS, validate the address, and connect to the validated IP (pinned) so rebinding cannot swap it; redirects disabled.
4. Dashboard data: every number comes from SQL aggregates, no fake metrics.

## Deployment target (changed twice: AWS EC2 -> Render -> Railway + Neon, 2026-11-27)
- PostgreSQL: Neon (free plan: 1 GB per project, 100 compute-hours a month, scale to zero after 5 minutes idle, no 30-day expiry).
- apps/api, apps/worker, apps/web and Redis: Railway as separate services, which keeps the API and worker as separate processes as the spec requires.
- Railway is not permanently free: a 30-day trial with a one-time credit, then a paid plan with a monthly usage credit. Confirm current terms and get explicit approval before creating any resource.
- Nginx, EC2 and certificate setup are not needed; both platforms terminate TLS.
- Local development uses Docker Compose (Postgres, Redis, api, worker, web).
