import { Hono, type Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import { setCookie } from "hono/cookie";
import { loginSchema, ok, registerSchema } from "@hooklens/shared";
import type { z } from "zod";
import type { Db } from "../../db/client.js";
import { HttpError } from "../../lib/errors.js";
import { rateLimit, type HitCounter } from "../../middleware/rate-limit.js";
import type { AppVars } from "../../middleware/request-id.js";
import { login, register, startRefreshFamily } from "./service.js";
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

export function authRoutes(deps: AuthDeps) {
  const app = new Hono<{ Variables: AppVars }>();
  const limit = (name: string) =>
    rateLimit({ name, limit: 10, windowSeconds: 60, hit: deps.hit, clientIp: deps.clientIp });
  const small = bodyLimit({
    maxSize: 10 * 1024,
    onError: () => {
      throw new HttpError(413, "PAYLOAD_TOO_LARGE", "Request body is too large");
    },
  });

  async function startSession(c: Context, userId: string) {
    const common = { httpOnly: true, sameSite: "Lax", secure: deps.secureCookies } as const;
    const access = await createAccessToken(userId, deps.jwtSecret);
    const refresh = await startRefreshFamily(deps.db, userId);
    setCookie(c, "hl_access", access, { ...common, path: "/", maxAge: ACCESS_TTL_SECONDS });
    // The refresh token is sent only to the auth routes, not with every request.
    setCookie(c, "hl_refresh", refresh, { ...common, path: "/api/v1/auth", maxAge: REFRESH_TTL_SECONDS });
  }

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

  return app;
}
