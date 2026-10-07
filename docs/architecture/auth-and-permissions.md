# Auth And Permissions

Multi-tenancy applies in this project because the product is modeled as a scheduling SaaS used by multiple organizations. The tenant boundary is the `Organization` in `prisma/schema.prisma`, and request-scoped tenant context is resolved before business logic runs.

## Session Flow

- Session cookies are signed in `src/lib/auth/session.ts` by `issueSessionToken()`. The cookie payload is intentionally lightweight: `userId`, `organizationSlug`, and `issuedAt`.
- The request cookie is verified in `src/lib/auth/session.ts` by `readSessionTokenFromRequest()`.
- `src/lib/middleware/withAuth.ts` calls `withAuth()`, which rejects unauthenticated requests with `AppError(401, "UNAUTHENTICATED", ...)`.
- `withAuth()` delegates to `src/services/sessionService.ts` and `SessionService.resolveSession()`.
- `SessionService.resolveSession()` calls `OrganizationRepository.findSessionContextByUserAndOrganizationSlug()` in `src/repositories/organizationRepository.ts`.
- Tenant isolation starts in that repository method: the membership join is filtered by `organization.slug`, so a valid user cookie cannot hop into another tenant by guessing a new org identifier.

## Role Model

### Platform roles
- Defined in `prisma/schema.prisma` as `PlatformRole`.
- Enforced in `src/lib/auth/permissions.ts` through `platformRolePermissions`.
- `PLATFORM_ADMIN` can bypass org-level limitations for the named permissions in that file, **but only inside an organization where the user already has a `Membership` row**. Session resolution requires a membership (`src/repositories/organizationRepository.ts:54-58`), so a platform role never grants entry to an org on its own. The seed creates the platform-admin user without any membership, so that persona cannot sign in at all (see "Confirmed Weak Spots" below).
- `PLATFORM_SUPPORT` is read-heavy and does not receive mutation permissions like `resource:manage` or `booking:manage`.

### Organization roles
- Defined in `prisma/schema.prisma` as `MembershipRole`.
- Enforced in `src/lib/auth/permissions.ts` through `membershipRolePermissions`.
- `ORG_ADMIN` gets full org-level scheduling permissions.
- `SCHEDULER` can read resources and bookings, create bookings, and manage the waitlist.
- `RESOURCE_MANAGER` can manage resources but not create/cancel bookings.
- `VIEWER` is read-only.

## Authorization Boundary

- Named permissions are checked in `src/lib/middleware/withPermission.ts` by `withPermission(session, permission)`.
- Services call `withPermission()` at the top of the business entry point rather than letting route handlers scatter role checks.
- Example: `src/services/resourceService.ts` calls `withPermission(session, "resource:manage")` before `ResourceRepository.createWithRules()`.
- Example: `src/services/bookingService.ts` calls `withPermission(session, "booking:manage")` before `createBooking()`, `rescheduleBooking()`, and `cancelBooking()`.

## Tenant Isolation

- Every tenant-owned repository method includes `organizationId` in the Prisma `where` clause. Examples:
  - `src/repositories/resourceRepository.ts` — `listByOrganization()`, `findById()`, `findByIdWithSchedulingData()`
  - `src/repositories/bookingRepository.ts` — `listByOrganization()`, `findById()`, `findConflicts()`
  - `src/repositories/customerRepository.ts` — `findById()`
  - `src/repositories/waitlistRepository.ts` — `listByOrganization()`, `findActiveEntriesForResourceOnDate()`
- `src/repositories/resourceRepository.ts` includes inline comments explaining why `organizationId` lives inside the query instead of being assumed by higher layers.
- `src/services/bookingService.ts` adds a senior note at the conflict check reminding readers that overlap checks are only safe after tenant-scoped reads.

## What Would Change To Remove Or Add Tenancy Later

- If this app were single-tenant, `Organization`, `Membership.organizationId`, and tenant filters in the repositories could be removed.
- If this app needed stronger tenancy later, the next step would be request-scoped database helpers or query wrappers so `organizationId` becomes impossible to forget. Today the code keeps the scope explicit and reviewable rather than abstracting it away.

## The Permission Matrix, Spelled Out

Derived from `src/lib/auth/permissions.ts:14-32`. `hasPermission()` (`:34-45`) grants a permission if **either** the platform role **or** the membership role has it; there is no deny rule.

| Permission | ORG_ADMIN | SCHEDULER | RESOURCE_MANAGER | VIEWER | PLATFORM_ADMIN | PLATFORM_SUPPORT |
| --- | --- | --- | --- | --- | --- | --- |
| `resource:read` | yes | yes | yes | yes | yes | yes |
| `resource:manage` | yes | no | yes | no | yes | no |
| `booking:read` | yes | yes | yes | yes | yes | yes |
| `booking:manage` | yes | yes | no | no | yes | no |
| `waitlist:manage` | yes | yes | no | no | yes | no |
| `platform:read` | no | no | no | no | yes | yes |

Notes that follow directly from the code:

- `platform:read` is granted but never checked: no `withPermission(..., "platform:read")` call exists in `src/`.
- Customer lists and waitlist lists reuse `booking:read` (`customerService.ts:20`, `waitlistService.ts:86`); there is no separate customer permission.
- `MEMBER` platform role grants nothing, so for ordinary users the membership role is the whole story.
- The union semantics mean `PLATFORM_SUPPORT` + `SCHEDULER` membership can still manage bookings. Support staff are "read-heavy" only when they have no write-capable membership.

