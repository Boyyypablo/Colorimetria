import { describe, expect, it } from "vitest";
import {
  DEFAULT_POOL_SIZE,
  normalizeRuntimeDatabaseUrl,
  resolvePoolSize,
  resolveRawDatabaseUrl,
} from "@/lib/db/database-url";

describe("database-url normalization", () => {
  it("converte Supabase Session Pooler (:5432) para Transaction Pooler (:6543) com pgbouncer e connection_limit=1", () => {
    const input =
      "postgresql://postgres.projref:secretpass@aws-0-sa-east-1.pooler.supabase.com:5432/postgres?sslmode=require";
    const out = normalizeRuntimeDatabaseUrl(input);
    const parsed = new URL(out);

    expect(parsed.hostname).toBe("aws-0-sa-east-1.pooler.supabase.com");
    expect(parsed.port).toBe("6543");
    expect(parsed.searchParams.get("sslmode")).toBe("require");
    expect(parsed.searchParams.get("pgbouncer")).toBe("true");
    expect(parsed.searchParams.get("connection_limit")).toBe("1");
    expect(parsed.searchParams.get("pool_timeout")).toBe("20");
  });

  it("adiciona pgbouncer e connection_limit mesmo quando porta já é 6543", () => {
    const input =
      "postgresql://postgres.projref:secretpass@aws-0-sa-east-1.pooler.supabase.com:6543/postgres?sslmode=require";
    const parsed = new URL(normalizeRuntimeDatabaseUrl(input));

    expect(parsed.port).toBe("6543");
    expect(parsed.searchParams.get("pgbouncer")).toBe("true");
    expect(parsed.searchParams.get("connection_limit")).toBe("1");
    expect(parsed.searchParams.get("pool_timeout")).toBe("20");
  });

  it("respeita connection_limit e pool_timeout quando já definidos", () => {
    const input =
      "postgresql://postgres.projref:secretpass@aws-0-sa-east-1.pooler.supabase.com:5432/postgres?connection_limit=3&pool_timeout=30";
    const parsed = new URL(normalizeRuntimeDatabaseUrl(input));

    expect(parsed.port).toBe("6543");
    expect(parsed.searchParams.get("pgbouncer")).toBe("true");
    expect(parsed.searchParams.get("connection_limit")).toBe("3");
    expect(parsed.searchParams.get("pool_timeout")).toBe("30");
  });

  it("não altera URLs de bancos que não são Supabase Pooler", () => {
    const local = "postgresql://user:pass@localhost:5432/colometria";
    expect(normalizeRuntimeDatabaseUrl(local)).toBe(local);
  });

  it("resolveRawDatabaseUrl aceita DATABASE_URL e fallbacks", () => {
    expect(
      resolveRawDatabaseUrl({
        DATABASE_URL: "postgresql://u:p@host:5432/db",
      }),
    ).toBe("postgresql://u:p@host:5432/db");
    expect(
      resolveRawDatabaseUrl({
        POSTGRES_PRISMA_URL: "postgresql://u:p@host:6543/db",
      }),
    ).toBe("postgresql://u:p@host:6543/db");
  });
});

describe("pool de conexões (DATABASE_POOL_SIZE)", () => {
  const pooler = "postgresql://user:pw@aws-0-sa-east-1.pooler.supabase.com:5432/postgres";

  it("usa o tamanho pedido no Transaction Pooler", () => {
    const parsed = new URL(normalizeRuntimeDatabaseUrl(pooler, 5));
    expect(parsed.port).toBe("6543");
    expect(parsed.searchParams.get("pgbouncer")).toBe("true");
    expect(parsed.searchParams.get("connection_limit")).toBe("5");
  });

  it("valor inválido cai no padrão", () => {
    expect(resolvePoolSize(undefined)).toBe(DEFAULT_POOL_SIZE);
    expect(resolvePoolSize("0")).toBe(DEFAULT_POOL_SIZE);
    expect(resolvePoolSize("x")).toBe(DEFAULT_POOL_SIZE);
    expect(resolvePoolSize("21")).toBe(DEFAULT_POOL_SIZE);
    expect(resolvePoolSize("3")).toBe(3);
  });
});
