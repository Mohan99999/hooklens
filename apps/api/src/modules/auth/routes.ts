import { Hono, type Context } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { fail, loginSchema, ok, registerSchema } from "@hooklens/shared";
import type { Db } from "../../db/client.js";
import { HttpError } from "../../lib/errors.js";
import { readBody, smallBody } from "../../lib/http.js";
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

export function authRoutes(deps: AuthDeps, webOrigin: string) {
  const app = new Hono<{ Variables: AuthVars }>();
  const sameOrigin = requireOrigin(webOrigin);
  const common = { httpOnly: true, sameSite: "Lax", secure: deps.secureCookies } as const;
  const refreshPath = "/api/v1/auth"; // the refresh token is sent only to the auth routes
  const limit = (name: string) =>
    rateLimit({ name, limit: 10, windowSeconds: 60, hit: deps.hit, clientIp: deps.clientIp });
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

  app.post("/register", limit("register"), smallBody, async (c) => {
    const created = await register(deps.db, await readBody(c, registerSchema));
    await startSession(c, created.user.id);
    return c.json(ok(created), 201);
  });

  app.post("/login", limit("login"), smallBody, async (c) => {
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
