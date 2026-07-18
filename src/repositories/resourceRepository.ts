/**
 * What this file does:
 * Encapsulates tenant-scoped Prisma queries for resources and their scheduling data.
 * What calls it:
 * src/services/resourceService.ts and src/services/availabilityService.ts.
 * What it calls:
 * The Prisma client in src/lib/db/prisma.ts.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Loading a resource by id alone and forgetting that ids are not a substitute for tenant scoping in authorization-sensitive systems.
 */
import { prisma } from "@/lib/db/prisma";
import type { DatabaseClient } from "@/types/database";

export class ResourceRepository {
  constructor(private readonly db: DatabaseClient = prisma) {}

  async listByOrganization(organizationId: string) {
    return this.db.resource.findMany({
      where: {
        // Tenant scope belongs in the query itself so another organization's resources can never leak through a reused repository method.
        organizationId,
      },
      include: {
        availabilityRules: {
          orderBy: [{ dayOfWeek: "asc" }, { startTimeLocal: "asc" }],
        },
      },
      orderBy: { name: "asc" },
    });
  }

  async findById(organizationId: string, resourceId: string) {
    return this.db.resource.findFirst({
      where: {
        organizationId,
        id: resourceId,
      },
      include: {
        availabilityRules: {
          where: { isEnabled: true },
          orderBy: [{ dayOfWeek: "asc" }, { startTimeLocal: "asc" }],
        },
      },
    });
  }

  async findByIdWithSchedulingData(params: {
    organizationId: string;
    resourceId: string;
    windowStartUtc: Date;
    windowEndUtc: Date;
  }) {
    const { organizationId, resourceId, windowStartUtc, windowEndUtc } = params;

    return this.db.resource.findFirst({
      where: {
        organizationId,
        id: resourceId,
        isActive: true,
      },
      include: {
        availabilityRules: {
          where: { isEnabled: true },
          orderBy: [{ dayOfWeek: "asc" }, { startTimeLocal: "asc" }],
        },
        availabilityExceptions: {
          where: {
            organizationId,
            startsAtUtc: { lt: windowEndUtc },
            endsAtUtc: { gt: windowStartUtc },
          },
        },
        bookings: {
          where: {
            // ⚠️ SENIOR NOTE: availability reads must include active bookings in the same tenant window or the UI will advertise impossible slots.
            organizationId,
            status: "CONFIRMED",
            startsAtUtc: { lt: windowEndUtc },
            endsAtUtc: { gt: windowStartUtc },
          },
        },
      },
    });
  }

  async createWithRules(params: {
    organizationId: string;
    name: string;
    slug: string;
    timezone: string;
    slotIntervalMinutes: number;
    bookingLeadMinutes: number;
    availabilityRules: Array<{
      dayOfWeek: number;
      startTimeLocal: string;
      endTimeLocal: string;
    }>;
  }) {
    return this.db.resource.create({
      data: {
        organizationId: params.organizationId,
        name: params.name,
        slug: params.slug,
        timezone: params.timezone,
        slotIntervalMinutes: params.slotIntervalMinutes,
        bookingLeadMinutes: params.bookingLeadMinutes,
        availabilityRules: {
          create: params.availabilityRules.map((rule) => ({
            organizationId: params.organizationId,
            dayOfWeek: rule.dayOfWeek,
            startTimeLocal: rule.startTimeLocal,
            endTimeLocal: rule.endTimeLocal,
          })),
        },
      },
      include: {
        availabilityRules: true,
      },
    });
  }
}
