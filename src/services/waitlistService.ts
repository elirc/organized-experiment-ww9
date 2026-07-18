/**
 * What this file does:
 * Validates and stores waitlist requests for unavailable slots.
 * What calls it:
 * src/app/api/waitlist/route.ts.
 * What it calls:
 * src/repositories/resourceRepository.ts, src/repositories/customerRepository.ts, and src/repositories/waitlistRepository.ts.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Treating the waitlist as a generic notes table and not validating that the resource and customer belong to the active organization.
 */
import { AppError } from "@/lib/errors/app-error";
import { withPermission } from "@/lib/middleware/withPermission";
import { AuditLogRepository } from "@/repositories/auditLogRepository";
import { CustomerRepository } from "@/repositories/customerRepository";
import { ResourceRepository } from "@/repositories/resourceRepository";
import { WaitlistRepository } from "@/repositories/waitlistRepository";
import type { RequestSession } from "@/types/auth";

export class WaitlistService {
  constructor(
    private readonly resourceRepository = new ResourceRepository(),
    private readonly customerRepository = new CustomerRepository(),
    private readonly waitlistRepository = new WaitlistRepository(),
    private readonly auditLogRepository = new AuditLogRepository(),
  ) {}

  async createEntry(
    session: RequestSession,
    input: {
      resourceId: string;
      customerId: string;
      desiredDate: string;
      desiredStartTimeLocal: string;
      desiredEndTimeLocal: string;
      timezone: string;
      durationMinutes: number;
      notes?: string;
    },
  ) {
    withPermission(session, "waitlist:manage");

    const [resource, customer] = await Promise.all([
      this.resourceRepository.findById(session.organizationId, input.resourceId),
      this.customerRepository.findById(session.organizationId, input.customerId),
    ]);

    if (!resource) {
      throw new AppError(404, "RESOURCE_NOT_FOUND", "Resource was not found for this organization.");
    }

    if (!customer) {
      throw new AppError(404, "CUSTOMER_NOT_FOUND", "Customer was not found for this organization.");
    }

    // ⚠️ SENIOR NOTE: waitlist rows are operational records, not UI hints, because cancellation workflows depend on them later.
    const waitlistEntry = await this.waitlistRepository.create({
      organizationId: session.organizationId,
      resourceId: input.resourceId,
      customerId: input.customerId,
      createdByMembershipId: session.membershipId,
      desiredDate: input.desiredDate,
      desiredStartTimeLocal: input.desiredStartTimeLocal,
      desiredEndTimeLocal: input.desiredEndTimeLocal,
      timezone: input.timezone,
      durationMinutes: input.durationMinutes,
      notes: input.notes,
    });

    await this.auditLogRepository.create({
      organizationId: session.organizationId,
      actorUserId: session.userId,
      action: "waitlist.created",
      entityType: "waitlistEntry",
      entityId: waitlistEntry.id,
      metadata: {
        resourceId: input.resourceId,
        customerId: input.customerId,
      },
    });

    return waitlistEntry;
  }

  async listEntries(session: RequestSession) {
    // ⚠️ SENIOR NOTE: read access is tied to booking visibility because waitlists reveal future demand and customer intent.
    withPermission(session, "booking:read");
    return this.waitlistRepository.listByOrganization(session.organizationId);
  }
}
