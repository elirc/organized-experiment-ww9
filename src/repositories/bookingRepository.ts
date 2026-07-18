/**
 * What this file does:
 * Encapsulates booking reads and writes, including overlap queries that protect calendar integrity.
 * What calls it:
 * src/services/bookingService.ts.
 * What it calls:
 * The Prisma client in src/lib/db/prisma.ts.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Checking conflicts in application code after loading too much data instead of letting the database filter overlapping records first.
 */
import { prisma } from "@/lib/db/prisma";
import type { DatabaseClient } from "@/types/database";

export class BookingRepository {
  constructor(private readonly db: DatabaseClient = prisma) {}

  async listByOrganization(params: {
    organizationId: string;
    resourceId?: string;
    windowStartUtc?: Date;
    windowEndUtc?: Date;
  }) {
    return this.db.booking.findMany({
      where: {
        organizationId: params.organizationId,
        ...(params.resourceId ? { resourceId: params.resourceId } : {}),
        ...(params.windowStartUtc ? { endsAtUtc: { gt: params.windowStartUtc } } : {}),
        ...(params.windowEndUtc ? { startsAtUtc: { lt: params.windowEndUtc } } : {}),
      },
      include: {
        resource: true,
        customer: true,
      },
      orderBy: { startsAtUtc: "asc" },
    });
  }

  async findById(organizationId: string, bookingId: string) {
    return this.db.booking.findFirst({
      where: {
        organizationId,
        id: bookingId,
      },
      include: {
        resource: true,
        customer: true,
      },
    });
  }

  async findConflicts(params: {
    organizationId: string;
    resourceId: string;
    windowStartUtc: Date;
    windowEndUtc: Date;
    excludeBookingId?: string;
  }) {
    return this.db.booking.findMany({
      where: {
        organizationId: params.organizationId,
        resourceId: params.resourceId,
        status: "CONFIRMED",
        startsAtUtc: { lt: params.windowEndUtc },
        endsAtUtc: { gt: params.windowStartUtc },
        ...(params.excludeBookingId ? { id: { not: params.excludeBookingId } } : {}),
      },
      orderBy: { startsAtUtc: "asc" },
    });
  }

  async create(params: {
    organizationId: string;
    resourceId: string;
    customerId: string;
    createdByMembershipId: string | null;
    startsAtUtc: Date;
    endsAtUtc: Date;
    timezone: string;
    localStart: string;
    localEnd: string;
    notes?: string;
  }) {
    return this.db.booking.create({
      data: params,
      include: {
        resource: true,
        customer: true,
      },
    });
  }

  async updateSchedule(params: {
    bookingId: string;
    startsAtUtc: Date;
    endsAtUtc: Date;
    timezone: string;
    localStart: string;
    localEnd: string;
    notes?: string;
  }) {
    return this.db.booking.update({
      where: {
        id: params.bookingId,
      },
      data: {
        // ⚠️ SENIOR NOTE: version increments give you a simple hook for optimistic concurrency later if multiple schedulers edit the same booking.
        startsAtUtc: params.startsAtUtc,
        endsAtUtc: params.endsAtUtc,
        timezone: params.timezone,
        localStart: params.localStart,
        localEnd: params.localEnd,
        notes: params.notes,
        rescheduleCount: { increment: 1 },
        version: { increment: 1 },
      },
      include: {
        resource: true,
        customer: true,
      },
    });
  }

  async cancel(bookingId: string, cancellationReason: string) {
    return this.db.booking.update({
      where: { id: bookingId },
      data: {
        status: "CANCELED",
        cancellationReason,
        version: { increment: 1 },
      },
      include: {
        resource: true,
        customer: true,
      },
    });
  }
}
