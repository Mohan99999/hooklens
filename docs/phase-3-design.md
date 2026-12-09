# Phase 3 design: endpoints and API keys (approved 2026-12-09)

## Scope
Endpoint create, list, view, edit, enable/disable, delete; event subscriptions; signing secrets;
API key create, list, revoke; destination URL checks; the matching dashboard pages.

Not in this phase: sending anything. "Test endpoint", success rate, failure count and last delivery
need deliveries (Phases 4-5) and will be computed from them, not stored on the endpoint.

## Tables
Ids are `uuid`, times `timestamptz`.

### webhook_endpoints
`id`, `organization_id`, `name`, `url`, `description`, `enabled`, `secret_encrypted`,
`created_at`, `updated_at`, `deleted_at`
- Foreign key to `organizations` (cascade). Index on `organization_id`.
- **Soft delete** (`deleted_at`): later delivery history still needs the row.

### endpoint_event_subscriptions
`endpoint_id`, `event_type`
- Primary key (`endpoint_id`, `event_type`): no duplicate subscription.
- Index on `event_type` for matching events to endpoints.

### api_keys
`id`, `organization_id`, `name`, `prefix`, `key_hash`, `created_at`, `last_used_at`, `revoked_at`
- Unique `key_hash`. Index on `organization_id`.
- Revoked keys are kept, so history stays understandable.

## Secrets
| Secret | Stored as | Why |
|---|---|---|
| API key `hl_live_<32 random bytes>` | SHA-256 hash | We only compare it |
| Signing secret `whsec_<32 random bytes>` | AES-256-GCM encrypted | We must read it back to sign |

Both are shown once, at creation (the signing secret also after rotation).
New setting: `SECRET_ENCRYPTION_KEY` (32 random bytes). Losing it makes stored signing secrets unusable.

Signature (used from Phase 5): `HMAC-SHA256(secret, "<timestamp>.<raw body>")`.

## Routes (under /api/v1/organizations/:orgId)
- `GET|POST /endpoints`, `GET|PATCH|DELETE /endpoints/:endpointId`,
  `POST /endpoints/:endpointId/rotate-secret`
- `GET|POST /api-keys`, `DELETE /api-keys/:keyId` (revoke)

All use `requireAuth` and `requireMembership`; changes also require the dashboard `Origin`.
**Every query filters by both the row id and `organization_id`**, so another tenant's id gives 404.

Using an API key to authenticate requests arrives with event ingestion (Phase 4).

## Input limits
Name 1-100, description up to 500, URL up to 2048, 1-20 event types per endpoint.
Event type: lower-case words joined by dots (`order.created`), at most 100. No wildcards.
At most 50 endpoints and 20 active keys per organization.

## Destination URL checks (SSRF, first layer)
At create and update:
- `https` only in production (`http` also allowed in development); no username or password in the URL.
- Parse with the standard `URL` class, which normalises odd IP spellings such as `http://2130706433`.
- Resolve the host and reject if ANY address is loopback, private, link-local (includes the cloud
  metadata address), carrier-grade NAT, multicast, unspecified or reserved, IPv4 or IPv6,
  including IPv4-mapped IPv6. Uses Node's built-in `net.BlockList`.

**This is not complete SSRF protection.** DNS can change after the check. Phase 5 must check the
address at connection time and refuse redirects (spec section 19).

For local testing, `ALLOW_PRIVATE_DESTINATIONS=true` lets you target your own machine.
Off by default and refused in production.

## Build order (each reviewed before the next)
1. Tables and migration
2. URL safety checks with tests
3. Endpoint API with isolation tests
4. API key API with tests
5. Dashboard pages
