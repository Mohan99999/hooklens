// API key management against a real Postgres. Skipped unless TEST_DATABASE_URL is set.
import { sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { createDb } from "../src/db/client.js";
import { apiKeys } from "../src/db/schema.js";
import { createLogger } from "../src/lib/logger.js";
import { hashApiKey } from "../src/modules/api-keys/service.js";

const url = process.env.TEST_DATABASE_URL;
const origin = "http://localhost:5173";

describe.skipIf(!url)("API keys", () => {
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
      const response = await app.request(`/api/v1/organizations/${orgId}/api-keys${path}`, {
        method,
        headers: { cookie, origin: from, "content-type": "application/json" },
        body: body ? JSON.stringify(body) : undefined,
      });
      const text = await response.text();
      return { status: response.status, headers: response.headers, text, data: JSON.parse(text).data };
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

  it("shows the key once and stores only its hash", async () => {
    const alice = await signUp("alice@example.com");
    const created = await alice.call("POST", "", { name: "CI" });
    expect(created.status).toBe(201);
    expect(created.headers.get("cache-control")).toBe("no-store");
    const { key, apiKey } = created.data;
    expect(key).toMatch(/^hl_live_[A-Za-z0-9_-]{43}$/);
    expect(apiKey.prefix).toBe(key.slice(0, 14));

    const list = await alice.call("GET");
    expect(list.text).not.toContain(key);
    expect(list.text).not.toMatch(/hash/i);
    const [row] = await db.select().from(apiKeys);
    expect(row!.keyHash).toBe(hashApiKey(key));
    expect(JSON.stringify(row)).not.toContain(key);
  });

  it("revokes once, keeping the first time, and keeps the row", async () => {
    const alice = await signUp("alice@example.com");
    const { apiKey } = (await alice.call("POST", "", { name: "CI" })).data;
    const first = (await alice.call("DELETE", `/${apiKey.id}`)).data.apiKey.revokedAt;
    expect(first).not.toBeNull();
    expect((await alice.call("DELETE", `/${apiKey.id}`)).data.apiKey.revokedAt).toBe(first);
    expect((await alice.call("GET")).data.apiKeys).toHaveLength(1);
  });

  it("does not let another organization list or revoke a key", async () => {
    const alice = await signUp("alice@example.com");
    const bob = await signUp("bob@example.com");
    const { apiKey } = (await alice.call("POST", "", { name: "CI" })).data;
    expect((await bob.call("DELETE", `/${apiKey.id}`)).status).toBe(404);
    expect((await bob.call("GET")).data.apiKeys).toEqual([]);
    const direct = await app.request(`/api/v1/organizations/${alice.orgId}/api-keys`, {
      headers: { cookie: bob.cookie },
    });
    expect(direct.status).toBe(404);
    expect((await alice.call("GET")).data.apiKeys[0].revokedAt).toBeNull();
  });

  it("checks origin and input", async () => {
    const alice = await signUp("alice@example.com");
    expect((await alice.call("POST", "", { name: "x" }, "https://evil.example")).status).toBe(403);
    expect((await alice.call("POST", "", { name: "" })).status).toBe(422);
    expect((await alice.call("DELETE", "/not-a-uuid")).status).toBe(404);
  });

  it("limits active keys, even for simultaneous requests, and revoked ones free a place", async () => {
    const alice = await signUp("alice@example.com");
    await db.execute(sql`insert into api_keys (organization_id, name, prefix, key_hash)
      select ${alice.orgId}::uuid, 'n', 'p', 'h' || g from generate_series(1, 19) g`);
    const results = await Promise.all([
      alice.call("POST", "", { name: "a" }),
      alice.call("POST", "", { name: "b" }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    const winner = results.find((r) => r.status === 201)!;
    await alice.call("DELETE", `/${winner.data.apiKey.id}`);
    expect((await alice.call("POST", "", { name: "c" })).status).toBe(201);
  });
});
