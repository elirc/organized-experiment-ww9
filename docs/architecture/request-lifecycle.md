# Request Lifecycle

Request: Create a booking for a customer on a resource
1. `src/app/api/bookings/route.ts:36` — `POST()` first calls `withAuth(request)`.
2. `src/lib/middleware/withAuth.ts:18-27` — `withAuth()` verifies the signed cookie and resolves the organization-scoped session (401 if the cookie is missing or bad).
3. `src/app/api/bookings/route.ts:37` — only then parses `await request.json()` with `createBookingSchema.parse()` (400 `VALIDATION_ERROR` on a schema failure; 500 if the body is not JSON at all).
4. `src/services/bookingService.ts:65` — `BookingService.createBooking()` checks `booking:manage` (403).
5. `src/services/bookingService.ts:237` — `loadSchedulingContext()` converts the submitted local time to UTC via `toUtcInterval()` (400 `INVALID_LOCAL_TIME` if Luxon cannot parse it).
6. `src/services/bookingService.ts:239-254` — three reads run in parallel with `Promise.all`:
   - `src/repositories/resourceRepository.ts:47-84` — `findByIdWithSchedulingData()` loads the active resource, enabled rules, exceptions, and confirmed bookings in the UTC-day window, all scoped by `organizationId`. (The `bookings` it loads are not used on this path; conflicts come from the next query.)
   - `src/repositories/customerRepository.ts:26-34` — `findById()` proves the customer belongs to the same organization.
   - `src/repositories/bookingRepository.ts:51-69` — `findConflicts()` fetches overlapping confirmed bookings for the same resource and org.
7. `src/services/bookingService.ts:256-286` — checks run in this order, first failure wins: resource 404, customer 404, lead time 409 `BOOKING_LEAD_TIME_VIOLATION`, rule coverage 409 `OUTSIDE_AVAILABILITY`, exception overlap 409 `RESOURCE_BLOCKED`, booking overlap 409 `BOOKING_CONFLICT`.
8. `src/repositories/bookingRepository.ts:71-90` — `create()` inserts the booking (called from `bookingService.ts:167`).
9. `src/repositories/auditLogRepository.ts:18-30` — `create()` records `booking.created` (`bookingService.ts:180`).
10. Returns `201` with `{ data: booking }` (`route.ts:38`).

Steps 6 and 8 are separate database round-trips with no transaction or lock between them. Two concurrent requests for the same slot can both see zero conflicts in step 6 and both insert in step 8. See "Concurrency gaps" below.

Request: Create a resource with weekly availability rules
1. `src/app/api/resources/route.ts` — `POST()` calls `withAuth()` and validates the body with `createResourceSchema.parse()`.
2. `src/services/resourceService.ts` — `ResourceService.createResource()` checks `resource:manage`.
3. `src/repositories/resourceRepository.ts` — `createWithRules()` inserts the resource and nested `availabilityRules` in one Prisma write.
4. `src/repositories/auditLogRepository.ts` — `create()` records `resource.created`.
5. Returns `201` with `{ data: resource }`

Request: Cancel a booking and promote a waitlist entry
1. `src/app/api/bookings/[bookingId]/cancel/route.ts:24` — `POST()` calls `withAuth()` to resolve the tenant session.
2. `src/app/api/bookings/[bookingId]/cancel/route.ts:25-26` — awaits `params` (a `Promise` in Next 16) and validates the cancellation reason with `cancelBookingSchema.parse()` (3 to 500 characters).
3. `src/services/bookingService.ts` — `BookingService.cancelBooking()` checks `booking:manage`.
4. `src/repositories/bookingRepository.ts` — `findById()` loads the booking scoped by `organizationId`.
5. `src/repositories/bookingRepository.ts` — `cancel()` flips the booking status to `CANCELED`.
6. `src/repositories/auditLogRepository.ts` — `create()` records `booking.canceled`.
7. `src/services/bookingService.ts` — `promoteWaitlistIfPossible()` derives the released slot in the resource timezone.
8. `src/repositories/waitlistRepository.ts` — `findActiveEntriesForResourceOnDate()` finds matching tenant-scoped waitlist rows.
9. `src/repositories/bookingRepository.ts` — `create()` inserts a replacement booking when a waitlist match is found.
10. `src/repositories/waitlistRepository.ts` — `promote()` marks the entry `PROMOTED`.
11. Returns `200` with `{ data: { canceledBooking, promotedBooking } }`

