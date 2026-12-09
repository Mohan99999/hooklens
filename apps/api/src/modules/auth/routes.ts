import { Hono, type Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { fail, loginSchema, ok, registerSchema } from "@hooklens/shared";
import type { z } from "zod";
import type { Db } from "../../db/client.js";
import { HttpError } from "../../lib/errors.js";
import { rateLimit, type HitCounter } from "../../middleware/rate-limit.js";
import { requireAuth, requireOrigin, type AuthVars } from "../../middleware/require-auth.js";
import { endRefreshFamily, findUser, login, register, rotateRefreshToken, startRefreshFamily } from "./service.js";
import { ACCESS_TTL_SECONDS, createAccessToken, REFRESH_TTL_SECONDS } from "./tokens.js";

export type AuthDeps = {
  db: Db;
  jwtSecret: string;
  secureCookies: boolean;
  hit: HitCounter;
  clientIp: (c: Context) => string;
};

async function readBody<T extends z.ZodType>(c: Context, schema: T): Promise<z.infer<T>> {
  // Requiring JSON means another site's plain HTML form cannot submit here.
  if (!c.req.header("content-type")?.startsWith("application/json")) {
    throw new HttpError(400, "INVALID_CONTENT_TYPE", "Send application/json");
  }
  const body: unknown = await c.req.json().catch(() => {
    throw new HttpError(400, "INVALID_JSON", "Body is not valid JSON");
  });
  const result = schema.safeParse(body);
  if (!result.success) {
    // Field names and rules only; never echo the submitted values.
    const message = result.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new HttpError(422, "VALIDATION_FAILED", message);
  }
  return result.data;
}

export function authRoutes(deps: AuthDeps, webOrigin: string) {
  const app = new Hono<{ Variables: AuthVars }>();
  const sameOrigin = requireOrigin(webOrigin);
  const common = { httpOnly: true, sameSite: "Lax", secure: deps.secureCookies } as const;
  const refreshPath = "/api/v1/auth"; // the refresh token is sent only to the auth routes
  const limit = (name: string) =>
    rateLimit({ name, limit: 10, windowSeconds: 60, hit: deps.hit, clientIp: deps.clientIp });
  const small = bodyLimit({
    maxSize: 10 * 1024,
    onError: () => {
      throw new HttpError(413, "PAYLOAD_TOO_LARGE", "Request body is too large");
    },
  });

  async function setSessionCookies(c: Context, userId: string, refresh: string) {
    const access = await createAccessToken(userId, deps.jwtSecret);
    setCookie(c, "hl_access", access, { ...common, path: "/", maxAge: ACCESS_TTL_SECONDS });
    setCookie(c, "hl_refresh", refresh, { ...common, path: refreshPath, maxAge: REFRESH_TTL_SECONDS });
  }

  function clearSessionCookies(c: Context) {
    deleteCookie(c, "hl_access", { ...common, path: "/" });
    deleteCookie(c, "hl_refresh", { ...common, path: refreshPath });
  }

  const startSession = async (c: Context, userId: string) =>
    setSessionCookies(c, userId, await startRefreshFamily(deps.db, userId));

  app.post("/register", limit("register"), small, async (c) => {
    const created = await register(deps.db, await readBody(c, registerSchema));
    await startSession(c, created.user.id);
    return c.json(ok(created), 201);
  });

  app.post("/login", limit("login"), small, async (c) => {
    const user = await login(deps.db, await readBody(c, loginSchema));
    await startSession(c, user.id);
    return c.json(ok({ user }));
  });

  app.get("/me", requireAuth(deps.jwtSecret), async (c) => {
    const user = await findUser(deps.db, c.get("userId"));
    if (!user) throw new HttpError(401, "UNAUTHENTICATED", "Please log in");
    return c.json(ok({ user }));
  });

  app.post("/refresh", sameOrigin, async (c) => {
    const token = getCookie(c, "hl_refresh");
    const rotated = token ? await rotateRefreshToken(deps.db, token) : null;
    if (!rotated) {
      clearSessionCookies(c);
      return c.json(fail("UNAUTHENTICATED", "Please log in", c.get("requestId")), 401);
    }
    await setSessionCookies(c, rotated.userId, rotated.refreshToken);
    return c.json(ok({ refreshed: true }));
  });

  // Uses the refresh cookie, so logout still works after the access token has expired.
  app.post("/logout", sameOrigin, async (c) => {
    const token = getCookie(c, "hl_refresh");
    if (token) await endRefreshFamily(deps.db, token);
    clearSessionCookies(c);
    return c.json(ok({ loggedOut: true }));
  });

  return app;
}
