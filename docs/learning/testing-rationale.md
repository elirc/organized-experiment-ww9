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

## What Each Test Really Proves

Read with a reviewer's eye, the four tests are narrower than their names suggest:

| Test | What it proves | What it cannot catch |
| --- | --- | --- |
| `resource-route-permissions` | `withAuth` is mocked to return a viewer (`tests/resource-route-permissions.test.ts:16-18`); the real route, service, `withPermission` and `fail()` then produce 403 `FORBIDDEN`. Because the body is valid, Zod passes and the 403 genuinely comes from the service. | the real cookie path; any other role or route |
| `validation-boundaries` | `createBookingSchema` rejects `Mars/Olympus` and a 50-minute duration (`tests/validation-boundaries.test.ts:9-19`). It depends on `isValidIanaTimezone()` (Luxon) at runtime. | `Date.parse` accepting strings Luxon rejects; DST gaps |
| `booking-state-transition` | `rescheduleBooking()` throws 409 for a `CANCELED` booking. Every other repository is `{}`, so the test also proves nothing else is touched before the status guard (`tests/booking-state-transition.test.ts:32-38`). | cancel-after-cancel; concurrent transitions |
| `tenant-isolation` | `listBookings()` passes `organizationId: "org_acme_health"` to the repository (`tests/tenant-isolation.test.ts:43-45`). | **the filtering itself**: the mock repository does the filtering (`:28-30`), so the `toEqual` assertion at `:46` checks the mock, not Prisma. Only the `toHaveBeenCalledWith` assertion carries signal. |

## Run Status

- `node_modules` is not installed in this checkout and the documentation pass did not install it, so **Vitest was not run** for this revision of the docs. Treat the four tests as unverified here.
- Instead, the dependency-free pieces were copied verbatim into a scratch `.mjs` file and run with `node --test` on Node 22.16. Result: **9 tests, 9 passed, 0 failed.** The cases were:
  1. session token round-trip, forged payload rejected, missing signature rejected (`session.ts:40-69`);
  2. a token with `issuedAt` in 2001 still verifies (no expiry);
  3. `payload.sig.extra` still verifies (extra segments ignored);
  4. a same-string-length non-ASCII signature makes `timingSafeEqual` throw `RangeError` (500 path, not 401);
  5. ten cells of the permission matrix (`permissions.ts:14-45`);
  6. half-open overlap: back-to-back allowed, containment and partial overlap rejected (`bookingRepository.ts:63-64`);
  7. waitlist matching including a 60-minute request promoted into a 120-minute slot (`bookingService.ts:318-324`);
  8. a 10:00 Eastern instant is 07:00 Los Angeles and therefore fails the seeded waitlist window (`prisma/seed.ts:181-183`);
  9. a 21:00 Pacific booking falls outside the New York day window used by availability (`availabilityService.ts:31-35`).
- Luxon-dependent functions (`toUtcInterval`, `isSlotCoveredByRules`, `generateSlotsForDay`) were **not** executed because Luxon is not installed; statements about them in these docs come from reading the code.

## Tests Worth Adding Next (Goal + Check)

1. **Goal:** prove creation rejects overlapping bookings. **Check:** stub `findConflicts` to return one row and expect 409 `BOOKING_CONFLICT`; stub it empty and expect `create` to be called once.
2. **Goal:** pin down DST. **Check:** `toUtcInterval("2026-03-08T02:30:00", 60, "America/Los_Angeles")` (a time that does not exist locally) produces whatever behavior you decide, and the test documents it. Luxon's default is to shift forward rather than fail, so decide whether that should be a 400.
3. **Goal:** cover cancel-then-promote. **Check:** stub `findActiveEntriesForResourceOnDate` with one matching entry and assert `create`, `promote`, and a `waitlist.promoted` audit are called in that order.
4. **Goal:** guard the error mapper. **Check:** `fail(new SyntaxError("x"))` returns 500 today; write the test first, then decide whether it should be 400.
5. **Goal:** real tenant isolation. **Check:** against a disposable PostgreSQL, seed two orgs, call `BookingRepository.listByOrganization` for one, and assert no rows from the other. This is the test the current `tenant-isolation` test is standing in for.
6. **Goal:** session expiry. **Check:** once `issuedAt` is enforced, a token older than eight hours yields 401 from `withAuth()`.
