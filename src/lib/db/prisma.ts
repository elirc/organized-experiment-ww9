/**
 * What this file does:
 * Creates the singleton Prisma client used by repository classes.
 * What calls it:
 * Repository modules in src/repositories/*.
 * What it calls:
 * The generated Prisma client constructor from @prisma/client.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Instantiating a new PrismaClient in every repository file, which leaks connections during local development.
 */
import { PrismaClient } from "@prisma/client";

declare global {
  var __ww9Prisma: PrismaClient | undefined;
}

export const prisma =
  global.__ww9Prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  global.__ww9Prisma = prisma;
}
