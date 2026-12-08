import type { Context, MiddlewareHandler } from "hono";
import type { Redis } from "ioredis";
import { HttpError } from "../lib/errors.js";

/** Counts one hit and returns the total in the current window. */
export type HitCounter = (key: string, windowSeconds: number) => Promise<number>;

export const redisHitCounter =
  (redis: Redis, timeoutMs = 1000): HitCounter =>
  async (key, windowSeconds) => {
    // INCR is atomic, so simultaneous requests cannot both read the same old count.
    // EXPIRE ... NX sets the window only on the first hit.
    const run = redis.multi().incr(key).expire(key, windowSeconds, "NX").exec();
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error("rate limit store timeout")), timeoutMs);
    });
    try {
      const result = await Promise.race([run, timeout]);
      const [err, count] = result![0]!;
      if (err) throw err;
      return count as number;
    } finally {
      clearTimeout(timer);
    }
  };

export function rateLimit(opts: {
  name: string;
  limit: number;
  windowSeconds: number;
  hit: HitCounter;
  clientIp: (c: Context) => string;
}): MiddlewareHandler {
  return async (c, next) => {
    let count: number;
    try {
      count = await opts.hit(`ratelimit:${opts.name}:${opts.clientIp(c)}`, opts.windowSeconds);
    } catch {
      // Fail closed: without a counter, password guessing would be unlimited.
      throw new HttpError(503, "UNAVAILABLE", "Please try again shortly");
    }
    if (count > opts.limit) throw new HttpError(429, "RATE_LIMITED", "Too many attempts, try again later");
    await next();
  };
}
