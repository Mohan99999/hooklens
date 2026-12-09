import { and, asc, eq } from "drizzle-orm";
import type { Db } from "../../db/client.js";
import { organizationMembers, organizations } from "../../db/schema.js";
import { HttpError } from "../../lib/errors.js";

const view = { id: organizations.id, name: organizations.name, role: organizationMembers.role };

// Every read starts from the membership of the logged-in user, so other tenants' rows cannot appear.
const memberships = (db: Db) =>
  db
    .select(view)
    .from(organizationMembers)
    .innerJoin(organizations, eq(organizations.id, organizationMembers.organizationId));

export const listOrganizations = (db: Db, userId: string) =>
  memberships(db).where(eq(organizationMembers.userId, userId)).orderBy(asc(organizations.createdAt));

export async function findMembership(db: Db, userId: string, organizationId: string) {
  const [row] = await memberships(db).where(
    and(eq(organizationMembers.userId, userId), eq(organizationMembers.organizationId, organizationId)),
  );
  return row;
}

export async function createOrganization(db: Db, userId: string, name: string) {
  try {
    // Never leave an organization that nobody belongs to.
    return await db.transaction(async (tx) => {
      const [organization] = await tx
        .insert(organizations)
        .values({ name })
        .returning({ id: organizations.id, name: organizations.name });
      await tx.insert(organizationMembers).values({ organizationId: organization!.id, userId, role: "admin" });
      return { ...organization!, role: "admin" };
    });
  } catch (err) {
    // Foreign key violation: the token is still valid but the account no longer exists.
    if ((err as { cause?: { code?: string } }).cause?.code === "23503") {
      throw new HttpError(401, "UNAUTHENTICATED", "Please log in");
    }
    throw err;
  }
}
