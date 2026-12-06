import { describe, expect, it } from "vitest";
import { DRAFT_TTL_MS, parseDraftStore, pruneDraftStore } from "./draft-store";

const NOW = 1_800_000_000_000;

describe("draft-store", () => {
  it("descarta rascunhos vazios e vencidos", () => {
    const out = pruneDraftStore(
      {
        a: { reply: "oi", note: "", savedAt: NOW - 1000 },
        b: { reply: "  ", note: "", savedAt: NOW },
        c: { reply: "velho", note: "", savedAt: NOW - DRAFT_TTL_MS - 1 },
      },
      NOW,
    );
    expect(Object.keys(out)).toEqual(["a"]);
  });

  it("mantém só os 50 mais recentes", () => {
    const many = Object.fromEntries(
      Array.from({ length: 60 }, (_, i) => [
        `t${i}`,
        { reply: "x", note: "", savedAt: NOW - i },
      ]),
    );
    const out = pruneDraftStore(many, NOW);
    expect(Object.keys(out)).toHaveLength(50);
    expect(out.t0).toBeDefined();
    expect(out.t59).toBeUndefined();
  });

  it("ignora JSON inválido ou com formato errado", () => {
    expect(parseDraftStore("{oops")).toBeNull();
    expect(parseDraftStore("[1,2]")).toBeNull();
    const parsed = parseDraftStore(
      JSON.stringify({ ok: { reply: "a", note: "", savedAt: Date.now() }, bad: { reply: 1 } }),
    );
    expect(Object.keys(parsed ?? {})).toEqual(["ok"]);
  });
});
