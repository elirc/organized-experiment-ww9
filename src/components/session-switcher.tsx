"use client";

import { useState } from "react";
import { DEMO_SESSION_OPTIONS } from "@/lib/demo/demo-identifiers";
import { useClearDemoSession, useCreateDemoSession, useSession } from "@/hooks/use-session";

export function SessionSwitcher() {
  const sessionQuery = useSession();
  const createSession = useCreateDemoSession();
  const clearSession = useClearDemoSession();
  const [selectedOption, setSelectedOption] = useState<string>(
    DEMO_SESSION_OPTIONS[1]?.label ?? DEMO_SESSION_OPTIONS[0].label,
  );

  const currentOption =
    DEMO_SESSION_OPTIONS.find((option) => option.label === selectedOption) ?? DEMO_SESSION_OPTIONS[0];

  const isSignedIn = sessionQuery.isSuccess;

  return (
    <section className="rounded-[1.75rem] border border-slate-200 bg-white/80 p-6 shadow-[0_18px_50px_rgba(15,23,42,0.08)] backdrop-blur">
      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500">Demo Session</p>
          <h2 className="mt-2 text-2xl font-semibold tracking-[-0.03em] text-slate-950">Switch personas</h2>
        </div>
        {isSignedIn ? (
          <button
            className="rounded-full border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition hover:border-slate-950 hover:text-slate-950"
            onClick={() => clearSession.mutate()}
            type="button"
          >
            Sign out
          </button>
        ) : null}
      </div>

      <div className="mt-5 space-y-4">
        <label className="block text-sm font-medium text-slate-700">
          Persona
          <select
            className="mt-2 w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-950 outline-none ring-0 transition focus:border-teal-500"
            value={selectedOption}
            onChange={(event) => setSelectedOption(event.target.value)}
          >
            {DEMO_SESSION_OPTIONS.map((option) => (
              <option key={option.label} value={option.label}>
                {option.label}
              </option>
            ))}
          </select>
        </label>

        <button
          className="w-full rounded-2xl bg-slate-950 px-4 py-3 text-sm font-semibold text-white transition hover:bg-teal-700 disabled:cursor-not-allowed disabled:bg-slate-400"
          onClick={() =>
            createSession.mutate({
              userId: currentOption.userId,
              organizationSlug: currentOption.organizationSlug,
            })
          }
          disabled={createSession.isPending}
          type="button"
        >
          {createSession.isPending ? "Signing in..." : "Use selected persona"}
        </button>

        <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
          {sessionQuery.isSuccess ? (
            <>
              <p className="font-semibold text-slate-900">{sessionQuery.data.fullName}</p>
              <p>
                {sessionQuery.data.membershipRole ?? sessionQuery.data.platformRole} in {sessionQuery.data.organizationName}
              </p>
            </>
          ) : (
            <p>Pick a persona to set the signed demo cookie and unlock the dashboard queries.</p>
          )}
        </div>

        {sessionQuery.isError ? <p className="text-sm text-rose-700">No active session. Pick a persona above.</p> : null}
        {createSession.isError ? <p className="text-sm text-rose-700">{createSession.error.message}</p> : null}
      </div>
    </section>
  );
}
