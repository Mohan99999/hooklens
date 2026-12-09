import { describe, expect, it } from "vitest";
import { parseApiEnv, parseEnv } from "./env.js";

const valid = { DATABASE_URL: "postgres://u:p@localhost:5432/db", REDIS_URL: "redis://localhost:6379" };

describe("parseEnv", () => {
  it("applies defaults", () => {
    const env = parseEnv(valid);
    expect(env.PORT).toBe(3000);
    expect(env.NODE_ENV).toBe("development");
  });
  it("coerces PORT", () => {
    expect(parseEnv({ ...valid, PORT: "8080" }).PORT).toBe(8080);
  });
  it("lists every problem and never prints values", () => {
    expect(() => parseEnv({ DATABASE_URL: "not-a-url-secret123", PORT: "0" })).toThrow(
      /DATABASE_URL[\s\S]*REDIS_URL|REDIS_URL[\s\S]*DATABASE_URL/,
    );
    try {
      parseEnv({ DATABASE_URL: "not-a-url-secret123" });
    } catch (e) {
      expect(String(e)).not.toContain("secret123");
    }
  });
});

describe("parseApiEnv", () => {
  const api = { ...valid, JWT_ACCESS_SECRET: "x".repeat(32), SECRET_ENCRYPTION_KEY: "ab".repeat(32) };
  it("keeps private destinations off unless asked", () => {
    expect(parseApiEnv(api).ALLOW_PRIVATE_DESTINATIONS).toBe(false);
  });
  it("requires a 32-byte hex encryption key", () => {
    expect(() => parseApiEnv({ ...api, SECRET_ENCRYPTION_KEY: "short" })).toThrow(/SECRET_ENCRYPTION_KEY/);
  });
  it("refuses private destinations in production", () => {
    expect(() => parseApiEnv({ ...api, NODE_ENV: "production", ALLOW_PRIVATE_DESTINATIONS: "true" })).toThrow(
      /ALLOW_PRIVATE_DESTINATIONS/,
    );
  });
});
