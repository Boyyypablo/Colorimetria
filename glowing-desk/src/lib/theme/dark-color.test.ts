import { describe, expect, it } from "vitest";
import { contrastRatio, darkHex, darkenCssValue } from "./dark-color";

// Cores reais do painel (tema claro)
const SURFACE = "#fffdf9";
const BG = "#faf7f0";
const INK = "#1a1208";
const MUTED = "#645649";
const ACCENT_DEEP = "#8a4527";
const ACCENT = "#b8603a";
const LINE = "#eadfce";

describe("tema escuro do painel", () => {
  it("fundo vira escuro e texto vira claro", () => {
    const surface = darkHex(SURFACE);
    const ink = darkHex(INK);
    expect(contrastRatio(surface, "#000000")).toBeLessThan(2); // escuro
    expect(contrastRatio(ink, "#ffffff")).toBeLessThan(1.6); // claro
  });

  it("mantém contraste AA dos textos sobre as superfícies", () => {
    for (const bg of [SURFACE, BG]) {
      expect(contrastRatio(darkHex(INK), darkHex(bg))).toBeGreaterThanOrEqual(12);
      expect(contrastRatio(darkHex(MUTED), darkHex(bg))).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(darkHex(ACCENT_DEEP), darkHex(bg))).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("botão principal (fundo tinta + texto marfim) continua legível", () => {
    expect(contrastRatio(darkHex(SURFACE), darkHex(INK))).toBeGreaterThanOrEqual(7);
  });

  it("bordas e destaques continuam visíveis (≥ 1.3 e ≥ 3:1)", () => {
    expect(contrastRatio(darkHex(LINE), darkHex(SURFACE))).toBeGreaterThanOrEqual(1.3);
    expect(contrastRatio(darkHex(ACCENT), darkHex(SURFACE))).toBeGreaterThanOrEqual(3);
  });

  it("mantém o tom: terracota continua quente", () => {
    const d = darkHex(ACCENT);
    const r = parseInt(d.slice(1, 3), 16);
    const b = parseInt(d.slice(5, 7), 16);
    expect(r).toBeGreaterThan(b);
  });

  it("converte valores compostos e preserva véus escuros fortes", () => {
    expect(darkenCssValue("1px solid #eadfce")).toBe(`1px solid ${darkHex(LINE)}`);
    // véu do diálogo continua escuro
    expect(darkenCssValue("rgba(26, 18, 8, 0.56)")).toBe("rgba(26, 18, 8, 0.56)");
    // tom leve de hover vira claro
    expect(darkenCssValue("rgba(26, 18, 8, 0.06)")).not.toBe("rgba(26, 18, 8, 0.06)");
    expect(darkenCssValue("var(--line)")).toBe("var(--line)");
    expect(darkHex("#fff8")).toMatch(/^#[0-9a-f]{6}88$/);
  });
});
