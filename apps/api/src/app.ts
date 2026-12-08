import { Hono } from "hono";
import { cors } from "hono/cors";
import { fail } from "@hooklens/shared";
import { HttpError } from "./lib/errors.js";
import type { Logger } from "./lib/logger.js";
import { requestId, type AppVars } from "./middleware/request-id.js";
import { healthRoutes, type HealthCheck } from "./routes/health.js";

export type AppDeps = { logger: Logger; checks: HealthCheck[]; webOrigin?: string };

export function createApp({ logger, checks, webOrigin = "http://localhost:5173" }: AppDeps) {
  const app = new Hono<{ Variables: AppVars }>();

  app.use("*", requestId);
  // CORS allowlist: only the configured dashboard origin, never "*".
  app.use("*", cors({ origin: webOrigin, allowHeaders: ["Content-Type", "X-Request-Id"], exposeHeaders: ["X-Request-Id"], credentials: true }));
  app.use("*", async (c, next) => {
    const started = Date.now();
    await next();
    logger.info("request", {
      requestId: c.get("requestId"),
      method: c.req.method,
      path: c.req.path,
      status: c.res.status,
      ms: Date.now() - started,
    });
  });

  app.route("/", healthRoutes(checks));

  app.notFound((c) => c.json(fail("NOT_FOUND", "Route not found", c.get("requestId")), 404));

  app.onError((err, c) => {
    const rid = c.get("requestId");
    if (err instanceof HttpError) {
      return c.json(fail(err.code, err.message, rid), err.status);
    }
    logger.error("unhandled_error", { requestId: rid, error: err.message });
    return c.json(fail("INTERNAL", "Internal server error", rid), 500);
  });

  return app;
}
