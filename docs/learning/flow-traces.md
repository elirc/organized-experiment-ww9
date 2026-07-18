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
8. Returns `200` with `{ resourceId, timezone, date, slots }`
