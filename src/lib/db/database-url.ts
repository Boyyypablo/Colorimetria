/**
 * Resolução e normalização da URL do banco em runtime.
 *
 * Em produção serverless (Vercel + Supabase), o Session Pooler na porta 5432
 * tem limite rígido de 15 conexões (EMAXCONNSESSION). Converter automaticamente
 * para o Transaction Pooler na porta 6543 com `pgbouncer=true&connection_limit=1&pool_timeout=20`
 * evita esgotamento de conexões enquanto preserva `DATABASE_URL` original (:5432)
 * para `prisma migrate deploy` durante o build.
 */

export function resolveRawDatabaseUrl(
  env: Record<string, string | undefined> = process.env,
): string | undefined {
  return (
    env.DATABASE_URL ||
    env.POSTGRES_PRISMA_URL ||
    env.DATABASE_URL_UNPOOLED ||
    env.POSTGRES_URL ||
    env.POSTGRES_URL_NON_POOLING ||
    env.DIRECT_URL
  )?.trim() || undefined;
}

/**
 * Conexões por processo no Transaction Pooler. Com 1, todo Promise.all vira fila
 * (cada tela faz 4–8 consultas). O limite rígido de 15 é do Session
 * Pooler (:5432); o Transaction Pooler (:6543) aceita centenas de clientes.
 * Ajuste com DATABASE_POOL_SIZE (1–20).
 */
export const DEFAULT_POOL_SIZE = 5;

export function resolvePoolSize(raw: string | undefined): number {
  const n = Number.parseInt(raw ?? "", 10);
  return Number.isInteger(n) && n >= 1 && n <= 20 ? n : DEFAULT_POOL_SIZE;
}

export function normalizeRuntimeDatabaseUrl(
  rawUrl: string,
  connectionLimit: number = 1,
): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return trimmed;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return trimmed;
  }

  if (parsed.protocol !== "postgresql:" && parsed.protocol !== "postgres:") {
    return trimmed;
  }

  const host = parsed.hostname.toLowerCase();
  const isSupabasePooler = host.endsWith(".pooler.supabase.com");

  if (isSupabasePooler) {
    const port = parsed.port || "5432";
    if (port === "5432") {
      parsed.port = "6543";
    }
    if (parsed.port === "6543") {
      parsed.searchParams.set("pgbouncer", "true");
    }
    if (!parsed.searchParams.has("connection_limit")) {
      parsed.searchParams.set("connection_limit", String(connectionLimit));
    }
    if (!parsed.searchParams.has("pool_timeout")) {
      parsed.searchParams.set("pool_timeout", "20");
    }
    return parsed.toString();
  }

  return trimmed;
}
