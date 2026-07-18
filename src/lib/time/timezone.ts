/**
 * What this file does:
 * Houses the timezone and interval helpers that scheduling services rely on.
 * What calls it:
 * Validation schemas and services in src/lib/validation/* and src/services/*.
 * What it calls:
 * Luxon DateTime/Interval.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Mixing local timestamps and UTC timestamps in the same comparison, which quietly corrupts conflict detection.
 */
import { DateTime, Interval } from "luxon";
import { AppError } from "@/lib/errors/app-error";

export function isValidIanaTimezone(timezone: string) {
  return DateTime.now().setZone(timezone).isValid;
}

export function toUtcInterval(localStartIso: string, durationMinutes: number, timezone: string) {
  const start = DateTime.fromISO(localStartIso, { zone: timezone });

  if (!start.isValid) {
    throw new AppError(400, "INVALID_LOCAL_TIME", "The provided local start time is invalid for that timezone.");
  }

  const end = start.plus({ minutes: durationMinutes });
  // ⚠️ SENIOR NOTE: keep UTC conversion in one helper or DST edge cases will drift between create, reschedule, and availability code paths.
  return {
    startUtc: start.toUTC(),
    endUtc: end.toUTC(),
    localEndIso: end.toISO(),
  };
}

export function overlaps(leftStartIsoUtc: string, leftEndIsoUtc: string, rightStartIsoUtc: string, rightEndIsoUtc: string) {
  return Interval.fromDateTimes(DateTime.fromISO(leftStartIsoUtc), DateTime.fromISO(leftEndIsoUtc)).overlaps(
    Interval.fromDateTimes(DateTime.fromISO(rightStartIsoUtc), DateTime.fromISO(rightEndIsoUtc)),
  );
}

export function coerceDate(value: string, timezone: string) {
  const date = DateTime.fromISO(value, { zone: timezone });

  if (!date.isValid) {
    throw new AppError(400, "INVALID_DATE", "The requested date is invalid.");
  }

  return date.startOf("day");
}
