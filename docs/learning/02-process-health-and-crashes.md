# Health checks and an unhandled error that crashed the API

## What happened
Stopping Postgres killed the API. The connection pool emitted an `error` event for an idle
connection, nothing listened, and Node ends the process on an unhandled `error` event.

## Fix
`pool.on("error", ...)` in `apps/api/src/server.ts` and `apps/worker/src/index.ts`.
The pool discards the broken connection and opens a new one when next needed.

## Concepts
- **Connection pool:** reusable open database connections.
- **Liveness** (`/health`): is the process running? **Readiness** (`/health/ready`): can it do its job?
- A database outage should fail readiness, not liveness. Restarting the API does not repair the database.

## Lesson
Passing unit tests with fake dependencies did not show this. Stop the real dependency and watch.

## Interview questions
- What does Node do with an `error` event that has no listener?
- Why use a connection pool, and what happens when it is exhausted?
- Should a liveness check query the database? Why not?

## My understanding and gaps
_(for you to fill in)_
