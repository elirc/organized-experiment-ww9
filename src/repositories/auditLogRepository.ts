/**
 * What this file does:
 * Writes audit events for state-changing operations.
 * What calls it:
 * src/services/resourceService.ts, src/services/bookingService.ts, and src/services/waitlistService.ts.
 * What it calls:
 * The Prisma client in src/lib/db/prisma.ts.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Logging only success messages to stdout instead of storing actor, tenant, and entity metadata that can be reviewed later.
 */
import { prisma } from "@/lib/db/prisma";
import type { Prisma } from "@prisma/client";
import type { DatabaseClient } from "@/types/database";

export class AuditLogRepository {
  constructor(private readonly db: DatabaseClient = prisma) {}

  async create(params: {
    organizationId: string;
    actorUserId: string | null;
    action: string;
    entityType: string;
    entityId: string;
    metadata?: Prisma.InputJsonValue;
  }) {
    return this.db.auditLog.create({
      // ⚠️ SENIOR NOTE: audit writes should stay append-only; if updates start happening here, the review trail becomes much weaker.
      data: params,
    });
  }
}
