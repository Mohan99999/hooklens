// Tenant isolation tests against a real Postgres. Skipped unless TEST_DATABASE_URL is set.
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { createDb } from "../src/db/client.js";
import { createLogger } from "../src/lib/logger.js";

const url = process.env.TEST_DATABASE_URL;
const origin = "http://localhost:5173";

describe.skipIf(!url)("organizations and tenant isolation", () => {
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

  async function signUp(email: string, organizationName: string) {
    const res = await app.request("/api/v1/auth/register", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, password: "correct horse", name: "U", organizationName }),
    });
    const cookie = res.headers.getSetCookie().find((c) => c.startsWith("hl_access="))!.split(";")[0]!;
    return { cookie, orgId: (await res.json()).data.organization.id as string };
  }
  const get = (path: string, cookie?: string) =>
    app.request(`/api/v1/organizations${path}`, { headers: cookie ? { cookie } : {} });
  const create = (cookie: string, body: unknown, from = origin) =>
    app.request("/api/v1/organizations", {
      method: "POST",
      headers: { cookie, origin: from, "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  const names = async (cookie: string) =>
    (await (await get("", cookie)).json()).data.organizations.map((o: { name: string }) => o.name);

  beforeAll(async () => {
    await migrate(db, { migrationsFolder: new URL("../src/db/migrations", import.meta.url).pathname });
  });
  beforeEach(async () => {
    await db.execute(sql`truncate users, organizations cascade`);
  });
  afterAll(() => pool.end());

  it("lists only the caller's organizations", async () => {
    const alice = await signUp("alice@example.com", "Alice Co");
    const bob = await signUp("bob@example.com", "Bob Co");
    expect(await names(alice.cookie)).toEqual(["Alice Co"]);
    expect(await names(bob.cookie)).toEqual(["Bob Co"]);
  });

  it("hides another tenant's organization exactly like a missing one", async () => {
    const alice = await signUp("alice@example.com", "Alice Co");
    const bob = await signUp("bob@example.com", "Bob Co");
    expect((await get(`/${alice.orgId}`, alice.cookie)).status).toBe(200);

    const answers = [];
    for (const id of [alice.orgId, randomUUID(), "not-a-uuid"]) {
      const res = await get(`/${id}`, bob.cookie);
      expect(res.status).toBe(404);
      const { error } = await res.json();
      answers.push({ code: error.code, message: error.message });
    }
    expect(new Set(answers.map((a) => JSON.stringify(a))).size).toBe(1);
  });

  it("makes the creator admin and keeps the new organization private", async () => {
    const alice = await signUp("alice@example.com", "Alice Co");
    const bob = await signUp("bob@example.com", "Bob Co");
    const res = await create(alice.cookie, { name: "Second" });
    expect(res.status).toBe(201);
    const { organization } = (await res.json()).data;
    expect(organization.role).toBe("admin");
    expect(await names(alice.cookie)).toEqual(["Alice Co", "Second"]);
    expect((await get(`/${organization.id}`, bob.cookie)).status).toBe(404);
  });

  it("requires login, the dashboard origin and a valid name", async () => {
    const alice = await signUp("alice@example.com", "Alice Co");
    expect((await get("")).status).toBe(401);
    expect((await get(`/${alice.orgId}`)).status).toBe(401);
    expect((await create(alice.cookie, { name: "X" }, "https://evil.example")).status).toBe(403);
    expect((await create(alice.cookie, { name: "  " })).status).toBe(422);
    expect(await names(alice.cookie)).toEqual(["Alice Co"]);
  });

  it("does not create an organization for a deleted account", async () => {
    const alice = await signUp("alice@example.com", "Alice Co");
    await db.execute(sql`delete from users`);
    expect((await create(alice.cookie, { name: "Ghost" })).status).toBe(401);
    const rows = await db.execute(sql`select name from organizations where name = 'Ghost'`);
    expect(rows.rows).toEqual([]);
  });
});
