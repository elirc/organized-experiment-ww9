/**
 * What this file does:
 * Returns timezone-aware availability slots for a specific resource on a specific day.
 * What calls it:
 * src/hooks/use-availability.ts.
 * What it calls:
 * src/lib/middleware/withAuth.ts, src/lib/validation/resourceSchemas.ts, and src/services/availabilityService.ts.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Reading query params manually and accidentally accepting malformed duration or date values.
 */
import { NextRequest } from "next/server";
import { fail, ok } from "@/lib/http/responses";
import { withAuth } from "@/lib/middleware/withAuth";
import { availabilityQuerySchema } from "@/lib/validation/resourceSchemas";
import { AvailabilityService } from "@/services/availabilityService";

const availabilityService = new AvailabilityService();

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ resourceId: string }> },
) {
  try {
    const session = await withAuth(request);
    const { resourceId } = await params;
    const input = availabilityQuerySchema.parse({
      date: request.nextUrl.searchParams.get("date"),
      durationMinutes: request.nextUrl.searchParams.get("durationMinutes"),
    });

    return ok(await availabilityService.listAvailability(session, { resourceId, ...input }));
  } catch (error) {
    return fail(error);
  }
}
