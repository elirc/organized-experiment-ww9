/**
 * What this file does:
 * Owns tenant-scoped reads for customers used in booking and waitlist workflows.
 * What calls it:
 * src/services/bookingService.ts and src/services/waitlistService.ts.
 * What it calls:
 * The Prisma client in src/lib/db/prisma.ts.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Trusting a customerId from the client without checking that it belongs to the active organization.
 */
import { prisma } from "@/lib/db/prisma";
import type { DatabaseClient } from "@/types/database";

export class CustomerRepository {
  constructor(private readonly db: DatabaseClient = prisma) {}

  async listByOrganization(organizationId: string) {
    return this.db.customer.findMany({
      where: {
        organizationId,
      },
      orderBy: { fullName: "asc" },
    });
  }

  async findById(organizationId: string, customerId: string) {
    return this.db.customer.findFirst({
      where: {
        // ⚠️ SENIOR NOTE: customer lookups still need tenant scope because user-supplied ids are untrusted.
        organizationId,
        id: customerId,
      },
    });
  }
}
