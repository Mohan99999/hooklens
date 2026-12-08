import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import type { LoginInput, RegisterInput } from "@hooklens/shared";
import type { Db } from "../../db/client.js";
import { organizationMembers, organizations, refreshTokens, users } from "../../db/schema.js";
import { HttpError } from "../../lib/errors.js";
import { hashPassword, verifyPassword } from "./password.js";
import { createRefreshToken, REFRESH_TTL_SECONDS } from "./tokens.js";

const publicUser = { id: users.id, email: users.email, name: users.name };

const isUniqueViolation = (err: unknown) =>
  (err as { cause?: { code?: string } }).cause?.code === "23505";

export async function register(db: Db, input: RegisterInput) {
  // Hash before the transaction: it is slow and would hold a database connection open.
  const passwordHash = await hashPassword(input.password);
  try {
    // All three rows or none.
    return await db.transaction(async (tx) => {
      const [user] = await tx
        .insert(users)
        .values({ email: input.email, name: input.name, passwordHash })
        .returning(publicUser);
      const [organization] = await tx
        .insert(organizations)
        .values({ name: input.organizationName })
        .returning({ id: organizations.id, name: organizations.name });
      await tx
        .insert(organizationMembers)
        .values({ organizationId: organization!.id, userId: user!.id, role: "admin" });
      return { user: user!, organization: organization! };
    });
  } catch (err) {
    // No "does this email exist?" query first: the unique constraint also covers simultaneous requests.
    if (isUniqueViolation(err)) throw new HttpError(409, "EMAIL_TAKEN", "Email is already registered");
    throw err;
  }
}

// Verified when no user matches, so an unknown email takes about as long as a wrong password.
let dummyHash: Promise<string> | undefined;

export async function login(db: Db, input: LoginInput) {
  const [row] = await db
    .select({ ...publicUser, passwordHash: users.passwordHash })
    .from(users)
    .where(eq(users.email, input.email));
  const stored = row?.passwordHash ?? (await (dummyHash ??= hashPassword(randomUUID())));
  const matches = await verifyPassword(stored, input.password);
  if (!row || !matches) throw new HttpError(401, "INVALID_CREDENTIALS", "Invalid email or password");
  return { id: row.id, email: row.email, name: row.name };
}

/** Starts a new login "family". Returns the raw token, which is never stored. */
export async function startRefreshFamily(db: Db, userId: string) {
  const { token, tokenHash } = createRefreshToken();
  await db.insert(refreshTokens).values({
    userId,
    tokenHash,
    familyId: randomUUID(),
    expiresAt: new Date(Date.now() + REFRESH_TTL_SECONDS * 1000),
  });
  return token;
}
