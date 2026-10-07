# WW9 Booking Engine

WW9 is a production-style scheduling and booking engine built with Next.js, TypeScript, Prisma, PostgreSQL, React Query, Tailwind, and Zod. It models multi-tenant organizations, role-based access control, resource calendars, conflict detection, waitlists, rescheduling, and timezone-aware availability.

## Commands

```bash
npm run dev
npm run lint
npm run build
npm run test
npm run prisma:generate
npm run db:push
npm run db:seed
```

Scripts are defined in `package.json:5-15`. Stack versions from `package.json:16-37`: Next 16.2.3, React 19.2.4, Prisma 6.16, Zod 4, Luxon 3.7, Vitest 4. Next 16 differs from older Next versions (see `AGENTS.md`), for example route handler `params` are a `Promise` that must be awaited (`src/app/api/bookings/[bookingId]/cancel/route.ts:21,25`).

`npm run test` runs Vitest over `tests/**/*.test.ts` (`vitest.config.ts:7`). `npm run db:seed` runs `tsx prisma/seed.ts`, which **deletes every row in every table first** (`prisma/seed.ts:8-17`) before inserting the demo tenants, so never point it at a database you care about.

## Environment

There is no `.env.example` committed to this repository (the tracked files contain no `.env*` file), so create `.env` yourself with:

```bash
DATABASE_URL=postgresql://user:password@localhost:5432/ww9
DEMO_SESSION_SECRET=any-long-random-string
```

- `DATABASE_URL` is read by `prisma/schema.prisma:7` (PostgreSQL provider).
- `DEMO_SESSION_SECRET` is read lazily by `getSecret()` in `src/lib/auth/session.ts:26-34`. If it is missing, the first request that signs or verifies a cookie throws `AppError(500, "MISSING_SESSION_SECRET")`, so the app boots but every authenticated call fails with a 500.

## First run, in order

1. `npm install`
2. Create `.env` as above and make sure the PostgreSQL database exists.
3. `npm run prisma:generate` then `npm run db:push` (there are no migration files; the schema is pushed directly).
4. `npm run db:seed`
5. `npm run dev` and open the dashboard. Pick a persona in the session switcher; that calls `POST /api/auth/demo-session` and sets the signed `ww9_session` cookie.

## What the seed gives you

| Persona (from `src/lib/demo/demo-identifiers.ts:25-46`) | Org | Membership role | What works |
| --- | --- | --- | --- |
| Acme scheduler | `acme-health` | `SCHEDULER` | read resources/bookings, create/reschedule/cancel bookings, create waitlist entries |
| Acme resource manager | `acme-health` | `RESOURCE_MANAGER` | read everything, create resources, no booking writes |
| Northwind viewer | `northwind-labs` | `VIEWER` | read only |
| Platform admin in Acme Health | `acme-health` | **none** | **sign-in fails with 401** (see below) |

Known seed caveat: the seed creates the platform-admin user (`prisma/seed.ts:21-26`) but no `Membership` row for it (the only memberships are at `prisma/seed.ts:71-92`). `OrganizationRepository.findSessionContextByUserAndOrganizationSlug()` returns `null` when no membership matches (`src/repositories/organizationRepository.ts:54-58`), so `SessionService.resolveSession()` throws `401 UNAUTHENTICATED` (`src/services/sessionService.ts:24-26`) and the "Platform admin" option in the switcher cannot sign in.

A second caveat: the seeded booking and waitlist entry are computed from `DateTime.now()` in the **host machine's** zone (`prisma/seed.ts:181-183`) but stamped `timezone: "America/Los_Angeles"`. On a machine that is not on Pacific time, the "10:00" booking lands at a different Los Angeles wall-clock time and canceling it will not promote the seeded 10:00-12:00 waitlist entry. See the debugging scenarios in `docs/learning/flow-traces.md`.

## Project layout in one breath

`src/app/api/**/route.ts` (HTTP, auth, Zod parse) -> `src/services/*` (permission check + business rules) -> `src/repositories/*` (tenant-scoped Prisma queries). Time math lives in `src/lib/time/*`; the permission matrix in `src/lib/auth/permissions.ts`; error-to-JSON mapping in `src/lib/http/responses.ts`. The UI (`src/components/booking-console.tsx`) only talks to the REST routes through React Query hooks in `src/hooks/*`.

## Known limitations (verified against the code)

- Conflict check and insert are separate statements with no transaction (`src/services/bookingService.ts:158-178`; no `$transaction` anywhere in `src/`), so two concurrent requests for the same slot can both succeed.
- Availability reads load bookings and exceptions for the day in the **organization** timezone but generate slots in the **resource** timezone (`src/services/availabilityService.ts:31-35` vs `:42`), so the open-slot list can advertise slots that booking creation will then reject.
- Waitlist promotion ignores the waitlist entry's own `timezone` and compares `HH:mm` strings in the resource timezone (`src/services/bookingService.ts:311-324`).
- Malformed JSON bodies surface as `500 INTERNAL_SERVER_ERROR`, not 400, because `request.json()` throws a `SyntaxError` that `fail()` does not map (`src/lib/http/responses.ts:46-56`).
- `Resource.capacity` exists in the schema (`prisma/schema.prisma:91`) but no code reads it; every resource behaves as capacity 1.

## Verification status

`node_modules` is not present in this checkout, so neither Vitest nor `next build` was run during the latest documentation pass. The pure pieces (session signing, the permission matrix, the overlap predicate, waitlist matching) were copied into a scratch `.mjs` file and exercised with `node --test` on Node 22: 9 of 9 checks passed. Details are in `docs/learning/testing-rationale.md`.

## Docs

| File | Read it when |
| --- | --- |
| `docs/architecture/README.md` | you want the folder map, layer rules, and what is deliberately missing |
| `docs/architecture/domain-model.md` | you need the entities, constraints, and which enum values are actually used |
| `docs/architecture/auth-and-permissions.md` | you are touching cookies, sessions, roles, or tenant scoping |
| `docs/architecture/request-lifecycle.md` | you need the exact call order and status codes for a request |
| `docs/learning/guided-reading-path.md` | it is your first day; read the 12 steps in order, then do the exercise ladder |
| `docs/learning/load-bearing-files.md` | you are about to change one of the files that can break tenancy or scheduling |
| `docs/learning/flow-traces.md` | you are debugging; includes symptom -> cause -> fix scenarios |
| `docs/learning/concepts-demonstrated.md` | you want to map a concept (RBAC, repository, timezone math) to real code |
| `docs/learning/build-journal.md` | you want the why behind the stack and slice decisions |
| `docs/learning/testing-rationale.md` | you are adding tests or want to know what the current tests really prove |
