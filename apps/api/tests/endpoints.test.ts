// Endpoint API against a real Postgres. Skipped unless TEST_DATABASE_URL is set.
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { createDb } from "../src/db/client.js";
import { webhookEndpoints } from "../src/db/schema.js";
import { createLogger } from "../src/lib/logger.js";
import { decryptSecret } from "../src/lib/secrets.js";

const url = process.env.TEST_DATABASE_URL;
const origin = "http://localhost:5173";
const key = "c".repeat(64);
const valid = { name: "Orders", url: "https://hooks.example.com/orders", eventTypes: ["order.created"] };

describe.skipIf(!url)("endpoint API", () => {
  const { db, pool } = createDb(url ?? "postgres://unused");
  const app = createApp({
    logger: createLogger("test", "error", () => undefined),
    checks: [],
    auth: {
      db,
      jwtSecret: "test-secret-that-is-at-least-32-characters",
      secureCookies: false,
      hit: async () => 1,
      clientIp: () => "test",
    },
    endpoints: {
      encryptionKey: key,
      production: true,
      allowPrivate: false,
      resolve: async (host) => (host.startsWith("internal") ? ["10.0.0.1"] : ["93.184.216.34"]),
    },
  });

  async function signUp(email: string) {
    const res = await app.request("/api/v1/auth/register", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, password: "correct horse", name: "U", organizationName: email }),
    });
    const cookie = res.headers.getSetCookie().find((c) => c.startsWith("hl_access="))!.split(";")[0]!;
    const orgId = (await res.json()).data.organization.id as string;
    const call = async (method: string, path = "", body?: unknown, from = origin) => {
      const response = await app.request(`/api/v1/organizations/${orgId}/endpoints${path}`, {
        method,
        headers: { cookie, origin: from, "content-type": "application/json" },
        body: body ? JSON.stringify(body) : undefined,
      });
      const text = await response.text();
      return { status: response.status, text, data: JSON.parse(text).data };
    };
    return { cookie, orgId, call };
  }

  beforeAll(async () => {
    await migrate(db, { migrationsFolder: new URL("../src/db/migrations", import.meta.url).pathname });
  });
  beforeEach(async () => {
    await db.execute(sql`truncate users, organizations cascade`);
  });
  afterAll(() => pool.end());

  it("creates an endpoint, shows the secret once and stores it encrypted", async () => {
    const alice = await signUp("alice@example.com");
    const created = await alice.call("POST", "", { ...valid, eventTypes: ["order.created", "order.created", "a.b"] });
    expect(created.status).toBe(201);
    const { endpoint, signingSecret } = created.data;
    expect(endpoint.eventTypes).toEqual(["a.b", "order.created"]);
    for (const path of ["", `/${endpoint.id}`]) {
      const res = await alice.call("GET", path);
      expect(res.text).not.toMatch(/whsec_|secret/i);
    }
    const [row] = await db.select().from(webhookEndpoints);
    expect(row!.secretEncrypted).not.toContain(signingSecret);
    expect(decryptSecret(row!.secretEncrypted, key, row!.id)).toBe(signingSecret);
  });

  it("refuses unsafe destinations and bad input without saving anything", async () => {
    const alice = await signUp("alice@example.com");
    for (const bad of ["https://127.0.0.1/x", "https://internal.example/x", "http://hooks.example.com"]) {
      expect((await alice.call("POST", "", { ...valid, url: bad })).status).toBe(422);
    }
    expect((await alice.call("POST", "", { ...valid, eventTypes: [] })).status).toBe(422);
    expect((await alice.call("POST", "", { ...valid, eventTypes: ["Order Created"] })).status).toBe(422);
    expect((await alice.call("POST", "", valid, "https://evil.example")).status).toBe(403);
    expect((await alice.call("GET")).data.endpoints).toEqual([]);
  });

  it("updates only the fields sent, and re-checks a new URL", async () => {
    const alice = await signUp("alice@example.com");
    const { endpoint } = (await alice.call("POST", "", { ...valid, description: "keep me" })).data;
    const disabled = await alice.call("PATCH", `/${endpoint.id}`, { enabled: false });
    expect(disabled.data.endpoint).toMatchObject({ enabled: false, description: "keep me", url: valid.url });
    expect(disabled.data.endpoint.eventTypes).toEqual(["order.created"]);
    const changed = await alice.call("PATCH", `/${endpoint.id}`, { eventTypes: ["user.updated"] });
    expect(changed.data.endpoint.eventTypes).toEqual(["user.updated"]);
    expect((await alice.call("PATCH", `/${endpoint.id}`, { url: "https://internal.example" })).status).toBe(422);
    expect((await alice.call("PATCH", `/${endpoint.id}`, {})).status).toBe(422);
    expect((await alice.call("GET", `/${endpoint.id}`)).data.endpoint.url).toBe(valid.url);
  });

  it("does not let another organization see or change an endpoint", async () => {
    const alice = await signUp("alice@example.com");
    const bob = await signUp("bob@example.com");
    const { endpoint } = (await alice.call("POST", "", valid)).data;

    // Bob uses HIS organization (membership passes) with ALICE's endpoint id.
    for (const [method, path, body] of [
      ["GET", `/${endpoint.id}`],
      ["PATCH", `/${endpoint.id}`, { name: "stolen" }],
      ["DELETE", `/${endpoint.id}`],
      ["POST", `/${endpoint.id}/rotate-secret`],
    ] as const) {
      expect((await bob.call(method, path, body)).status).toBe(404);
    }
    // Bob uses Alice's organization id directly.
    const res = await app.request(`/api/v1/organizations/${alice.orgId}/endpoints`, {
      headers: { cookie: bob.cookie },
    });
    expect(res.status).toBe(404);
    expect((await bob.call("GET")).data.endpoints).toEqual([]);
    expect((await alice.call("GET", `/${endpoint.id}`)).data.endpoint.name).toBe("Orders");
  });

  it("soft-deletes and rotates secrets", async () => {
    const alice = await signUp("alice@example.com");
    const { endpoint, signingSecret } = (await alice.call("POST", "", valid)).data;
    const rotated = await alice.call("POST", `/${endpoint.id}/rotate-secret`);
    expect(rotated.data.signingSecret).not.toBe(signingSecret);

    expect((await alice.call("DELETE", `/${endpoint.id}`)).status).toBe(200);
    expect((await alice.call("GET", `/${endpoint.id}`)).status).toBe(404);
    expect((await alice.call("DELETE", `/${endpoint.id}`)).status).toBe(404);
    expect((await alice.call("GET", `/${randomUUID()}`)).status).toBe(404);
    expect((await alice.call("GET", "/not-a-uuid")).status).toBe(404);
    const [row] = await db.select().from(webhookEndpoints);
    expect(row!.deletedAt).not.toBeNull();
  });

  it("keeps the 50-endpoint limit even with simultaneous requests", async () => {
    const alice = await signUp("alice@example.com");
    await db.execute(sql`insert into webhook_endpoints (organization_id, name, url, secret_encrypted)
      select ${alice.orgId}::uuid, 'n', 'https://example.com', 'x' from generate_series(1, 49)`);
    const results = await Promise.all([alice.call("POST", "", valid), alice.call("POST", "", valid)]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
  });
});
