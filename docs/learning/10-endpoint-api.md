# The endpoint API

## Flow for creating an endpoint
auth -> membership -> origin -> rate limit -> validate -> check destination URL ->
transaction (lock organization, count, insert endpoint, insert subscriptions) -> return secret once

## Points to understand
- **IDOR:** every query filters by endpoint id AND organization id (`owned()` in the service).
- **Check-then-act race:** "count, then insert" can pass twice; a per-organization lock fixes it.
- **PATCH:** only sent fields change, so the update schema has no defaults.
- **AES-GCM:** random IV each time; the auth tag detects tampering; the endpoint id is bound in.
- **Leak prevention:** the secret column is not in the list of selected fields.

## Interview questions
- PUT vs PATCH?
- Where should the encryption key live, and how would you rotate it?
- Why soft delete, and what does it cost?

## My understanding and gaps
_(for you to fill in)_
