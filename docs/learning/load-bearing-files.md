# Load-Bearing Files

## src/services/bookingService.ts
- What it does: Owns booking creation, rescheduling, cancellation, conflict detection, and waitlist promotion.
- What calls it: `src/app/api/bookings/route.ts`, `src/app/api/bookings/[bookingId]/reschedule/route.ts`, `src/app/api/bookings/[bookingId]/cancel/route.ts`
- What it calls: `src/repositories/resourceRepository.ts`, `src/repositories/customerRepository.ts`, `src/repositories/bookingRepository.ts`, `src/repositories/waitlistRepository.ts`, `src/repositories/auditLogRepository.ts`, `src/lib/time/timezone.ts`, `src/lib/time/availability.ts`
- What would break or become insecure if this file were wrong: Double-bookings, invalid reschedules, tenant data leaks during conflict checks, and lost waitlist promotions.
- What a junior engineer would likely miswrite here: Checking permissions in the route only once and then adding future service entry points that bypass auth.

## src/repositories/resourceRepository.ts
- What it does: Loads resources, weekly rules, exceptions, and same-day bookings with tenant scope.
- What calls it: `src/services/resourceService.ts`, `src/services/availabilityService.ts`, `src/services/bookingService.ts`
- What it calls: `src/lib/db/prisma.ts`
- What would break or become insecure if this file were wrong: Cross-tenant data bleed or incomplete scheduling reads that miss blocks and active bookings.
- What a junior engineer would likely miswrite here: Querying by `id` and assuming that is enough to keep one tenant from seeing another tenant's records.

## src/repositories/bookingRepository.ts
- What it does: Owns booking reads, overlap detection, and booking mutations.
- What calls it: `src/services/bookingService.ts`
- What it calls: `src/lib/db/prisma.ts`
- What would break or become insecure if this file were wrong: Conflict detection could miss overlapping appointments or list another tenant's bookings.
- What a junior engineer would likely miswrite here: Implementing overlap checks with inclusive boundaries that accidentally allow back-to-back overlaps or false positives.

## src/repositories/organizationRepository.ts
- What it does: Resolves the signed-cookie claims into a real tenant membership.
- What calls it: `src/services/sessionService.ts`
- What it calls: `src/lib/db/prisma.ts`
- What would break or become insecure if this file were wrong: A user could forge or replay a cookie into an organization where they do not belong.
- What a junior engineer would likely miswrite here: Loading the user first and then trusting the client-provided org without proving the membership join.

## src/lib/auth/permissions.ts
- What it does: Maps platform and org roles to named capabilities like `booking:manage`.
- What calls it: `src/lib/middleware/withPermission.ts`
- What it calls: `src/types/auth.ts`
- What would break or become insecure if this file were wrong: Routes would still authenticate but could silently allow forbidden mutations.
- What a junior engineer would likely miswrite here: Comparing roles directly in many places instead of defining named permissions once.

## src/lib/time/availability.ts
- What it does: Turns weekly rules and busy windows into candidate slots, and checks whether a requested slot fits the rules.
- What calls it: `src/services/availabilityService.ts`, `src/services/bookingService.ts`
- What it calls: Luxon `DateTime` and `Interval`
- What would break or become insecure if this file were wrong: Operators would see impossible slots or valid slots would be hidden, especially across timezones.
- What a junior engineer would likely miswrite here: Comparing raw ISO strings or UTC dates before converting into the resource timezone.

## src/lib/auth/session.ts
- What it does: Signs and verifies the demo session cookie.
- What calls it: `src/app/api/auth/demo-session/route.ts`, `src/lib/middleware/withAuth.ts`
- What it calls: Node `crypto`
- What would break or become insecure if this file were wrong: Any user could tamper with the cookie payload and impersonate a different org context.
- What a junior engineer would likely miswrite here: Storing plain JSON in the cookie without an integrity signature.

## src/app/api/resources/route.ts
- What it does: Shows the intended API boundary shape for resource list/create operations.
- What calls it: `src/hooks/use-resources.ts`
- What it calls: `src/lib/middleware/withAuth.ts`, `src/lib/validation/resourceSchemas.ts`, `src/services/resourceService.ts`
- What would break or become insecure if this file were wrong: The endpoint could accept malformed payloads or skip the shared auth boundary.
- What a junior engineer would likely miswrite here: Moving business rules into the route because the create handler feels "small enough."
