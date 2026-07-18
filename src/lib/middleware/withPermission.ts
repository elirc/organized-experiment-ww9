/**
 * What this file does:
 * Checks whether the authenticated session can perform a named action.
 * What calls it:
 * API route handlers after src/lib/middleware/withAuth.ts resolves the session.
 * What it calls:
 * src/lib/auth/permissions.ts.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Checking only that a user is authenticated and forgetting that authenticated users still need explicit authorization.
 */
import { AppError } from "@/lib/errors/app-error";
import { hasPermission } from "@/lib/auth/permissions";
import type { Permission, RequestSession } from "@/types/auth";

export function withPermission(session: RequestSession, permission: Permission) {
  if (!hasPermission(session, permission)) {
    // ⚠️ SENIOR NOTE: throwing here keeps forbidden actions out of downstream services and repositories before any tenant-owned data is touched.
    throw new AppError(403, "FORBIDDEN", `You do not have permission to ${permission}.`);
  }

  return session;
}
