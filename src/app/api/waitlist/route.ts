/**
 * What this file does:
 * Lists waitlist entries and creates new ones.
 * What calls it:
 * src/hooks/use-waitlist.ts and src/hooks/use-create-waitlist-entry.ts.
 * What it calls:
 * src/lib/middleware/withAuth.ts, src/lib/validation/waitlistSchemas.ts, and src/services/waitlistService.ts.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Treating waitlist creation as a front-end concern and skipping server validation of the requested window.
 */
import { NextRequest } from "next/server";
import { fail, ok } from "@/lib/http/responses";
import { withAuth } from "@/lib/middleware/withAuth";
import { createWaitlistEntrySchema } from "@/lib/validation/waitlistSchemas";
import { WaitlistService } from "@/services/waitlistService";

const waitlistService = new WaitlistService();

export async function GET(request: NextRequest) {
  try {
    const session = await withAuth(request);
    return ok(await waitlistService.listEntries(session));
  } catch (error) {
    return fail(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await withAuth(request);
    const input = createWaitlistEntrySchema.parse(await request.json());
    return ok(await waitlistService.createEntry(session, input), { status: 201 });
  } catch (error) {
    return fail(error);
  }
}
