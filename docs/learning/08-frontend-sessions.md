# Sessions in the web app

## Knowing who is logged in
Scripts cannot read `httpOnly` cookies, so the app asks `GET /auth/me` (`routes/_app.tsx`).
`credentials: "include"` makes the browser send cookies to the API's origin.

## Silent refresh (`lib/session.ts`)
401 -> refresh -> retry once. A shared promise means many failures cause one refresh.
Web Locks make tabs take turns; the later tab then sends the newest cookie, so it is not "reuse".

## Things that are easy to get wrong
- Retrying forever instead of once.
- Treating "server down" as "logged out".
- Keeping the previous user's cached data after logout or login (`queryClient.clear()`).
- Believing a client-side redirect protects data. The API must check every request.
- A form without `method="post"`: before scripts load, it would put the password in the URL.

## Interview questions
- How does a React app know the user is logged in if it cannot read the token?
- Ten requests fail with 401 at once. What should happen?
- What is the difference between a route guard and authorization?

## My understanding and gaps
_(for you to fill in)_
