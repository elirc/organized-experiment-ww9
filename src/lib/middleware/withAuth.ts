/**
 * What this file does:
 * Resolves the current authenticated request session before a route reaches business logic.
 * What calls it:
 * API route handlers in the src/app/api directory.
 * What it calls:
 * src/lib/auth/session.ts and src/services/sessionService.ts.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Letting routes inspect cookies directly instead of normalizing auth into one reusable guard.
 */
import type { NextRequest } from "next/server";
import { readSessionTokenFromRequest } from "@/lib/auth/session";
import { AppError } from "@/lib/errors/app-error";
import { SessionService } from "@/services/sessionService";

const sessionService = new SessionService();

export async function withAuth(request: NextRequest) {
  const sessionToken = readSessionTokenFromRequest(request);

  if (!sessionToken) {
    throw new AppError(401, "UNAUTHENTICATED", "Sign in to access this route.");
  }

  // ⚠️ SENIOR NOTE: routes should consume the resolved session object, not the cookie payload, so org role changes take effect immediately.
  return sessionService.resolveSession(sessionToken.userId, sessionToken.organizationSlug);
}
