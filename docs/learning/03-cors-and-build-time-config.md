# CORS and build-time configuration

## CORS
- **Origin** = scheme + host + port. `localhost:5173` and `localhost:3100` are different origins.
- The browser blocks a script from reading another origin's response unless the server sends
  `Access-Control-Allow-Origin` for it. Our allowlist is `WEB_ORIGIN` (`apps/api/src/app.ts`).
- CORS is enforced by browsers only. `curl` ignores it, so it is **not** authentication.

## Build-time vs runtime config
- `VITE_API_URL` is written into the browser bundle when building (`docker/Dockerfile.web`).
  Changing it needs a rebuild. `DATABASE_URL` is read by the API when it starts.
- Anything in a `VITE_*` variable is visible to every visitor. Never put a secret there.
- The browser runs on your machine, so it uses `localhost`, not the Docker name `api`.

## Interview questions
- Does CORS stop someone calling your API with curl? *No.*
- Why can't `Access-Control-Allow-Origin: *` be used with credentials?
- What is a preflight request, and when does the browser send one?

## My understanding and gaps
_(for you to fill in)_
