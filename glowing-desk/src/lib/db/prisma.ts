import { PrismaClient } from "@prisma/client";
import {
  normalizeRuntimeDatabaseUrl,
  resolvePoolSize,
  resolveRawDatabaseUrl,
} from "@/lib/db/database-url";

function ensureDatabaseUrl(): string | undefined {
  const raw = resolveRawDatabaseUrl();
  if (!raw) return undefined;
  if (!process.env.DATABASE_URL) {
    process.env.DATABASE_URL = raw;
  }
  return normalizeRuntimeDatabaseUrl(raw, resolvePoolSize(process.env.DATABASE_POOL_SIZE));
}

const runtimeDatabaseUrl = ensureDatabaseUrl();

const globalForPrisma = globalThis as unknown as {
  deskPrisma?: PrismaClient;
};

export const prisma =
  globalForPrisma.deskPrisma ??
  new PrismaClient({
    ...(runtimeDatabaseUrl
      ? { datasources: { db: { url: runtimeDatabaseUrl } } }
      : {}),
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });

// Singleton global em todos os ambientes (inclusive produção serverless)
globalForPrisma.deskPrisma = prisma;
