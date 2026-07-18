/**
 * What this file does:
 * Implements timezone-aware slot generation and overlap checks for resources.
 * What calls it:
 * src/services/availabilityService.ts and src/services/bookingService.ts.
 * What it calls:
 * Luxon and the interval helpers in src/lib/time/timezone.ts.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Generating slots from stored UTC timestamps directly instead of reconstructing the day in the resource's local timezone.
 */
import { DateTime, Interval } from "luxon";

export type RuleWindow = {
  dayOfWeek: number;
  startTimeLocal: string;
  endTimeLocal: string;
};

export type BusyWindow = {
  startsAtUtc: Date;
  endsAtUtc: Date;
};

export type CandidateSlot = {
  startsAtUtc: string;
  endsAtUtc: string;
  startsAtLocal: string;
  endsAtLocal: string;
};

function toLocalDateTime(date: DateTime, time: string) {
  const [hour, minute] = time.split(":").map(Number);
  return date.set({ hour, minute, second: 0, millisecond: 0 });
}

export function isSlotCoveredByRules(
  requestedLocalStart: DateTime,
  requestedLocalEnd: DateTime,
  rules: RuleWindow[],
) {
  return rules.some((rule) => {
    if (rule.dayOfWeek !== requestedLocalStart.weekday) {
      return false;
    }

    const ruleStart = toLocalDateTime(requestedLocalStart.startOf("day"), rule.startTimeLocal);
    const ruleEnd = toLocalDateTime(requestedLocalStart.startOf("day"), rule.endTimeLocal);
    return requestedLocalStart >= ruleStart && requestedLocalEnd <= ruleEnd;
  });
}

export function hasOverlap(candidate: Interval, busyWindows: BusyWindow[]) {
  return busyWindows.some((window) =>
    candidate.overlaps(
      Interval.fromDateTimes(
        DateTime.fromJSDate(window.startsAtUtc, { zone: "utc" }),
        DateTime.fromJSDate(window.endsAtUtc, { zone: "utc" }),
      ),
    ),
  );
}

export function generateSlotsForDay(params: {
  date: DateTime;
  timezone: string;
  durationMinutes: number;
  slotIntervalMinutes: number;
  rules: RuleWindow[];
  busyWindows: BusyWindow[];
}) {
  const slots: CandidateSlot[] = [];
  const { date, timezone, durationMinutes, slotIntervalMinutes, rules, busyWindows } = params;

  rules
    .filter((rule) => rule.dayOfWeek === date.weekday)
    .forEach((rule) => {
      let cursor = toLocalDateTime(date, rule.startTimeLocal);
      const ruleEnd = toLocalDateTime(date, rule.endTimeLocal);

      while (cursor.plus({ minutes: durationMinutes }) <= ruleEnd) {
        const end = cursor.plus({ minutes: durationMinutes });
        const utcInterval = Interval.fromDateTimes(cursor.toUTC(), end.toUTC());

        // ⚠️ SENIOR NOTE: overlap checks happen on UTC intervals so exception windows and bookings compare in one canonical timeline.
        if (!hasOverlap(utcInterval, busyWindows)) {
          slots.push({
            startsAtUtc: cursor.toUTC().toISO() ?? "",
            endsAtUtc: end.toUTC().toISO() ?? "",
            startsAtLocal: cursor.setZone(timezone).toISO() ?? "",
            endsAtLocal: end.setZone(timezone).toISO() ?? "",
          });
        }

        cursor = cursor.plus({ minutes: slotIntervalMinutes });
      }
    });

  return slots;
}
