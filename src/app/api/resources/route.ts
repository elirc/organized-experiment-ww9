/**
 * What this file does:
 * Lists resources and allows authorized users to create new ones.
 * What calls it:
 * src/hooks/use-resources.ts and the resource creation form on the main page.
 * What it calls:
 * src/lib/middleware/withAuth.ts, src/lib/validation/resourceSchemas.ts, and src/services/resourceService.ts.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Letting the route mutate multiple tables directly instead of delegating to a service with a single business entry point.
 */
import { NextRequest } from "next/server";
import { fail, ok } from "@/lib/http/responses";
import { withAuth } from "@/lib/middleware/withAuth";
import { createResourceSchema } from "@/lib/validation/resourceSchemas";
import { ResourceService } from "@/services/resourceService";

const resourceService = new ResourceService();

export async function GET(request: NextRequest) {
  try {
    const session = await withAuth(request);
    return ok(await resourceService.listResources(session));
  } catch (error) {
    return fail(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await withAuth(request);
    const input = createResourceSchema.parse(await request.json());
    return ok(await resourceService.createResource(session, input), { status: 201 });
  } catch (error) {
    return fail(error);
  }
}
