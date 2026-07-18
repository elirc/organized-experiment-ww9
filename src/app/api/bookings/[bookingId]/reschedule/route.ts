/**
 * What this file does:
 * Reschedules an existing confirmed booking.
 * What calls it:
 * src/hooks/use-reschedule-booking.ts.
 * What it calls:
 * src/lib/middleware/withAuth.ts, src/lib/validation/bookingSchemas.ts, and src/services/bookingService.ts.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Letting the client change any booking field during a reschedule instead of treating it as a constrained state transition.
 */
import { NextRequest } from "next/server";
import { fail, ok } from "@/lib/http/responses";
import { withAuth } from "@/lib/middleware/withAuth";
import { rescheduleBookingSchema } from "@/lib/validation/bookingSchemas";
import { BookingService } from "@/services/bookingService";

const bookingService = new BookingService();

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ bookingId: string }> },
) {
  try {
    const session = await withAuth(request);
    const { bookingId } = await params;
    const input = rescheduleBookingSchema.parse(await request.json());
    return ok(await bookingService.rescheduleBooking(session, bookingId, input));
  } catch (error) {
    return fail(error);
  }
}
