# Roadmap

Phases follow `docs/project-context.adoc` section 29, one phase at a time, each reviewed before the next.

0 Planning and docs (current)
1 Foundation: monorepo, Hono skeleton, TanStack Start app, Postgres, Redis, Docker Compose, env validation, health endpoints
2 Auth and organizations, isolation tests
3 Endpoints and API keys
4 Event ingestion, idempotency, transactions, outbox
5 Queue and worker
6 Reliability: backoff, Retry-After, replay, recovery, reconciliation
7 Dashboard
8 Testing and hardening
9 Deployment on Render (replaces AWS EC2 plan)
10 Portfolio readiness

MVP priority: delivery engine and retries first, then auth/API keys/idempotency/isolation/SSRF/tests, then nice-to-haves.
