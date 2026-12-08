# Phase 2 design: authentication and organizations (approved with role `admin`)

## Scope
Register, login, logout, refresh, current user, create and switch organizations,
membership checks, tenant isolation tests. No invitations or role management.

## Tokens
- **Access token:** JWT, 15 minutes, signed HS256 (`hono/jwt`, already installed with Hono).
  Holds the user id and expiry only. The API pins the algorithm when verifying.
- **Refresh token:** random 32 bytes, 7 days, not a JWT. Only its SHA-256 hash is stored.
  Replaced on every use (rotation). Reuse of an old one revokes that whole login (its "family").
- Both in `httpOnly` cookies, `SameSite=Lax`, `Secure` in production.
- State-changing requests authenticated by cookie must carry an allowed `Origin` (CSRF defence).
- `JWT_REFRESH_SECRET` in `.env.example` is no longer needed.

## Passwords
Argon2id through `@node-rs/argon2` (new dependency: Node 22, used in our images, has no built-in
Argon2). Alternative with no dependency: Node's built-in `scrypt`. Minimum 8, maximum 128 characters.

## Tables
All ids are `uuid default gen_random_uuid()`. All times are `timestamptz`.

### users
`id`, `email`, `password_hash`, `name`, `created_at`, `updated_at`
- Unique `email`, with a check that it is lower case (so `A@x.com` and `a@x.com` cannot both exist).

### organizations
`id`, `name`, `created_at`, `updated_at`

### organization_members
`organization_id`, `user_id`, `role` (check: `admin`), `created_at`
- Primary key (`organization_id`, `user_id`): no duplicate membership, fast membership check.
- Index on `user_id`: "which organizations am I in?"
- Foreign keys to both tables, delete cascades.

### refresh_tokens
`id`, `user_id`, `family_id`, `token_hash`, `expires_at`, `used_at`, `revoked_at`, `created_at`
- Unique `token_hash`: lookup on refresh.
- Index on `family_id` (revoke one login) and on `user_id`.
- Foreign key to `users`, delete cascades.

The placeholder `schema_info` table is dropped in its own migration first.

## Transactions
- **Register:** user + organization + admin membership, all or nothing.
- **Create organization:** organization + admin membership.
- **Refresh:** `UPDATE ... SET used_at = now() WHERE token_hash = ? AND used_at IS NULL AND
  revoked_at IS NULL AND expires_at > now()`, then insert the new token, in one transaction.
  Two simultaneous requests cannot both succeed.

## Routes (under /api/v1)
`POST /auth/register`, `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`,
`GET /auth/me`, `GET /organizations`, `POST /organizations`, `GET /organizations/:orgId`

## Tenant isolation
The organization id comes from the URL and is **never trusted**: middleware looks up the membership
on every request. A non-member gets 404, so the response does not reveal that the organization exists.

## Known limits
- After logout a copied access token still works until it expires (at most 15 minutes).
- Two browser tabs refreshing at once look like reuse; the web app must share one refresh call.
- Register reports that an email is taken, which reveals that the account exists.
  Login uses one message for wrong email and wrong password.
- Login and register need rate limiting (counter in Redis).
- Deployment risk to check before Phase 9: if web and API are on different "sites",
  `SameSite=Lax` cookies are not sent. They may need one domain or a proxy.

## Build order (each reviewed before the next)
1. Schema and migration
2. Register and login
3. Auth middleware, `me`, refresh, logout
4. Organizations and isolation tests
5. Web login and register pages
