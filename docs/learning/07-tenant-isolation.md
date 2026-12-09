# Tenant isolation

A **tenant** is one customer's private space; here, an organization.

## Rules in HookLens
- Identity comes from the verified token, never from the request body or URL.
- The organization id in the URL is only a request. `requireMembership` checks it in the database.
- Reads start from the user's membership (`modules/organizations/service.ts`).
- Later tables (endpoints, events, deliveries) must also filter by `organization_id`:
  passing the membership check is not enough if a query then looks up a row by its id alone.

## 401, 403, 404
Not logged in: 401. Not a member: 404 (do not reveal existence). Member without permission: 403.

## Testing it
Create two users and let one try the other's id. Then remove the check on purpose and confirm
the test fails; otherwise you do not know the test protects anything.

## Interview questions
- What is IDOR (insecure direct object reference), and how do you prevent it?
- Why are random UUIDs not enough as access control?
- Where would you enforce isolation: application, database (row-level security), or both?

## My understanding and gaps
_(for you to fill in)_
