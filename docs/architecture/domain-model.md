# Domain Model

```mermaid
erDiagram
  User ||--o{ Membership : holds
  Organization ||--o{ Membership : contains
  Organization ||--o{ Resource : owns
  Organization ||--o{ Customer : owns
  Organization ||--o{ Booking : scopes
  Organization ||--o{ WaitlistEntry : scopes
  Organization ||--o{ AuditLog : records
  Resource ||--o{ AvailabilityRule : uses
  Resource ||--o{ AvailabilityException : blocks
  Resource ||--o{ Booking : schedules
  Resource ||--o{ WaitlistEntry : queues
  Customer ||--o{ Booking : attends
  Customer ||--o{ WaitlistEntry : requests
  Membership ||--o{ Booking : creates
  Membership ||--o{ WaitlistEntry : creates
  Booking ||--o| WaitlistEntry : promotedFrom
```

## Entities

### User
- Schema/model: `prisma/schema.prisma` — `model User`
- Primary service owner: `src/services/sessionService.ts` — `SessionService.resolveSession()`
- Notes: platform-wide identity, then narrowed into an organization session through a membership lookup.

### Organization
- Schema/model: `prisma/schema.prisma` — `model Organization`
- Primary service owner: `src/services/sessionService.ts` — `SessionService.resolveSession()`
- Notes: the tenant boundary. Every tenant-owned repository query uses `organizationId`.

### Membership
- Schema/model: `prisma/schema.prisma` — `model Membership`
- Primary service owner: `src/services/sessionService.ts` — `SessionService.resolveSession()`
- Notes: ties a `User` to an `Organization` with an org-level role like `SCHEDULER` or `VIEWER`.

### Resource
- Schema/model: `prisma/schema.prisma` — `model Resource`
- Primary service owner: `src/services/resourceService.ts` — `ResourceService.createResource()`
- Notes: bookable asset with a timezone, slot interval, lead time, and weekly rules.

### AvailabilityRule
- Schema/model: `prisma/schema.prisma` — `model AvailabilityRule`
- Primary service owner: `src/services/availabilityService.ts` — `AvailabilityService.listAvailability()`
- Notes: recurring weekly windows that define when a resource can be booked.

### AvailabilityException
- Schema/model: `prisma/schema.prisma` — `model AvailabilityException`
- Primary service owner: `src/services/bookingService.ts` — `BookingService.loadSchedulingContext()`
- Notes: hard blocks that override recurring rules for a specific UTC interval.

### Customer
- Schema/model: `prisma/schema.prisma` — `model Customer`
- Primary service owner: `src/services/customerService.ts` — `CustomerService.listCustomers()`
- Notes: tenant-scoped participant record used by bookings and waitlist entries.

### Booking
- Schema/model: `prisma/schema.prisma` — `model Booking`
- Primary service owner: `src/services/bookingService.ts` — `createBooking()`, `rescheduleBooking()`, `cancelBooking()`
- Notes: stores both UTC timestamps and the submitted local timestamps so operators can reason about the original booking context.

### WaitlistEntry
- Schema/model: `prisma/schema.prisma` — `model WaitlistEntry`
- Primary service owner: `src/services/waitlistService.ts` — `WaitlistService.createEntry()`
- Notes: records acceptable windows for a resource/date pair and can be promoted after a cancellation.

### AuditLog
- Schema/model: `prisma/schema.prisma` — `model AuditLog`
- Primary service owner: `src/repositories/auditLogRepository.ts` — `AuditLogRepository.create()`
- Notes: append-only record of state-changing actions like `booking.created`, `booking.canceled`, and `waitlist.promoted`.

## Constraints That Actually Exist In The Schema

