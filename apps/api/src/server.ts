import { serve } from "@hono/node-server";
import { getConnInfo } from "@hono/node-server/conninfo";
import { parseApiEnv } from "@hooklens/shared";
import { sql } from "drizzle-orm";
import { createApp } from "./app.js";
import { createDb } from "./db/client.js";
import { createLogger } from "./lib/logger.js";
import { redisHitCounter } from "./middleware/rate-limit.js";
import { createDeliveryQueue, createRedis } from "./queues/index.js";

const env = parseApiEnv(process.env);
const logger = createLogger("api", env.LOG_LEVEL);

const { db, pool } = createDb(env.DATABASE_URL);
// Without this listener, a dropped idle connection (e.g. Postgres restarting) crashes the process.
pool.on("error", (e) => logger.warn("postgres_error", { error: e.message }));
const redis = createRedis(env.REDIS_URL);
const queue = createDeliveryQueue(redis);
redis.on("error", (e) => logger.warn("redis_error", { error: e.message }));

const app = createApp({
  logger,
  webOrigin: env.WEB_ORIGIN,
  auth: {
    db,
    jwtSecret: env.JWT_ACCESS_SECRET,
    secureCookies: env.NODE_ENV === "production",
    hit: redisHitCounter(redis),
    // The socket address. Behind a proxy this must be revisited (Phase 9).
    clientIp: (c) => getConnInfo(c).remote.address ?? "unknown",
  },
  endpoints: {
    encryptionKey: env.SECRET_ENCRYPTION_KEY,
    production: env.NODE_ENV === "production",
    allowPrivate: env.ALLOW_PRIVATE_DESTINATIONS,
  },
  checks: [
    { name: "postgres", check: async () => void (await db.execute(sql`select 1`)) },
    { name: "redis", check: async () => void (await redis.ping()) },
  ],
});

const server = serve({ fetch: app.fetch, port: env.PORT }, (info) =>
  logger.info("api_listening", { port: info.port }),
);

let closing = false;
async function shutdown(signal: string) {
  if (closing) return;
  closing = true;
  logger.info("shutdown_start", { signal });
  const force = setTimeout(() => process.exit(1), 10_000);
  force.unref();
  server.close();
  await queue.close().catch(() => undefined);
  await redis.quit().catch(() => undefined);
  await pool.end().catch(() => undefined);
  logger.info("shutdown_done");
  process.exit(0);
}
process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));
