import { parseEnv } from "@hooklens/shared";
import { Worker } from "bullmq";
import { Redis } from "ioredis";
import pg from "pg";

const env = parseEnv(process.env);
const log = (msg: string, fields: Record<string, unknown> = {}) =>
  process.stdout.write(JSON.stringify({ time: new Date().toISOString(), service: "worker", msg, ...fields }) + "\n");

const pool = new pg.Pool({ connectionString: env.DATABASE_URL, max: 5, connectionTimeoutMillis: 3000 });
// Without this listener, a dropped idle connection (e.g. Postgres restarting) crashes the process.
pool.on("error", (e) => log("postgres_error", { error: e.message }));
const redis = new Redis(env.REDIS_URL, { maxRetriesPerRequest: null });
redis.on("error", (e) => log("redis_error", { error: e.message }));

await pool.query("select 1");
await redis.ping();

// Phase 1: the worker only proves it can start, connect and shut down cleanly.
// The delivery processor is added in Phase 5.
const worker = new Worker("webhook-deliveries", async () => undefined, { connection: redis, concurrency: 1 });
worker.on("error", (e) => log("worker_error", { error: e.message }));
log("worker_ready");

let closing = false;
async function shutdown(signal: string) {
  if (closing) return;
  closing = true;
  log("shutdown_start", { signal });
  const force = setTimeout(() => process.exit(1), 10_000);
  force.unref();
  await worker.close();
  await redis.quit().catch(() => undefined);
  await pool.end().catch(() => undefined);
  log("shutdown_done");
  process.exit(0);
}
process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));
