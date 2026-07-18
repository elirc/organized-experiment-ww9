import type { MembershipRole, PlatformRole } from "@prisma/client";

export type Permission =
  | "platform:read"
  | "resource:read"
  | "resource:manage"
  | "booking:read"
  | "booking:manage"
  | "waitlist:manage";

export type RequestSession = {
  userId: string;
  email: string;
  fullName: string;
  platformRole: PlatformRole;
  organizationId: string;
  organizationSlug: string;
  organizationName: string;
  organizationTimezone: string;
  membershipId: string | null;
  membershipRole: MembershipRole | null;
};

export type SessionCookiePayload = {
  userId: string;
  organizationSlug: string;
  issuedAt: string;
};
