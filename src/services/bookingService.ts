/**
 * What this file does:
 * Owns the booking lifecycle: list, create, reschedule, cancel, and waitlist promotion after cancellation.
 * What calls it:
 * src/app/api/bookings/route.ts, src/app/api/bookings/[bookingId]/reschedule/route.ts, and src/app/api/bookings/[bookingId]/cancel/route.ts.
 * What it calls:
 * Repositories in src/repositories/* plus the scheduling helpers in src/lib/time/*.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Doing availability, conflict checks, and writes in separate uncoordinated steps, which invites race conditions and inconsistent audit trails.
 */
import { DateTime } from "luxon";
import { AppError } from "@/lib/errors/app-error";
import { withPermission } from "@/lib/middleware/withPermission";
import { isSlotCoveredByRules } from "@/lib/time/availability";
import { toUtcInterval } from "@/lib/time/timezone";
import { AuditLogRepository } from "@/repositories/auditLogRepository";
import { BookingRepository } from "@/repositories/bookingRepository";
import { CustomerRepository } from "@/repositories/customerRepository";
import { ResourceRepository } from "@/repositories/resourceRepository";
import { WaitlistRepository } from "@/repositories/waitlistRepository";
import type { RequestSession } from "@/types/auth";

function compareLocalTimes(left: string, right: string) {
  return left.localeCompare(right);
}

export class BookingService {
  constructor(
    private readonly resourceRepository = new ResourceRepository(),
    private readonly customerRepository = new CustomerRepository(),
    private readonly bookingRepository = new BookingRepository(),
    private readonly waitlistRepository = new WaitlistRepository(),
    private readonly auditLogRepository = new AuditLogRepository(),
  ) {}

  async listBookings(
    session: RequestSession,
    filters: { resourceId?: string; startsOn?: string; endsOn?: string },
  ) {
    withPermission(session, "booking:read");

    return this.bookingRepository.listByOrganization({
      organizationId: session.organizationId,
      resourceId: filters.resourceId,
      windowStartUtc: filters.startsOn
        ? DateTime.fromISO(filters.startsOn, { zone: session.organizationTimezone }).startOf("day").toUTC().toJSDate()
        : undefined,
      windowEndUtc: filters.endsOn
        ? DateTime.fromISO(filters.endsOn, { zone: session.organizationTimezone }).endOf("day").toUTC().toJSDate()
        : undefined,
    });
  }

  async createBooking(
    session: RequestSession,
    input: {
      resourceId: string;
      customerId: string;
      startsAtLocal: string;
      timezone: string;
      durationMinutes: number;
      notes?: string;
    },
  ) {
    withPermission(session, "booking:manage");
    return this.assertValidSlotAndCreate(session, input);
  }

  async rescheduleBooking(
    session: RequestSession,
    bookingId: string,
    input: {
      startsAtLocal: string;
      timezone: string;
      durationMinutes: number;
      notes?: string;
    },
  ) {
    withPermission(session, "booking:manage");

    const existingBooking = await this.bookingRepository.findById(session.organizationId, bookingId);

    if (!existingBooking) {
      throw new AppError(404, "BOOKING_NOT_FOUND", "Booking was not found for this organization.");
    }

    if (existingBooking.status !== "CONFIRMED") {
      throw new AppError(409, "INVALID_STATUS_TRANSITION", "Only confirmed bookings can be rescheduled.");
    }

    const updatedBooking = await this.assertValidSlotAndUpdate(session, existingBooking.id, existingBooking.resourceId, {
      customerId: existingBooking.customerId,
      startsAtLocal: input.startsAtLocal,
      timezone: input.timezone,
      durationMinutes: input.durationMinutes,
      notes: input.notes ?? existingBooking.notes ?? undefined,
    });

    await this.auditLogRepository.create({
      organizationId: session.organizationId,
      actorUserId: session.userId,
      action: "booking.rescheduled",
      entityType: "booking",
      entityId: updatedBooking.id,
      metadata: {
        rescheduleCount: updatedBooking.rescheduleCount,
      },
    });

    return updatedBooking;
  }

