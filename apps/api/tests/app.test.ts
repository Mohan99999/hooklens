import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { HttpError } from "../src/lib/errors.js";
import { createLogger, redact } from "../src/lib/logger.js";

const silent = createLogger("test", "error", () => undefined);
const up = { name: "postgres", check: async () => undefined };
const down = {
  name: "redis",
  check: async () => {
    throw new Error("connect ECONNREFUSED redis://:hunter2@host");
  },
};

describe("request id", () => {
  it("generates an id and echoes it", async () => {
    const res = await createApp({ logger: silent, checks: [] }).request("/health");
    expect(res.headers.get("x-request-id")).toMatch(/^[0-9a-f-]{36}$/);
  });
  it("keeps a well-formed incoming id", async () => {
    const res = await createApp({ logger: silent, checks: [] }).request("/health", {
      headers: { "x-request-id": "abc-12345678" },
    });
    expect(res.headers.get("x-request-id")).toBe("abc-12345678");
  });
  it("replaces a malformed incoming id", async () => {
    const res = await createApp({ logger: silent, checks: [] }).request("/health", {
      headers: { "x-request-id": "bad id with spaces <script>" },
    });
    expect(res.headers.get("x-request-id")).toMatch(/^[0-9a-f-]{36}$/);
  });
});

describe("CORS", () => {
  it("allows only the configured origin", async () => {
    const app = createApp({ logger: silent, checks: [], webOrigin: "https://app.example.com" });
    const ok = await app.request("/health", { headers: { origin: "https://app.example.com" } });
    expect(ok.headers.get("access-control-allow-origin")).toBe("https://app.example.com");
    const evil = await app.request("/health", { headers: { origin: "https://evil.example" } });
    expect(evil.headers.get("access-control-allow-origin")).not.toBe("https://evil.example");
    expect(evil.headers.get("access-control-allow-origin")).not.toBe("*");
  });
});

describe("GET /health", () => {
  it("returns ok without touching dependencies", async () => {
    const res = await createApp({ logger: silent, checks: [down] }).request("/health");
    expect(res.status).toBe(200);
    expect((await res.json()).data.status).toBe("ok");
  });
});

describe("GET /health/ready", () => {
  it("is 200 when all dependencies are up", async () => {
    const res = await createApp({ logger: silent, checks: [up] }).request("/health/ready");
    expect(res.status).toBe(200);
    expect((await res.json()).data.status).toBe("ready");
  });
  it("is 503 when a dependency is down and hides the driver error", async () => {
    const res = await createApp({ logger: silent, checks: [up, down] }).request("/health/ready");
    expect(res.status).toBe(503);
    const text = JSON.stringify(await res.json());
    expect(text).toContain('"redis"');
    expect(text).toContain("down");
    expect(text).not.toContain("hunter2");
  });
  it("treats a slow dependency as down", async () => {
    const slow = { name: "postgres", check: () => new Promise<void>(() => undefined) };
    const { healthRoutes } = await import("../src/routes/health.js");
    const res = await healthRoutes([slow], 50).request("/health/ready");
    expect(res.status).toBe(503);
  });
});

describe("error handling", () => {
  it("wraps unknown routes in the envelope", async () => {
    const res = await createApp({ logger: silent, checks: [] }).request("/nope");
    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body).toMatchObject({ success: false, data: null, error: { code: "NOT_FOUND" } });
  });
  it("maps HttpError and hides internal errors", async () => {
    const app = createApp({ logger: silent, checks: [] });
    app.get("/conflict", () => {
      throw new HttpError(409, "CONFLICT", "already exists");
    });
    app.get("/boom", () => {
      throw new Error("db password is hunter2");
    });
    const c = await app.request("/conflict");
    expect(c.status).toBe(409);
    expect((await c.json()).error.code).toBe("CONFLICT");
    const b = await app.request("/boom");
    expect(b.status).toBe(500);
    expect(JSON.stringify(await b.json())).not.toContain("hunter2");
  });
});

describe("logger redaction", () => {
  it("redacts sensitive keys, including nested", () => {
    expect(
      redact({ user: "a", password: "x", headers: { authorization: "Bearer t", ok: 1 }, "x-hooklens-key": "k" }),
    ).toEqual({ user: "a", password: "[REDACTED]", headers: { authorization: "[REDACTED]", ok: 1 }, "x-hooklens-key": "[REDACTED]" });
  });
});
