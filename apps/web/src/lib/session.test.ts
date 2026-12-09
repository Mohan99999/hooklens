import { describe, expect, it } from "vitest"
import { createSession } from "./session"

/** A fake API: protected paths answer 401 until a refresh succeeds. */
function fakeApi(refreshStatus = 200) {
  const calls: string[] = []
  let valid = false
  const fetchFn = (async (url: string | URL | Request, init?: RequestInit) => {
    const path = String(url).replace("http://api/api/v1", "")
    calls.push(path)
    expect(init?.credentials).toBe("include")
    if (path === "/auth/refresh") {
      await Promise.resolve()
      valid = refreshStatus === 200
      return new Response(null, { status: refreshStatus })
    }
    return new Response(null, { status: valid ? 200 : 401 })
  }) as typeof fetch
  const refreshes = () => calls.filter((c) => c === "/auth/refresh").length
  return { calls, refreshes, request: createSession("http://api", fetchFn, (task) => task()) }
}

describe("session", () => {
  it("shares one refresh between simultaneous failures, then retries each", async () => {
    const api = fakeApi()
    const results = await Promise.all(["/auth/me", "/organizations", "/organizations/1"].map((p) => api.request(p)))
    expect(results.map((r) => r.status)).toEqual([200, 200, 200])
    expect(api.refreshes()).toBe(1)
  })

  it("returns the 401 without retrying when the refresh is refused", async () => {
    const api = fakeApi(401)
    expect((await api.request("/auth/me")).status).toBe(401)
    expect(api.calls).toEqual(["/auth/me", "/auth/refresh"])
  })

  it("does not refresh after a failed login", async () => {
    const api = fakeApi()
    expect((await api.request("/auth/login", { method: "POST" })).status).toBe(401)
    expect(api.refreshes()).toBe(0)
  })

  it("reports a server error during refresh instead of treating it as logged out", async () => {
    const api = fakeApi(503)
    await expect(api.request("/auth/me")).rejects.toThrow(/renew your session/)
  })

  it("can refresh again after an earlier refresh finished", async () => {
    const api = fakeApi(401)
    await api.request("/auth/me")
    await api.request("/auth/me")
    expect(api.refreshes()).toBe(2)
  })
})
