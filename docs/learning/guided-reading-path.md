# Guided Reading Path

## Step 1 — src/app/api/bookings/route.ts
**Why read this:** It is the thinnest example of the HTTP boundary the rest of the backend follows.
**What to look for:** `GET()` and `POST()` do almost nothing except call `withAuth()`, validate with Zod, and hand off to `BookingService`.
**What to trace:** Called by `src/hooks/use-bookings.ts`; calls `src/lib/middleware/withAuth.ts`, `src/lib/validation/bookingSchemas.ts`, and `src/services/bookingService.ts`.
**What a junior would likely miss:** The route is intentionally boring. That is a feature, not a lack of work.

## Step 2 — src/lib/middleware/withAuth.ts
**Why read this:** This is where unauthenticated traffic is cut off before business logic runs.
**What to look for:** `withAuth()` turns a cookie into a real tenant session by delegating to `SessionService`.
**What to trace:** Called by `src/app/api/bookings/route.ts`, `src/app/api/resources/route.ts`, and the other API routes; calls `src/lib/auth/session.ts` and `src/services/sessionService.ts`.
**What a junior would likely miss:** Cookie presence is not enough. This guard still reloads the org membership from the database.

## Step 3 — src/services/sessionService.ts
**Why read this:** It converts auth claims into an authorization context the rest of the app can trust.
**What to look for:** `resolveSession()` does not trust the cookie payload beyond `userId` and `organizationSlug`.
**What to trace:** Called by `src/lib/middleware/withAuth.ts` and `src/app/api/auth/demo-session/route.ts`; calls `src/repositories/organizationRepository.ts`.
**What a junior would likely miss:** Auth is only half the job. The service is really creating a tenant-scoped actor context.

## Step 4 — src/repositories/organizationRepository.ts
**Why read this:** This is the first load-bearing tenant isolation query.
**What to look for:** `findSessionContextByUserAndOrganizationSlug()` filters the membership join by `organization.slug`.
**What to trace:** Called by `src/services/sessionService.ts`; calls Prisma through `src/lib/db/prisma.ts`.
**What a junior would likely miss:** Looking up the user and org separately would be easier to write but weaker to review.

## Step 5 — src/lib/auth/permissions.ts
**Why read this:** It is the single source of truth for RBAC.
**What to look for:** `platformRolePermissions`, `membershipRolePermissions`, and `hasPermission()`.
**What to trace:** Called by `src/lib/middleware/withPermission.ts`; consumed indirectly by `src/services/bookingService.ts` and `src/services/resourceService.ts`.
**What a junior would likely miss:** Named permissions scale better than hard-coded role comparisons inside services.

## Step 6 — src/lib/validation/bookingSchemas.ts
**Why read this:** It defines the booking API contract at the boundary.
**What to look for:** `createBookingSchema`, `rescheduleBookingSchema`, and the duration refinement.
**What to trace:** Called by `src/app/api/bookings/route.ts` and `src/app/api/bookings/[bookingId]/reschedule/route.ts`; relies on `src/lib/validation/commonSchemas.ts`.
**What a junior would likely miss:** Validation is not only about required fields; it also encodes domain rules like 15-minute increments.

## Step 7 — src/services/bookingService.ts
**Why read this:** This is the most important business-logic file in the project.
**What to look for:** `createBooking()`, `rescheduleBooking()`, `cancelBooking()`, `loadSchedulingContext()`, and `promoteWaitlistIfPossible()`.
**What to trace:** Called by booking routes in `src/app/api/bookings/*`; calls the repositories in `src/repositories/*` and helpers in `src/lib/time/*`.
**What a junior would likely miss:** This file is coordinating multiple invariants at once: auth, tenant scoping, time conversion, overlap checks, and state transitions.

## Step 8 — src/repositories/resourceRepository.ts
**Why read this:** It shows what a good tenant-scoped query looks like when one request needs a lot of relational scheduling data.
**What to look for:** `findByIdWithSchedulingData()` and the inline `organizationId` comments.
**What to trace:** Called by `src/services/availabilityService.ts` and `src/services/bookingService.ts`; calls Prisma through `src/lib/db/prisma.ts`.
**What a junior would likely miss:** The resource, exceptions, and bookings are all scoped together so conflict checks cannot drift out of tenant context. Note, though, that only the availability read path uses the `bookings` relation (`availabilityService.ts:61-64`); the booking write path loads it and ignores it, getting conflicts from `BookingRepository.findConflicts()` instead (`bookingService.ts:247-253`).

## Step 9 — src/repositories/bookingRepository.ts
**Why read this:** It keeps overlap queries and booking mutations out of the service.
**What to look for:** `findConflicts()`, `create()`, `updateSchedule()`, and `cancel()`.
**What to trace:** Called by `src/services/bookingService.ts`; calls Prisma through `src/lib/db/prisma.ts`.
**What a junior would likely miss:** Letting the database filter overlapping rows is both clearer and safer than loading a whole day into memory.

