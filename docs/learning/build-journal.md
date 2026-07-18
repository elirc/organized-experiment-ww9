# Build Journal

## Stage 1 — Product framing
- Built: the initial architecture direction for a multi-tenant scheduling SaaS with resources, bookings, waitlists, and operator-focused flows.
- Decisions:
  - Multi-tenancy
    - Why it matters: scheduling data is high-risk operational data, so org isolation has to be a first-class concern.
    - Options:
      - Single-tenant app: simplest code, but teaches less about SaaS boundaries and hides the hardest data-leak risk.
      - Multi-tenant with explicit `organizationId` filters: more repetitive, but easy to review and good for learning.
      - Multi-tenant with heavy abstraction: cleaner call sites, but easier for a junior reader to trust magic they cannot inspect.
    - Choice: explicit multi-tenancy with `organizationId` in repository queries.
    - Why this beat the alternatives: it keeps the tenant boundary visible in the code and docs.
    - Junior/mid/senior lens:
      - Junior notices extra filter fields.
      - Mid notices the repository pattern is what keeps the repetition manageable.
      - Senior notices the real win is reviewability under security pressure.

## Stage 2 — Stack choice
- Built: Next.js, React, TypeScript, Tailwind, React Query, Prisma, PostgreSQL schema, Zod validation, and Vitest.
- Decisions:
  - Prisma vs Drizzle
    - Why it matters: the domain is relationship-heavy and the schema is a teaching artifact.
    - Options:
      - Prisma: clearer schema and nested write ergonomics, but more magic than raw SQL.
      - Drizzle: more SQL-shaped control, but higher conceptual overhead for a junior reader here.
    - Choice: Prisma.
    - Why this beat the alternatives: the codebase benefits more from readable relational modeling than from lower-level query control.
  - REST vs tRPC
    - Why it matters: request tracing is one of the main learning goals.
    - Options:
      - REST: explicit HTTP boundary, great for request-lifecycle docs, but more boilerplate.
      - tRPC: less boilerplate, but fewer obvious HTTP seams for a new engineer to trace.
    - Choice: REST.
    - Why this beat the alternatives: it keeps the route -> validation -> service -> repository flow visible.

## Stage 3 — Auth and permissions
- Built: signed demo sessions in `src/lib/auth/session.ts`, request auth in `src/lib/middleware/withAuth.ts`, role permissions in `src/lib/auth/permissions.ts`, and org membership resolution in `src/services/sessionService.ts`.
- Decisions:
  - Auth shape
    - Why it matters: the project needs real auth and RBAC, but the goal is backend product engineering rather than credential UX.
    - Options:
      - Full NextAuth/OAuth: realistic, but would consume a large share of the project with provider wiring.
      - Custom email/password auth: teaches hashing and login flows, but still pulls focus away from scheduling logic.
      - Signed demo sessions backed by real membership lookups: lighter auth surface, but still exercises real session and RBAC boundaries.
    - Choice: signed demo sessions.
    - Why this beat the alternatives: it keeps the learning centered on authorization and tenant isolation.

## Stage 4 — Domain and workflow layer
- Built: schema models in `prisma/schema.prisma`, repository classes in `src/repositories/*`, and service workflows in `src/services/*`.
- Decisions:
  - Reschedule model
    - Why it matters: reschedules can either mutate the existing booking or create booking history chains.
    - Options:
      - Create a new booking record for every reschedule: richer history, but more schema and read complexity.
      - Update the existing booking and increment version counters: simpler, but less historical detail.
    - Choice: update the existing booking and increment `rescheduleCount` plus `version`.
    - Why this beat the alternatives: it keeps the core logic easier to follow while still exposing concurrency hooks.
  - Waitlist promotion
    - Why it matters: canceled slots should not stay empty when the system already has demand.
    - Options:
      - Background job queue: scalable, but a lot of extra infrastructure for this slice.
      - Synchronous promotion during cancellation: simpler, but couples cancellation and promotion latency.
    - Choice: synchronous promotion in `BookingService.cancelBooking()`.
    - Why this beat the alternatives: it keeps the workflow visible in one place for learning.

## Stage 5 — UI and request tracing surface
- Built: React Query hooks in `src/hooks/*`, signed-session switcher in `src/components/session-switcher.tsx`, and the operator dashboard in `src/components/booking-console.tsx`.
- Decisions:
  - UI scope
    - Why it matters: the frontend should exercise the backend, not replace it with client-side business logic.
    - Options:
      - Full CRUD admin app: more complete, but a lot of UI code.
      - Thin operator console: less UI surface, but clearer view of the backend seams.
    - Choice: thin operator console.
    - Why this beat the alternatives: the learning target is backend-oriented product engineering.

