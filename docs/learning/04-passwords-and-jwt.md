# Password hashing and JWT

## Password hashing
- A **hash** is a one-way fingerprint: easy to compute, not reversible.
- We store the hash. At login we hash what was typed and compare.
- A **salt** is random data added per user, so equal passwords give different hashes.
- Password hashes are **deliberately slow** (Argon2id, scrypt, bcrypt), so guessing is expensive.
  Fast hashes such as SHA-256 are wrong for passwords.
- Hashing is not encryption. Encryption can be reversed with a key.

## JWT
- Three parts: `header.payload.signature`.
- The payload is only encoded, **not hidden**. Never put secrets in it.
- The signature proves the server issued it and nobody changed it.
- The server can verify it without a database lookup. The cost: it is hard to cancel early.
- So: a short-lived access token, plus a refresh token that is stored and can be revoked.

## Why SHA-256 is fine for the refresh token
It is long and random, so guessing is not practical. Passwords are chosen by people and guessable.

## Interview questions
- Hashing vs encryption?
- What does a salt protect against?
- Can a user read their JWT? Can they change it?
- How do you log someone out if you use JWT?
- Cookie vs localStorage: what do XSS and CSRF each threaten?

## My understanding and gaps
_(for you to fill in)_
