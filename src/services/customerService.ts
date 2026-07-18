/**
 * What this file does:
 * Exposes customer reads to routes without letting route handlers reach directly into Prisma.
 * What calls it:
 * src/app/api/customers/route.ts.
 * What it calls:
 * src/repositories/customerRepository.ts.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Assuming customer lookups are harmless read paths and forgetting that tenant-scoped reads still need authorization.
 */
import { withPermission } from "@/lib/middleware/withPermission";
import { CustomerRepository } from "@/repositories/customerRepository";
import type { RequestSession } from "@/types/auth";

export class CustomerService {
  constructor(private readonly customerRepository = new CustomerRepository()) {}

  async listCustomers(session: RequestSession) {
    // ⚠️ SENIOR NOTE: customer lists are sensitive operational data, so they use the same booking-read permission as bookings themselves.
    withPermission(session, "booking:read");
    return this.customerRepository.listByOrganization(session.organizationId);
  }
}
