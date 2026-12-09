import type { LoginInput, RegisterInput } from "@hooklens/shared"
import { API_URL, type ApiResponse } from "./api"
import { createSession } from "./session"

export type User = { id: string; email: string; name: string }
export type Organization = { id: string; name: string; role: string }

export class ApiRequestError extends Error {
  constructor(public status: number, message: string) {
    super(message)
  }
}

const request = createSession(API_URL)

export async function call<T>(path: string, body?: unknown, method = body ? "POST" : "GET"): Promise<T> {
  const res = await request(path, {
    method,
    ...(body ? { headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : {}),
  }).catch((err: Error) => {
    throw new ApiRequestError(0, err.message === "Failed to fetch" ? "Cannot reach the API" : err.message)
  })
  const json = (await res.json().catch(() => null)) as ApiResponse<T> | null
  if (!json?.success) {
    throw new ApiRequestError(res.status, json?.error?.message ?? `Unexpected response (${res.status})`)
  }
  return json.data
}

export const getMe = () => call<{ user: User }>("/auth/me")
export const login = (input: LoginInput) => call<{ user: User }>("/auth/login", input)
export const register = (input: RegisterInput) => call<{ user: User }>("/auth/register", input)
export const logout = () => call("/auth/logout", undefined, "POST")
export const listOrganizations = () => call<{ organizations: Organization[] }>("/organizations")
export const createOrganization = (name: string) =>
  call<{ organization: Organization }>("/organizations", { name })
