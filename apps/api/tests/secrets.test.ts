import { describe, expect, it } from "vitest";
import { decryptSecret, encryptSecret, generateSigningSecret } from "../src/lib/secrets.js";

const key = "a".repeat(64);

describe("signing secrets", () => {
  it("are long, random and prefixed", () => {
    expect(generateSigningSecret()).toMatch(/^whsec_[A-Za-z0-9_-]{43}$/);
    expect(generateSigningSecret()).not.toBe(generateSigningSecret());
  });
  it("round-trip, with different ciphertext each time", () => {
    const one = encryptSecret("whsec_abc", key, "id-1");
    expect(one).not.toContain("whsec_abc");
    expect(one).not.toBe(encryptSecret("whsec_abc", key, "id-1"));
    expect(decryptSecret(one, key, "id-1")).toBe("whsec_abc");
  });
  it("refuse a wrong key, another row's id and tampering", () => {
    const stored = encryptSecret("whsec_abc", key, "id-1");
    expect(() => decryptSecret(stored, "b".repeat(64), "id-1")).toThrow();
    expect(() => decryptSecret(stored, key, "id-2")).toThrow();
    const parts = stored.split(".");
    parts[3] = (parts[3]![0] === "A" ? "B" : "A") + parts[3]!.slice(1);
    expect(() => decryptSecret(parts.join("."), key, "id-1")).toThrow();
  });
});
