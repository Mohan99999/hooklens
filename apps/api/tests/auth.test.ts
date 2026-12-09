// Integration tests against a real Postgres. Skipped unless TEST_DATABASE_URL is set.
// The tables in that database are emptied, so never point it at data you want.
import { sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { sign, verify } from "hono/jwt";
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

describe.skipIf(!url)("authentication", () => {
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

  const origin = "http://localhost:5173";
  const call = (path: string, opts: { method?: string; cookie?: string; origin?: string | null } = {}) => {
    const headers: Record<string, string> = {};
    if (opts.cookie) headers.cookie = opts.cookie;
    if (opts.origin !== null) headers.origin = opts.origin ?? origin;
    return app.request(`/api/v1/auth/${path}`, { method: opts.method ?? "POST", headers });
  };
  const pair = (res: Response, name: string) => cookie(res, name).split(";")[0]!;
  const signUp = async () => {
    const res = await post("register", account);
    return { access: pair(res, "hl_access"), refresh: pair(res, "hl_refresh") };
  };
  const me = (c?: string) => call("me", { method: "GET", cookie: c });

  it("returns the current user only with a valid access token", async () => {
    const { access } = await signUp();
    const res = await me(access);
    expect(res.status).toBe(200);
    expect((await res.json()).data.user.email).toBe("dev@example.com");
    expect((await me()).status).toBe(401);
    expect((await me(access.slice(0, -2) + "xx")).status).toBe(401);
  });

  it("rejects expired, wrongly signed and unsigned tokens", async () => {
    await signUp();
    const [user] = await db.select().from(users);
    const now = Math.floor(Date.now() / 1000);
    const expired = await sign({ sub: user!.id, exp: now - 10 }, secret, "HS256");
    const forged = await sign({ sub: user!.id, exp: now + 60 }, "x".repeat(40), "HS256");
    const part = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
    const unsigned = `${part({ alg: "none", typ: "JWT" })}.${part({ sub: user!.id, exp: now + 60 })}.`;
    for (const token of [expired, forged, unsigned]) {
      expect((await me(`hl_access=${token}`)).status).toBe(401);
    }
  });

  it("rotates the refresh token", async () => {
    const { refresh } = await signUp();
    const res = await call("refresh", { cookie: refresh });
    expect(res.status).toBe(200);
    expect(pair(res, "hl_refresh")).not.toBe(refresh);
    expect((await me(pair(res, "hl_access"))).status).toBe(200);
    expect((await call("refresh", { cookie: pair(res, "hl_refresh") })).status).toBe(200);
  });

  it("cancels the whole login when an old token is reused, but not other logins", async () => {
    const { refresh } = await signUp();
    const other = pair(await post("login", account), "hl_refresh");
    const next = pair(await call("refresh", { cookie: refresh }), "hl_refresh");
    expect((await call("refresh", { cookie: refresh })).status).toBe(401);
    expect((await call("refresh", { cookie: next })).status).toBe(401);
    expect((await call("refresh", { cookie: other })).status).toBe(200);
  });

  it("lets only one of two simultaneous refreshes win, then cancels the family", async () => {
    const { refresh } = await signUp();
    const results = await Promise.all([call("refresh", { cookie: refresh }), call("refresh", { cookie: refresh })]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 401]);
    const winner = results.find((r) => r.status === 200)!;
    expect((await call("refresh", { cookie: pair(winner, "hl_refresh") })).status).toBe(401);
  });

  it("refuses expired and missing refresh tokens", async () => {
    const { refresh } = await signUp();
    await db.execute(sql`update refresh_tokens set expires_at = now() - interval '1 second'`);
    expect((await call("refresh", { cookie: refresh })).status).toBe(401);
    expect((await call("refresh")).status).toBe(401);
  });

  it("logs out by cancelling the refresh token and clearing cookies", async () => {
    const { refresh } = await signUp();
    const res = await call("logout", { cookie: refresh });
    expect(res.status).toBe(200);
    expect(cookie(res, "hl_access")).toMatch(/Max-Age=0/);
    expect(cookie(res, "hl_refresh")).toMatch(/Max-Age=0/);
    expect((await call("refresh", { cookie: refresh })).status).toBe(401);
    expect((await call("logout")).status).toBe(200);
  });

  it("blocks refresh and logout from another or missing origin without using the token", async () => {
    const { refresh } = await signUp();
    for (const path of ["refresh", "logout"]) {
      expect((await call(path, { cookie: refresh, origin: "https://evil.example" })).status).toBe(403);
      expect((await call(path, { cookie: refresh, origin: null })).status).toBe(403);
    }
    expect((await call("refresh", { cookie: refresh })).status).toBe(200);
  });
});
