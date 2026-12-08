# Register and login flow

## Register (`apps/api/src/modules/auth`)
rate limit -> body size limit -> validate (Zod) -> hash password -> ONE transaction
(user, organization, admin membership) -> issue access JWT + refresh token -> set cookies -> 201

## Login
rate limit -> validate -> find user by email -> verify hash (a dummy hash if no user) ->
issue tokens -> 200. Wrong email and wrong password give the same 401.

## Why
- **Hash outside the transaction:** hashing is slow and would hold a connection and locks.
- **Unique constraint, not "check then insert":** two simultaneous requests can both pass a check.
- **Same message and similar timing:** so login does not reveal which emails exist.
- **Atomic `INCR`:** concurrent attempts are all counted.
- **Fail closed:** if Redis is down, refuse logins rather than allow unlimited guessing.

## Limits
- The refresh token is inserted after the transaction; if that fails, the account exists but the
  user must log in.
- Rate limit is per IP and fixed-window: bursts at a window edge, shared IPs, many-IP attackers.

## Interview questions
- Walk me through what happens when a user logs in.
- Why not return "user not found"?
- What happens if the server crashes in the middle of registration?
- Fail open or fail closed when the rate limiter is down?

## My understanding and gaps
_(for you to fill in)_
