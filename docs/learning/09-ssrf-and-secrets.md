# SSRF, and hashing vs encrypting secrets

## SSRF (server-side request forgery)
Users give us URLs and our server calls them. An attacker gives an address that only our server can
reach, such as `http://localhost:6379` or the cloud metadata address `169.254.169.254`, and uses us
as a stepping stone into the private network.

Why checking the text of the URL is not enough:
- A harmless-looking name can resolve to a private address.
- The answer can change between our check and the connection (DNS rebinding).
- A public URL can redirect to a private one.

## Hash or encrypt?
- Need only to **compare** later: hash (API keys, passwords).
- Need the **original** later: encrypt (signing secrets).

## Interview questions
- What is SSRF and how would you defend a webhook sender against it?
- What is DNS rebinding?
- Why can't a signing secret be hashed?
- Why is SHA-256 acceptable for an API key but not for a password?

## My understanding and gaps
_(for you to fill in)_
