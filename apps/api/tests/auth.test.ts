// Integration tests against a real Postgres. Skipped unless TEST_DATABASE_URL is set.
// The tables in that database are emptied, so never point it at data you want.
import { sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { verify } from "hono/jwt";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { createDb } from "../src/db/client.js";
import { refreshTokens, users } from "../src/db/schema.js";
import { createLogger } from "../src/lib/logger.js";
import { hashToken } from "../src/modules/auth/tokens.js";

const url = process.env.TEST_DATABASE_URL;
const secret = "test-secret-that-is-at-least-32-characters";
const silent = createLogger("test", "error", () => undefined);
const account = { email: "Dev@Example.com", password: "correct horse", name: "Dev", organizationName: "Acme" };

describe.skipIf(!url)("register and login", () => {
  const { db, pool } = createDb(url ?? "postgres://unused");
  let hits = 0;
  const app = createApp({
    logger: silent,
    checks: [],
    auth: { db, jwtSecret: secret, secureCookies: false, hit: async () => ++hits, clientIp: () => "test" },
  });
  const post = (path: string, body: unknown, type = "application/json") =>
    app.request(`/api/v1/auth/${path}`, {
      method: "POST",
      headers: { "content-type": type },
      body: JSON.stringify(body),
    });
  const cookie = (res: Response, name: string) =>
    res.headers.getSetCookie().find((c) => c.startsWith(`${name}=`))!;
  const value = (c: string) => c.slice(c.indexOf("=") + 1, c.indexOf(";"));
  const count = async (table: string) =>
    Number((await db.execute(sql.raw(`select count(*) from ${table}`))).rows[0]!.count);

  beforeAll(async () => {
    await migrate(db, { migrationsFolder: new URL("../src/db/migrations", import.meta.url).pathname });
  });
  beforeEach(async () => {
    hits = 0;
    await db.execute(sql`truncate users, organizations cascade`);
  });
  afterAll(() => pool.end());

  it("creates user, organization and admin membership, and never returns the hash", async () => {
    const res = await post("register", account);
    expect(res.status).toBe(201);
    const text = await res.text();
    expect(text).not.toMatch(/password|argon2/i);
    expect(JSON.parse(text).data.user.email).toBe("dev@example.com");
    const [row] = await db.select().from(users);
    expect(row!.passwordHash).toMatch(/^\$argon2id\$/);
    const roles = await db.execute(sql`select role from organization_members`);
    expect(roles.rows).toEqual([{ role: "admin" }]);
  });

  it("sets httpOnly cookies with a verifiable JWT and stores only the refresh hash", async () => {
    const res = await post("register", account);
    for (const name of ["hl_access", "hl_refresh"]) {
      expect(cookie(res, name)).toMatch(/HttpOnly/);
      expect(cookie(res, name)).toMatch(/SameSite=Lax/);
    }
    const payload = await verify(value(cookie(res, "hl_access")), secret, "HS256");
    const [user] = await db.select().from(users);
    expect(payload.sub).toBe(user!.id);
    const [stored] = await db.select().from(refreshTokens);
    expect(stored!.tokenHash).toBe(hashToken(value(cookie(res, "hl_refresh"))));
  });

  it("allows only one of two simultaneous registrations and leaves no orphan rows", async () => {
    const results = await Promise.all([post("register", account), post("register", account)]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await count("users")).toBe(1);
    expect(await count("organizations")).toBe(1);
  });

  it("logs in regardless of email case", async () => {
    await post("register", account);
    const res = await post("login", { email: "DEV@example.com", password: account.password });
    expect(res.status).toBe(200);
    expect(cookie(res, "hl_access")).toBeDefined();
  });

  it("answers a wrong password and an unknown email identically, with no cookies", async () => {
    await post("register", account);
    const wrong = await post("login", { email: account.email, password: "nope-nope" });
    const unknown = await post("login", { email: "who@example.com", password: "nope-nope" });
    for (const res of [wrong, unknown]) {
      expect(res.status).toBe(401);
      expect(res.headers.getSetCookie()).toEqual([]);
    }
    expect((await wrong.json()).error.message).toBe((await unknown.json()).error.message);
  });

  it("rejects bad input and non-JSON content types", async () => {
    expect((await post("register", { ...account, password: "short" })).status).toBe(422);
    expect((await post("register", account, "text/plain")).status).toBe(400);
    expect((await post("register", { ...account, name: "x".repeat(20_000) })).status).toBe(413);
    expect(await count("users")).toBe(0);
  });

  it("limits repeated attempts", async () => {
    const attempt = () => post("login", { email: "who@example.com", password: "nope-nope" });
    for (let i = 0; i < 10; i++) expect((await attempt()).status).toBe(401);
    expect((await attempt()).status).toBe(429);
  });
});
