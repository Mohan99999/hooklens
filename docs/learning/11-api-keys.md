# API keys

An API key identifies a **program** (and its organization); a login session identifies a **person**.

## Design (`apps/api/src/modules/api-keys`)
- `hl_live_` + 32 random bytes. The prefix makes leaked keys easy to recognise and scan for.
- Only the SHA-256 hash is stored, plus the first 14 characters for display.
- Shown once. Revocation sets a time instead of deleting, so history stays.
- SHA-256 (fast) is right here: the key is random and long. Passwords need a slow hash.
- A unique index on the hash lets Phase 4 find a key in one lookup.

## Interview questions
- How do you store API keys, and why not encrypt them?
- Why can't you use Argon2 hashes to look a key up by value?
- A key leaks. What do you do? How would you rotate without downtime?

## My understanding and gaps
_(for you to fill in)_
