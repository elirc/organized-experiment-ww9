# Request Lifecycle

Request: Create a booking for a customer on a resource
1. `src/app/api/bookings/route.ts` — `POST()` parses `await request.json()` with `createBookingSchema.parse()`.
2. `src/lib/middleware/withAuth.ts` — `withAuth()` verifies the signed cookie and resolves the organization-scoped session.
3. `src/services/bookingService.ts` — `BookingService.createBooking()` checks `booking:manage`.
4. `src/services/bookingService.ts` — `loadSchedulingContext()` converts the submitted local time to UTC, enforces lead time, and checks recurring rules plus availability exceptions.
5. `src/repositories/resourceRepository.ts` — `findByIdWithSchedulingData()` loads the resource, rules, exceptions, and same-day bookings scoped by `organizationId`.
6. `src/repositories/customerRepository.ts` — `findById()` proves the customer belongs to the same organization.
7. `src/repositories/bookingRepository.ts` — `findConflicts()` checks overlapping confirmed bookings for the same resource and org.
8. `src/repositories/bookingRepository.ts` — `create()` inserts the booking.
9. `src/repositories/auditLogRepository.ts` — `create()` records `booking.created`.
10. Returns `201` with `{ data: booking }`

Request: Create a resource with weekly availability rules
1. `src/app/api/resources/route.ts` — `POST()` calls `withAuth()` and validates the body with `createResourceSchema.parse()`.
2. `src/services/resourceService.ts` — `ResourceService.createResource()` checks `resource:manage`.
3. `src/repositories/resourceRepository.ts` — `createWithRules()` inserts the resource and nested `availabilityRules` in one Prisma write.
4. `src/repositories/auditLogRepository.ts` — `create()` records `resource.created`.
5. Returns `201` with `{ data: resource }`

Request: Cancel a booking and promote a waitlist entry
1. `src/app/api/bookings/[bookingId]/cancel/route.ts` — `POST()` validates the cancellation reason with `cancelBookingSchema.parse()`.
2. `src/lib/middleware/withAuth.ts` — `withAuth()` resolves the tenant session.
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
1. `src/app/api/resources/route.ts` — `POST()` validates the body.
2. `src/lib/middleware/withAuth.ts` — `withAuth()` resolves the viewer session.
3. `src/services/resourceService.ts` — `ResourceService.createResource()` calls `withPermission(session, "resource:manage")`.
4. `src/lib/middleware/withPermission.ts` — `withPermission()` throws `AppError(403, "FORBIDDEN", ...)`.
5. `src/lib/http/responses.ts` — `fail()` maps the error into JSON.
6. Returns `403` with `{ error: { code: "FORBIDDEN", message, details } }`
