/**
 * What this file does:
 * Cancels a booking and attempts to promote a matching waitlist entry.
 * What calls it:
 * src/hooks/use-cancel-booking.ts.
 * What it calls:
 * src/lib/middleware/withAuth.ts, src/lib/validation/bookingSchemas.ts, and src/services/bookingService.ts.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Thinking cancellation is only a status flip and missing the downstream waitlist side effect.
 */
import { NextRequest } from "next/server";
import { fail, ok } from "@/lib/http/responses";
import { withAuth } from "@/lib/middleware/withAuth";
import { cancelBookingSchema } from "@/lib/validation/bookingSchemas";
import { BookingService } from "@/services/bookingService";

const bookingService = new BookingService();

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ bookingId: string }> },
) {
  try {
    const session = await withAuth(request);
    const { bookingId } = await params;
    const input = cancelBookingSchema.parse(await request.json());
    return ok(await bookingService.cancelBooking(session, bookingId, input.cancellationReason));
  } catch (error) {
    return fail(error);
  }
}
