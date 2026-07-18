/**
 * What this file does:
 * Exposes the tenant-scoped customer list needed to create bookings and waitlist entries.
 * What calls it:
 * src/hooks/use-customers.ts.
 * What it calls:
 * src/lib/middleware/withAuth.ts and src/services/customerService.ts.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Treating customer lists as UI-only data and bypassing the same auth boundary as the rest of the API.
 */
import { NextRequest } from "next/server";
import { fail, ok } from "@/lib/http/responses";
import { withAuth } from "@/lib/middleware/withAuth";
import { CustomerService } from "@/services/customerService";

const customerService = new CustomerService();

export async function GET(request: NextRequest) {
  try {
    const session = await withAuth(request);
    return ok(await customerService.listCustomers(session));
  } catch (error) {
    return fail(error);
  }
}
