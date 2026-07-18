# Concepts Demonstrated

## Service Layer
Where to look: `src/services/bookingService.ts` — `createBooking()`, `rescheduleBooking()`, and `cancelBooking()` own business rules instead of the route handlers.
Also see: `src/services/resourceService.ts` for the same pattern on resource writes.
Risk if wrong: Routes become fat, rules get duplicated, and mutations drift out of sync.

## Repository Pattern
Where to look: `src/repositories/bookingRepository.ts` — `findConflicts()` and `create()` isolate Prisma details from the booking workflow.
Also see: `src/repositories/resourceRepository.ts` for tenant-scoped relational reads.
Risk if wrong: Services start building ad hoc queries and tenant filters become inconsistent.

## Zod Validation Boundary
Where to look: `src/lib/validation/bookingSchemas.ts` — `createBookingSchema` and `rescheduleBookingSchema` define the API contract before service logic runs.
Also see: `src/app/api/bookings/route.ts` where `.parse()` is called.
Risk if wrong: Invalid timezones, malformed dates, and unsupported durations enter business logic.

## Auth Session Flow
Where to look: `src/lib/auth/session.ts` — `issueSessionToken()` and `readSessionTokenFromRequest()` sign and verify the demo cookie.
Also see: `src/services/sessionService.ts` for `resolveSession()` and `src/repositories/organizationRepository.ts` for the membership lookup.
Risk if wrong: Cookie tampering or org-hopping can produce forged sessions.

## Role-Based Access Control
Where to look: `src/lib/auth/permissions.ts` — `hasPermission()` resolves platform and membership roles into named permissions.
Also see: `src/lib/middleware/withPermission.ts` and `src/services/resourceService.ts`.
Risk if wrong: Authenticated users gain mutation paths they should not have.

## Status Or State Transitions
Where to look: `src/services/bookingService.ts` — `rescheduleBooking()` and `cancelBooking()` reject invalid transitions when a booking is not `CONFIRMED`.
Also see: `tests/booking-state-transition.test.ts`.
Risk if wrong: Terminal bookings re-enter active workflows and the audit history becomes untrustworthy.

## Audit Logging
Where to look: `src/repositories/auditLogRepository.ts` — `create()` stores append-only events.
Also see: `src/services/bookingService.ts` and `src/services/resourceService.ts` for the call sites.
Risk if wrong: Operators lose visibility into who changed what, which hurts incident response and compliance review.

## Timezone-Aware Scheduling
Where to look: `src/lib/time/timezone.ts` — `toUtcInterval()` converts local input into UTC.
Also see: `src/lib/time/availability.ts` for `generateSlotsForDay()` and `isSlotCoveredByRules()`.
Risk if wrong: The system double-books or rejects legitimate slots around timezone boundaries.

## Multi-Tenancy
Where to look: `src/repositories/resourceRepository.ts` — `listByOrganization()` and `findByIdWithSchedulingData()` include `organizationId` in the query.
Also see: `src/repositories/bookingRepository.ts` and `src/repositories/waitlistRepository.ts`.
Risk if wrong: One organization can see or mutate another organization's data.

## Synchronous Follow-up Workflow
Where to look: `src/services/bookingService.ts` — `cancelBooking()` immediately calls `promoteWaitlistIfPossible()`.
Also see: `src/repositories/waitlistRepository.ts`.
Risk if wrong: The released slot could stay empty even though a waitlist entry was eligible.

## React Query As API Client Boundary
Where to look: `src/hooks/use-bookings.ts` — `useCreateBooking()`, `useRescheduleBooking()`, and `useCancelBooking()` map UI actions to REST routes.
Also see: `src/components/booking-console.tsx` for the call sites.
Risk if wrong: The UI would duplicate fetch logic and cache invalidation would become inconsistent.
