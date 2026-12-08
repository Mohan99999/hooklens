import { describe, expect, it } from "vitest";
import { parseEnv } from "./env.js";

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
