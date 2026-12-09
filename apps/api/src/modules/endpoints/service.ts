import { randomUUID } from "node:crypto";
import { and, asc, count, eq, inArray, isNull, sql } from "drizzle-orm";
import type { CreateEndpointInput, UpdateEndpointInput } from "@hooklens/shared";
import type { Db } from "../../db/client.js";
import { endpointEventSubscriptions as subscriptions, webhookEndpoints as endpoints } from "../../db/schema.js";
import { HttpError } from "../../lib/errors.js";
import { encryptSecret, generateSigningSecret } from "../../lib/secrets.js";

export const MAX_ENDPOINTS = 50;

// The secret column is deliberately not in this list, so it cannot leak into a response.
const view = {
  id: endpoints.id,
  name: endpoints.name,
  url: endpoints.url,
  description: endpoints.description,
  enabled: endpoints.enabled,
  createdAt: endpoints.createdAt,
  updatedAt: endpoints.updatedAt,
};

/** Every lookup is scoped to the organization: another tenant's id behaves like a missing one. */
const owned = (organizationId: string, id?: string) =>
  and(
    eq(endpoints.organizationId, organizationId),
    isNull(endpoints.deletedAt),
    id ? eq(endpoints.id, id) : undefined,
  );

const notFound = () => new HttpError(404, "NOT_FOUND", "Endpoint not found");

async function withEventTypes<T extends { id: string }>(db: Db, rows: T[]) {
  const subs = rows.length
    ? await db
        .select()
        .from(subscriptions)
        .where(inArray(subscriptions.endpointId, rows.map((r) => r.id)))
        .orderBy(asc(subscriptions.eventType))
    : [];
  return rows.map((row) => ({
    ...row,
    eventTypes: subs.filter((s) => s.endpointId === row.id).map((s) => s.eventType),
  }));
}

export async function listEndpoints(db: Db, organizationId: string) {
  const rows = await db.select(view).from(endpoints).where(owned(organizationId)).orderBy(asc(endpoints.createdAt));
  return withEventTypes(db, rows);
}

export async function getEndpoint(db: Db, organizationId: string, id: string) {
  const rows = await db.select(view).from(endpoints).where(owned(organizationId, id));
  const [endpoint] = await withEventTypes(db, rows);
  if (!endpoint) throw notFound();
  return endpoint;
}

export async function createEndpoint(db: Db, organizationId: string, input: CreateEndpointInput, key: string) {
  const id = randomUUID();
  const signingSecret = generateSigningSecret();
  await db.transaction(async (tx) => {
    // Count-then-insert is a race; the lock makes creations in one organization take turns.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${"endpoints:" + organizationId}, 0))`);
    const [total] = await tx.select({ n: count() }).from(endpoints).where(owned(organizationId));
    if (total!.n >= MAX_ENDPOINTS) {
      throw new HttpError(409, "LIMIT_REACHED", `At most ${MAX_ENDPOINTS} endpoints per organization`);
    }
    const { eventTypes, ...values } = input;
    await tx
      .insert(endpoints)
      .values({ ...values, id, organizationId, secretEncrypted: encryptSecret(signingSecret, key, id) });
    await tx.insert(subscriptions).values(eventTypes.map((eventType) => ({ endpointId: id, eventType })));
  });
  return { endpoint: await getEndpoint(db, organizationId, id), signingSecret };
}

export async function updateEndpoint(db: Db, organizationId: string, id: string, input: UpdateEndpointInput) {
  const { eventTypes, ...values } = input;
  await db.transaction(async (tx) => {
    // Updating the row first also locks it, so two edits cannot interleave their subscriptions.
    const [row] = await tx
      .update(endpoints)
      .set({ ...values, updatedAt: new Date() })
      .where(owned(organizationId, id))
      .returning({ id: endpoints.id });
    if (!row) throw notFound();
    if (eventTypes) {
      await tx.delete(subscriptions).where(eq(subscriptions.endpointId, id));
      await tx.insert(subscriptions).values(eventTypes.map((eventType) => ({ endpointId: id, eventType })));
    }
  });
  return getEndpoint(db, organizationId, id);
}

export async function deleteEndpoint(db: Db, organizationId: string, id: string) {
  const [row] = await db
    .update(endpoints)
    .set({ deletedAt: new Date(), enabled: false })
    .where(owned(organizationId, id))
    .returning({ id: endpoints.id });
  if (!row) throw notFound();
}

export async function rotateSecret(db: Db, organizationId: string, id: string, key: string) {
  const signingSecret = generateSigningSecret();
  const [row] = await db
    .update(endpoints)
    .set({ secretEncrypted: encryptSecret(signingSecret, key, id) })
    .where(owned(organizationId, id))
    .returning({ id: endpoints.id });
  if (!row) throw notFound();
  return signingSecret;
}
