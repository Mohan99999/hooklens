# Auth middleware, refresh rotation and logout

## Middleware (`apps/api/src/middleware/require-auth.ts`)
Reads the access cookie, verifies signature and expiry with a fixed algorithm, sets `userId`.
No database lookup: fast, but a token cannot be cancelled before it expires.

## Rotation (`modules/auth/service.ts`)
Each refresh marks the token used and issues a new one in the same "family" (one login).
A used token presented again means two parties hold it, so the family is revoked.

## Concurrency
- Guarded `UPDATE ... WHERE used_at IS NULL`: only one of two simultaneous requests can claim a token.
- Advisory lock per family: a revoke cannot miss a token another request is inserting.
- Revocation must be committed, so failure returns null instead of throwing (throw = rollback).

## CSRF
A browser attaches cookies automatically, so another site could trigger a request. We require
our own `Origin` on refresh and logout; the browser sets that header and page scripts cannot fake it.

## `rotateRefreshToken` step by step
1. Hash the received token, find it, lock its family.
2. Claim it with one conditional `UPDATE` (not used, not revoked, not expired).
3. Claim failed: if it was already used, revoke the family. Return `null`.
4. Claim succeeded: insert the next token in the same family and return it.

An expired, never-used token is refused without revoking: expiry is not a sign of theft.

### Theft story
You get T1 -> thief copies it -> thief refreshes (T1 used, T2 issued) -> you present T1 ->
family revoked -> thief's T2 is refused. An access token already issued lasts up to 15 minutes.

### Why return `null` instead of throwing
Returning from a transaction commits; throwing rolls back. A throw would undo the revocation:
the caller would still see an error while the other token kept working.

## Interview questions
- How do you revoke a JWT-based session?
- What is refresh token rotation and what does reuse tell you?
- Two requests use the same refresh token at once. What happens?
- XSS vs CSRF: which does `httpOnly` help with, which does `SameSite` help with?

## My understanding and gaps
_(for you to fill in)_
