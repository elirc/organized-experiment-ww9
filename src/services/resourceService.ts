/**
 * What this file does:
 * Owns resource listing and creation rules instead of letting API routes talk to Prisma directly.
 * What calls it:
 * src/app/api/resources/route.ts.
 * What it calls:
 * src/repositories/resourceRepository.ts and src/repositories/auditLogRepository.ts.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Treating resource creation as a simple insert and forgetting to create the availability rules in the same unit of work.
 */
import { withPermission } from "@/lib/middleware/withPermission";
import { AuditLogRepository } from "@/repositories/auditLogRepository";
import { ResourceRepository } from "@/repositories/resourceRepository";
import type { RequestSession } from "@/types/auth";

export class ResourceService {
  constructor(
    private readonly resourceRepository = new ResourceRepository(),
    private readonly auditLogRepository = new AuditLogRepository(),
  ) {}

  async listResources(session: RequestSession) {
    withPermission(session, "resource:read");
    return this.resourceRepository.listByOrganization(session.organizationId);
  }

  async createResource(
    session: RequestSession,
    input: {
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
    },
  ) {
    withPermission(session, "resource:manage");

    // ⚠️ SENIOR NOTE: resource creation is one workflow, not two independent inserts, because partial rule creation would make availability reads lie.
    const resource = await this.resourceRepository.createWithRules({
      organizationId: session.organizationId,
      ...input,
    });

    await this.auditLogRepository.create({
      organizationId: session.organizationId,
      actorUserId: session.userId,
      action: "resource.created",
      entityType: "resource",
      entityId: resource.id,
      metadata: {
        slug: resource.slug,
      },
    });

    return resource;
  }
}
