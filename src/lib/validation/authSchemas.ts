/**
 * What this file does:
 * Defines the request schema for creating a signed demo session.
 * What calls it:
 * src/app/api/auth/demo-session/route.ts.
 * What it calls:
 * Shared Zod primitives.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Assuming auth payloads are "safe" because they come from the app's own UI.
 */
import { z } from "zod";

export const createDemoSessionSchema = z.object({
  // ⚠️ SENIOR NOTE: even demo auth needs a server-side validation boundary because cookies become security-sensitive once they set org context.
  userId: z.string().min(1),
  organizationSlug: z.string().min(1),
});
