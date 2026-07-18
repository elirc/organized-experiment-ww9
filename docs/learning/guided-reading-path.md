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
**What a junior would likely miss:** The resource, exceptions, and bookings are all scoped together so conflict checks cannot drift out of tenant context.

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
**What a junior would likely miss:** Availability is not a separate concept from booking logic; it is a read model built from the same rules and conflicts.

## Step 12 — src/components/booking-console.tsx
**Why read this:** It shows how the UI exercises the backend without pulling business rules into React components.
**What to look for:** Query and mutation hooks, cache invalidation side effects, and the direct mapping from UI action to REST route.
**What to trace:** Called by `src/app/page.tsx`; calls hooks in `src/hooks/use-bookings.ts`, `src/hooks/use-resources.ts`, `src/hooks/use-waitlist.ts`, and `src/hooks/use-session.ts`.
**What a junior would likely miss:** The UI is stateful, but it is not where booking correctness lives.
