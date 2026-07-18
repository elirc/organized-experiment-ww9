/**
 * What this file does:
 * Defines resource creation and availability-query schemas.
 * What calls it:
 * src/app/api/resources/route.ts and src/app/api/resources/[resourceId]/availability/route.ts.
 * What it calls:
 * src/lib/validation/commonSchemas.ts.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Treating availability rules as arbitrary JSON instead of constraining them at the API edge.
 */
import { z } from "zod";
import { isoDateSchema, timezoneSchema } from "@/lib/validation/commonSchemas";

export const createResourceSchema = z.object({
  name: z.string().min(2).max(120),
  slug: z.string().min(2).max(120).regex(/^[a-z0-9-]+$/, "Slug must be URL-safe."),
  timezone: timezoneSchema,
  slotIntervalMinutes: z.number().int().min(15).max(120),
  bookingLeadMinutes: z.number().int().min(0).max(1440),
  availabilityRules: z
    .array(
      z.object({
        // ⚠️ SENIOR NOTE: constraining day/time shapes here prevents malformed rules from silently generating nonsense availability later.
        dayOfWeek: z.number().int().min(1).max(7),
        startTimeLocal: z.string().regex(/^\d{2}:\d{2}$/),
        endTimeLocal: z.string().regex(/^\d{2}:\d{2}$/),
      }),
    )
    .min(1),
});

export const availabilityQuerySchema = z.object({
  date: isoDateSchema,
  durationMinutes: z.coerce.number().int().min(15).max(480),
});
