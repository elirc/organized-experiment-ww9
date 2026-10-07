# Flow Traces

## Flow: Happy-path booking creation
1. `src/components/booking-console.tsx` — `submitBooking()` triggers `useCreateBooking().mutate()`
2. `src/hooks/use-bookings.ts` — `useCreateBooking()` fires `POST /api/bookings`
3. `src/app/api/bookings/route.ts` — `POST()` calls `withAuth()` and `createBookingSchema.parse()`
4. `src/lib/middleware/withAuth.ts` — `withAuth()` resolves the signed cookie into a request session
5. `src/services/bookingService.ts` — `createBooking()` checks `booking:manage`
6. `src/services/bookingService.ts` — `loadSchedulingContext()` converts local input to UTC and enforces lead time plus rule coverage
7. `src/repositories/resourceRepository.ts` — `findByIdWithSchedulingData()` loads the resource, rules, exceptions, and active bookings scoped by `organizationId`
8. `src/repositories/customerRepository.ts` — `findById()` verifies the customer belongs to the same org
9. `src/repositories/bookingRepository.ts` — `findConflicts()` checks for overlapping confirmed bookings
10. `src/repositories/bookingRepository.ts` — `create()` writes the booking
11. `src/repositories/auditLogRepository.ts` — `create()` writes `booking.created`
12. Returns `201` with the booking payload

## Flow: Permission rejection on resource creation
1. `src/components/session-switcher.tsx` — signs in as the viewer persona
2. `src/components/booking-console.tsx` — resource creation button would eventually hit `useCreateResource().mutate()`
3. `src/hooks/use-resources.ts` — `useCreateResource()` fires `POST /api/resources`
4. `src/app/api/resources/route.ts` — `POST()` authenticates and parses `createResourceSchema`
5. `src/services/resourceService.ts` — `createResource()` calls `withPermission(session, "resource:manage")`
6. `src/lib/middleware/withPermission.ts` — `withPermission()` throws `AppError(403, "FORBIDDEN", ...)`
7. `src/lib/http/responses.ts` — `fail()` serializes the error
8. Returns `403` with `{ error: { code: "FORBIDDEN" } }`

## Flow: Booking reschedule state transition
1. `src/components/booking-console.tsx` — reschedule button calls `useRescheduleBooking().mutate()`
2. `src/hooks/use-bookings.ts` — `useRescheduleBooking()` fires `PATCH /api/bookings/[bookingId]/reschedule`
3. `src/app/api/bookings/[bookingId]/reschedule/route.ts` — `PATCH()` authenticates and parses `rescheduleBookingSchema`
4. `src/services/bookingService.ts` — `rescheduleBooking()` loads the existing booking with `BookingRepository.findById()`
5. `src/services/bookingService.ts` — `rescheduleBooking()` rejects non-`CONFIRMED` records with `INVALID_STATUS_TRANSITION`
6. `src/services/bookingService.ts` — `assertValidSlotAndUpdate()` reuses the same scheduling validation path as creation
7. `src/repositories/bookingRepository.ts` — `updateSchedule()` updates timestamps and increments `version`
8. `src/repositories/auditLogRepository.ts` — `create()` writes `booking.rescheduled`
9. Returns `200` with the updated booking

## Flow: Cancellation with waitlist promotion
1. `src/components/booking-console.tsx` — cancel button calls `useCancelBooking().mutate()`
2. `src/hooks/use-bookings.ts` — `useCancelBooking()` fires `POST /api/bookings/[bookingId]/cancel`
3. `src/app/api/bookings/[bookingId]/cancel/route.ts` — `POST()` authenticates and parses `cancelBookingSchema`
4. `src/services/bookingService.ts` — `cancelBooking()` loads the booking via `BookingRepository.findById()`
5. `src/repositories/bookingRepository.ts` — `cancel()` marks the booking `CANCELED`
6. `src/repositories/auditLogRepository.ts` — `create()` records `booking.canceled`
7. `src/services/bookingService.ts` — `promoteWaitlistIfPossible()` computes the released slot and date in the resource timezone
8. `src/repositories/waitlistRepository.ts` — `findActiveEntriesForResourceOnDate()` finds eligible tenant-scoped entries
9. `src/repositories/bookingRepository.ts` — `create()` inserts the promoted replacement booking
10. `src/repositories/waitlistRepository.ts` — `promote()` marks the waitlist row `PROMOTED`
11. `src/repositories/auditLogRepository.ts` — `create()` records `waitlist.promoted`
12. Returns `200` with `{ canceledBooking, promotedBooking }`

