import { Hono } from "hono";
import { ok, fail } from "@hooklens/shared";
import type { AppVars } from "../middleware/request-id.js";

export type HealthCheck = { name: string; check: () => Promise<void> };

const withTimeout = <T>(p: Promise<T>, ms: number): Promise<T> =>
  new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("timeout")), ms);
    p.then(
      (v) => (clearTimeout(t), resolve(v)),
      (e) => (clearTimeout(t), reject(e)),
    );
  });

export function healthRoutes(checks: HealthCheck[], timeoutMs = 2000) {
  const app = new Hono<{ Variables: AppVars }>();

  // Process health only: does not touch dependencies.
  app.get("/health", (c) => c.json(ok({ status: "ok", uptimeSeconds: Math.round(process.uptime()) })));

  // Readiness: every critical dependency is checked with a timeout.
  app.get("/health/ready", async (c) => {
    const results = await Promise.all(
      checks.map(async ({ name, check }) => {
        const started = Date.now();
        try {
          await withTimeout(check(), timeoutMs);
          return { name, status: "up" as const, ms: Date.now() - started };
        } catch {
          // Do not leak connection strings or driver errors to callers.
          return { name, status: "down" as const, ms: Date.now() - started };
        }
      }),
    );
    const ready = results.every((r) => r.status === "up");
    const body = { status: ready ? "ready" : "unavailable", checks: results };
    return ready
      ? c.json(ok(body))
      : c.json({ ...fail("NOT_READY", "A dependency is unavailable", c.get("requestId")), data: body }, 503);
  });

  return app;
}
