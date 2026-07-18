import { BookingConsole } from "@/components/booking-console";

export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-7xl flex-col gap-10 px-6 py-8 lg:px-10">
      <section className="grid gap-6 rounded-[2rem] border border-white/60 bg-white/80 p-8 shadow-[0_20px_60px_rgba(15,23,42,0.12)] backdrop-blur lg:grid-cols-[1.3fr_0.7fr]">
        <div className="space-y-4">
          <span className="inline-flex rounded-full border border-sky-200 bg-sky-50 px-3 py-1 text-xs font-semibold uppercase tracking-[0.28em] text-sky-700">
            Scheduling Platform
          </span>
          <h1 className="max-w-3xl text-4xl font-semibold tracking-[-0.04em] text-slate-950 md:text-6xl">
            Multi-sided booking with explicit auth, tenant scoping, and timezone-safe availability logic.
          </h1>
          <p className="max-w-2xl text-base leading-8 text-slate-600 md:text-lg">
            This dashboard is intentionally built around the backend seams a stronger engineer cares about:
            request boundaries, permission checks, resource calendars, conflict detection, waitlist promotion, and
            reviewable service-layer code.
          </p>
        </div>

        <div className="rounded-[1.75rem] border border-slate-200 bg-slate-950 p-6 text-slate-100 shadow-[0_12px_40px_rgba(15,23,42,0.35)]">
          <p className="text-sm uppercase tracking-[0.24em] text-sky-300">Architecture Snapshot</p>
          <div className="mt-4 space-y-3 text-sm leading-7 text-slate-300">
            <p>REST routes -&gt; auth middleware -&gt; Zod schemas -&gt; services -&gt; repositories -&gt; Prisma</p>
            <p>Roles: platform admin, scheduler, resource manager, viewer</p>
            <p>Core flows: create booking, reschedule, cancel, waitlist, promote on cancellation</p>
            <p>Isolation: every tenant-owned Prisma query is scoped by <code>organizationId</code></p>
          </div>
        </div>
      </section>

      <BookingConsole />
    </main>
  );
}
