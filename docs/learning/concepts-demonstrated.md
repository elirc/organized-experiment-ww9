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

## Line Anchors For Each Concept

| Concept | Strongest example | Where it stops short |
| --- | --- | --- |
| Service layer | `bookingService.ts:54-67` (`createBooking` is two lines: permission, then delegate) | services also do HTTP-shaped work: they throw `AppError` with status codes, so they are not transport-agnostic |
| Repository pattern | `bookingRepository.ts:51-69` (`findConflicts`) | `updateSchedule()` and `cancel()` take no `organizationId` (`:102-104`, `:125`) |
| Zod boundary | `bookingSchemas.ts:14-17` (duration refinement) | `isoLocalDateTimeSchema` uses `Date.parse` (`commonSchemas.ts:19-21`), which accepts strings Luxon later rejects, so some bad input surfaces as 400 `INVALID_LOCAL_TIME` from the service instead of `VALIDATION_ERROR` |
| Auth session flow | `session.ts:46-69` (HMAC + `timingSafeEqual`) | no server-side expiry; `issuedAt` is never read |
| RBAC | `permissions.ts:34-45` | `platform:read` is granted but never checked |
| State transitions | `bookingService.ts:87-89`, `:122-124` | check-then-update without a status predicate in the `UPDATE`, so concurrent transitions both pass |
| Audit logging | `auditLogRepository.ts:18-30` | written outside any transaction; a crash between the domain write and the audit write loses the audit row |
| Timezone scheduling | `timezone.ts:18-32`, `availability.ts:36-50` | availability window built in the org zone (`availabilityService.ts:31-35`); waitlist promotion ignores `entry.timezone` |
| Multi-tenancy | `organizationRepository.ts:38-41` (membership join filtered by slug) | see the scoping table in `docs/architecture/auth-and-permissions.md` |
| Synchronous follow-up | `bookingService.ts:139` | no transaction; failure after cancel leaves a canceled booking and no promotion |
| React Query boundary | `use-bookings.ts:56-60` (invalidates bookings, availability, waitlist after create) | `apiFetch()` calls `response.json()` unconditionally (`src/lib/http/client.ts:20`), so a non-JSON error page (for example a platform 502) throws a parse error instead of a readable message |

## Concept Check Questions

Answer each from the code, then check yourself against the cited lines.

1. Why does `withAuth()` return the database session rather than the cookie payload? **Check:** `withAuth.ts:25-26` and `sessionService.ts:28`.
2. Which booking statuses count as busy for conflicts and for availability? **Check:** only `CONFIRMED` (`bookingRepository.ts:62`, `resourceRepository.ts:77`).
3. Why can a 10:00-11:00 booking sit next to an 11:00-12:00 booking? **Check:** strict `lt`/`gt` in `bookingRepository.ts:63-64`.
4. What decides which waitlist entry wins? **Check:** `orderBy: { createdAt: "asc" }` (`waitlistRepository.ts:66`) plus `Array.find` (`bookingService.ts:318`), so first-come-first-served among matching entries.
5. Where does a slot's local display time come from? **Check:** `availability.ts:89-90`, `cursor.setZone(timezone)` with the resource zone.