| Constraint | Line | Consequence |
| --- | --- | --- |
| `Organization.slug @unique` | `prisma/schema.prisma:55` | the session cookie can identify a tenant by slug safely |
| `Membership @@unique([organizationId, userId])` | `:81` | one role per user per org, which is why `take: 1` in `organizationRepository.ts:45` is safe |
| `Resource @@unique([organizationId, slug])` | `:103` | slugs are unique per tenant, not globally; a duplicate surfaces as a Prisma error and therefore a 500 (see `docs/architecture/README.md`, Error Mapping) |
| `Customer @@unique([organizationId, email])` | `:152` | the same email can be a customer in two orgs |
| `WaitlistEntry.promotedBookingId @unique` | `:197` | one waitlist entry per promoted booking, the 1:0..1 edge in the diagram |
| `Booking @@index([organizationId, resourceId, startsAtUtc, endsAtUtc])` | `:180` | supports `findConflicts()`; it is an index, **not** an exclusion constraint, so the database will not stop two overlapping rows |

There is no PostgreSQL `EXCLUDE USING gist` constraint and no check constraint on `startsAtUtc < endsAtUtc`. All overlap and ordering guarantees live in application code.

## Enum Values: Declared vs Used

| Enum | Values set by code | Declared but never written |
| --- | --- | --- |
| `BookingStatus` (`:23-28`) | `CONFIRMED` (default), `CANCELED` (`bookingRepository.ts:127`) | `RESCHEDULED`, `COMPLETED` |
| `WaitlistStatus` (`:30-35`) | `ACTIVE` (`waitlistRepository.ts:45`), `PROMOTED` (`:74`) | `EXPIRED`, `CANCELED` |
| `AvailabilityExceptionKind` (`:37-39`) | only `BLOCK` exists | n/a |

Rescheduling mutates the row in place and bumps `rescheduleCount` and `version` (`bookingRepository.ts:113-114`); it never sets `RESCHEDULED`. Waitlist entries never expire, so an `ACTIVE` entry for a date in the past stays `ACTIVE` forever (nothing filters by date relative to now).

## Fields Worth A Second Look

- `Resource.capacity Int @default(1)` (`:91`): no code reads it. Treat every resource as single-occupancy.
- `Resource.isActive` (`:94`): only `findByIdWithSchedulingData()` filters on it (`resourceRepository.ts:59`). `listByOrganization()` and `findById()` do not, so inactive resources still appear in the list and can receive waitlist entries (`waitlistService.ts:43` uses `findById`).
- `Booking.version` (`:171`): incremented on reschedule and cancel but never compared, so it is not yet optimistic locking.
- `WaitlistEntry.desiredDate` / `desiredStartTimeLocal` / `desiredEndTimeLocal` are plain strings (`:191-193`). Ordering works only because the Zod regex forces `HH:mm` with two-digit hours (`src/lib/validation/waitlistSchemas.ts:19-20`), so lexical compare equals time compare.
- `WaitlistEntry.timezone` (`:194`) is stored but never used by promotion; see `docs/learning/flow-traces.md`.
- `AvailabilityRule.dayOfWeek` (`:111`) uses Luxon's numbering, 1 = Monday through 7 = Sunday, enforced by `resourceSchemas.ts:24` and compared with `DateTime.weekday` in `availability.ts:42,75`. Code that assumes JavaScript's `Date.getDay()` (0 = Sunday) would be off by one and would drop Sunday entirely.

## Lifecycle Of A Booking

```
            create (POST /api/bookings)
                    |
                    v
              +-----------+   reschedule (PATCH): same row, rescheduleCount+1, version+1
              | CONFIRMED | <-------------------------------------------+
              +-----------+ --------------------------------------------+
                    |
                    | cancel (POST .../cancel)
                    v
              +-----------+
              | CANCELED  |   terminal: reschedule and cancel both return 409 INVALID_STATUS_TRANSITION
              +-----------+   (bookingService.ts:87-89, 122-124)
```

## Exercises

1. **Goal:** list every place that writes `Booking.status`. **Check:** you find exactly two: the schema default and `bookingRepository.ts:127`.
2. **Goal:** explain why the `Booking` index does not prevent double-booking. **Check:** you can describe what an `EXCLUDE` constraint on `tstzrange(startsAtUtc, endsAtUtc)` per `resourceId` would add, and why Prisma would need a raw SQL migration for it.
3. **Goal:** make inactive resources invisible to waitlist creation. **Check:** `findById()` filters `isActive: true` and a waitlist POST for an inactive resource returns 404 `RESOURCE_NOT_FOUND`.