  async cancelBooking(session: RequestSession, bookingId: string, cancellationReason: string) {
    withPermission(session, "booking:manage");

    const booking = await this.bookingRepository.findById(session.organizationId, bookingId);

    if (!booking) {
      throw new AppError(404, "BOOKING_NOT_FOUND", "Booking was not found for this organization.");
    }

    if (booking.status !== "CONFIRMED") {
      throw new AppError(409, "INVALID_STATUS_TRANSITION", "Only confirmed bookings can be canceled.");
    }

    const canceledBooking = await this.bookingRepository.cancel(bookingId, cancellationReason);

    await this.auditLogRepository.create({
      organizationId: session.organizationId,
      actorUserId: session.userId,
      action: "booking.canceled",
      entityType: "booking",
      entityId: canceledBooking.id,
      metadata: {
        cancellationReason,
      },
    });

    const promotedBooking = await this.promoteWaitlistIfPossible(session, canceledBooking);

    return {
      canceledBooking,
      promotedBooking,
    };
  }

  private async assertValidSlotAndCreate(
    session: RequestSession,
    input: {
      resourceId: string;
      customerId: string;
      startsAtLocal: string;
      timezone: string;
      durationMinutes: number;
      notes?: string;
    },
  ) {
    const schedulingContext = await this.loadSchedulingContext(
      session,
      input.resourceId,
      input.customerId,
      input.startsAtLocal,
      input.timezone,
      input.durationMinutes,
    );

    const createdBooking = await this.bookingRepository.create({
      organizationId: session.organizationId,
      resourceId: input.resourceId,
      customerId: input.customerId,
      createdByMembershipId: session.membershipId,
      startsAtUtc: schedulingContext.startUtc.toJSDate(),
      endsAtUtc: schedulingContext.endUtc.toJSDate(),
      timezone: input.timezone,
      localStart: input.startsAtLocal,
      localEnd: schedulingContext.localEndIso,
      notes: input.notes,
    });

    await this.auditLogRepository.create({
      organizationId: session.organizationId,
      actorUserId: session.userId,
      action: "booking.created",
      entityType: "booking",
      entityId: createdBooking.id,
      metadata: {
        resourceId: createdBooking.resourceId,
        customerId: createdBooking.customerId,
      },
    });

    return createdBooking;
  }

  private async assertValidSlotAndUpdate(
    session: RequestSession,
    bookingId: string,
    resourceId: string,
    input: {
      customerId: string;
      startsAtLocal: string;
      timezone: string;
      durationMinutes: number;
      notes?: string;
    },
  ) {
    const schedulingContext = await this.loadSchedulingContext(
      session,
      resourceId,
      input.customerId,
      input.startsAtLocal,
      input.timezone,
      input.durationMinutes,
      bookingId,
    );

    return this.bookingRepository.updateSchedule({
      bookingId,
      startsAtUtc: schedulingContext.startUtc.toJSDate(),
      endsAtUtc: schedulingContext.endUtc.toJSDate(),
      timezone: input.timezone,
      localStart: input.startsAtLocal,
      localEnd: schedulingContext.localEndIso,
      notes: input.notes,
    });
  }