## Flow: Availability read model
1. `src/components/booking-console.tsx` — availability panel calls `useAvailability(resourceId, date, duration)`
2. `src/hooks/use-resources.ts` — `useAvailability()` fires `GET /api/resources/[resourceId]/availability`
3. `src/app/api/resources/[resourceId]/availability/route.ts` — `GET()` authenticates and parses `availabilityQuerySchema`
4. `src/services/availabilityService.ts` — `listAvailability()` checks `resource:read`
5. `src/repositories/resourceRepository.ts` — `findByIdWithSchedulingData()` loads rules, exceptions, and active bookings for the date window
6. `src/lib/time/availability.ts` — `generateSlotsForDay()` expands weekly rules into slot candidates
7. `src/lib/time/availability.ts` — `hasOverlap()` removes blocked or booked intervals
8. Returns `200` with `{ resourceId, resourceName, timezone, date, slots }`

## Line-Anchored Detail For The Two Hardest Flows

### Booking creation, inside `loadSchedulingContext()` (`src/services/bookingService.ts:228-293`)
- `:237` `toUtcInterval(startsAtLocal, durationMinutes, timezone)` interprets the string in the **caller's** timezone (`src/lib/time/timezone.ts:19`). If the string carries its own offset or `Z`, Luxon uses that offset for the instant and the `timezone` field only affects display.
- `:243-244` the resource read window is the **UTC** calendar day around the request.
- `:264-265` the requested start is re-expressed in the **resource's** timezone, because weekly rules are written in resource-local wall-clock time.
- `:267` lead time compares the UTC start against `now + bookingLeadMinutes`.
- `:271` `isSlotCoveredByRules()` requires one rule on the same weekday to contain the whole slot (`src/lib/time/availability.ts:41-49`). A slot that crosses local midnight can never be covered, because the rule window is built from `requestedLocalStart.startOf("day")`.
- `:275-277` exceptions use the same half-open overlap test as bookings.

### Waitlist promotion (`src/services/bookingService.ts:295-357`)
- `:299` the released slot's date is computed in `booking.resource.timezone`.
- `:311-312` the released start and end become `HH:mm` strings, again in the resource timezone.
- `:318-324` the first entry (oldest, by `orderBy: { createdAt: "asc" }` in `waitlistRepository.ts:66`) whose window contains the slot and whose `durationMinutes` is at most the slot's duration wins.
- `:330-341` the promoted booking copies the canceled booking's exact times, so a customer who asked for 30 minutes can be promoted into a 60-minute booking.
- The entry's own `timezone` column is never read here.

## Flow: Creating a waitlist entry
1. `src/components/booking-console.tsx:195` — the waitlist button calls `createWaitlistEntry.mutate(...)`.
2. `src/hooks/use-waitlist.ts:31-45` — `useCreateWaitlistEntry()` fires `POST /api/waitlist`.
3. `src/app/api/waitlist/route.ts:28-36` — `withAuth()` then `createWaitlistEntrySchema.parse()`.
4. `src/services/waitlistService.ts:40` — `withPermission(session, "waitlist:manage")`.
5. `src/services/waitlistService.ts:42-53` — scoped `findById()` for resource and customer (404s).
6. `src/repositories/waitlistRepository.ts:30-52` — insert with `status: "ACTIVE"`.
7. `src/services/waitlistService.ts:69-79` — audit `waitlist.created`.
8. Returns `201`.

The schema does not check that `desiredStartTimeLocal < desiredEndTimeLocal` or that the window can hold `durationMinutes` (`src/lib/validation/waitlistSchemas.ts:14-24`). An entry of `14:00`-`10:00` is accepted and can never match.

## Debugging Scenarios

Each scenario is symptom -> where to look -> cause -> fix. All causes were confirmed by reading the cited code.

