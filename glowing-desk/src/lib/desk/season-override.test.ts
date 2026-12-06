import { describe, expect, it } from "vitest";
import {
  applySeasonOverride,
  undertoneHintForSeason,
  undertoneLabelForTemperature,
} from "./season-override";

const winter = {
  id: "deep_winter",
  namePt: "Inverno Profundo",
  temperature: "cool",
  description: "Contraste alto e frio.",
  useColors: ["#000000", "#FFFFFF"],
  avoidColors: ["#E8A050"],
  clothing: [{ hex: "#000000", label: "Preto" }],
  lipstick: [{ hex: "#8B0000", label: "Vinho" }],
  eyeshadow: [{ hex: "#333333", label: "Grafite" }],
  base: [{ hex: "#C8A080", label: "Bege frio" }],
};

const autumnRecs = {
  seasonId: "deep_autumn",
  seasonName: "Outono Profundo",
  description: "Quente e profundo.",
  undertoneHint: "Prefira metais dourados e tons terrosos/amarelados.",
  useColors: ["#8B4513"],
  avoidColors: ["#FF00FF"],
  rankedUse: [{ hex: "#8B4513", score: 0.9, why: "pele" }],
  rankedAvoid: [{ hex: "#FF00FF", score: 0.1, why: "pele" }],
  personalNote: "Cores ordenadas para a sua pele medida",
  coaching: { styleTips: ["terrosos"] },
  clothing: [{ hex: "#8B4513", label: "Caramelo" }],
  lipstick: [],
  eyeshadow: [],
  base: [{ hex: "#D2A070", label: "Bege quente" }],
  evaluation: { why: "medição", axes: [] },
  goals: ["harmonia", "roupas"],
};

describe("applySeasonOverride", () => {
  it("remove o ranking e os textos da estação antiga ao trocar de estação", () => {
    const next = applySeasonOverride(autumnRecs, winter, {
      predictedSeasonId: "deep_autumn",
      overrideSeasonId: null,
    });
    expect(next.rankedUse).toBeUndefined();
    expect(next.rankedAvoid).toBeUndefined();
    expect(next.personalNote).toBeUndefined();
    expect(next.coaching).toBeUndefined();
    expect(next.useColors).toEqual(winter.useColors);
    expect(next.avoidColors).toEqual(winter.avoidColors);
    expect(next.clothing).toEqual(winter.clothing);
    expect(next.base).toEqual(winter.base);
    expect(next.seasonId).toBe("deep_winter");
    expect(next.seasonName).toBe("Inverno Profundo");
    expect(next.description).toBe(winter.description);
    expect(next.undertoneHint).toContain("prateados");
  });

  it("mantém vazias as listas que o objetivo da cliente não pediu", () => {
    const next = applySeasonOverride(autumnRecs, winter, {
      predictedSeasonId: "deep_autumn",
      overrideSeasonId: null,
    });
    expect(next.lipstick).toEqual([]);
    expect(next.eyeshadow).toEqual([]);
  });

  it("preserva dados que não dependem da estação", () => {
    const next = applySeasonOverride(autumnRecs, winter, {
      predictedSeasonId: "deep_autumn",
      overrideSeasonId: null,
    });
    expect(next.evaluation).toEqual(autumnRecs.evaluation);
    expect(next.goals).toEqual(autumnRecs.goals);
  });

  it("não mexe em nada quando a consultora confirma a estação que já vale", () => {
    const sameAsPredicted = applySeasonOverride(
      autumnRecs,
      { ...winter, id: "deep_autumn" },
      { predictedSeasonId: "deep_autumn", overrideSeasonId: null },
    );
    expect(sameAsPredicted).toEqual(autumnRecs);

    const sameAsOverride = applySeasonOverride(autumnRecs, winter, {
      predictedSeasonId: "deep_autumn",
      overrideSeasonId: "deep_winter",
    });
    expect(sameAsOverride).toEqual(autumnRecs);
  });

  it("preenche as listas quando a análise ainda não tinha recomendações", () => {
    const next = applySeasonOverride(null, winter, {
      predictedSeasonId: null,
      overrideSeasonId: null,
    });
    expect(next.useColors).toEqual(winter.useColors);
    expect(next.lipstick).toEqual(winter.lipstick);
  });
});

describe("undertone", () => {
  it("mapeia temperatura para quente/frio", () => {
    expect(undertoneLabelForTemperature("warm")).toBe("quente");
    expect(undertoneLabelForTemperature("cool")).toBe("frio");
    expect(undertoneLabelForTemperature("Quente")).toBe("quente");
  });

  it("mantém a dica especial do Inverno Brilhante", () => {
    expect(
      undertoneHintForSeason({ id: "bright_winter", temperature: "cool" }),
    ).toContain("Metais mistos");
  });
});
