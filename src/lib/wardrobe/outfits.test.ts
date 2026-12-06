import { describe, expect, it } from "vitest";
import { SEASON_PALETTES } from "../../../data/palettes/seasons";
import { SEASON_NEUTRALS } from "../../../data/wardrobe/season-neutrals";
import { deltaE76, hexToLab } from "@/lib/color/cielab";
import type { SeasonDefinition } from "@/lib/color/types";
import {
  AVOID_DELTA_E,
  buildOutfits,
  chromaBandFromAxes,
  contrastBandFromAxes,
  occasionFromLabel,
  OCCASIONS,
  VIVID_ACCENT_CHROMA,
  type BuildOutfitsInput,
} from "./outfits";

const inputFor = (
  season: SeasonDefinition,
  extra: Partial<BuildOutfitsInput> = {},
): BuildOutfitsInput => ({
  seasonId: season.id,
  paletteUse: season.useColors.map((hex) => ({ hex })),
  clothing: season.clothing,
  avoidColors: season.avoidColors,
  axes: null,
  lipstick: season.lipstick,
  eyeshadow: season.eyeshadow,
  base: season.base,
  ...extra,
});

const season = (id: string) => SEASON_PALETTES.find((s) => s.id === id)!;
const L = (hex: string) => hexToLab(hex).L;
const near = (a: string, b: string) => deltaE76(hexToLab(a), hexToLab(b));

describe("buildOutfits — 12 estações", () => {
  it.each(SEASON_PALETTES.map((s) => [s.id, s] as const))(
    "%s: 2 looks por ocasião, rosto sempre 'Usar' e nada perto de 'Evitar'",
    (_id, s) => {
      const { looks } = buildOutfits(inputFor(s));
      const useHexes = new Set(
        [...s.useColors, ...s.clothing.map((c) => c.hex)].map((h) =>
          h.toUpperCase(),
        ),
      );
      for (const occasion of OCCASIONS) {
        const ofOccasion = looks.filter((l) => l.occasion === occasion);
        expect(ofOccasion).toHaveLength(2);
        const pairs = ofOccasion.map((l) => {
          const face = l.pieces.find((p) => p.role === "face")!;
          const base = l.pieces.find((p) => p.role === "base")!;
          return `${face.hex}|${base.hex}`;
        });
        expect(new Set(pairs).size).toBe(2);
      }
      for (const look of looks) {
        const face = look.pieces.find((p) => p.role === "face")!;
        expect(useHexes.has(face.hex)).toBe(true);
        for (const piece of look.pieces) {
          for (const avoid of s.avoidColors) {
            expect(near(piece.hex, avoid)).toBeGreaterThanOrEqual(
              AVOID_DELTA_E,
            );
          }
        }
        const { face: f, base: b, accent: a } = look.proportion;
        expect(f + b + a).toBe(100);
        expect(look.why.length).toBeGreaterThan(20);
        expect(look.makeup.lipstick).not.toBeNull();
        expect(look.metal).not.toBeNull();
      }
    },
  );

  it("neutros curados: claro→profundo e longe das cores 'Evitar'", () => {
    for (const s of SEASON_PALETTES) {
      const neutrals = SEASON_NEUTRALS[s.id];
      expect(neutrals, s.id).toHaveLength(3);
      expect(L(neutrals![0]!.hex), s.id).toBeGreaterThanOrEqual(85);
      expect(L(neutrals![0]!.hex)).toBeGreaterThan(L(neutrals![2]!.hex));
      for (const n of neutrals!) {
        for (const avoid of s.avoidColors) {
          expect(
            near(n.hex, avoid),
            `${s.id} ${n.label}`,
          ).toBeGreaterThanOrEqual(AVOID_DELTA_E);
        }
      }
    }
  });

  it("é determinístico", () => {
    const s = season("true_autumn");
    expect(buildOutfits(inputFor(s))).toEqual(buildOutfits(inputFor(s)));
  });
});

