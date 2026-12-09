import { Hono, type Context } from "hono";
import { createApiKeySchema, ok } from "@hooklens/shared";
import { z } from "zod";
import { HttpError } from "../../lib/errors.js";
import { readBody, smallBody } from "../../lib/http.js";
import { rateLimit } from "../../middleware/rate-limit.js";
import { requireAuth, requireOrigin } from "../../middleware/require-auth.js";
import { requireMembership, type OrgVars } from "../../middleware/require-membership.js";
import type { AuthDeps } from "../auth/routes.js";
import { createApiKey, listApiKeys, revokeApiKey } from "./service.js";

type Env = { Variables: OrgVars };

export function apiKeyRoutes(auth: AuthDeps, webOrigin: string) {
  const app = new Hono<Env>();
  const { db } = auth;
  app.use("*", requireAuth(auth.jwtSecret), requireMembership(db));

  const sameOrigin = requireOrigin(webOrigin);
  const limit = rateLimit({
    name: "api-key-create",
    limit: 10,
    windowSeconds: 60,
    hit: auth.hit,
    clientIp: (c: Context) => (c as Context<Env>).get("userId"),
  });

  app.get("/", async (c) => c.json(ok({ apiKeys: await listApiKeys(db, c.get("organization").id) })));

  app.post("/", sameOrigin, limit, smallBody, async (c) => {
    const { name } = await readBody(c, createApiKeySchema);
    c.header("Cache-Control", "no-store"); // the response holds a secret
    return c.json(ok(await createApiKey(db, c.get("organization").id, name)), 201);
  });

  app.delete("/:keyId", sameOrigin, async (c) => {
    const id = z.uuid().safeParse(c.req.param("keyId"));
    if (!id.success) throw new HttpError(404, "NOT_FOUND", "API key not found");
    return c.json(ok({ apiKey: await revokeApiKey(db, c.get("organization").id, id.data) }));
  });

  return app;
}
