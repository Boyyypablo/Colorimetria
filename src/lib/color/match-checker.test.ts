import { describe, expect, it } from "vitest";
import { hexToLab, hexToRgb } from "@/lib/color/cielab";
import {
  BAD_SAMPLE_MESSAGE,
  computeSampleRadius,
  detectExtremeLighting,
  evaluateColorMatch,
  sampleDiskFromRgba,
} from "@/lib/color/match-checker";

function makeSolidBuffer(
  width: number,
  height: number,
  hex: string,
  alpha = 255,
): Uint8ClampedArray {
  const { r, g, b } = hexToRgb(hex);
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = r;
    data[i + 1] = g;
    data[i + 2] = b;
    data[i + 3] = alpha;
  }
  return data;
}

describe("match-checker (P2-1b)", () => {
  it("calcula raio proporcional com clamp [4, 24]", () => {
    expect(computeSampleRadius(100, 100)).toBe(4);
    expect(computeSampleRadius(800, 600)).toBe(9);
    expect(computeSampleRadius(3000, 2000)).toBe(24);
  });

  it("amostra corretamente área uniforme (incluindo tecido escuro fosco)", () => {
    const data = makeSolidBuffer(120, 120, "#283618");
    const sample = sampleDiskFromRgba({
      data,
      width: 120,
      height: 120,
      cx: 60,
      cy: 60,
    });

    expect(sample.ok).toBe(true);
    if (sample.ok) {
      expect(sample.hex).toBe("#283618");
      expect(sample.p90DeltaE).toBe(0);
      expect(sample.lSpread).toBe(0);
    }
  });

  it("rejeita toque muito próximo da borda (disco sai da foto)", () => {
    const data = makeSolidBuffer(100, 100, "#BC6C25");
    const sample = sampleDiskFromRgba({
      data,
      width: 100,
      height: 100,
      cx: 1,
      cy: 1,
    });

    expect(sample).toEqual({
      ok: false,
      reason: "out_of_bounds",
      message: BAD_SAMPLE_MESSAGE,
    });
  });

  it("rejeita área com mais de 10% transparente", () => {
    const data = makeSolidBuffer(100, 100, "#BC6C25", 0);
    const sample = sampleDiskFromRgba({
      data,
      width: 100,
      height: 100,
      cx: 50,
      cy: 50,
    });

    expect(sample).toEqual({
      ok: false,
      reason: "transparent",
      message: BAD_SAMPLE_MESSAGE,
    });
  });

  it("rejeita área estampada ou com sombra/reflexo forte (p90 > 12 ou spread L* > 28)", () => {
    const width = 120;
    const height = 120;
    const data = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const idx = (y * width + x) * 4;
        const bright = (x + y) % 2 === 0;
        data[idx] = bright ? 245 : 25;
        data[idx + 1] = bright ? 240 : 25;
        data[idx + 2] = bright ? 235 : 25;
        data[idx + 3] = 255;
      }
    }

    const sample = sampleDiskFromRgba({
      data,
      width,
      height,
      cx: 60,
      cy: 60,
    });

    expect(sample).toEqual({
      ok: false,
      reason: "non_uniform",
      message: BAD_SAMPLE_MESSAGE,
    });
  });

  it("detecta iluminação extrema em foto recortada no escuro ou estourada no branco", () => {
    expect(
      detectExtremeLighting({
        data: makeSolidBuffer(80, 80, "#050505"),
        width: 80,
        height: 80,
      }).poorLighting,
    ).toBe(true);

    expect(
      detectExtremeLighting({
        data: makeSolidBuffer(80, 80, "#FFFFFF"),
        width: 80,
        height: 80,
      }).poorLighting,
    ).toBe(true);

    expect(
      detectExtremeLighting({
        data: makeSolidBuffer(80, 80, "#606C38"),
        width: 80,
        height: 80,
      }).poorLighting,
    ).toBe(false);
  });

  it("classifica roupa nos 3 vereditos: excelente (<=12), detalhes (12..24) e substituir (>24)", () => {
    const useColors = [
      { hex: "#BC6C25", label: "Ferrugem" },
      { hex: "#606C38", label: "Verde musgo" },
    ];

    const excellent = evaluateColorMatch({
      sampledLab: hexToLab("#B86722"),
      sampledHex: "#B86722",
      category: "clothing",
      useColors,
    });
    expect(excellent.ok).toBe(true);
    if (excellent.ok) {
      expect(excellent.verdict).toBe("excellent");
      expect(excellent.title).toBe("Harmonia excelente");
      expect(excellent.matchedName).toBe("Ferrugem");
    }

    // ~17 ΔE de #BC6C25
    const detail = evaluateColorMatch({
      sampledLab: hexToLab("#D98E4E"),
      sampledHex: "#D98E4E",
      category: "clothing",
      useColors,
    });
    expect(detail.ok).toBe(true);
    if (detail.ok) {
      expect(detail.verdict).toBe("detail");
      expect(detail.title).toBe("Funciona longe do rosto ou em detalhes");
    }

    const replace = evaluateColorMatch({
      sampledLab: hexToLab("#00FFFF"),
      sampledHex: "#00FFFF",
      category: "clothing",
      useColors,
    });
    expect(replace.ok).toBe(true);
    if (replace.ok) {
      expect(replace.verdict).toBe("replace");
      expect(replace.title).toMatch(/^Prefira substituir por /);
    }
  });

  it("prioriza batons recomendados para categoria batom e usa fallback da cartela quando faltar", () => {
    const withLipsticks = evaluateColorMatch({
      sampledLab: hexToLab("#9E2C04"),
      sampledHex: "#9E2C04",
      category: "lipstick",
      useColors: [{ hex: "#606C38", label: "Verde musgo" }],
      lipstickColors: [{ hex: "#9C2A00", label: "Cobre queimado" }],
    });
    expect(withLipsticks.ok).toBe(true);
    if (withLipsticks.ok) {
      expect(withLipsticks.verdict).toBe("excellent");
      expect(withLipsticks.matchedName).toBe("Cobre queimado");
      expect(withLipsticks.matchedSourceLabel).toBe("Da sua cartela");
      expect(withLipsticks.guidance).toContain("lábios");
    }

    const withoutLipsticks = evaluateColorMatch({
      sampledLab: hexToLab("#D98E4E"),
      sampledHex: "#D98E4E",
      category: "lipstick",
      useColors: [{ hex: "#BC6C25", label: "Ferrugem" }],
      lipstickColors: [],
    });
    expect(withoutLipsticks.ok).toBe(true);
    if (withoutLipsticks.ok) {
      expect(withoutLipsticks.verdict).toBe("detail");
      expect(withoutLipsticks.title).toBe("Funciona em detalhes");
      expect(withoutLipsticks.matchedSourceLabel).toBe("Tom da sua cartela");
    }
  });

  it("nunca sugere uma cor presente em avoidColors mesmo se for idêntica à amostra", () => {
    const result = evaluateColorMatch({
      sampledLab: hexToLab("#00FF00"),
      sampledHex: "#00FF00",
      category: "clothing",
      useColors: [
        { hex: "#00FF00", label: "Verde Neon" },
        { hex: "#8D99AE", label: "Cinza-azulado" },
      ],
      avoidColors: ["#00ff00"],
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.matchedHex).toBe("#8D99AE");
      expect(result.matchedHex).not.toBe("#00FF00");
      expect(result.verdict).toBe("replace");
    }
  });
});
