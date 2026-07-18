import type { PrismaClient, Prisma } from "@prisma/client";

export type DatabaseClient = PrismaClient | Prisma.TransactionClient;
