import { DrizzleQueryError } from "drizzle-orm";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { fail } from "@hooklens/shared";
import { HttpError } from "./lib/errors.js";
import type { Logger } from "./lib/logger.js";
import { apiKeyRoutes } from "./modules/api-keys/routes.js";
import { authRoutes, type AuthDeps } from "./modules/auth/routes.js";
import { endpointRoutes, type EndpointDeps } from "./modules/endpoints/routes.js";
import { organizationRoutes } from "./modules/organizations/routes.js";
import { requestId, type AppVars } from "./middleware/request-id.js";
import { healthRoutes, type HealthCheck } from "./routes/health.js";

export type AppDeps = { logger: Logger; checks: HealthCheck[]; webOrigin?: string; auth?: AuthDeps; endpoints?: EndpointDeps };

export function createApp({ logger, checks, webOrigin = "http://localhost:5173", auth, endpoints }: AppDeps) {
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
  if (auth) {
    app.route("/api/v1/auth", authRoutes(auth, webOrigin));
    app.route("/api/v1/organizations", organizationRoutes(auth, webOrigin));
    app.route("/api/v1/organizations/:orgId/api-keys", apiKeyRoutes(auth, webOrigin));
    if (endpoints) {
      app.route("/api/v1/organizations/:orgId/endpoints", endpointRoutes(auth, endpoints, webOrigin));
    }
  }

  app.notFound((c) => c.json(fail("NOT_FOUND", "Route not found", c.get("requestId")), 404));

  app.onError((err, c) => {
    const rid = c.get("requestId");
    if (err instanceof HttpError) {
      return c.json(fail(err.code, err.message, rid), err.status);
    }
    // Drizzle's message includes the query parameters (emails, password hashes); log only the cause.
    const error = err instanceof DrizzleQueryError ? (err.cause?.message ?? "query failed") : err.message;
    logger.error("unhandled_error", { requestId: rid, error });
    return c.json(fail("INTERNAL", "Internal server error", rid), 500);
  });

  return app;
}
