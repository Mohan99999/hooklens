# Dashboard pages for endpoints and API keys

## Server state with TanStack Query
- A **query** reads and caches data; its key includes the organization id, so tenants never share a cache entry.
- A **mutation** changes data, then **invalidates** the query so it is fetched again.

## Details worth understanding
- Switching organization remounts the page (`key` in `routes/_app.tsx`), clearing forms and shown secrets.
- Secrets live in component memory only (`gcTime: 0`) and disappear on "Done".
- Destructive actions need a second click.
- Client validation reuses the shared schema; the server still validates everything.
- Every list has loading, empty and error states.

## Interview questions
- What is the difference between client state and server state?
- Why validate on both client and server?
- What can go wrong if a cache key leaves out the tenant id?

## My understanding and gaps
_(for you to fill in)_
