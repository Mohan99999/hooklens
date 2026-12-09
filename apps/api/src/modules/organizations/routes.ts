import { Hono } from "hono";
import { createOrganizationSchema, ok } from "@hooklens/shared";
import type { Db } from "../../db/client.js";
import { readBody, smallBody } from "../../lib/http.js";
import { requireAuth, requireOrigin } from "../../middleware/require-auth.js";
import { requireMembership, type OrgVars } from "../../middleware/require-membership.js";
import { createOrganization, listOrganizations } from "./service.js";

export function organizationRoutes(deps: { db: Db; jwtSecret: string }, webOrigin: string) {
  const app = new Hono<{ Variables: OrgVars }>();
  app.use("*", requireAuth(deps.jwtSecret));

  app.get("/", async (c) =>
    c.json(ok({ organizations: await listOrganizations(deps.db, c.get("userId")) })),
  );

  app.post("/", requireOrigin(webOrigin), smallBody, async (c) => {
    const { name } = await readBody(c, createOrganizationSchema);
    return c.json(ok({ organization: await createOrganization(deps.db, c.get("userId"), name) }), 201);
  });

  app.get("/:orgId", requireMembership(deps.db), (c) => c.json(ok({ organization: c.get("organization") })));

  return app;
}