These rows were checked by copying `hasPermission()` and both maps into a scratch file and asserting ten cells with `node --test` (all passed). The check is a copy, not an import, so re-run it if `permissions.ts` changes.

## Session Cookie Anatomy

`issueSessionToken()` (`src/lib/auth/session.ts:40-44`) produces `base64url(JSON payload) + "." + base64url(HMAC-SHA256(secret, encodedPayload))`. `readSessionToken()` (`:46-69`) splits on `.`, recomputes the HMAC, compares lengths and then uses `timingSafeEqual`. The cookie is set in `src/app/api/auth/demo-session/route.ts:33-39` with `httpOnly`, `sameSite: "lax"`, `secure` only in production, and `maxAge` of eight hours.

The cookie carries only `userId`, `organizationSlug`, `issuedAt`. Roles are **not** in the cookie; `withAuth()` reloads them on every request (`src/lib/middleware/withAuth.ts:26`), so demoting a member takes effect on their next request.

## Confirmed Weak Spots

Each item below was verified by reading the cited lines; items marked "ran" were also exercised with a copied function under `node --test`.

1. **`/api/auth/demo-session` is a login-as-anyone endpoint.** `POST` accepts any `{ userId, organizationSlug }` (`src/lib/validation/authSchemas.ts:13-17`), resolves it (`route.ts:22`) and signs a cookie (`:23-27`). There is no password or proof of identity. That is acceptable for a demo but it is the first thing to replace before any real deployment; the HMAC protects the cookie, not the login.
2. **Platform admin persona cannot sign in.** No membership is seeded for `user_platform_admin` (`prisma/seed.ts:71-92`), so `resolveSession()` throws 401 (`src/services/sessionService.ts:24-26`).
3. **`issuedAt` is never checked (ran).** Nothing reads `issuedAt` after signing. The eight-hour `maxAge` is a browser instruction only; a copied token remains valid server-side until `DEMO_SESSION_SECRET` is rotated. A token stamped `2001-01-01` verified in the scratch test.
4. **Malformed signature can produce a 500 instead of a 401 (ran).** The length check at `session.ts:60` compares JavaScript string lengths, but `timingSafeEqual` compares byte lengths. A signature containing a non-ASCII character of the same string length makes `timingSafeEqual` throw `RangeError`, which `fail()` maps to 500 (`src/lib/http/responses.ts:46-56`). Harmless for security, noisy for logs.
5. **Trailing segments are ignored (ran).** `token.split(".")` keeps only the first two parts, so `payload.sig.anything` still verifies.
6. **No header-trusting auth.** Grep of `src/` shows no route reading an identity header; the only identity source is the signed cookie. A request with no cookie gets `401 UNAUTHENTICATED` (`withAuth.ts:21-23`), never a default user.
7. **No CSRF token.** Mutations rely on `sameSite: "lax"` plus JSON bodies; there is no explicit CSRF check. Lax blocks cross-site `POST` from forms in modern browsers, which is the only protection here.

## Tenant Scoping Audit

Every repository query that touches tenant-owned data, and whether `organizationId` is in its `where`:

| Method | Scoped? | Notes |
| --- | --- | --- |
| `ResourceRepository.listByOrganization` / `findById` / `findByIdWithSchedulingData` | yes | `resourceRepository.ts:21,35,57` |
| `BookingRepository.listByOrganization` / `findById` / `findConflicts` | yes | `bookingRepository.ts:25,41,60` |
| `BookingRepository.updateSchedule` / `cancel` | **no**, `where: { id }` only | `bookingRepository.ts:102-104,125`; safe today only because the service calls the scoped `findById()` first (`bookingService.ts:81,116`) |
| `WaitlistRepository.promote` | **no**, `where: { id }` only | `waitlistRepository.ts:72`; the id comes from the scoped `findActiveEntriesForResourceOnDate()` |
| `CustomerRepository.findById` / `listByOrganization` | yes | `customerRepository.ts:19,30` |
| `WaitlistRepository.listByOrganization` / `findActiveEntriesForResourceOnDate` | yes | `waitlistRepository.ts:20,58` |

The unscoped writes are not exploitable through the current services, but they are the kind of method a future caller can misuse. A cheap hardening is `updateMany({ where: { id, organizationId } })` and checking `count === 1`.

## Exercises

1. **Goal:** add the missing platform-admin membership to the seed. **Check:** after `npm run db:seed`, choosing "Platform admin in Acme Health" in the switcher returns 200 from `/api/auth/session`.
2. **Goal:** reject tokens older than eight hours server-side using `issuedAt`. **Check:** a unit test that signs a token with `issuedAt` nine hours ago gets `null` from `readSessionToken()`.
3. **Goal:** make the signature comparison byte-safe. **Check:** compare `Buffer.byteLength` (or decode both to buffers first) so the non-ASCII case returns `null`, and a test asserts no throw.
4. **Goal:** scope `cancel()` and `updateSchedule()` by `organizationId`. **Check:** calling them with another org's id updates zero rows and the service raises 404.
