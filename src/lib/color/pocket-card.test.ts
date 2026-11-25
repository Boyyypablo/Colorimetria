import { describe, expect, it } from "vitest";
import { SEASON_PALETTES } from "../../../data/palettes/seasons";
import {
  DEFAULT_POCKET_TIPS,
  buildPocketCardData,
  pocketCardFileName,
  renderPocketCardSvg,
} from "@/lib/color/pocket-card";

describe("pocket-card (P2-1a)", () => {
  it("deduplica cores via normalizeHex, prioriza rankedUse e respeita rótulo editorial", () => {
    const data = buildPocketCardData({
      seasonId: "true_autumn",
      seasonName: "Outono Verdadeiro",
      undertoneLabel: "quente",
      contrastLabel: "médio",
      rankedUse: [
        { hex: "#bc6c25" },
        { hex: "#BC6C25" },
        { hex: "#dda15e" },
      ],
      useColors: ["#606c38", "#283618", "#fefae0", "#bc6c25", "#8a6d3b"],
      clothing: [
        { hex: "#bc6c25", label: "Ferrugem" },
        { hex: "#dda15e", label: "Mostarda" },
        { hex: "#606c38", label: "Verde musgo" },
      ],
      lipstick: [{ hex: "#9c2a00", label: "Cobre queimado" }],
      eyeshadow: [{ hex: "#606c38", label: "Oliva" }],
    });

    expect(data.swatches).toHaveLength(6);
    expect(data.swatches.map((s) => s.hex)).toEqual([
      "#BC6C25",
      "#DDA15E",
      "#606C38",
      "#283618",
      "#FEFAE0",
      "#8A6D3B",
    ]);
    expect(data.swatches[0]?.name).toBe("Ferrugem");
    expect(data.swatches[1]?.name).toBe("Mostarda");
    expect(data.swatches[2]?.name).toBe("Verde musgo");
    expect(data.makeupItems.map((m) => m.label)).toEqual([
      "Batom cobre queimado",
      "Blush terracota",
      "Sombra oliva",
    ]);
    expect(data.metalItems.map((m) => m.label)).toEqual([
      "Ouro amarelo",
      "Cobre",
    ]);
    expect(data.guideY).toBe(1353);
  });

  it("gera nomes de arquivo corretos para Stories e Versão limpa", () => {
    expect(pocketCardFileName("Outono Verdadeiro", "stories")).toBe(
      "glowing-cartela-outono-verdadeiro-stories.png",
    );
    expect(pocketCardFileName("Verão Suave", "limpa")).toBe(
      "glowing-cartela-verao-suave-limpa.png",
    );
  });

  it("usa dicas fallback e sobe o Guia rápido para y=1110 quando maquiagem e metais estiverem vazios", () => {
    const data = buildPocketCardData({
      seasonId: null,
      seasonName: "Cartela Especial",
      useColors: ["#B8603A"],
    });

    expect(data.swatches).toHaveLength(1);
    expect(data.swatches[0]?.width).toBe(900);
    expect(data.makeupItems).toHaveLength(0);
    expect(data.metalItems).toHaveLength(0);
    expect(data.guideY).toBe(1110);
    expect(data.guideTips).toEqual(DEFAULT_POCKET_TIPS);
  });

  it("renderiza SVG 1080x1920 válido para todas as 12 estações sem expor dados sensíveis ou termos proibidos", () => {
    for (const season of SEASON_PALETTES) {
      const data = buildPocketCardData({
        seasonId: season.id,
        seasonName: season.namePt,
        undertoneLabel: season.temperature === "warm" ? "quente" : "frio",
        contrastLabel: "médio",
        useColors: season.useColors,
        clothing: season.clothing,
        lipstick: season.lipstick,
        eyeshadow: season.eyeshadow,
      });

      expect(data.titleFontSize).toBeGreaterThanOrEqual(72);
      expect(data.titleFontSize).toBeLessThanOrEqual(104);

      const storiesSvg = renderPocketCardSvg(data, "stories");
      const cleanSvg = renderPocketCardSvg(data, "limpa");

      expect(storiesSvg).toContain('width="1080" height="1920"');
      expect(storiesSvg).toContain("url(#pocket-paper-wash)");
      expect(cleanSvg).toContain('fill="#ffffff"');
      expect(cleanSvg).not.toContain("url(#pocket-paper-fiber)");

      // Garantia de marca e privacidade
      for (const svg of [storiesSvg, cleanSvg]) {
        expect(svg).not.toMatch(/revisão humana|algoritmo|estimativa automática|\bIA\b/i);
        expect(svg).not.toContain("api/uploads");
        expect(svg).not.toContain("@");
      }
    }
  });
});