## Stage 6 — Verification
- Built: focused tests in `tests/*.test.ts`, lint/build validation, and code-anchored docs.
- Decisions:
  - Test depth
    - Why it matters: the project needs proof of correctness without turning into a testing tutorial.
    - Options:
      - Broad integration suite: stronger runtime confidence, but heavier setup and database orchestration.
      - Focused service/route tests: lighter, but narrower coverage.
    - Choice: focused tests for permission, validation, state transition, and tenant isolation.
    - Why this beat the alternatives: it protects the riskiest bugs while keeping the codebase readable.

## PR Slices

### Slice 1 — Schema, tenant model, and auth foundation
- Purpose in one sentence: establish the tenant boundary, the relational model, and signed session flow.
- Novel logic files:
  - `prisma/schema.prisma`
  - `src/lib/auth/session.ts`
  - `src/services/sessionService.ts`
  - `src/repositories/organizationRepository.ts`
- Reviewer focus:
  - `prisma/schema.prisma`
    - Verify the `Organization`, `Membership`, `Booking`, and `WaitlistEntry` relationships around the middle of the file.
  - `src/lib/auth/session.ts`
    - Verify the HMAC signing and verification path around `issueSessionToken()` and `readSessionToken()`.
  - `src/repositories/organizationRepository.ts`
    - Verify the membership join is filtered by org slug inside `findSessionContextByUserAndOrganizationSlug()`.
- Stronger reviewer flag: a junior reviewer may approve cookie auth once it "works"; a stronger reviewer checks whether the cookie is only a pointer and not a source of truth.

### Slice 2 — Resource and availability domain
- Purpose in one sentence: create the resource inventory and timezone-aware read model for open slots.
- Novel logic files:
  - `src/repositories/resourceRepository.ts`
  - `src/services/resourceService.ts`
  - `src/services/availabilityService.ts`
  - `src/lib/time/availability.ts`
- Reviewer focus:
  - `src/repositories/resourceRepository.ts`
    - Verify `organizationId` is present in each query near every `where` clause.
  - `src/lib/time/availability.ts`
    - Verify slot generation compares intervals in the correct timezone.
  - `src/services/availabilityService.ts`
    - Verify same-day window loading matches the resource's operational day.
- Stronger reviewer flag: a junior reviewer may accept slot generation that "looks right"; a stronger reviewer checks timezone semantics and overlap math.

### Slice 3 — Booking lifecycle and audit trail
- Purpose in one sentence: implement create, reschedule, cancel, and audit logging for bookings.
- Novel logic files:
  - `src/services/bookingService.ts`
  - `src/repositories/bookingRepository.ts`
  - `src/repositories/auditLogRepository.ts`
  - `src/lib/validation/bookingSchemas.ts`
- Reviewer focus:
  - `src/services/bookingService.ts`
    - Verify `loadSchedulingContext()` and the transition guards around the top half of the file.
  - `src/repositories/bookingRepository.ts`
    - Verify `findConflicts()` overlap conditions and the `version` increment in `updateSchedule()`.
  - `src/lib/validation/bookingSchemas.ts`
    - Verify the duration refinement and required fields.
- Stronger reviewer flag: a junior reviewer may approve the happy path; a stronger reviewer looks for invalid transitions and overlap race windows.

### Slice 4 — Waitlist and cancellation follow-up
- Purpose in one sentence: add waitlist creation and promotion after booking cancellations.
- Novel logic files:
  - `src/services/waitlistService.ts`
  - `src/repositories/waitlistRepository.ts`
  - `src/services/bookingService.ts`
  - `src/app/api/waitlist/route.ts`
- Reviewer focus:
  - `src/services/bookingService.ts`
    - Verify `promoteWaitlistIfPossible()` only promotes entries that actually match the released slot window.
  - `src/repositories/waitlistRepository.ts`
    - Verify the date/resource/status filters in `findActiveEntriesForResourceOnDate()`.
- Stronger reviewer flag: a junior reviewer may think "oldest waitlist entry wins"; a stronger reviewer checks that requested windows are still respected.

### Slice 5 — Dashboard surface, tests, and docs
- Purpose in one sentence: make the backend exercisable and document the real request flows.
- Novel logic files:
  - `src/components/booking-console.tsx`
  - `src/hooks/use-bookings.ts`
  - `tests/resource-route-permissions.test.ts`
  - `docs/architecture/request-lifecycle.md`
  - `docs/learning/flow-traces.md`
- Reviewer focus:
  - `src/hooks/use-bookings.ts`
    - Verify each mutation invalidates the right query keys.
  - `tests/resource-route-permissions.test.ts`
    - Verify the test fails for the right reason: auth succeeds, permission fails.
  - `docs/learning/flow-traces.md`
    - Verify the traces match real function names and file paths.
- Stronger reviewer flag: a junior reviewer may treat docs as optional polish; a stronger reviewer checks whether the docs actually match the code paths.
