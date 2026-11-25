import { deltaE76, hexToLab, median, rgbToLab } from "./cielab";
import { normalizeHex, resolveColorName } from "./color-names";
import type { LabColor } from "./types";

export type MatchCategory = "clothing" | "lipstick";

export type MatchVerdict = "excellent" | "detail" | "replace";

export type PaletteCandidate = {
  hex: string;
  label?: string;
};

export type DiskSampleFailureReason =
  | "out_of_bounds"
  | "transparent"
  | "non_uniform";

export type DiskSampleResult =
  | {
      ok: true;
      lab: LabColor;
      hex: string;
      radius: number;
      sampleCount: number;
      p90DeltaE: number;
      lSpread: number;
    }
  | {
      ok: false;
      reason: DiskSampleFailureReason;
      message: string;
    };

export type MatchEvaluationResult =
  | {
      ok: true;
      verdict: MatchVerdict;
      title: string;
      guidance: string;
      sampledHex: string;
      matchedHex: string;
      matchedName: string;
      matchedSourceLabel: string;
      distance: number;
      category: MatchCategory;
      lightDisclaimer: string;
    }
  | {
      ok: false;
      reason: "no_palette";
      message: string;
    };

export const BAD_SAMPLE_MESSAGE =
  "Essa área tem sombra, brilho ou mais de uma cor. Escolha um ponto mais uniforme.";

export const LIGHT_DISCLAIMER =
  "A luz da foto e o acabamento podem mudar a aparência da cor.";

export const MATCH_EXCELLENT_MAX_DE = 12;
export const MATCH_DETAIL_MAX_DE = 24;
export const SAMPLE_MAX_P90_DE = 12;
export const SAMPLE_MAX_L_SPREAD = 28;
export const SAMPLE_MAX_TRANSPARENT_RATIO = 0.1;

/** Raio proporcional do disco de amostragem: clamp(4, round(1.5% do lado menor), 24). */
export function computeSampleRadius(width: number, height: number): number {
  const minSide = Math.min(width, height);
  return Math.max(4, Math.min(24, Math.round(minSide * 0.015)));
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = (sorted.length - 1) * p;
  const low = Math.floor(idx);
  const high = Math.ceil(idx);
  if (low === high) return sorted[low]!;
  return sorted[low]! + (sorted[high]! - sorted[low]!) * (idx - low);
}

function rgbChannelToHex(v: number): string {
  return Math.max(0, Math.min(255, Math.round(v)))
    .toString(16)
    .padStart(2, "0")
    .toUpperCase();
}

/**
 * Amostra um disco em torno de (cx, cy) sobre um buffer RGBA, calculando mediana
 * em CIELAB e rejeitando bordas, transparência excessiva, sombras duras, reflexos
 * ou áreas estampadas/irregulares.
 */
