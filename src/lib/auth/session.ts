/**
 * What this file does:
 * Signs and verifies the lightweight demo session cookie used by API routes.
 * What calls it:
 * src/app/api/auth/demo-session/route.ts and src/lib/middleware/withAuth.ts.
 * What it calls:
 * Node's crypto module and the session service in src/services/sessionService.ts.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Storing raw JSON in a cookie without integrity protection, which makes role and tenant claims trivial to forge.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";
import { AppError } from "@/lib/errors/app-error";
import type { SessionCookiePayload } from "@/types/auth";

export const SESSION_COOKIE_NAME = "ww9_session";

function base64UrlEncode(value: string) {
  return Buffer.from(value).toString("base64url");
}

function base64UrlDecode(value: string) {
  return Buffer.from(value, "base64url").toString("utf8");
}

function getSecret() {
  const secret = process.env.DEMO_SESSION_SECRET;

  if (!secret) {
    throw new AppError(500, "MISSING_SESSION_SECRET", "DEMO_SESSION_SECRET is not configured.");
  }

  return secret;
}

function sign(rawPayload: string) {
  return createHmac("sha256", getSecret()).update(rawPayload).digest("base64url");
}

export function issueSessionToken(payload: SessionCookiePayload) {
  const encodedPayload = base64UrlEncode(JSON.stringify(payload));
  const signature = sign(encodedPayload);
  return `${encodedPayload}.${signature}`;
}

export function readSessionToken(token: string | undefined): SessionCookiePayload | null {
  if (!token) {
    return null;
  }

  const [encodedPayload, signature] = token.split(".");

  if (!encodedPayload || !signature) {
    return null;
  }

  const expectedSignature = sign(encodedPayload);

  if (
    signature.length !== expectedSignature.length ||
    !timingSafeEqual(Buffer.from(signature), Buffer.from(expectedSignature))
  ) {
    // ⚠️ SENIOR NOTE: signature mismatch returns null instead of detailed auth errors so tampering attempts do not get useful feedback.
    return null;
  }

  const parsed = JSON.parse(base64UrlDecode(encodedPayload)) as SessionCookiePayload;
  return parsed;
}

export function readSessionTokenFromRequest(request: NextRequest) {
  return readSessionToken(request.cookies.get(SESSION_COOKIE_NAME)?.value);
}
