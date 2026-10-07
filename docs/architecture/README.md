# Architecture Overview

WW9 is a multi-tenant scheduling and booking engine built for operations teams that manage bookable resources, customers, bookings, waitlists, and reschedules. The top-level request path is intentionally explicit: `src/app/api/*/route.ts` resolves auth, validates input, hands off to a service in `src/services/*`, and that service uses a repository in `src/repositories/*` to issue Prisma queries.

## Folder Map

- `prisma/schema.prisma`
  Defines the relational data model for organizations, memberships, resources, availability rules, customers, bookings, waitlist entries, and audit logs.

- `src/app/api`
  Owns HTTP boundaries. For example, `src/app/api/bookings/route.ts` parses request data, calls `withAuth()`, then delegates to `BookingService.createBooking()`.

- `src/lib/auth`
  Holds signed-cookie session helpers and the centralized permission matrix. `src/lib/auth/session.ts` signs and verifies the demo session cookie, while `src/lib/auth/permissions.ts` maps roles to named permissions.

- `src/lib/middleware`
  Houses reusable request guards. `src/lib/middleware/withAuth.ts` resolves the request session, and `src/lib/middleware/withPermission.ts` enforces named actions.

- `src/lib/validation`
  Defines Zod request boundaries. `src/lib/validation/bookingSchemas.ts` owns the create/reschedule/cancel schemas used by the booking routes.

- `src/lib/time`
  Owns timezone-aware scheduling helpers. `src/lib/time/timezone.ts` converts local booking input into UTC intervals, and `src/lib/time/availability.ts` generates candidate slots from weekly rules.

- `src/services`
  Contains business logic and workflow ownership. `src/services/bookingService.ts` owns conflict detection, state transitions, and waitlist promotion. `src/services/resourceService.ts` owns resource creation.

- `src/repositories`
  Encapsulates database access. `src/repositories/resourceRepository.ts` and `src/repositories/bookingRepository.ts` keep tenant-scoped Prisma queries out of route handlers.

- `src/hooks`
  Connects the UI to REST routes through React Query. `src/hooks/use-bookings.ts` fires `/api/bookings`, `/api/bookings/[bookingId]/reschedule`, and `/api/bookings/[bookingId]/cancel`.

- `src/components`
  Contains the dashboard shell used to exercise the backend. `src/components/booking-console.tsx` is the operator-facing surface for booking, waitlist, reschedule, cancel, and resource-creation flows.

- `tests`
  Holds targeted tests for permissions, validation, state transitions, and tenant isolation. `tests/resource-route-permissions.test.ts` verifies that a viewer cannot create resources.

## Layer Rules (as the code actually behaves)

| Layer | Owns | Must not do | Evidence |
| --- | --- | --- | --- |
| Route handler | `withAuth()`, Zod `.parse()`, status code on success, `try/catch` into `fail()` | role checks, Prisma calls | every handler in `src/app/api` follows `try { const session = await withAuth(request); const input = schema.parse(...); return ok(...) } catch (error) { return fail(error) }`, e.g. `src/app/api/bookings/route.ts:34-42` |
| Service | `withPermission()` as the first line, business invariants, audit writes | reading cookies or `Request` | all ten `withPermission()` call sites are service entry points: `bookingService.ts:40,65,79,114`, `resourceService.ts:23,42`, `waitlistService.ts:40,86`, `customerService.ts:20`, `availabilityService.ts:26` |
| Repository | the Prisma query, including `organizationId` | permission decisions | `src/repositories/*.ts` |
| `src/lib/time` | pure Luxon math | database access | `src/lib/time/availability.ts`, `src/lib/time/timezone.ts` |

Order inside a handler matters: `withAuth()` runs **before** `.parse()` in every write route (for example `src/app/api/bookings/route.ts:36-37`, `src/app/api/resources/route.ts:30-31`). An anonymous caller with a bad body therefore gets `401`, never a `400` that would leak the schema.

## Error Mapping

All handlers funnel errors through `fail()` in `src/lib/http/responses.ts:19-57`:

| Thrown value | HTTP status | `error.code` |
| --- | --- | --- |
| `AppError` | its `statusCode` (401, 403, 404, 409, 400, 500) | its `code` (`UNAUTHENTICATED`, `FORBIDDEN`, `BOOKING_CONFLICT`, ...) |
| `ZodError` | 400 | `VALIDATION_ERROR`, with `error.flatten()` as `details` |
| anything else (Prisma unique violation, `SyntaxError` from `request.json()`, `RangeError` from a malformed cookie signature) | 500 | `INTERNAL_SERVER_ERROR` |

The third row is where real-world bugs hide: a duplicate resource slug violates `@@unique([organizationId, slug])` (`prisma/schema.prisma:103`) and returns 500 rather than 409, and a non-JSON request body returns 500 rather than 400.

## Cross-Cutting Invariants

1. **Tenant scope comes from the session, never from the request body.** Services pass `session.organizationId` into every repository call (for example `bookingService.ts:42-43`, `:81`, `:241`).
2. **Time is stored twice.** Bookings keep UTC instants (`startsAtUtc`, `endsAtUtc`) plus the caller's original local strings (`localStart`, `localEnd`, `timezone`) (`prisma/schema.prisma:163-167`). Overlap math only ever uses the UTC columns.
3. **Overlap is half-open.** `findConflicts()` uses `startsAtUtc < newEnd AND endsAtUtc > newStart` (`src/repositories/bookingRepository.ts:63-64`), so a 10:00-11:00 booking does not block 11:00-12:00.
4. **Audit after write.** Every successful mutation appends an `AuditLog` row after the domain write (`bookingService.ts:99,128,180,345`, `resourceService.ts:50`, `waitlistService.ts:69`).

## What Is Deliberately (Or Accidentally) Missing

Verified by reading the tracked files, so do not go looking for these:

- **No transactions.** There is no `$transaction` call anywhere in `src/`. Booking creation, cancellation plus promotion, and audit writes are separate statements.
- **No write path for `AvailabilityException` or `Customer`.** Both are only read (`resourceRepository.ts:66-72`, `customerRepository.ts:17-34`); they come from the seed (customers) or direct database edits (exceptions; the seed creates none).
- **No migrations folder.** The schema is applied with `prisma db push`.
- **`Resource.capacity` is unused** (`prisma/schema.prisma:91`); conflict detection treats any confirmed overlap as a conflict.
- **`overlaps()` in `src/lib/time/timezone.ts:34-38` is dead code.** Slot generation uses `hasOverlap()` in `src/lib/time/availability.ts:52-61` instead.
- **No `.env.example`** despite the original README mentioning one.

## Where To Go Next

- New to the codebase: `docs/learning/guided-reading-path.md`.
- Need the exact call order of one request: `docs/architecture/request-lifecycle.md`.
- Touching auth: `docs/architecture/auth-and-permissions.md` first, it lists the confirmed weak spots.
