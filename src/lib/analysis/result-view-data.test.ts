import { describe, expect, it } from "vitest";
import {
  buildAnalysisResultViewProps,
  buildPaywallTeaser,
  extractDashboardSwatches,
} from "@/lib/analysis/result-view-data";
import { consultantChangeTarget } from "@/lib/ai/consultant-plan-schema";

const SAMPLE_PLAN = {
  assessment:
    "Sua leitura aponta harmonia quente e suave, valorizando o olhar com contraste moderado.",
  priorities: [
    {
      trait: "Olhar",
      action: "exaltar" as const,
      why: "Tons terrosos profundos destacam a íris sem pesar.",
      confidence: 0.85,
    },
    {
      trait: "Olheiras",
      action: "suavizar" as const,
      why: "Corretivo pêssego neutraliza o arroxeado abaixo dos olhos.",
      confidence: 0.78,
    },
    {
      trait: "Subtom",
      action: "manter" as const,
      why: "Base quente neutra preserva o viço natural da pele.",
      confidence: 0.82,
    },
  ],
  changes: [
    {
      id: "olhar-1",
      area: "olhar" as const,
      suggestion: "Esfume marrom café rente aos cílios superiores.",
      colors: ["#5C3A21", "#C68642"],
      do: "Usar delineado marrom macio no canto externo.",
      dont: "Evitar preto intenso muito marcado na linha d'água.",
    },
  ],
  seasonAlignment:
    "Outono Quente é a cartela medida; o plano reforça a temperatura dourada.",
  needsHumanReview: false,
};

function makeAnalysis(overrides?: Record<string, unknown>) {
  return {
    id: "an_1",
    userId: "u_1",
    status: "READY" as const,
    context: "trabalho",
    goals: ["harmonia", "roupas", "maquiagem"],
    intention: "Quero valorizar o olhar no trabalho",
    imagePath: "u_1/selfie.jpg",
    confidence: 0.84,
    undertoneLabel: "Quente dourado",
    seasonId: "warm_autumn",
    overrideSeasonId: null,
    features: null,
    photoQuality: null,
    recommendations: {
      useColors: ["#C85A32", "#8A6D3B", "#556B2F", "#D4A373"],
      avoidColors: ["#1C1C2E"],
      clothing: [
        { hex: "#C85A32", label: "Terracota", why: "Ilumina o rosto" },
        { hex: "#556B2F", label: "Oliva", garment: "vestido" },
      ],
      lipstick: [{ hex: "#B54A32", label: "Tijolo suave" }],
      eyeshadow: [{ hex: "#6F4E37", label: "Café quente" }],
      base: [{ hex: "#D6AE8A", label: "Bege dourado" }],
    },
    consultantPlan: SAMPLE_PLAN,
    season: {
      id: "warm_autumn",
      namePt: "Outono Quente",
      description: "Cartela rica em tons terrosos e dourados.",
      temperature: "warm",
    },
    overrideSeason: null,
    reviews: [],
    feedbackEvents: [],
    ...overrides,
  };
}

