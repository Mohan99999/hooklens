import type { MiddlewareHandler } from "hono";
import { z } from "zod";
import type { Db } from "../db/client.js";
import { HttpError } from "../lib/errors.js";
import { findMembership } from "../modules/organizations/service.js";
import type { AuthVars } from "./require-auth.js";

export type OrgVars = AuthVars & { organization: { id: string; name: string; role: string } };

/**
 * Must run after requireAuth. The id in the URL is only a request; the database decides.
 * "Not a member", "does not exist" and "not an id" all give the same 404.
 */
export const requireMembership =
  (db: Db): MiddlewareHandler<{ Variables: OrgVars }> =>
  async (c, next) => {
    const id = z.uuid().safeParse(c.req.param("orgId"));
    const organization = id.success ? await findMembership(db, c.get("userId"), id.data) : undefined;
    if (!organization) throw new HttpError(404, "NOT_FOUND", "Organization not found");
    c.set("organization", organization);
    await next();
  };
