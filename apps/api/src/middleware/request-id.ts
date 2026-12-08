import type { MiddlewareHandler } from "hono";
import { randomUUID } from "node:crypto";

const VALID = /^[A-Za-z0-9._-]{8,64}$/;

export type AppVars = { requestId: string };

/** Uses a well-formed incoming X-Request-Id, otherwise generates one. Always echoes it back. */
export const requestId: MiddlewareHandler<{ Variables: AppVars }> = async (c, next) => {
  const incoming = c.req.header("x-request-id");
  const id = incoming && VALID.test(incoming) ? incoming : randomUUID();
  c.set("requestId", id);
  c.header("X-Request-Id", id);
  await next();
};
