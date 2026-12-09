import { randomUUID } from "node:crypto";
import { and, eq, gt, isNull, sql } from "drizzle-orm";
import type { LoginInput, RegisterInput } from "@hooklens/shared";
import type { Db } from "../../db/client.js";
import { organizationMembers, organizations, refreshTokens, users } from "../../db/schema.js";
import { HttpError } from "../../lib/errors.js";
import { hashPassword, verifyPassword } from "./password.js";
import { createRefreshToken, hashToken, REFRESH_TTL_SECONDS } from "./tokens.js";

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

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

const expiry = () => new Date(Date.now() + REFRESH_TTL_SECONDS * 1000);

/** Starts a new login "family". Returns the raw token, which is never stored. */
export async function startRefreshFamily(db: Db, userId: string) {
  const { token, tokenHash } = createRefreshToken();
  await db.insert(refreshTokens).values({ userId, tokenHash, familyId: randomUUID(), expiresAt: expiry() });
  return token;
}

/**
 * Finds the token's family and locks it until the transaction ends. Without the lock, revoking a
 * family could miss a token that a simultaneous request is inserting at the same moment.
 */
async function lockFamily(tx: Tx, tokenHash: string) {
  const find = () => tx.select().from(refreshTokens).where(eq(refreshTokens.tokenHash, tokenHash));
  const [found] = await find();
  if (!found) return undefined;
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${found.familyId}, 0))`);
  const [fresh] = await find(); // read again: it may have changed while we waited
  return fresh;
}

const revokeFamily = (tx: Tx, familyId: string) =>
  tx
    .update(refreshTokens)
    .set({ revokedAt: new Date() })
    .where(and(eq(refreshTokens.familyId, familyId), isNull(refreshTokens.revokedAt)));

/** Swaps a refresh token for a new one. Returns null when it must not be honoured. */
export async function rotateRefreshToken(db: Db, rawToken: string) {
  // Failures return null rather than throw: throwing would roll back the revocation.
  return db.transaction(async (tx) => {
    const current = await lockFamily(tx, hashToken(rawToken));
    if (!current) return null;

    const [claimed] = await tx
      .update(refreshTokens)
      .set({ usedAt: new Date() })
      .where(
        and(
          eq(refreshTokens.id, current.id),
          isNull(refreshTokens.usedAt),
          isNull(refreshTokens.revokedAt),
          gt(refreshTokens.expiresAt, sql`now()`),
        ),
      )
      .returning({ userId: refreshTokens.userId, familyId: refreshTokens.familyId });

    if (!claimed) {
      // A token used twice means two parties hold it, so the whole login is cancelled.
      if (current.usedAt) await revokeFamily(tx, current.familyId);
      return null;
    }

    const { token, tokenHash } = createRefreshToken();
    await tx.insert(refreshTokens).values({ ...claimed, tokenHash, expiresAt: expiry() });
    return { userId: claimed.userId, refreshToken: token };
  });
}

/** Logout: cancels every token descended from this login. Unknown tokens are ignored. */
export async function endRefreshFamily(db: Db, rawToken: string) {
  await db.transaction(async (tx) => {
    const current = await lockFamily(tx, hashToken(rawToken));
    if (current) await revokeFamily(tx, current.familyId);
  });
}

export async function findUser(db: Db, userId: string) {
  const [user] = await db.select(publicUser).from(users).where(eq(users.id, userId));
  return user;
}
