/**
 * What this file does:
 * Defines booking list/create/reschedule/cancel validation rules.
 * What calls it:
 * src/app/api/bookings/route.ts and the booking detail route files in src/app/api/bookings/[bookingId].
 * What it calls:
 * src/lib/validation/commonSchemas.ts.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Validating only presence and not domain-level constraints like slot increment size.
 */
import { z } from "zod";
import { isoDateSchema, isoLocalDateTimeSchema, timezoneSchema } from "@/lib/validation/commonSchemas";

const durationSchema = z.number().int().min(15).max(480).refine((value) => value % 15 === 0, {
  // ⚠️ SENIOR NOTE: slot-size normalization at the boundary prevents downstream conflict logic from handling unsupported intervals.
  message: "Duration must be a 15-minute increment.",
});

export const bookingListQuerySchema = z.object({
  resourceId: z.string().optional(),
  startsOn: isoDateSchema.optional(),
  endsOn: isoDateSchema.optional(),
});

export const createBookingSchema = z.object({
  resourceId: z.string().min(1),
  customerId: z.string().min(1),
  startsAtLocal: isoLocalDateTimeSchema,
  timezone: timezoneSchema,
  durationMinutes: durationSchema,
  notes: z.string().max(500).optional(),
});

export const rescheduleBookingSchema = z.object({
  startsAtLocal: isoLocalDateTimeSchema,
  timezone: timezoneSchema,
  durationMinutes: durationSchema,
  notes: z.string().max(500).optional(),
});

export const cancelBookingSchema = z.object({
  cancellationReason: z.string().min(3).max(500),
});
