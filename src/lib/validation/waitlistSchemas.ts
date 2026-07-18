/**
 * What this file does:
 * Defines the validation boundary for waitlist entry creation.
 * What calls it:
 * src/app/api/waitlist/route.ts.
 * What it calls:
 * src/lib/validation/commonSchemas.ts.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Treating waitlist input as less important than booking input even though it drives later automatic promotions.
 */
import { z } from "zod";
import { isoDateSchema, timezoneSchema } from "@/lib/validation/commonSchemas";

export const createWaitlistEntrySchema = z.object({
  resourceId: z.string().min(1),
  customerId: z.string().min(1),
  desiredDate: isoDateSchema,
  // ⚠️ SENIOR NOTE: keep the requested window explicit so promotion logic can prove the released slot really matches what the customer asked for.
  desiredStartTimeLocal: z.string().regex(/^\d{2}:\d{2}$/),
  desiredEndTimeLocal: z.string().regex(/^\d{2}:\d{2}$/),
  timezone: timezoneSchema,
  durationMinutes: z.number().int().min(15).max(480),
  notes: z.string().max(500).optional(),
});