describe("regras de combinação", () => {
  const avgDl = (contrast: string) => {
    const s = season("true_summer");
    const { looks } = buildOutfits(
      inputFor(s, { axes: [{ id: "contrast", value: contrast }] }),
    );
    const dls = looks.map((l) => {
      const face = l.pieces.find((p) => p.role === "face")!;
      const base = l.pieces.find((p) => p.role === "base")!;
      return Math.abs(L(face.hex) - L(base.hex));
    });
    return dls.reduce((a, b) => a + b, 0) / dls.length;
  };

  it("contraste alto afasta rosto e base em luz; baixo aproxima (tom sobre tom)", () => {
    expect(avgDl("alto")).toBeGreaterThan(avgDl("médio"));
    expect(avgDl("médio")).toBeGreaterThan(avgDl("baixo"));
  });

  it("croma brilhante escolhe detalhe mais saturado que croma suave", () => {
    const s = season("true_spring");
    const accentChroma = (value: string) => {
      const { looks } = buildOutfits(
        inputFor(s, { axes: [{ id: "chroma", value }] }),
      );
      const cs = looks.map((l) => {
        const lab = hexToLab(l.pieces.find((p) => p.role === "accent")!.hex);
        return Math.hypot(lab.a, lab.b);
      });
      return cs.reduce((a, b) => a + b, 0) / cs.length;
    };
    expect(accentChroma("brilhante")).toBeGreaterThan(accentChroma("suave"));
  });

  it("lê eixos da análise e cai para o padrão da estação", () => {
    expect(
      contrastBandFromAxes([{ id: "contrast", value: "alto" }], "soft_summer"),
    ).toBe("high");
    expect(contrastBandFromAxes(null, "soft_summer")).toBe("low");
    expect(contrastBandFromAxes(null, null)).toBe("medium");
    expect(
      chromaBandFromAxes(
        [{ id: "chroma", value: "suave (baixa saturação)" }],
        null,
      ),
    ).toBe("soft");
    expect(chromaBandFromAxes(null, "bright_winter")).toBe("bright");
    expect(occasionFromLabel("Trabalho")).toBe("trabalho");
    expect(occasionFromLabel("Noite")).toBe("noite");
    expect(occasionFromLabel(null)).toBe("casual");
  });

  it("noite usa batom mais profundo que o dia", () => {
    const { looks } = buildOutfits(inputFor(season("bright_winter")));
    const lip = (o: string) =>
      L(looks.find((l) => l.occasion === o)!.makeup.lipstick!.hex);
    expect(lip("noite")).toBeLessThan(lip("trabalho"));
  });

  it("nomes da cartela em todas as ocasiões, sem 'Blush' repetido e sem maiúscula no meio", () => {
    const { looks, kit } = buildOutfits(
      inputFor(season("light_spring"), {
        // como chega do servidor: roupas filtradas pela ocasião da análise
        clothing: season("light_spring").clothing.filter((c) =>
          c.context?.includes("casual"),
        ),
      }),
    );
    const names = looks.flatMap((l) => l.pieces.map((p) => p.name));
    expect(names).toContain("Rosa chá");
    expect(names.some((n) => /frio/i.test(n))).toBe(false);
    expect(kit.blush!.name).toBe("Pêssego");
    for (const n of names)
      expect(n.slice(1)).toBe(n.slice(1).toLocaleLowerCase("pt-BR"));
  });

  it("cartela suave: detalhe forte só aparece como peça pequena e a frase diz isso", () => {
    const { looks } = buildOutfits(inputFor(season("true_summer")));
    for (const look of looks) {
      const accent = look.pieces.find((p) => p.role === "accent")!;
      const lab = hexToLab(accent.hex);
      if (Math.hypot(lab.a, lab.b) >= VIVID_ACCENT_CHROMA) {
        expect(look.why).toMatch(/peça pequena/);
      } else {
        expect(look.why).not.toMatch(/ponto de cor vivo/);
      }
    }
  });

  it("frase explica o look em inglês quando locale=en", () => {
    const { looks } = buildOutfits(
      inputFor(season("deep_winter"), { locale: "en" }),
    );
    expect(looks[0]!.title).toBe("Polished meeting");
    expect(looks[0]!.why).toMatch(/contrast|palette/i);
  });
});

describe("look do plano personalizado", () => {
  const s = season("true_autumn");
  const change = (area: string, colors: string[], id = `${area}-1`) => ({
    id,
    area,
    suggestion: `Sugestão ${area}`,
    colors,
    do: "Faça",
    dont: "Evite",
  });

  it("fica em 1º com as cores do plano e anexa batom/acessório", () => {
    const { looks, defaultOccasion } = buildOutfits(
      inputFor(s, {
        contextLabel: "Noite",
        planChanges: [
          change("olhar", ["#123456"]),
          change("roupa", ["#BC6C25", "#4E3524"]),
          change("batom", ["#6F1D1B"]),
          change("acessorio", ["#C9A03C"]),
        ],
      }),
    );
    const first = looks[0]!;
    expect(defaultOccasion).toBe("noite");
    expect(first.source).toBe("plan");
    expect(first.occasion).toBe("noite");
    expect(first.id).toBe("look:plan:roupa-1");
    expect(first.pieces.find((p) => p.role === "face")!.hex).toBe("#BC6C25");
    expect(first.pieces.find((p) => p.role === "base")!.hex).toBe("#4E3524");
    expect(first.makeup.lipstick).toEqual({
      hex: "#6F1D1B",
      name: "Vinho quente", // nome da cartela, não do dicionário genérico
    });
    expect(first.plan!.extras.map((e) => e.area)).toEqual([
      "batom",
      "acessorio",
    ]);
    expect(looks.filter((l) => l.source === "plan")).toHaveLength(1);
  });

  it("sem plano ou sem cores de roupa não cria look do plano", () => {
    expect(
      buildOutfits(inputFor(s)).looks.some((l) => l.source === "plan"),
    ).toBe(false);
    expect(
      buildOutfits(
        inputFor(s, { planChanges: [change("roupa", [])] }),
      ).looks.some((l) => l.source === "plan"),
    ).toBe(false);
  });

  it("sem cores 'Usar' não monta looks automáticos", () => {
    const { looks } = buildOutfits({
      ...inputFor(s),
      paletteUse: [],
      clothing: [],
    });
    expect(looks).toHaveLength(0);
  });
});
