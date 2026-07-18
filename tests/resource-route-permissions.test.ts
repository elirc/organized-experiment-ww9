import { beforeEach, describe, expect, it, vi } from "vitest";

const viewerSession = {
  userId: "user_northwind_viewer",
  email: "viewer@northwindlabs.dev",
  fullName: "Victor Viewer",
  platformRole: "MEMBER",
  organizationId: "org_northwind_labs",
  organizationSlug: "northwind-labs",
  organizationName: "Northwind Labs",
  organizationTimezone: "America/New_York",
  membershipId: "membership_northwind_viewer",
  membershipRole: "VIEWER",
} as const;

vi.mock("@/lib/middleware/withAuth", () => ({
  withAuth: vi.fn(async () => viewerSession),
}));

describe("POST /api/resources", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rejects a viewer trying to create a resource with 403", async () => {
    // Why this matters:
    // A read-only user should not be able to mutate scheduling inventory.
    // This catches silent permission drift where a route is authenticated but not actually authorized.
    const { POST } = await import("@/app/api/resources/route");

    const response = await POST(
      new Request("http://localhost/api/resources", {
        method: "POST",
        body: JSON.stringify({
          name: "Blocked Resource",
          slug: "blocked-resource",
          timezone: "America/New_York",
          slotIntervalMinutes: 30,
          bookingLeadMinutes: 60,
          availabilityRules: [{ dayOfWeek: 1, startTimeLocal: "09:00", endTimeLocal: "17:00" }],
        }),
      }) as never,
    );

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toMatchObject({
      error: {
        code: "FORBIDDEN",
      },
    });
  }, 20_000);
});
