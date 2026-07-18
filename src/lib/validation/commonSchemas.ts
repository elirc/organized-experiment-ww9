/**
 * What this file does:
 * Provides shared validation primitives for timezone and date-shaped request data.
 * What calls it:
 * The schemas in src/lib/validation/resourceSchemas.ts, bookingSchemas.ts, and waitlistSchemas.ts.
 * What it calls:
 * src/lib/time/timezone.ts and Zod primitives.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Duplicating these primitives in every schema file until the API boundary drifts.
 */
import { z } from "zod";
import { isValidIanaTimezone } from "@/lib/time/timezone";

export const timezoneSchema = z.string().refine(isValidIanaTimezone, {
  message: "Expected a valid IANA timezone.",
});

// ⚠️ SENIOR NOTE: datetime strings that parse in JavaScript but not in the intended timezone still need deeper business checks later in the service layer.
export const isoLocalDateTimeSchema = z.string().refine((value) => !Number.isNaN(Date.parse(value)), {
  message: "Expected an ISO datetime string.",
});

export const isoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Expected a YYYY-MM-DD date.");
