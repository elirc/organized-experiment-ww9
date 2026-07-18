import { describe, expect, it } from "vitest";
import { createBookingSchema } from "@/lib/validation/bookingSchemas";

describe("createBookingSchema", () => {
  it("rejects an invalid timezone and non-standard duration", () => {
    // Why this matters:
    // Booking payloads are untrusted input at the API boundary.
    // This catches requests that would otherwise create broken UTC conversions or unsupported slot lengths.
    const result = createBookingSchema.safeParse({
      resourceId: "resource_1",
      customerId: "customer_1",
      startsAtLocal: "2026-04-15T09:00:00",
      timezone: "Mars/Olympus",
      durationMinutes: 50,
    });

    expect(result.success).toBe(false);
    expect(result.error?.issues.map((issue) => issue.path.join("."))).toContain("timezone");
    expect(result.error?.issues.map((issue) => issue.path.join("."))).toContain("durationMinutes");
  });
});