### 1. "Platform admin in Acme Health" always shows signed out
- **Where to look:** `src/repositories/organizationRepository.ts:54-58`, `prisma/seed.ts:71-92`.
- **Cause:** the seed never creates a membership for `user_platform_admin`, and session resolution requires one, so `POST /api/auth/demo-session` returns 401.
- **Fix:** seed a membership for that user in `acme-health` (any role; the platform role already grants all writes).

### 2. The slot list shows 9:00 PM free, but booking it returns 409 `BOOKING_CONFLICT`
- **Where to look:** `src/services/availabilityService.ts:31-35` vs `:42`.
- **Cause:** availability loads busy windows for the day in the **org** timezone but builds slots in the **resource** timezone. For an org in `America/New_York` and a resource in `America/Los_Angeles`, a booking at 21:00 Pacific starts at 04:00Z the next UTC day, after the New York day window ends at 03:59:59Z, so it is never loaded as busy. Creation uses exact UTC bounds and catches it. (The window arithmetic was checked with a scratch `node --test` case.)
- **Fix:** compute both window bounds from `resource.timezone` after loading the resource, or widen the window by a day on each side.

### 3. Canceling the seeded 10:00 booking promotes nobody
- **Where to look:** `prisma/seed.ts:181-183`, `src/services/bookingService.ts:311-324`.
- **Cause:** the seed builds "tomorrow at 10:00" in the host machine's zone. On an Eastern-time machine that instant is 07:00 Los Angeles, so the released slot `07:00`-`08:00` is not inside the waitlist window `10:00`-`12:00`. Verified with `Intl.DateTimeFormat` in the scratch test.
- **Fix:** seed with `DateTime.now().setZone("America/Los_Angeles")`.

### 4. A waitlist entry made by a New York scheduler for a Los Angeles resource never matches
- **Where to look:** `src/services/bookingService.ts:311-321`.
- **Cause:** the entry's `HH:mm` window is in `entry.timezone`, the slot's `HH:mm` is in `resource.timezone`, and the comparison ignores the difference. This is reachable from the dashboard: the console's waitlist button sends a fixed `10:00`-`12:00` window together with whatever timezone is selected in the form (`src/components/booking-console.tsx:195-204`).
- **Fix:** convert the entry window into the resource zone (or into UTC instants on `desiredDate`) before comparing.

### 5. `POST /api/bookings` returns 500 with "The server hit an unexpected error."
- **Where to look:** the server console (`fail()` logs unknown errors at `responses.ts:46`).
- **Likely causes:** the body is not valid JSON (`request.json()` throws `SyntaxError`); `DEMO_SESSION_SECRET` is unset (that one is a 500 with code `MISSING_SESSION_SECRET`); or the database is unreachable.
- **Fix:** send valid JSON; set the env var; for the first case, consider mapping `SyntaxError` to 400 in `fail()`.

### 6. Creating a resource with an existing slug returns 500
- **Where to look:** `prisma/schema.prisma:103`, `src/lib/http/responses.ts:46-56`.
- **Cause:** the Prisma unique-constraint error is neither `AppError` nor `ZodError`.
- **Fix:** catch Prisma error code `P2002` in `ResourceService.createResource()` (or in `fail()`) and raise `AppError(409, "RESOURCE_SLUG_TAKEN", ...)`.

### 7. Two schedulers book the same slot at the same moment and both succeed
- **Where to look:** `src/services/bookingService.ts:239-254` then `:167`.
- **Cause:** check-then-insert with no transaction or constraint.
- **Fix:** see "Concurrency Gaps" in `docs/architecture/request-lifecycle.md`.

### 8. Every booking on a Sunday is rejected with `OUTSIDE_AVAILABILITY`
- **Where to look:** the resource's rules and `src/lib/time/availability.ts:42`.
- **Cause:** rules use Luxon weekdays (7 = Sunday). If rules were inserted directly in SQL with `0` for Sunday, they never match; Zod would have rejected `0` (`resourceSchemas.ts:24`), but the seed and raw SQL bypass Zod. The seed itself only creates Monday-Friday rules (`prisma/seed.ts:126-150`), so Sunday rejection is expected for seeded resources.
- **Fix:** store Sunday as 7.
