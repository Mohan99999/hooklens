import { Hono, type Context } from "hono";
import { createEndpointSchema, ok, updateEndpointSchema } from "@hooklens/shared";
import { z } from "zod";
import { checkDestination, UnsafeDestinationError, type Resolver } from "../../lib/destination.js";
import { HttpError } from "../../lib/errors.js";
import { readBody, smallBody } from "../../lib/http.js";
import { rateLimit } from "../../middleware/rate-limit.js";
import { requireAuth, requireOrigin } from "../../middleware/require-auth.js";
import { requireMembership, type OrgVars } from "../../middleware/require-membership.js";
import type { AuthDeps } from "../auth/routes.js";
import {
  createEndpoint,
  deleteEndpoint,
  getEndpoint,
  listEndpoints,
  rotateSecret,
  updateEndpoint,
} from "./service.js";

export type EndpointDeps = {
  encryptionKey: string;
  production: boolean;
  allowPrivate: boolean;
  resolve?: Resolver;
};

type Env = { Variables: OrgVars };

export function endpointRoutes(auth: AuthDeps, deps: EndpointDeps, webOrigin: string) {
  const app = new Hono<Env>();
  const { db } = auth;
  app.use("*", requireAuth(auth.jwtSecret), requireMembership(db));

  const sameOrigin = requireOrigin(webOrigin);
  // Saving a URL makes the server do DNS lookups, so it is limited per user.
  const limit = rateLimit({
    name: "endpoint-write",
    limit: 30,
    windowSeconds: 60,
    hit: auth.hit,
    clientIp: (c: Context) => (c as Context<Env>).get("userId"),
  });

  const orgId = (c: Context<Env>) => c.get("organization").id;
  const endpointId = (c: Context<Env>) => {
    const id = z.uuid().safeParse(c.req.param("endpointId"));
    if (!id.success) throw new HttpError(404, "NOT_FOUND", "Endpoint not found");
    return id.data;
  };
  const safeUrl = async (url: string) => {
    try {
      return await checkDestination(url, deps);
    } catch (err) {
      if (err instanceof UnsafeDestinationError) throw new HttpError(422, "UNSAFE_DESTINATION", err.message);
      throw err;
    }
  };

  app.get("/", async (c) => c.json(ok({ endpoints: await listEndpoints(db, orgId(c)) })));

  app.post("/", sameOrigin, limit, smallBody, async (c) => {
    const input = await readBody(c, createEndpointSchema);
    const url = await safeUrl(input.url);
    // The signing secret appears in this response and nowhere else.
    c.header("Cache-Control", "no-store");
    return c.json(ok(await createEndpoint(db, orgId(c), { ...input, url }, deps.encryptionKey)), 201);
  });

  app.get("/:endpointId", async (c) =>
    c.json(ok({ endpoint: await getEndpoint(db, orgId(c), endpointId(c)) })),
  );

  app.patch("/:endpointId", sameOrigin, limit, smallBody, async (c) => {
    const id = endpointId(c);
    const input = await readBody(c, updateEndpointSchema);
    await getEndpoint(db, orgId(c), id); // 404 before doing any lookup for someone else's id
    if (input.url !== undefined) input.url = await safeUrl(input.url);
    return c.json(ok({ endpoint: await updateEndpoint(db, orgId(c), id, input) }));
  });

  app.delete("/:endpointId", sameOrigin, async (c) => {
    await deleteEndpoint(db, orgId(c), endpointId(c));
    return c.json(ok({ deleted: true }));
  });

  app.post("/:endpointId/rotate-secret", sameOrigin, limit, async (c) => {
    c.header("Cache-Control", "no-store");
    return c.json(ok({ signingSecret: await rotateSecret(db, orgId(c), endpointId(c), deps.encryptionKey) }));
  });

  return app;
}