export function sampleDiskFromRgba(input: {
  data: Uint8ClampedArray;
  width: number;
  height: number;
  cx: number;
  cy: number;
  radius?: number;
}): DiskSampleResult {
  const { data, width, height } = input;
  const cx = Math.round(input.cx);
  const cy = Math.round(input.cy);
  const radius = input.radius ?? computeSampleRadius(width, height);

  if (
    width <= 0 ||
    height <= 0 ||
    cx - radius < 0 ||
    cy - radius < 0 ||
    cx + radius >= width ||
    cy + radius >= height
  ) {
    return {
      ok: false,
      reason: "out_of_bounds",
      message: BAD_SAMPLE_MESSAGE,
    };
  }

  const rSq = radius * radius;
  let totalPixels = 0;
  let transparentPixels = 0;

  const labs: LabColor[] = [];
  const lValues: number[] = [];
  const aValues: number[] = [];
  const bValues: number[] = [];
  const rValues: number[] = [];
  const gValues: number[] = [];
  const blValues: number[] = [];

  for (let y = cy - radius; y <= cy + radius; y += 1) {
    const dy = y - cy;
    for (let x = cx - radius; x <= cx + radius; x += 1) {
      const dx = x - cx;
      if (dx * dx + dy * dy > rSq) continue;
      totalPixels += 1;

      const offset = (y * width + x) * 4;
      const alpha = data[offset + 3] ?? 0;
      if (alpha < 250) {
        transparentPixels += 1;
        continue;
      }

      const r = data[offset] ?? 0;
      const g = data[offset + 1] ?? 0;
      const b = data[offset + 2] ?? 0;
      const lab = rgbToLab(r, g, b);

      labs.push(lab);
      lValues.push(lab.L);
      aValues.push(lab.a);
      bValues.push(lab.b);
      rValues.push(r);
      gValues.push(g);
      blValues.push(b);
    }
  }

  if (
    totalPixels === 0 ||
    transparentPixels / totalPixels > SAMPLE_MAX_TRANSPARENT_RATIO ||
    labs.length === 0
  ) {
    return {
      ok: false,
      reason: "transparent",
      message: BAD_SAMPLE_MESSAGE,
    };
  }

  const medianLab: LabColor = {
    L: median(lValues),
    a: median(aValues),
    b: median(bValues),
  };

  const distances = labs
    .map((lab) => deltaE76(lab, medianLab))
    .sort((x, y) => x - y);
  const sortedL = [...lValues].sort((x, y) => x - y);

  const p90DeltaE = percentile(distances, 0.9);
  const lSpread = percentile(sortedL, 0.9) - percentile(sortedL, 0.1);

  if (p90DeltaE > SAMPLE_MAX_P90_DE || lSpread > SAMPLE_MAX_L_SPREAD) {
    return {
      ok: false,
      reason: "non_uniform",
      message: BAD_SAMPLE_MESSAGE,
    };
  }

  const sampledHex = `#${rgbChannelToHex(median(rValues))}${rgbChannelToHex(median(gValues))}${rgbChannelToHex(median(blValues))}`;

  return {
    ok: true,
    lab: medianLab,
    hex: sampledHex,
    radius,
    sampleCount: labs.length,
    p90DeltaE,
    lSpread,
  };
}

/**
 * Identifica iluminação extrema (foto quase inteira recortada no escuro ou estourada
 * no branco), preservando amostras escuras uniformes como válidas.
 */
export function detectExtremeLighting(input: {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}): { poorLighting: boolean } {
  const { data, width, height } = input;
  if (width <= 0 || height <= 0) return { poorLighting: false };

  const step = Math.max(1, Math.floor(Math.sqrt((width * height) / 900)));
  let total = 0;
  let clippedDark = 0;
  let clippedBright = 0;

  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      const offset = (y * width + x) * 4;
      if ((data[offset + 3] ?? 0) < 250) continue;
      total += 1;
      const r = data[offset] ?? 0;
      const g = data[offset + 1] ?? 0;
      const b = data[offset + 2] ?? 0;
      const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      if (luma < 18) clippedDark += 1;
      else if (luma > 246) clippedBright += 1;
    }
  }

  if (total === 0) return { poorLighting: false };
  const darkRatio = clippedDark / total;
  const brightRatio = clippedBright / total;
  return { poorLighting: darkRatio > 0.75 || brightRatio > 0.75 };
}

function buildEligibleCandidates(
  raw: PaletteCandidate[],
  avoidSet: Set<string>,
): Array<{ hex: string; name: string; lab: LabColor }> {
  const seen = new Set<string>();
  const out: Array<{ hex: string; name: string; lab: LabColor }> = [];
  for (const item of raw) {
    const norm = normalizeHex(item.hex);
    if (!norm || avoidSet.has(norm) || seen.has(norm)) continue;
    seen.add(norm);
    out.push({
      hex: norm,
      name: resolveColorName(norm, item.label),
      lab: hexToLab(norm),
    });
  }
  return out;
}

