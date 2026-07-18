import { describe, expect, it } from "vitest";
import { BookingService } from "@/services/bookingService";

const schedulerSession = {
  userId: "user_acme_scheduler",
  email: "scheduler@acmehealth.dev",
  fullName: "Ari Scheduler",
  platformRole: "MEMBER",
  organizationId: "org_acme_health",
  organizationSlug: "acme-health",
  organizationName: "Acme Health",
  organizationTimezone: "America/Los_Angeles",
  membershipId: "membership_acme_scheduler",
  membershipRole: "SCHEDULER",
} as const;

describe("BookingService.rescheduleBooking", () => {
  it("rejects rescheduling a canceled booking", async () => {
    // Why this matters:
    // State transitions need explicit guards or operators will quietly mutate records that should be terminal.
    // This catches bugs where canceled bookings re-enter the active schedule without a reviewable workflow.
    const bookingRepository = {
      findById: async () => ({
        id: "booking_1",
        resourceId: "resource_1",
        customerId: "customer_1",
        status: "CANCELED",
        notes: "Canceled already",
      }),
    };

    const service = new BookingService(
      {} as never,
      {} as never,
      bookingRepository as never,
      {} as never,
      {} as never,
    );

    await expect(
      service.rescheduleBooking(schedulerSession, "booking_1", {
        startsAtLocal: "2026-04-15T14:00:00",
        timezone: "America/Los_Angeles",
        durationMinutes: 60,
      }),
    ).rejects.toMatchObject({
      statusCode: 409,
      code: "INVALID_STATUS_TRANSITION",
    });
  });
});