  private async loadSchedulingContext(
    session: RequestSession,
    resourceId: string,
    customerId: string,
    startsAtLocal: string,
    timezone: string,
    durationMinutes: number,
    excludeBookingId?: string,
  ) {
    const { startUtc, endUtc, localEndIso } = toUtcInterval(startsAtLocal, durationMinutes, timezone);

    const [resource, customer, conflicts] = await Promise.all([
      this.resourceRepository.findByIdWithSchedulingData({
        organizationId: session.organizationId,
        resourceId,
        windowStartUtc: startUtc.startOf("day").toJSDate(),
        windowEndUtc: endUtc.endOf("day").toJSDate(),
      }),
      this.customerRepository.findById(session.organizationId, customerId),
      this.bookingRepository.findConflicts({
        organizationId: session.organizationId,
        resourceId,
        windowStartUtc: startUtc.toJSDate(),
        windowEndUtc: endUtc.toJSDate(),
        excludeBookingId,
      }),
    ]);

    if (!resource) {
      throw new AppError(404, "RESOURCE_NOT_FOUND", "Resource was not found for this organization.");
    }

    if (!customer) {
      throw new AppError(404, "CUSTOMER_NOT_FOUND", "Customer was not found for this organization.");
    }

    const localStart = DateTime.fromISO(startsAtLocal, { zone: timezone }).setZone(resource.timezone);
    const localEnd = localStart.plus({ minutes: durationMinutes });

    if (startUtc < DateTime.now().plus({ minutes: resource.bookingLeadMinutes })) {
      throw new AppError(409, "BOOKING_LEAD_TIME_VIOLATION", "This slot violates the resource lead-time rule.");
    }

    if (!isSlotCoveredByRules(localStart, localEnd, resource.availabilityRules)) {
      throw new AppError(409, "OUTSIDE_AVAILABILITY", "The requested slot falls outside the resource's availability rules.");
    }

    const overlappingException = resource.availabilityExceptions.find(
      (entry) => entry.startsAtUtc < endUtc.toJSDate() && entry.endsAtUtc > startUtc.toJSDate(),
    );

    if (overlappingException) {
      throw new AppError(409, "RESOURCE_BLOCKED", "The requested slot is blocked by an availability exception.");
    }

    // ⚠️ SENIOR NOTE: conflict checks must run after tenant-scoped repository reads or you risk comparing against another organization's bookings by mistake.
    if (conflicts.length > 0) {
      throw new AppError(409, "BOOKING_CONFLICT", "The requested slot overlaps an existing confirmed booking.");
    }

    return {
      startUtc,
      endUtc,
      localEndIso,
    };
  }

  private async promoteWaitlistIfPossible(
    session: RequestSession,
    booking: Awaited<ReturnType<BookingRepository["cancel"]>>,
  ) {
    const desiredDate = DateTime.fromJSDate(booking.startsAtUtc, { zone: booking.resource.timezone }).toISODate();

    if (!desiredDate) {
      return null;
    }

    const waitlistEntries = await this.waitlistRepository.findActiveEntriesForResourceOnDate(
      session.organizationId,
      booking.resourceId,
      desiredDate,
    );

    const slotStartTime = DateTime.fromJSDate(booking.startsAtUtc, { zone: booking.resource.timezone }).toFormat("HH:mm");
    const slotEndTime = DateTime.fromJSDate(booking.endsAtUtc, { zone: booking.resource.timezone }).toFormat("HH:mm");
    const durationMinutes = DateTime.fromJSDate(booking.endsAtUtc).diff(
      DateTime.fromJSDate(booking.startsAtUtc),
      "minutes",
    ).minutes;

    const matchedEntry = waitlistEntries.find((entry) => {
      return (
        compareLocalTimes(entry.desiredStartTimeLocal, slotStartTime) <= 0 &&
        compareLocalTimes(entry.desiredEndTimeLocal, slotEndTime) >= 0 &&
        entry.durationMinutes <= durationMinutes
      );
    });

    if (!matchedEntry) {
      return null;
    }

    const promotedBooking = await this.bookingRepository.create({
      organizationId: session.organizationId,
      resourceId: booking.resourceId,
      customerId: matchedEntry.customerId,
      createdByMembershipId: matchedEntry.createdByMembershipId,
      startsAtUtc: booking.startsAtUtc,
      endsAtUtc: booking.endsAtUtc,
      timezone: booking.timezone,
      localStart: booking.localStart,
      localEnd: booking.localEnd,
      notes: "Auto-promoted from waitlist after a cancellation.",
    });

    await this.waitlistRepository.promote(matchedEntry.id, promotedBooking.id);

    await this.auditLogRepository.create({
      organizationId: session.organizationId,
      actorUserId: session.userId,
      action: "waitlist.promoted",
      entityType: "waitlistEntry",
      entityId: matchedEntry.id,
      metadata: {
        promotedBookingId: promotedBooking.id,
      },
    });

    return promotedBooking;
  }
}
