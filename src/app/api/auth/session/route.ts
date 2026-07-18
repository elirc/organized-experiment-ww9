/**
 * What this file does:
 * Returns the currently authenticated session for client-side React Query hooks.
 * What calls it:
 * src/hooks/use-session.ts.
 * What it calls:
 * src/lib/middleware/withAuth.ts.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Returning the raw cookie payload instead of the database-backed session context the rest of the app relies on.
 */
import { NextRequest } from "next/server";
import { fail, ok } from "@/lib/http/responses";
import { withAuth } from "@/lib/middleware/withAuth";

export async function GET(request: NextRequest) {
  try {
    const session = await withAuth(request);
    return ok(session);
  } catch (error) {
    return fail(error);
  }
}
