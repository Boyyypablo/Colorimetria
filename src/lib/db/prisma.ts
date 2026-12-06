import { PrismaClient } from "@prisma/client";
import {
  normalizeRuntimeDatabaseUrl,
  resolvePoolSize,
  resolveRawDatabaseUrl,
} from "@/lib/db/database-url";

/**
 * Normaliza DATABASE_URL antes do Prisma Client e mantém singleton global em
 * todos os ambientes (incluindo produção serverless) para evitar exaustão de
 * conexões no pooler do Supabase.
 */
function ensureDatabaseUrl(): string | undefined {
  const raw = resolveRawDatabaseUrl();
  if (!raw) return undefined;
  if (!process.env.DATABASE_URL) {
    process.env.DATABASE_URL = raw;
  }
  return normalizeRuntimeDatabaseUrl(raw, resolvePoolSize(process.env.DATABASE_POOL_SIZE));
}

const runtimeDatabaseUrl = ensureDatabaseUrl();

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    ...(runtimeDatabaseUrl
      ? { datasources: { db: { url: runtimeDatabaseUrl } } }
      : {}),
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });

// Reutiliza o mesmo client em containers serverless quentes (dev e production)
globalForPrisma.prisma = prisma;
