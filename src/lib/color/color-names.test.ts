import { describe, expect, it } from "vitest";
import {
  COLOR_NAME_DICTIONARY,
  classifyColorByLab,
  matchesPaletteFilter,
  resolveColorName,
} from "@/lib/color/color-names";

describe("color-names (P1-1)", () => {
  it("mantém dicionário curado com ao menos 45 tons em português", () => {
    expect(COLOR_NAME_DICTIONARY.length).toBeGreaterThanOrEqual(45);
  });

  it("respeita label explícito quando fornecido", () => {
    expect(resolveColorName("#B65334", "Terracota da Consultora")).toBe(
      "Terracota da Consultora",
    );
  });

  it("identifica nomes humanos próximos via CIELAB para tons conhecidos", () => {
    expect(resolveColorName("#B85636")).toBe("Terracota Queimado");
    expect(resolveColorName("#7F9A86")).toBe("Verde Sálvia");
    expect(resolveColorName("#6E1F32")).toBe("Vinho Borgonha");
    expect(resolveColorName("#1C2B4A")).toBe("Azul Marinho");
    expect(resolveColorName("#F8F5EE")).toBe("Off-White");
    expect(resolveColorName("#171719")).toBe("Preto Intenso");
  });

  it("nomeia corretamente cores vivas/neon de evitar (#00FF00 como Verde e #FFD700 como Amarelo/Dourado)", () => {
    const neonGreen = resolveColorName("#00FF00");
    expect(neonGreen).toMatch(/Verde/i);
    expect(neonGreen).not.toMatch(/Amarelo/i);

    const goldYellow = resolveColorName("#FFD700");
    expect(goldYellow).toMatch(/Amarelo|Dourado|Ouro/i);

    const softSummerAvoidNames = [
      "#FF0000",
      "#00FF00",
      "#FFD700",
      "#FF1493",
    ].map((hex) => resolveColorName(hex));
    expect(new Set(softSummerAvoidNames).size).toBe(4);
    expect(resolveColorName("#FF0000")).toMatch(/Vermelho/i);
    expect(resolveColorName("#FF1493")).toMatch(/Pink|Rosa/i);
    expect(resolveColorName("#000000")).toMatch(/Preto/i);
  });

  it("aceita #RGB curto e degrada com segurança para hex inválido", () => {
    expect(resolveColorName("#fff")).toBe("Branco Puro");
    expect(resolveColorName("nao-e-cor")).toBe("Tom personalizado");
  });

  it("classifica corretamente Neutros, Pontos de cor, Claras e Profundas via L* e C*", () => {
    const offWhite = classifyColorByLab("#F7F4EC");
    expect(offWhite.isNeutral).toBe(true);
    expect(offWhite.isLight).toBe(true);
    expect(matchesPaletteFilter("#F7F4EC", "neutrals")).toBe(true);
    expect(matchesPaletteFilter("#F7F4EC", "light")).toBe(true);

    const coral = classifyColorByLab("#E8594E");
    expect(coral.isAccent).toBe(true);
    expect(matchesPaletteFilter("#E8594E", "accents")).toBe(true);
    expect(matchesPaletteFilter("#E8594E", "neutrals")).toBe(false);

    const burgundy = classifyColorByLab("#6D1E31");
    expect(burgundy.isDeep).toBe(true);
    expect(matchesPaletteFilter("#6D1E31", "deep")).toBe(true);
    expect(matchesPaletteFilter("#6D1E31", "light")).toBe(false);
    expect(matchesPaletteFilter("#6D1E31", "all")).toBe(true);
  });
});
