import { describe, expect, it } from "vitest";
import { getAxisGlossary } from "./axis-glossary";

describe("glossário da cartela", () => {
  it("explica estação e os 4 eixos usados na leitura, nos dois idiomas", () => {
    for (const locale of ["pt", "en"] as const) {
      const terms = getAxisGlossary(locale);
      expect(terms.map((t) => t.id)).toEqual([
        "season",
        "temperature",
        "value",
        "chroma",
        "contrast",
      ]);
      for (const t of terms) {
        expect(t.what.length).toBeGreaterThan(20);
        expect(t.inPractice.length).toBeGreaterThan(20);
      }
    }
  });

  it("usa os mesmos ids dos eixos da leitura automática", () => {
    // explain.ts gera axes com ids temperature/value/chroma/contrast
    const ids = getAxisGlossary("pt").map((t) => t.id);
    for (const axis of ["temperature", "value", "chroma", "contrast"]) {
      expect(ids).toContain(axis);
    }
  });
});
