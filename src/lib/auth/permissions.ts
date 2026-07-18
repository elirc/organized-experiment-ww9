/**
 * What this file does:
 * Centralizes the platform-role and organization-role permission matrix.
 * What calls it:
 * src/lib/middleware/withPermission.ts and tests that verify access control.
 * What it calls:
 * RequestSession from src/types/auth.ts.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Scattering ad hoc role checks across routes and React components, which guarantees permission drift over time.
 */
import type { MembershipRole, PlatformRole } from "@prisma/client";
import type { Permission, RequestSession } from "@/types/auth";

const platformRolePermissions: Record<PlatformRole, Permission[]> = {
  PLATFORM_ADMIN: [
    "platform:read",
    "resource:read",
    "resource:manage",
    "booking:read",
    "booking:manage",
    "waitlist:manage",
  ],
  PLATFORM_SUPPORT: ["platform:read", "resource:read", "booking:read"],
  MEMBER: [],
};

const membershipRolePermissions: Record<MembershipRole, Permission[]> = {
  ORG_ADMIN: ["resource:read", "resource:manage", "booking:read", "booking:manage", "waitlist:manage"],
  SCHEDULER: ["resource:read", "booking:read", "booking:manage", "waitlist:manage"],
  RESOURCE_MANAGER: ["resource:read", "resource:manage", "booking:read"],
  VIEWER: ["resource:read", "booking:read"],
};

export function hasPermission(session: RequestSession, permission: Permission) {
  // ⚠️ SENIOR NOTE: platform-role permissions are checked first so emergency/support access stays centralized instead of leaking into every service.
  if (platformRolePermissions[session.platformRole].includes(permission)) {
    return true;
  }

  if (!session.membershipRole) {
    return false;
  }

  return membershipRolePermissions[session.membershipRole].includes(permission);
}
