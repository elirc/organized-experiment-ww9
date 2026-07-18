# Testing Rationale

## `tests/resource-route-permissions.test.ts` — `rejects a viewer trying to create a resource with 403`
This is the kind of test I want in a code review because permission regressions are rarely obvious in local happy-path testing. The route authenticates successfully, then the service rejects the viewer in `ResourceService.createResource()`. That is exactly the failure mode we care about: an authenticated but underprivileged user attempting a write.

In a broader production suite, I would add the same assertion for other protected endpoints like booking creation and cancellation, plus role-matrix tests for `PLATFORM_SUPPORT`, `RESOURCE_MANAGER`, and `ORG_ADMIN`.

## `tests/validation-boundaries.test.ts` — `rejects an invalid timezone and non-standard duration`
This is worth testing because bad schedule payloads are the kind of inputs that create subtle data corruption rather than obvious crashes. A broken timezone or unsupported duration can poison UTC conversion and conflict checks if it slips past the boundary.

In a broader production suite, I would add boundary tests around DST transitions, malformed local timestamps, empty optional notes, and invalid `dayOfWeek` availability rules.

## `tests/booking-state-transition.test.ts` — `rejects rescheduling a canceled booking`
This test protects the workflow contract, not just the syntax. Once a booking is canceled, stronger systems do not let it drift back into active scheduling without an explicit reviewable action. The test proves `BookingService.rescheduleBooking()` enforces that boundary.

In a broader production suite, I would add transitions for `COMPLETED`, repeated cancellation attempts, and optimistic concurrency behavior using the `version` field.

## `tests/tenant-isolation.test.ts` — `returns only bookings from the caller's organization context`
This is the highest-severity data safety test in the suite. The service boundary must always pass the current `organizationId` into the repository. If that scoping value disappears, the result is not a normal bug; it is a tenant data leak.

In a broader production suite, I would add repository-level integration tests against a real PostgreSQL database to prove the Prisma `where: { organizationId }` filters hold across list, detail, and conflict-check queries.
