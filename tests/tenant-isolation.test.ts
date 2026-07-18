import { describe, expect, it, vi } from "vitest";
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

describe("BookingService.listBookings", () => {
  it("returns only bookings from the caller's organization context", async () => {
    // Why this matters:
    // Tenant leaks are one of the highest-severity failures in SaaS products.
    // This catches a missing organizationId filter before another customer's data becomes visible.
    const mixedBookings = [
      { id: "booking_org_a", organizationId: "org_acme_health" },
      { id: "booking_org_b", organizationId: "org_northwind_labs" },
    ];

    const bookingRepository = {
      listByOrganization: vi.fn(async ({ organizationId }: { organizationId: string }) =>
        mixedBookings.filter((booking) => booking.organizationId === organizationId),
      ),
    };

    const service = new BookingService(
      {} as never,
      {} as never,
      bookingRepository as never,
      {} as never,
      {} as never,
    );

    const result = await service.listBookings(schedulerSession, {});

    expect(bookingRepository.listByOrganization).toHaveBeenCalledWith(
      expect.objectContaining({ organizationId: "org_acme_health" }),
    );
    expect(result).toEqual([{ id: "booking_org_a", organizationId: "org_acme_health" }]);
  });
});
