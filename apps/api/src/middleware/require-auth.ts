import type { MiddlewareHandler } from "hono";
import { getCookie } from "hono/cookie";
import { verify } from "hono/jwt";
import { HttpError } from "../lib/errors.js";
import type { AppVars } from "./request-id.js";

export type AuthVars = AppVars & { userId: string };

/** Lets the request through only with a valid, unexpired access token. No database lookup. */
export const requireAuth =
  (jwtSecret: string): MiddlewareHandler<{ Variables: AuthVars }> =>
  async (c, next) => {
    const token = getCookie(c, "hl_access");
    // The algorithm is fixed here; we never trust the one named inside the token.
    const payload = token ? await verify(token, jwtSecret, "HS256").catch(() => null) : null;
    if (typeof payload?.sub !== "string") throw new HttpError(401, "UNAUTHENTICATED", "Please log in");
    c.set("userId", payload.sub);
    await next();
  };

/**
 * CSRF defence for requests that act on a cookie: the browser sets Origin itself,
 * so another website cannot claim to be our dashboard.
 */
export const requireOrigin =
  (webOrigin: string): MiddlewareHandler =>
  async (c, next) => {
    if (c.req.header("origin") !== webOrigin) {
      throw new HttpError(403, "BAD_ORIGIN", "Request origin is not allowed");
    }
    await next();
  };
