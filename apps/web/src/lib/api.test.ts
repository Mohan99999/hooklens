import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchReady } from "./api";

afterEach(() => vi.unstubAllGlobals());

const mockFetch = (status: number, body: unknown) =>
  vi.stubGlobal("fetch", vi.fn(async () => ({ status, json: async () => body })));

describe("fetchReady", () => {
  it("returns data on 200", async () => {
    mockFetch(200, { success: true, data: { status: "ready", checks: [] }, error: null });
    expect((await fetchReady()).status).toBe("ready");
  });
  it("returns details on 503 instead of throwing", async () => {
    mockFetch(503, {
      success: false,
      data: { status: "unavailable", checks: [{ name: "redis", status: "down", ms: 5 }] },
      error: { code: "NOT_READY", message: "A dependency is unavailable" },
    });
    expect((await fetchReady()).checks[0]?.status).toBe("down");
  });
  it("throws when there is no data", async () => {
    mockFetch(500, { success: false, data: null, error: { code: "INTERNAL", message: "boom" } });
    await expect(fetchReady()).rejects.toThrow("boom");
  });
});