Request: Reject a viewer trying to create a resource
1. `src/app/api/resources/route.ts:30` — `POST()` calls `withAuth()`, which resolves the viewer session.
2. `src/app/api/resources/route.ts:31` — validates the body with `createResourceSchema.parse()`. A viewer with an invalid body therefore gets 400, not 403, because validation runs before the service's permission check.
3. `src/services/resourceService.ts` — `ResourceService.createResource()` calls `withPermission(session, "resource:manage")`.
4. `src/lib/middleware/withPermission.ts` — `withPermission()` throws `AppError(403, "FORBIDDEN", ...)`.
5. `src/lib/http/responses.ts` — `fail()` maps the error into JSON.
6. Returns `403` with `{ error: { code: "FORBIDDEN", message, details } }`

Request: Reschedule a confirmed booking
1. `src/app/api/bookings/[bookingId]/reschedule/route.ts:24-26` — `PATCH()` runs `withAuth()`, awaits `params`, parses `rescheduleBookingSchema` (same duration rule as create: 15 to 480 minutes in 15-minute steps, `bookingSchemas.ts:14-17`).
2. `src/services/bookingService.ts:79` — `withPermission(session, "booking:manage")`.
3. `src/services/bookingService.ts:81-89` — scoped `findById()`; 404 `BOOKING_NOT_FOUND` if absent, 409 `INVALID_STATUS_TRANSITION` if not `CONFIRMED`.
4. `src/services/bookingService.ts:91-97` — `assertValidSlotAndUpdate()` keeps the original `resourceId` and `customerId`; a reschedule cannot move a booking to another resource.
5. `src/services/bookingService.ts:207-215` — the same `loadSchedulingContext()` as creation, with `excludeBookingId` so the booking does not conflict with itself (`bookingRepository.ts:65`).
6. `src/repositories/bookingRepository.ts:92-121` — `updateSchedule()` writes new times, `rescheduleCount + 1`, `version + 1`.
7. `src/services/bookingService.ts:99-108` — audit `booking.rescheduled` with the new `rescheduleCount`.
8. Returns `200` with `{ data: booking }`.

Request: Read open slots for a resource and day
1. `src/app/api/resources/[resourceId]/availability/route.ts:24-29` — `GET()` runs `withAuth()` and parses `date` (YYYY-MM-DD) and `durationMinutes` (coerced number, 15 to 480, **no** 15-minute-step rule, unlike booking creation).
2. `src/services/availabilityService.ts:26` — `withPermission(session, "resource:read")`.
3. `src/services/availabilityService.ts:28-36` — `findByIdWithSchedulingData()` with a window computed from `session.organizationTimezone`.
4. `src/services/availabilityService.ts:42` — `coerceDate()` re-reads the date in `resource.timezone`.
5. `src/lib/time/availability.ts:63-99` — `generateSlotsForDay()` walks each matching rule from its start in `slotIntervalMinutes` steps and drops candidates that overlap an exception or confirmed booking (`hasOverlap()`, `:52-61`).
6. Returns `200` with `{ data: { resourceId, resourceName, timezone, date, slots } }`.

Step 3 and step 4 use different timezones. When the org and resource zones differ, bookings near the edge of the resource's local day are outside the loaded window and their slots are advertised as open. Creation still rejects them (its conflict query uses exact UTC bounds), so the user sees a slot, clicks it, and gets 409.

