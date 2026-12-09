// Sends API requests with cookies and renews an expired access token without bothering the user.
const NO_REFRESH = ["/auth/login", "/auth/register", "/auth/refresh", "/auth/logout"]

type Lock = <T>(task: () => Promise<T>) => Promise<T>

/** Web Locks make browser tabs take turns, so two tabs never present the same refresh token. */
const browserLock: Lock = (task) =>
  typeof navigator !== "undefined" && navigator.locks
    ? (navigator.locks.request("hooklens-refresh", task) as ReturnType<typeof task>)
    : task()

export function createSession(baseUrl: string, fetchFn: typeof fetch = (...a) => fetch(...a), lock = browserLock) {
  let refreshing: Promise<boolean> | null = null

  const send = (path: string, init?: RequestInit) =>
    fetchFn(`${baseUrl}/api/v1${path}`, { ...init, credentials: "include" })

  // Every request that fails while a refresh is running waits for that same refresh.
  const refreshOnce = () =>
    (refreshing ??= lock(async () => {
      const res = await send("/auth/refresh", { method: "POST" })
      if (res.ok) return true
      if (res.status === 401) return false
      // The server is having trouble; that is not the same as being logged out.
      throw new Error("Could not renew your session. Please try again.")
    }).finally(() => {
      refreshing = null
    }))

  return async function request(path: string, init?: RequestInit): Promise<Response> {
    const res = await send(path, init)
    if (res.status !== 401 || NO_REFRESH.includes(path)) return res
    return (await refreshOnce()) ? send(path, init) : res // retried at most once
  }
}
