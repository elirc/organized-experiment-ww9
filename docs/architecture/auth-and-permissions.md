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
- `PLATFORM_ADMIN` can bypass org-level limitations for the named permissions in that file.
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
