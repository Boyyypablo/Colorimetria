import { describe, expect, it } from "vitest";
import {
  DEFAULT_POOL_SIZE,
  normalizeRuntimeDatabaseUrl,
  resolvePoolSize,
} from "./database-url";

const POOLER = "postgresql://user:pw@aws-0-sa-east-1.pooler.supabase.com:5432/postgres";

describe("pool de conexões do painel", () => {
  it("usa o tamanho pedido no Transaction Pooler", () => {
    const url = new URL(normalizeRuntimeDatabaseUrl(POOLER, 5));
    expect(url.port).toBe("6543");
    expect(url.searchParams.get("pgbouncer")).toBe("true");
    expect(url.searchParams.get("connection_limit")).toBe("5");
  });

  it("mantém 1 como padrão da função (compatível com o app principal)", () => {
    const url = new URL(normalizeRuntimeDatabaseUrl(POOLER));
    expect(url.searchParams.get("connection_limit")).toBe("1");
  });

  it("respeita connection_limit já escrito na URL", () => {
    const url = new URL(normalizeRuntimeDatabaseUrl(`${POOLER}?connection_limit=2`, 5));
    expect(url.searchParams.get("connection_limit")).toBe("2");
  });

  it("DATABASE_POOL_SIZE inválido cai no padrão", () => {
    expect(resolvePoolSize(undefined)).toBe(DEFAULT_POOL_SIZE);
    expect(resolvePoolSize("0")).toBe(DEFAULT_POOL_SIZE);
    expect(resolvePoolSize("abc")).toBe(DEFAULT_POOL_SIZE);
    expect(resolvePoolSize("50")).toBe(DEFAULT_POOL_SIZE);
    expect(resolvePoolSize("8")).toBe(8);
  });
});
