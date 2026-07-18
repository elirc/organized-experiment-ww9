/**
 * What this file does:
 * Loads the organization-scoped membership context needed to turn a signed cookie into a real session.
 * What calls it:
 * src/services/sessionService.ts.
 * What it calls:
 * The Prisma singleton in src/lib/db/prisma.ts.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Looking up the user and organization separately without verifying the membership join, which can create cross-tenant auth leaks.
 */
import { prisma } from "@/lib/db/prisma";
import type { DatabaseClient } from "@/types/database";

export type SessionContextRecord = {
  userId: string;
  email: string;
  fullName: string;
  platformRole: "PLATFORM_ADMIN" | "PLATFORM_SUPPORT" | "MEMBER";
  organizationId: string;
  organizationSlug: string;
  organizationName: string;
  organizationTimezone: string;
  membershipId: string | null;
  membershipRole: "ORG_ADMIN" | "SCHEDULER" | "RESOURCE_MANAGER" | "VIEWER" | null;
};

export class OrganizationRepository {
  constructor(private readonly db: DatabaseClient = prisma) {}

  async findSessionContextByUserAndOrganizationSlug(
    userId: string,
    organizationSlug: string,
  ): Promise<SessionContextRecord | null> {
    const user = await this.db.user.findUnique({
      where: { id: userId },
      include: {
        memberships: {
          where: {
            // We scope the membership join by organization slug here so a valid user cookie cannot hop into another tenant.
            organization: { slug: organizationSlug },
          },
          include: {
            organization: true,
          },
          take: 1,
        },
      },
    });

    if (!user) {
      return null;
    }

    const membership = user.memberships[0] ?? null;

    if (!membership) {
      return null;
    }

    // ⚠️ SENIOR NOTE: the returned session context is now tenant-bound; later layers should pass this context through rather than recomputing org scope ad hoc.
    return {
      userId: user.id,
      email: user.email,
      fullName: user.fullName,
      platformRole: user.platformRole,
      organizationId: membership.organization.id,
      organizationSlug: membership.organization.slug,
      organizationName: membership.organization.name,
      organizationTimezone: membership.organization.timezone,
      membershipId: membership.id,
      membershipRole: membership.role,
    };
  }
}
