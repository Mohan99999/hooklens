import type { CreateEndpointInput, UpdateEndpointInput } from "@hooklens/shared"
import { call } from "./auth"

export type Endpoint = {
  id: string
  name: string
  url: string
  description: string
  enabled: boolean
  eventTypes: string[]
  createdAt: string
  updatedAt: string
}
export type ApiKey = {
  id: string
  name: string
  prefix: string
  createdAt: string
  lastUsedAt: string | null
  revokedAt: string | null
}

const base = (orgId: string) => `/organizations/${orgId}`

export const listEndpoints = (org: string) => call<{ endpoints: Endpoint[] }>(`${base(org)}/endpoints`)
export const getEndpoint = (org: string, id: string) => call<{ endpoint: Endpoint }>(`${base(org)}/endpoints/${id}`)
export const createEndpoint = (org: string, input: CreateEndpointInput) =>
  call<{ endpoint: Endpoint; signingSecret: string }>(`${base(org)}/endpoints`, input)
export const updateEndpoint = (org: string, id: string, input: UpdateEndpointInput) =>
  call<{ endpoint: Endpoint }>(`${base(org)}/endpoints/${id}`, input, "PATCH")
export const deleteEndpoint = (org: string, id: string) =>
  call(`${base(org)}/endpoints/${id}`, undefined, "DELETE")
export const rotateSecret = (org: string, id: string) =>
  call<{ signingSecret: string }>(`${base(org)}/endpoints/${id}/rotate-secret`, undefined, "POST")

export const listApiKeys = (org: string) => call<{ apiKeys: ApiKey[] }>(`${base(org)}/api-keys`)
export const createApiKey = (org: string, name: string) =>
  call<{ apiKey: ApiKey; key: string }>(`${base(org)}/api-keys`, { name })
export const revokeApiKey = (org: string, id: string) => call(`${base(org)}/api-keys/${id}`, undefined, "DELETE")