Request: Sign in as a demo persona
1. `src/app/api/auth/demo-session/route.ts:21` — parses `{ userId, organizationSlug }`. No `withAuth()`; this is the unauthenticated entry point.
2. `src/services/sessionService.ts:18-30` — `resolveSession()` requires a matching membership (401 otherwise).
3. `src/lib/auth/session.ts:40-44` — `issueSessionToken()` signs `{ userId, organizationSlug, issuedAt }`.
4. `route.ts:33-39` — sets the `ww9_session` cookie (8 hours, `httpOnly`, `sameSite: "lax"`).
5. Returns `200` with `{ data: { session } }`. `DELETE` on the same route (`:47-51`) clears the cookie.

## Status Code Cheat Sheet

| Status | `code` | Raised at |
| --- | --- | --- |
| 400 | `VALIDATION_ERROR` | any `ZodError`, `responses.ts:33-44` |
| 400 | `INVALID_LOCAL_TIME` | `src/lib/time/timezone.ts:22` |
| 400 | `INVALID_DATE` | `src/lib/time/timezone.ts:44` |
| 401 | `UNAUTHENTICATED` | `withAuth.ts:22`, `sessionService.ts:25` |
| 403 | `FORBIDDEN` | `withPermission.ts:18` |
| 404 | `BOOKING_NOT_FOUND` / `RESOURCE_NOT_FOUND` / `CUSTOMER_NOT_FOUND` | `bookingService.ts:84,119,257,261`; `waitlistService.ts:48,52`; `availabilityService.ts:39` |
| 409 | `INVALID_STATUS_TRANSITION` | `bookingService.ts:88,123` |
| 409 | `BOOKING_LEAD_TIME_VIOLATION` / `OUTSIDE_AVAILABILITY` / `RESOURCE_BLOCKED` / `BOOKING_CONFLICT` | `bookingService.ts:268,272,280,285` |
| 500 | `MISSING_SESSION_SECRET` | `session.ts:30` |
| 500 | `INTERNAL_SERVER_ERROR` | anything that is not `AppError` or `ZodError`, `responses.ts:46-56` |

## Concurrency Gaps

None of the multi-step writes are wrapped in `prisma.$transaction` (there is no `$transaction` in `src/`):

1. **Double booking (check-then-insert).** `findConflicts()` at `bookingService.ts:247` and `create()` at `:167` are separate statements. Fix options: a PostgreSQL exclusion constraint on `(resourceId, tstzrange(startsAtUtc, endsAtUtc))` where `status = 'CONFIRMED'`, or a `SERIALIZABLE` transaction around read and insert, or `SELECT ... FOR UPDATE` on the resource row.
2. **Double cancel / double promotion.** `cancelBooking()` checks `status !== "CONFIRMED"` (`:122`) and then updates by id only (`bookingRepository.ts:124-126`). Two simultaneous cancels can both pass the check, both update, and both run `promoteWaitlistIfPossible()`, which can promote the same `ACTIVE` entry twice. Promotion inserts its booking without any conflict check (`bookingService.ts:330-341`), so the result is two `CONFIRMED` bookings in the same slot, and the second `promote()` overwrites the entry's `promotedBookingId`, orphaning the first promoted booking. Fix: `updateMany({ where: { id, organizationId, status: "CONFIRMED" } })` and proceed only if `count === 1`.
3. **Partial failure.** If `promoteWaitlistIfPossible()` throws after `cancel()` committed, the client sees a 500 but the cancellation stands and no promotion happened.

## Exercises

1. **Goal:** make anonymous invalid-body requests impossible to distinguish from anonymous valid ones. **Check:** confirm by reading `src/app/api/waitlist/route.ts:30-31` that both get 401.
2. **Goal:** map malformed JSON to 400. **Check:** add `if (error instanceof SyntaxError)` to `fail()` and assert that `POST /api/bookings` with body `{` returns 400 `INVALID_JSON`.
3. **Goal:** close the double-cancel race. **Check:** a service test that stubs `cancel` to report zero updated rows makes `cancelBooking()` throw 409 and never call `findActiveEntriesForResourceOnDate`.
