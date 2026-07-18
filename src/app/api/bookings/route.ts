/**
 * What this file does:
 * Lists bookings and creates new bookings through the booking service.
 * What calls it:
 * src/hooks/use-bookings.ts and src/hooks/use-create-booking.ts.
 * What it calls:
 * src/lib/middleware/withAuth.ts, src/lib/validation/bookingSchemas.ts, and src/services/bookingService.ts.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Skipping the service layer and hand-rolling conflict checks inline in the route.
 */
import { NextRequest } from "next/server";
import { fail, ok } from "@/lib/http/responses";
import { withAuth } from "@/lib/middleware/withAuth";
import { bookingListQuerySchema, createBookingSchema } from "@/lib/validation/bookingSchemas";
import { BookingService } from "@/services/bookingService";

const bookingService = new BookingService();

export async function GET(request: NextRequest) {
  try {
    const session = await withAuth(request);
    const filters = bookingListQuerySchema.parse({
      resourceId: request.nextUrl.searchParams.get("resourceId") ?? undefined,
      startsOn: request.nextUrl.searchParams.get("startsOn") ?? undefined,
      endsOn: request.nextUrl.searchParams.get("endsOn") ?? undefined,
    });

    return ok(await bookingService.listBookings(session, filters));
  } catch (error) {
    return fail(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await withAuth(request);
    const input = createBookingSchema.parse(await request.json());
    return ok(await bookingService.createBooking(session, input), { status: 201 });
  } catch (error) {
    return fail(error);
  }
}
