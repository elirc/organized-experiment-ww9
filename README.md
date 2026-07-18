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

## Environment

Copy `.env.example` and provide:

```bash
DATABASE_URL=...
DEMO_SESSION_SECRET=...
```

## Docs

- `docs/architecture/README.md`
- `docs/architecture/domain-model.md`
- `docs/architecture/auth-and-permissions.md`
- `docs/architecture/request-lifecycle.md`
- `docs/learning/guided-reading-path.md`
- `docs/learning/load-bearing-files.md`
- `docs/learning/flow-traces.md`
- `docs/learning/concepts-demonstrated.md`
- `docs/learning/build-journal.md`
- `docs/learning/testing-rationale.md`
