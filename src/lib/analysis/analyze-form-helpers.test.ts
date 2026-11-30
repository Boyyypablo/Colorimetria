import { describe, expect, it } from "vitest";
import {
  INTENTION_SUGGESTION_CHIPS,
  applyIntentionChip,
  classifyCameraFrame,
  classifyCameraLuminance,
} from "@/lib/analysis/analyze-form-helpers";

describe("analyze-form helpers (P1-3)", () => {
  it("classifica luminosidade baixa, adequada e excessiva", () => {
    expect(classifyCameraLuminance(42)).toEqual({
      level: "low",
      label: "Pouca luz — aproxime-se de uma janela",
    });
    expect(classifyCameraLuminance(135)).toEqual({
      level: "ok",
      label: "Luz adequada",
    });
    expect(classifyCameraLuminance(225)).toEqual({
      level: "high",
      label: "Luz excessiva — evite sol direto ou flash",
    });
  });

  it("detecta dominante amarelada sem penalizar pele quente em luz natural", () => {
    // Lâmpada quente interna (R e G muito acima de B)
    const warmLamp = classifyCameraFrame({ r: 192, g: 160, b: 112 });
    expect(warmLamp.level).toBe("warm_cast");
    expect(warmLamp.isWarmCast).toBe(true);

    // Pele quente em luz natural neutra (R-B moderado, G-B contido)
    const naturalWarmSkin = classifyCameraFrame({ r: 162, g: 132, b: 118 });
    expect(naturalWarmSkin.level).toBe("ok");
    expect(naturalWarmSkin.isWarmCast).toBe(false);

    // Suporte a inglês
    const lowEn = classifyCameraFrame({ r: 40, g: 38, b: 36 }, "en");
    expect(lowEn.level).toBe("low");
    expect(lowEn.label).toContain("window");
  });

  it("preenche intenção vazia e complementa sem duplicar com chips", () => {
    const first = INTENTION_SUGGESTION_CHIPS[0]!;
    const second = INTENTION_SUGGESTION_CHIPS[1]!;

    const afterFirst = applyIntentionChip("", first);
    expect(afterFirst).toBe(first);
    expect(afterFirst.length).toBeGreaterThanOrEqual(8);

    const afterDup = applyIntentionChip(afterFirst, first);
    expect(afterDup).toBe(afterFirst);

    const afterSecond = applyIntentionChip(afterFirst, second);
    expect(afterSecond).toBe(`${first}. ${second}`);
  });
});
