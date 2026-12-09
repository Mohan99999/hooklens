import { createHash, randomBytes } from "node:crypto";
import { and, asc, count, eq, isNull, sql } from "drizzle-orm";
import type { Db } from "../../db/client.js";
import { apiKeys } from "../../db/schema.js";
import { HttpError } from "../../lib/errors.js";

export const MAX_ACTIVE_KEYS = 20;

// The hash is deliberately not in this list.
const view = {
  id: apiKeys.id,
  name: apiKeys.name,
  prefix: apiKeys.prefix,
  createdAt: apiKeys.createdAt,
  lastUsedAt: apiKeys.lastUsedAt,
  revokedAt: apiKeys.revokedAt,
};

/** A fast hash is enough: the key is 32 random bytes, so it cannot be guessed like a password. */
export const hashApiKey = (key: string) => createHash("sha256").update(key).digest("hex");

export function generateApiKey() {
  const key = `hl_live_${randomBytes(32).toString("base64url")}`;
  return { key, prefix: key.slice(0, 14), keyHash: hashApiKey(key) };
}

export const listApiKeys = (db: Db, organizationId: string) =>
  db.select(view).from(apiKeys).where(eq(apiKeys.organizationId, organizationId)).orderBy(asc(apiKeys.createdAt));

export async function createApiKey(db: Db, organizationId: string, name: string) {
  const { key, prefix, keyHash } = generateApiKey();
  const apiKey = await db.transaction(async (tx) => {
    // Same count-then-insert race as endpoints, same cure.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${"api-keys:" + organizationId}, 0))`);
    const [active] = await tx
      .select({ n: count() })
      .from(apiKeys)
      .where(and(eq(apiKeys.organizationId, organizationId), isNull(apiKeys.revokedAt)));
    if (active!.n >= MAX_ACTIVE_KEYS) {
      throw new HttpError(409, "LIMIT_REACHED", `At most ${MAX_ACTIVE_KEYS} active keys per organization`);
    }
    const [row] = await tx.insert(apiKeys).values({ organizationId, name, prefix, keyHash }).returning(view);
    return row!;
  });
  return { apiKey, key }; // the only time the key exists outside the caller's hands
}

/** Revoking twice is harmless and keeps the first revocation time. */
export async function revokeApiKey(db: Db, organizationId: string, id: string) {
  const [row] = await db
    .update(apiKeys)
    .set({ revokedAt: sql`coalesce(${apiKeys.revokedAt}, now())` })
    .where(and(eq(apiKeys.id, id), eq(apiKeys.organizationId, organizationId)))
    .returning(view);
  if (!row) throw new HttpError(404, "NOT_FOUND", "API key not found");
  return row;
}
