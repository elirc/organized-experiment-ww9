# Architecture Overview

WW9 is a multi-tenant scheduling and booking engine built for operations teams that manage bookable resources, customers, bookings, waitlists, and reschedules. The top-level request path is intentionally explicit: `src/app/api/*/route.ts` resolves auth, validates input, hands off to a service in `src/services/*`, and that service uses a repository in `src/repositories/*` to issue Prisma queries.

## Folder Map

- `prisma/schema.prisma`
  Defines the relational data model for organizations, memberships, resources, availability rules, customers, bookings, waitlist entries, and audit logs.

- `src/app/api`
  Owns HTTP boundaries. For example, `src/app/api/bookings/route.ts` parses request data, calls `withAuth()`, then delegates to `BookingService.createBooking()`.

- `src/lib/auth`
  Holds signed-cookie session helpers and the centralized permission matrix. `src/lib/auth/session.ts` signs and verifies the demo session cookie, while `src/lib/auth/permissions.ts` maps roles to named permissions.

- `src/lib/middleware`
  Houses reusable request guards. `src/lib/middleware/withAuth.ts` resolves the request session, and `src/lib/middleware/withPermission.ts` enforces named actions.

- `src/lib/validation`
  Defines Zod request boundaries. `src/lib/validation/bookingSchemas.ts` owns the create/reschedule/cancel schemas used by the booking routes.

- `src/lib/time`
  Owns timezone-aware scheduling helpers. `src/lib/time/timezone.ts` converts local booking input into UTC intervals, and `src/lib/time/availability.ts` generates candidate slots from weekly rules.

- `src/services`
  Contains business logic and workflow ownership. `src/services/bookingService.ts` owns conflict detection, state transitions, and waitlist promotion. `src/services/resourceService.ts` owns resource creation.

- `src/repositories`
  Encapsulates database access. `src/repositories/resourceRepository.ts` and `src/repositories/bookingRepository.ts` keep tenant-scoped Prisma queries out of route handlers.

- `src/hooks`
  Connects the UI to REST routes through React Query. `src/hooks/use-bookings.ts` fires `/api/bookings`, `/api/bookings/[bookingId]/reschedule`, and `/api/bookings/[bookingId]/cancel`.

- `src/components`
  Contains the dashboard shell used to exercise the backend. `src/components/booking-console.tsx` is the operator-facing surface for booking, waitlist, reschedule, cancel, and resource-creation flows.

- `tests`
  Holds targeted tests for permissions, validation, state transitions, and tenant isolation. `tests/resource-route-permissions.test.ts` verifies that a viewer cannot create resources.
