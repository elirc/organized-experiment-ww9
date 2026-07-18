/**
 * What this file does:
 * Resolves the signed demo-session cookie payload into an organization-scoped request session.
 * What calls it:
 * src/lib/middleware/withAuth.ts and src/app/api/auth/demo-session/route.ts.
 * What it calls:
 * src/repositories/organizationRepository.ts.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Trusting cookie claims directly instead of reloading the current organization membership from the database.
 */
import { AppError } from "@/lib/errors/app-error";
import { OrganizationRepository } from "@/repositories/organizationRepository";
import type { RequestSession } from "@/types/auth";

export class SessionService {
  constructor(private readonly organizationRepository = new OrganizationRepository()) {}

  async resolveSession(userId: string, organizationSlug: string): Promise<RequestSession> {
    const record = await this.organizationRepository.findSessionContextByUserAndOrganizationSlug(
      userId,
      organizationSlug,
    );

    if (!record) {
      throw new AppError(401, "UNAUTHENTICATED", "The current session is not valid for that organization.");
    }

    // ⚠️ SENIOR NOTE: this service is the trust boundary between cookie claims and the actor context the rest of the app relies on.
    return record;
  }
}
