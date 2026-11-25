import { getSeasonById } from "@/lib/color/recommendations";
import {
  contrastBandLabel,
  SISTER_SEASONS,
  type ContrastBand,
} from "@/lib/color/season-knowledge";
import type { EvaluationOpinion } from "@/lib/knowledge/types";

const TEMP_PT = { warm: "quente", cool: "frio" } as const;
const VALUE_PT = {
  light: "claro",
  medium: "médio",
  deep: "profundo",
} as const;
const CHROMA_PT = {
  bright: "brilhante",
  soft: "suave",
  muted: "suave (baixa saturação)",
} as const;

/** Faixas de contraste coerentes com cada uma das 12 estações (1º item = padrão). */
const SEASON_CONTRAST_BANDS: Record<string, readonly ContrastBand[]> = {
  bright_spring: ["high", "medium"],
  true_spring: ["medium", "high"],
  light_spring: ["low", "medium"],
  light_summer: ["low", "medium"],
  true_summer: ["medium", "low"],
  soft_summer: ["low", "medium"],
  soft_autumn: ["low", "medium"],
  true_autumn: ["medium", "low"],
  deep_autumn: ["medium", "high"],
  bright_winter: ["high"],
  true_winter: ["high", "medium"],
  deep_winter: ["high", "medium"],
};

export type EvaluationAxisView = {
  id: string;
  label: string;
  value: string;
  hint?: string;
  uncertain?: boolean;
};

export type EvaluationCheckView = {
  id: string;
  label: string;
  pass: boolean;
  note: string;
};

export type EvaluationView = {
  rubricVersion: string;
  why: string;
  axes: EvaluationAxisView[];
  checks: EvaluationCheckView[];
  reviewReasons: string[];
  needsReview: boolean;
};

function resolveCoherentContrast(
  seasonId: string,
  measuredContrast?: ContrastBand,
): ContrastBand {
  const allowed = SEASON_CONTRAST_BANDS[seasonId];
  if (!allowed || allowed.length === 0) {
    return measuredContrast ?? "medium";
  }
  if (measuredContrast && allowed.includes(measuredContrast)) {
    return measuredContrast;
  }
  return allowed[0];
}

/**
 * Constrói uma explicação dos 4 eixos 100% coerente com a estação exibida
 * quando não há medição preliminar compatível (ex.: após reclassificação pela consultora).
 */
export function buildSeasonCoherentEvaluation(input: {
  seasonId: string;
  seasonName?: string;
  measuredContrast?: ContrastBand;
  rubricVersion?: string;
  checks?: EvaluationCheckView[];
  reviewReasons?: string[];
  needsReview?: boolean;
}): EvaluationView | null {
  const seasonDef = getSeasonById(input.seasonId);
  if (!seasonDef) return null;

  const displayName = input.seasonName || seasonDef.namePt;
  const temp = TEMP_PT[seasonDef.temperature];
  const value = VALUE_PT[seasonDef.value];
  const chroma = CHROMA_PT[seasonDef.chroma];
  const contrast = contrastBandLabel(
    resolveCoherentContrast(seasonDef.id, input.measuredContrast),
  );

  const parts = [
    `${displayName} combina com subtom ${temp}, valor ${value}, croma ${chroma} e contraste ${contrast} entre pele, cabelo e olhos.`,
  ];
  const sisterId = SISTER_SEASONS[seasonDef.id];
  const sisterName = sisterId ? getSeasonById(sisterId)?.namePt : undefined;
  if (sisterName) {
    parts.push(
      `Cartela irmã: ${sisterName} — mesma família, temperatura oposta. Não substitui a sua.`,
    );
  }

  return {
    rubricVersion: input.rubricVersion || "1.0.0",
    why: parts.join(" "),
    axes: [
      { id: "temperature", label: "Temperatura", value: temp },
      { id: "value", label: "Valor", value },
      { id: "chroma", label: "Croma", value: chroma },
      { id: "contrast", label: "Contraste", value: contrast },
    ],
    checks: input.checks || [],
    reviewReasons: input.reviewReasons || [],
    needsReview: Boolean(input.needsReview),
  };
}

export function presentEvaluation(
  opinion: EvaluationOpinion,
  seasonName: string,
  seasonId: string,
): EvaluationView {
  const { axes } = opinion;
  const seasonDef = getSeasonById(seasonId);

  const tempDiverges = Boolean(
    seasonDef && axes.temperature !== seasonDef.temperature,
  );
  const effectiveTemperature = seasonDef?.temperature ?? axes.temperature;
  const effectiveValue = seasonDef?.value ?? axes.value;
  const effectiveChroma = seasonDef?.chroma ?? axes.chroma;
  const effectiveContrast = resolveCoherentContrast(seasonId, axes.contrast);

  const temp = TEMP_PT[effectiveTemperature];
  const value = VALUE_PT[effectiveValue];
  const chroma = CHROMA_PT[effectiveChroma];
  const contrast = contrastBandLabel(effectiveContrast);

  const showTempNudge = !tempDiverges && axes.tempNudged;
  const showTempAmbiguous = !tempDiverges && axes.temperatureAmbiguous;

  const parts = [
    `${seasonName} combina com subtom ${temp}, valor ${value}, croma ${chroma} e contraste ${contrast} entre pele, cabelo e olhos.`,
  ];
  if (showTempNudge) {
    parts.push(
      "A luz da foto aquecia a pele; o cabelo mais escuro/frio corrigiu a leitura de temperatura.",
    );
  }
  if (showTempAmbiguous) {
    parts.push("O subtom ficou próximo do neutro — a cartela usa também valor e contraste.");
  }
  const sisterId = SISTER_SEASONS[seasonId];
  const sisterName = sisterId ? getSeasonById(sisterId)?.namePt : undefined;
  if (sisterName) {
    parts.push(
      `Cartela irmã: ${sisterName} — mesma família, temperatura oposta. Não substitui a sua.`,
    );
  }

  return {
    rubricVersion: opinion.rubricVersion,
    why: parts.join(" "),
    axes: [
      {
        id: "temperature",
        label: "Temperatura",
        value: temp,
        uncertain: showTempAmbiguous,
        hint: showTempNudge
          ? "Ajustada com cabelo — a luz da foto aquecia a pele."
          : showTempAmbiguous
            ? "Subtom próximo do neutro."
            : undefined,
      },
      { id: "value", label: "Valor", value: value },
      { id: "chroma", label: "Croma", value: chroma },
      { id: "contrast", label: "Contraste", value: contrast },
    ],
    checks: opinion.checks.map((c) => ({
      id: c.id,
      label: c.label,
      pass: c.pass,
      note: c.note,
    })),
    reviewReasons: opinion.reviewReasons,
    needsReview: opinion.needsReview,
  };
}

export function decideAnalysisStatus(input: {
  classifierNeedsReview: boolean;
  rubricNeedsReview: boolean;
}): "NEEDS_REVIEW" | "READY" {
  if (input.classifierNeedsReview || input.rubricNeedsReview) {
    return "NEEDS_REVIEW";
  }
  return "READY";
}