describe("buildAnalysisResultViewProps (P0-1)", () => {
  it("reconecta consultantPlan, vitrine de looks com GarmentPreview e aiChanges no FeedbackPanel", () => {
    const props = buildAnalysisResultViewProps({
      analysis: makeAnalysis(),
      isOwner: true,
      mode: "user",
    });

    expect(props.consultantPlan).toEqual(SAMPLE_PLAN);
    expect(props.looks.clothing).toHaveLength(2);
    expect(props.looks.clothing[0]).toMatchObject({
      hex: "#C85A32",
      garment: "camisa",
      garmentLabel: "Camisa",
      photoUrl: "/wardrobe/camisa.png",
    });
    expect(props.looks.clothing[1]).toMatchObject({
      hex: "#556B2F",
      garment: "vestido",
      garmentLabel: "Vestido",
      photoUrl: "/wardrobe/vestido.png",
    });
    expect(props.looks.lipstick).toHaveLength(1);
    expect(props.looks.eyeshadow).toHaveLength(1);
    expect(props.looks.base).toHaveLength(1);

    const hrefs = props.navItems.map((n) => n.href);
    expect(hrefs).toContain("#plano");
    expect(hrefs).toContain("#looks");
    expect(hrefs).toContain("#feedback");
    expect(hrefs.indexOf("#plano")).toBeLessThan(hrefs.indexOf("#feedback"));
    expect(hrefs.indexOf("#looks")).toBeLessThan(hrefs.indexOf("#feedback"));

    expect(props.feedback?.aiChanges).toEqual([
      {
        id: "olhar-1",
        label: "Esfume marrom café rente aos cílios superiores.",
        target: consultantChangeTarget("olhar-1"),
        hex: "#5C3A21",
      },
    ]);
  });

  it("ignora consultantPlan inválido sem quebrar o builder", () => {
    const props = buildAnalysisResultViewProps({
      analysis: makeAnalysis({ consultantPlan: { invalido: true } }),
      isOwner: true,
      mode: "user",
    });

    expect(props.consultantPlan).toBeNull();
    expect(props.navItems.map((n) => n.href)).not.toContain("#plano");
    expect(props.feedback?.aiChanges).toEqual([]);
  });

  it("deriva eixos e explicação coerentes com Verão Suave quando a consultora reclassifica análise preliminar quente (QA-FIX-1)", () => {
    const props = buildAnalysisResultViewProps({
      analysis: makeAnalysis({
        status: "APPROVED",
        seasonId: "true_spring",
        overrideSeasonId: "soft_summer",
        undertoneLabel: "frio (revisado)",
        features: {
          featureSchemaVersion: 1,
          lab: { L: 62, a: 15, b: 22 },
          labUndertone: { L: 62, a: 15, b: 22 },
          labHair: { L: 28, a: 8, b: 14 },
          labEyes: { L: 32, a: 7, b: 10 },
          temperatureScore: 16,
          valueScore: 62,
          chromaScore: 26,
          contrastScore: 34,
          contrastSource: "skin_hair",
          skinPixelRatio: 0.16,
          sampleCount: 1200,
          detectorProvider: "heuristic",
          faceBox: { x: 0.2, y: 0.15, width: 0.5, height: 0.55, score: 0.9 },
          roiLabs: [],
        },
        season: {
          id: "true_spring",
          namePt: "Primavera Verdadeira",
          description: "Quente e viva.",
          temperature: "warm",
        },
        overrideSeason: {
          id: "soft_summer",
          namePt: "Verão Suave",
          description: "Frio e suave. Tons acinzentados, opacos e sofisticados.",
          temperature: "cool",
        },
        recommendations: {
          useColors: ["#8D99AE", "#B8C0CC"],
          avoidColors: ["#FF0000", "#00FF00", "#FFD700", "#ffd700", "#FF1493"],
        },
      }),
      isOwner: true,
      mode: "user",
    });

    expect(props.seasonName).toBe("Verão Suave");
    expect(props.undertoneLabel).toBe("frio");
    expect(props.avoidColors).toEqual([
      "#FF0000",
      "#00FF00",
      "#FFD700",
      "#FF1493",
    ]);

    expect(props.evaluation).not.toBeNull();
    expect(props.evaluation?.why).toContain("Verão Suave");
    expect(props.evaluation?.why).toContain("subtom frio");
    expect(props.evaluation?.why).not.toContain("subtom quente");
    expect(props.evaluation?.why).not.toContain("croma brilhante");

    const axisMap = Object.fromEntries(
      (props.evaluation?.axes || []).map((a) => [a.id, a.value]),
    );
    expect(axisMap).toEqual({
      temperature: "frio",
      value: "médio",
      chroma: "suave (baixa saturação)",
      contrast: "baixo",
    });
  });

  it("mantém coerência dos 4 eixos mesmo sem features preliminares quando rec.evaluation antigo contradiz a estação final", () => {
    const props = buildAnalysisResultViewProps({
      analysis: makeAnalysis({
        status: "APPROVED",
        features: null,
        undertoneLabel: "quente (revisado)",
        overrideSeasonId: "soft_summer",
        overrideSeason: {
          id: "soft_summer",
          namePt: "Verão Suave",
          description: "Frio e suave.",
          temperature: "cool",
        },
        recommendations: {
          useColors: ["#8D99AE"],
          avoidColors: ["#FFD700"],
          evaluation: {
            why: "Outono Quente combina com subtom quente, valor médio, croma brilhante e contraste alto.",
            axes: [
              { id: "temperature", label: "Temperatura", value: "quente" },
              { id: "value", label: "Valor", value: "médio" },
              { id: "chroma", label: "Croma", value: "brilhante" },
              { id: "contrast", label: "Contraste", value: "alto" },
            ],
          },
        },
      }),
      isOwner: true,
      mode: "user",
    });

    expect(props.undertoneLabel).toBe("frio");
    expect(props.evaluation?.why).toContain("Verão Suave");
    expect(props.evaluation?.why).toContain("subtom frio");
    expect(
      props.evaluation?.axes.find((a) => a.id === "temperature")?.value,
    ).toBe("frio");
  });
});

describe("buildPaywallTeaser (P0-2)", () => {
  it("expõe no máximo 2 cores reais de useColors + 10 blocos bloqueados sem revelar estação", () => {
    const teaser = buildPaywallTeaser({
      recommendations: {
        useColors: ["#C85A32", "#c85a32", "#8A6D3B", "#556B2F", "#D4A373"],
      },
      confidence: 0.84,
      undertoneLabel: "Quente dourado",
    });

    expect(teaser.sampleColors).toEqual(["#C85A32", "#8A6D3B"]);
    expect(teaser.lockedCount).toBe(10);
    expect(teaser.undertoneSummary).toBe("Quente dourado");
    expect(teaser.confidenceBand).toBe("alta");
    expect(teaser.confidencePercent).toBeGreaterThan(0);
    expect(JSON.stringify(teaser)).not.toContain("#556B2F");
    expect(JSON.stringify(teaser)).not.toContain("Outono");
  });

  it("funciona com recommendations vazio e sem confidence", () => {
    const teaser = buildPaywallTeaser({
      recommendations: null,
      confidence: null,
      undertoneLabel: null,
    });

    expect(teaser).toEqual({
      sampleColors: [],
      lockedCount: 10,
      confidencePercent: null,
      confidenceBand: null,
      undertoneSummary: null,
    });
  });
});

describe("extractDashboardSwatches (P1-2)", () => {
  it("extrai até 5 cores reais de recommendations ou fallback de season.useColors", () => {
    expect(
      extractDashboardSwatches(
        {
          useColors: [
            "#C85A32",
            "#c85a32",
            "#8A6D3B",
            "#556B2F",
            "#D4A373",
            "#A45B32",
            "#6D1E31",
          ],
        },
        ["#000000"],
      ),
    ).toEqual(["#C85A32", "#8A6D3B", "#556B2F", "#D4A373", "#A45B32"]);

    expect(
      extractDashboardSwatches(null, ["#1B2B4B", "#B62246", "invalido"]),
    ).toEqual(["#1B2B4B", "#B62246"]);
  });
});
