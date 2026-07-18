/**
 * What this file does:
 * Creates the signed demo session cookie used by the rest of the application.
 * What calls it:
 * src/hooks/use-session.ts via the session switcher UI.
 * What it calls:
 * src/lib/validation/authSchemas.ts, src/services/sessionService.ts, and src/lib/auth/session.ts.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Setting a cookie before proving the selected user actually belongs to the selected organization.
 */
import { NextResponse } from "next/server";
import { issueSessionToken, SESSION_COOKIE_NAME } from "@/lib/auth/session";
import { fail, ok } from "@/lib/http/responses";
import { createDemoSessionSchema } from "@/lib/validation/authSchemas";
import { SessionService } from "@/services/sessionService";

const sessionService = new SessionService();

export async function POST(request: Request) {
  try {
    const input = createDemoSessionSchema.parse(await request.json());
    const session = await sessionService.resolveSession(input.userId, input.organizationSlug);
    const token = issueSessionToken({
      userId: session.userId,
      organizationSlug: session.organizationSlug,
      issuedAt: new Date().toISOString(),
    });

    const response = ok({
      session,
    });

    response.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 8,
    });

    return response;
  } catch (error) {
    return fail(error);
  }
}

export async function DELETE() {
  const response = NextResponse.json({ data: { signedOut: true } });
  response.cookies.delete(SESSION_COOKIE_NAME);
  return response;
}