## Step 10 — src/lib/time/availability.ts
**Why read this:** This file is where recurring weekly rules become actual slots.
**What to look for:** `isSlotCoveredByRules()` and `generateSlotsForDay()`.
**What to trace:** Called by `src/services/availabilityService.ts` and `src/services/bookingService.ts`; uses Luxon intervals.
**What a junior would likely miss:** Scheduling logic must be expressed in the resource timezone before conversion to UTC.

## Step 11 — src/services/availabilityService.ts
**Why read this:** It is the read-side complement to booking creation.
**What to look for:** `listAvailability()` loading the resource day window and then generating slots.
**What to trace:** Called by `src/app/api/resources/[resourceId]/availability/route.ts`; calls `src/repositories/resourceRepository.ts` and `src/lib/time/availability.ts`.
**What a junior would likely miss:** Availability is not a separate concept from booking logic; it is a read model built from the same rules and conflicts. It is also where the two timezone concepts collide: the database window is computed from `session.organizationTimezone` (`:31-35`) while slots are generated in `resource.timezone` (`:42`). When those differ, the read model and the write path disagree (see debugging scenario 2 in `flow-traces.md`).

## Step 12 — src/components/booking-console.tsx
**Why read this:** It shows how the UI exercises the backend without pulling business rules into React components.
**What to look for:** Query and mutation hooks, cache invalidation side effects, and the direct mapping from UI action to REST route.
**What to trace:** Called by `src/app/page.tsx`; calls hooks in `src/hooks/use-bookings.ts`, `src/hooks/use-resources.ts`, `src/hooks/use-waitlist.ts`, and `src/hooks/use-session.ts`.
**What a junior would likely miss:** The UI is stateful, but it is not where booking correctness lives.

## Line Anchors For Each Step

| Step | File | Read these lines first |
| --- | --- | --- |
| 1 | `src/app/api/bookings/route.ts` | `19-42` (both handlers; note `withAuth` before `parse`) |
| 2 | `src/lib/middleware/withAuth.ts` | `18-27` |
| 3 | `src/services/sessionService.ts` | `18-30` |
| 4 | `src/repositories/organizationRepository.ts` | `30-73`, especially the slug filter at `38-41` and the null-membership exit at `54-58` |
| 5 | `src/lib/auth/permissions.ts` | `14-45` |
| 6 | `src/lib/validation/bookingSchemas.ts` | `14-43`, plus `commonSchemas.ts:14-23` |
| 7 | `src/services/bookingService.ts` | `228-293` (`loadSchedulingContext`), then `113-145` and `295-357` (cancel and promotion) |
| 8 | `src/repositories/resourceRepository.ts` | `47-84` |
| 9 | `src/repositories/bookingRepository.ts` | `51-69` (`findConflicts`), `92-136` (unscoped updates) |
| 10 | `src/lib/time/availability.ts` | `36-50`, `63-99` |
| 11 | `src/services/availabilityService.ts` | `22-68` |
| 12 | `src/components/booking-console.tsx` | `29-85` (hooks and `submitBooking`) |

## Exercise Ladder

Do these after the twelve steps. Each has a **Check** you can verify without asking anyone. None require changing more than one or two files.

1. **Goal:** trace a request by hand. Starting from `submitBooking()` (`booking-console.tsx:65`), write down every function called until the row is inserted. **Check:** your list matches "Request: Create a booking" in `docs/architecture/request-lifecycle.md`, including the `Promise.all` at `bookingService.ts:239`.
2. **Goal:** predict status codes. For a viewer posting an invalid resource body, a viewer posting a valid one, and an anonymous caller posting either. **Check:** 400, 403, 401, 401 (because `withAuth` runs before `parse`, and `parse` runs before the service's permission check).
3. **Goal:** explain half-open overlap. **Check:** you can say why `findConflicts()` uses `lt`/`gt` rather than `lte`/`gte`, and what would break for back-to-back bookings if it used the latter.
4. **Goal:** find the unused data. **Check:** you identify that `resource.bookings` is loaded on the write path but never read there, and `Resource.capacity` is never read anywhere.
5. **Goal:** add a vitest case asserting a `SCHEDULER` cannot create a resource. **Check:** copy the shape of `tests/resource-route-permissions.test.ts`, swap the session's `membershipRole`, expect 403.
6. **Goal:** fix the availability window. **Check:** after the change, the window in `availabilityService.ts` is derived from `resource.timezone`, which means loading the resource first (or widening the window) and a unit test with an org in New York and a resource in Los Angeles shows a 21:00 Pacific booking as busy.
7. **Goal:** make waitlist promotion timezone-correct. **Check:** an entry created with `timezone: "America/New_York"` and window `13:00`-`15:00` matches a released Los Angeles slot `10:00`-`11:00` on the same date.
8. **Goal:** make booking creation race-safe. **Check:** you can describe (or write as a raw SQL migration) an exclusion constraint on confirmed bookings per resource, and `fail()` maps the resulting database error to 409 `BOOKING_CONFLICT`.