/**
 * Compara a cor amostrada com a cartela liberada (roupas ou batons),
 * nunca sugerindo cores da lista de evitar e retornando linguagem consultiva
 * sem números técnicos para a cliente.
 */
export function evaluateColorMatch(input: {
  sampledLab: LabColor;
  sampledHex: string;
  category: MatchCategory;
  useColors: PaletteCandidate[];
  lipstickColors?: PaletteCandidate[];
  avoidColors?: string[];
}): MatchEvaluationResult {
  const avoidSet = new Set<string>();
  for (const hex of input.avoidColors || []) {
    const norm = normalizeHex(hex);
    if (norm) avoidSet.add(norm);
  }

  const eligibleLipsticks =
    input.category === "lipstick"
      ? buildEligibleCandidates(input.lipstickColors || [], avoidSet)
      : [];
  const eligibleUse = buildEligibleCandidates(input.useColors || [], avoidSet);

  const usedFallbackForLipstick =
    input.category === "lipstick" && eligibleLipsticks.length === 0;
  const pool =
    input.category === "lipstick" && eligibleLipsticks.length > 0
      ? eligibleLipsticks
      : eligibleUse;

  if (pool.length === 0) {
    return {
      ok: false,
      reason: "no_palette",
      message: "A comparação fica disponível quando sua cartela tiver cores.",
    };
  }

  let best = pool[0]!;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const candidate of pool) {
    const d = deltaE76(input.sampledLab, candidate.lab);
    // Empate preserva a ordem de curadoria (< estrito)
    if (d < bestDistance) {
      bestDistance = d;
      best = candidate;
    }
  }

  const matchedSourceLabel = usedFallbackForLipstick
    ? "Tom da sua cartela"
    : "Da sua cartela";

  if (bestDistance <= MATCH_EXCELLENT_MAX_DE) {
    return {
      ok: true,
      verdict: "excellent",
      title: "Harmonia excelente",
      guidance:
        input.category === "lipstick"
          ? "Esse tom conversa com a sua cartela. Experimente nos lábios em luz natural."
          : "Essa cor conversa com a sua cartela. Experimente perto do rosto.",
      sampledHex: normalizeHex(input.sampledHex) || input.sampledHex,
      matchedHex: best.hex,
      matchedName: best.name,
      matchedSourceLabel,
      distance: bestDistance,
      category: input.category,
      lightDisclaimer: LIGHT_DISCLAIMER,
    };
  }

  if (bestDistance <= MATCH_DETAIL_MAX_DE) {
    return {
      ok: true,
      verdict: "detail",
      title:
        input.category === "lipstick"
          ? "Funciona em detalhes"
          : "Funciona longe do rosto ou em detalhes",
      guidance:
        input.category === "lipstick"
          ? "Se quiser usar esse tom, experimente uma camada leve. Veja também um tom da sua cartela."
          : "Experimente na parte de baixo do look, em uma bolsa ou em um detalhe da estampa.",
      sampledHex: normalizeHex(input.sampledHex) || input.sampledHex,
      matchedHex: best.hex,
      matchedName: best.name,
      matchedSourceLabel,
      distance: bestDistance,
      category: input.category,
      lightDisclaimer: LIGHT_DISCLAIMER,
    };
  }

  return {
    ok: true,
    verdict: "replace",
    title: `Prefira substituir por ${best.name}`,
    guidance:
      input.category === "lipstick"
        ? "Para um efeito mais alinhado à sua cartela, experimente o tom indicado ao lado."
        : "Se quiser usar essa cor perto do rosto, experimente o tom da cartela que aparece ao lado.",
    sampledHex: normalizeHex(input.sampledHex) || input.sampledHex,
    matchedHex: best.hex,
    matchedName: best.name,
    matchedSourceLabel,
    distance: bestDistance,
    category: input.category,
    lightDisclaimer: LIGHT_DISCLAIMER,
  };
}
