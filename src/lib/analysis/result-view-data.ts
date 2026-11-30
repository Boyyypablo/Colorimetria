import { parseConsultantPlan } from "@/lib/ai/consultant";
import { consultantChangeTarget } from "@/lib/ai/consultant-plan-schema";
import { buildRecommendations, getSeasonById } from "@/lib/color/recommendations";
import { formatConfidence } from "@/lib/color/confidence";
import {
  ANALYSIS_GOAL_OPTIONS,
  parseAnalysisGoals,
  wantsSkinCorrection,
} from "@/lib/color/goals";
import { buildSkinCorrection } from "@/lib/color/skin-correction";
import type { SkinCorrectionBlock } from "@/lib/color/skin-correction";
import { evaluateWithRubric } from "@/lib/knowledge/evaluate";
import {
  buildSeasonCoherentEvaluation,
  presentEvaluation,
  type EvaluationView,
} from "@/lib/knowledge/explain";
import { contrastBandFromScore } from "@/lib/color/season-knowledge";
import type { ColorFeatures, PhotoQuality } from "@/lib/color/types";
import type {
  AnalysisResultViewProps,
  RecItem,
} from "@/components/analysis/AnalysisResultView";
import type { CareLiveSummary } from "@/components/analysis/ConsultantCareCard";
import type { AppCurrency, AppLocale } from "@/lib/i18n/locale";
import { publicPaymentsConfig } from "@/lib/payments/config";
import { attachGarments, wardrobePhotoUrl } from "@/lib/wardrobe/looks";
import {
  GARMENT_KINDS,
  GARMENT_LABEL,
  type GarmentKind,
} from "../../../data/wardrobe/garments";

const HEX_COLOR = /^#[0-9A-Fa-f]{6}$/;

export type PaywallTeaser = {
  sampleColors: string[];
  lockedCount: number;
  confidencePercent: number | null;
  confidenceBand: "baixa" | "moderada" | "alta" | null;
  undertoneSummary: string | null;
};

function isGarmentKind(value: string | undefined): value is GarmentKind {
  return Boolean(value && (GARMENT_KINDS as readonly string[]).includes(value));
}

function normalizeClothingLooks(
  items: RecItem[],
  contextKey: "trabalho" | "casual" | "noite",
): RecItem[] {
  if (items.length === 0) return [];
  const attached = attachGarments(
    items.map((item) => ({
      hex: item.hex,
      label: item.label,
      why: item.why,
    })),
    contextKey,
  );
  return items.map((item, idx) => {
    const fallback = attached[idx];
    const garment: GarmentKind = isGarmentKind(item.garment)
      ? item.garment
      : fallback.garment;
    return {
      ...item,
      garment,
      garmentLabel: item.garmentLabel || GARMENT_LABEL[garment],
      photoUrl: item.photoUrl || wardrobePhotoUrl(garment, item.hex),
    };
  });
}

/** Constrói prévia segura para o paywall sem expor o nome da estação ou cores bloqueadas. */
export function buildPaywallTeaser(input: {
  recommendations: unknown;
  confidence: number | null;
  undertoneLabel: string | null;
}): PaywallTeaser {
  const rec = input.recommendations as RecJson | null;
  const rawColors =
    rec?.useColors && rec.useColors.length > 0
      ? rec.useColors
      : (rec?.rankedUse || []).map((r) => r.hex);

  const seen = new Set<string>();
  const sampleColors: string[] = [];
  for (const hex of rawColors) {
    if (typeof hex !== "string") continue;
    const trimmed = hex.trim();
    if (!HEX_COLOR.test(trimmed)) continue;
    const key = trimmed.toUpperCase();
    if (seen.has(key)) continue;
    seen.add(key);
    sampleColors.push(trimmed);
    if (sampleColors.length >= 2) break;
  }

  const confidenceUi =
    input.confidence != null ? formatConfidence(input.confidence) : null;

  return {
    sampleColors,
    lockedCount: 10,
    confidencePercent: confidenceUi?.percent ?? null,
    confidenceBand: confidenceUi?.band ?? null,
    undertoneSummary: sanitizeUndertoneLabel(input.undertoneLabel),
  };
}

function sanitizeUndertoneLabel(
  raw: string | null | undefined,
  seasonTemperature?: string | null,
): string | null {
  const cleaned = raw
    ?.replace(/\s*\(revisado\)\s*/gi, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (seasonTemperature === "warm" || seasonTemperature === "cool") {
    if (!cleaned) {
      return seasonTemperature === "warm" ? "quente" : "frio";
    }
    const lower = cleaned.toLowerCase();
    if (seasonTemperature === "cool" && lower.includes("quente")) {
      return "frio";
    }
    if (seasonTemperature === "warm" && lower.includes("frio")) {
      return "quente";
    }
  }

  return cleaned || null;
}

function dedupeHexList(colors: string[] | undefined): string[] {
  if (!colors || colors.length === 0) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const hex of colors) {
    if (typeof hex !== "string") continue;
    const trimmed = hex.trim();
    if (!trimmed) continue;
    const key = trimmed.toUpperCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(trimmed);
  }
  return out;
}

/** Extrai até 5 cores reais de useColors para exibir nos cards liberados do dashboard. */
export function extractDashboardSwatches(
  recommendations: unknown,
  seasonUseColors?: unknown,
  limit = 5,
): string[] {
  const rec = recommendations as RecJson | null;
  const fromRanked = (rec?.rankedUse || []).map((r) => r.hex);
  const fromRec = rec?.useColors || [];
  const fromSeason = Array.isArray(seasonUseColors)
    ? seasonUseColors.filter((c): c is string => typeof c === "string")
    : [];

  const source =
    fromRanked.length > 0
      ? fromRanked
      : fromRec.length > 0
        ? fromRec
        : fromSeason;

  const seen = new Set<string>();
  const out: string[] = [];
  for (const hex of source) {
    if (typeof hex !== "string") continue;
    const trimmed = hex.trim();
    if (!HEX_COLOR.test(trimmed)) continue;
    const key = trimmed.toUpperCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(trimmed);
    if (out.length >= limit) break;
  }
  return out;
}

const contextLabel: Record<string, string> = {
  casual: "Casual",
  trabalho: "Trabalho",
  noite: "Noite",
};

type AnalysisRecord = {
  id: string;
  userId: string;
  status: "PENDING" | "READY" | "NEEDS_REVIEW" | "APPROVED";
  context: string;
  goals: string[];
  intention: string | null;
  imagePath: string;
  confidence: number | null;
  undertoneLabel: string | null;
  seasonId: string | null;
  overrideSeasonId: string | null;
  features: unknown;
  photoQuality: unknown;
  recommendations: unknown;
  consultantPlan?: unknown;
  season: { id: string; namePt: string; nameEn?: string | null; description: string; temperature: string } | null;
  overrideSeason: {
    id: string;
    namePt: string;
    nameEn?: string | null;
    description: string;
    temperature: string;
  } | null;
  reviews: Array<{
    notes: string | null;
    createdAt: Date;
    reviewer: { name: string | null } | null;
  }>;
  feedbackEvents: Array<{ target: string; kind: string }>;
};

type RecJson = {
  description?: string;
  undertoneHint?: string;
  useColors?: string[];
  avoidColors?: string[];
  rankedUse?: Array<{ hex: string; score: number; why: string }>;
  clothing?: RecItem[];
  lipstick?: RecItem[];
  eyeshadow?: RecItem[];
  base?: RecItem[];
  skinCorrection?: SkinCorrectionBlock;
  ethicalNote?: string;
  goals?: string[];
  coaching?: {
    sisterNote?: string | null;
    styleTips?: string[];
    makeupTips?: string[];
    hairTips?: string[];
    avoidNotes?: string[];
    offPaletteTips?: string[];
    contrastTip?: string | null;
    colorimetryHairNotes?: string[];
    attentionRedirectTips?: string[];
  };
  evaluation?: {
    why?: string;
    axes?: EvaluationView["axes"];
    checks?: EvaluationView["checks"];
    reviewReasons?: string[];
    needsReview?: boolean;
  };
};

export function buildAnalysisResultViewProps(input: {
  analysis: AnalysisRecord;
  isOwner: boolean;
  mode: "user" | "staff";
  locale?: AppLocale;
  currency?: AppCurrency;
  reviewPriceLabelOverride?: string;
  seasons?: Array<{ id: string; namePt: string }>;
  initialCare?: CareLiveSummary | null;
}): AnalysisResultViewProps {
  const { analysis, isOwner, mode } = input;
  const isStaff = mode === "staff";
  const season = analysis.overrideSeason || analysis.season;
  const rec = analysis.recommendations as RecJson | null;

  const features = analysis.features as {
    temperatureScore?: number;
    labUndertone?: { L: number; a: number; b: number };
    contrastScore?: number;
    contrastSource?: string;
  } | null;

  const goals = parseAnalysisGoals(
    rec?.goals?.length ? rec.goals : analysis.goals,
  );

  const skinCorrection: SkinCorrectionBlock | null =
    (rec?.skinCorrection as SkinCorrectionBlock | null | undefined) ??
    (season && wantsSkinCorrection(goals)
      ? buildSkinCorrection({
          temperature: season.temperature === "cool" ? "cool" : "warm",
          temperatureScore: features?.temperatureScore,
          skinL: features?.labUndertone?.L,
          goals,
        })
      : null);

  const goalLabels = ANALYSIS_GOAL_OPTIONS.filter((o) => goals.includes(o.id)).map(
    (o) => o.label,
  );

  const quality = analysis.photoQuality as {
    warnings?: string[];
    failedTips?: string[];
    detectorProvider?: string;
    qualityBand?: "boa" | "aceitavel" | "ruim";
  } | null;

  let evaluation: EvaluationView | null = null;
  const storedFeatures = analysis.features as ColorFeatures | null;
  if (storedFeatures?.labUndertone && season) {
    const opinion = evaluateWithRubric({
      features: storedFeatures,
      photoQuality: analysis.photoQuality as PhotoQuality | undefined,
      seasonId: season.id,
      goals,
    });
    evaluation = presentEvaluation(opinion, season.namePt, season.id);
  } else if (season) {
    const measuredContrast =
      features?.contrastScore != null
        ? contrastBandFromScore(features.contrastScore)
        : undefined;
    const coherent = buildSeasonCoherentEvaluation({
      seasonId: season.id,
      seasonName: season.namePt,
      measuredContrast,
      checks: rec?.evaluation?.checks || [],
      reviewReasons: rec?.evaluation?.reviewReasons || [],
      needsReview: Boolean(rec?.evaluation?.needsReview),
    });
    if (coherent) {
      evaluation = coherent;
    } else if (rec?.evaluation?.why && rec.evaluation.axes?.length) {
      evaluation = {
        rubricVersion: "1.0.0",
        why: rec.evaluation.why,
        axes: rec.evaluation.axes,
        checks: rec.evaluation.checks || [],
        reviewReasons: rec.evaluation.reviewReasons || [],
        needsReview: Boolean(rec.evaluation.needsReview),
      };
    }
  } else if (rec?.evaluation?.why && rec.evaluation.axes?.length) {
    evaluation = {
      rubricVersion: "1.0.0",
      why: rec.evaluation.why,
      axes: rec.evaluation.axes,
      checks: rec.evaluation.checks || [],
      reviewReasons: rec.evaluation.reviewReasons || [],
      needsReview: Boolean(rec.evaluation.needsReview),
    };
  }

  const confidenceUi =
    analysis.confidence != null ? formatConfidence(analysis.confidence) : null;
  const isEn = input.locale === "en";
  const paymentsCfg = publicPaymentsConfig({ locale: input.locale ?? "pt", currency: input.currency });
  const useColors = dedupeHexList(rec?.useColors);
  const avoidColors = dedupeHexList(rec?.avoidColors);

  const contextKey =
    analysis.context === "trabalho" || analysis.context === "noite"
      ? analysis.context
      : "casual";
  const seasonDef = season ? getSeasonById(season.id) : undefined;
  const liveCoaching = seasonDef
    ? buildRecommendations(seasonDef, contextKey, {
        goals,
        contrastScore: features?.contrastScore,
        temperatureScore: features?.temperatureScore,
        skinLab: features?.labUndertone,
      }).coaching
    : rec?.coaching;
  const coaching = liveCoaching ?? rec?.coaching;

  const attentionTitle = [
    goals.includes("olheiras") ? "olheiras" : null,
    goals.includes("manchas") ? "manchas" : null,
    goals.includes("vermelhidao") ? "vermelhidão" : null,
  ]
    .filter(Boolean)
    .join(", ");

  const coachingBlocks = (
    [
      ["Estilo e roupas", coaching?.styleTips],
      ["Maquiagem", coaching?.makeupTips],
      ["Cabelo", coaching?.hairTips],
      ...(isStaff
        ? ([["Colorimetria do fio", coaching?.colorimetryHairNotes]] as const)
        : []),
      [
        attentionTitle
          ? `Suavizar ${attentionTitle}`
          : "Suavizar manchas, espinhas ou olheiras",
        coaching?.attentionRedirectTips,
      ],
      ["Evitar", coaching?.avoidNotes],
      ["Cores fora da paleta", coaching?.offPaletteTips],
    ] as const
  )
    .filter(([, tips]) => (tips || []).length > 0)
    .map(([title, tips]) => ({ title, tips: [...(tips || [])] }));

  const consultantPlan = parseConsultantPlan(analysis.consultantPlan);
  const looks = {
    clothing: normalizeClothingLooks(rec?.clothing || [], contextKey),
    lipstick: rec?.lipstick || [],
    eyeshadow: rec?.eyeshadow || [],
    base: rec?.base || [],
  };
  const hasLooks =
    looks.clothing.length > 0 ||
    looks.lipstick.length > 0 ||
    looks.eyeshadow.length > 0 ||
    looks.base.length > 0;

  const feedbackAvailable =
    isOwner &&
    (analysis.status === "READY" ||
      analysis.status === "NEEDS_REVIEW" ||
      analysis.status === "APPROVED") &&
    Boolean(season);

  const navItems = [
    { href: "#leitura", label: isEn ? "Reading" : "Leitura" },
    useColors.length > 0 ? { href: "#paleta", label: isEn ? "Palette" : "Paleta" } : null,
    consultantPlan ? { href: "#plano", label: isEn ? "Plan" : "Plano" } : null,
    hasLooks ? { href: "#looks", label: "Looks" } : null,
    coachingBlocks.length > 0
      ? { href: "#orientacoes", label: isEn ? "Guidance" : "Orientações" }
      : null,
    skinCorrection ? { href: "#cuidados", label: isEn ? "Skin care" : "Cuidados" } : null,
    feedbackAvailable ? { href: "#feedback", label: "Feedback" } : null,
    isOwner ? { href: "#consultora", label: isEn ? "Specialist" : "Consultora" } : null,
  ].filter(Boolean) as Array<{ href: string; label: string }>;

  const consultantNote = analysis.reviews[0]?.notes
    ? {
        author: analysis.reviews[0].reviewer?.name || null,
        date: analysis.reviews[0].createdAt.toLocaleDateString(isEn ? "en-US" : "pt-BR", {
          day: "numeric",
          month: "short",
          year: "numeric",
        }),
        text: analysis.reviews[0].notes,
      }
    : null;

  return {
    analysisId: analysis.id,
    photoUrl: `/api/uploads/${analysis.imagePath}`,
    statusKey: analysis.status,
    seasonId: season?.id || null,
    seasonName: (isEn ? season?.nameEn || season?.namePt : season?.namePt) || null,
    seasonDescription: rec?.description || season?.description || null,
    undertoneLabel: sanitizeUndertoneLabel(
      analysis.undertoneLabel,
      season?.temperature,
    ),
    undertoneHint: rec?.undertoneHint || null,
    sisterNote: coaching?.sisterNote || rec?.coaching?.sisterNote || null,
    evaluation: evaluation
      ? {
          why: evaluation.why,
          axes: evaluation.axes,
          checks: evaluation.checks,
          reviewReasons: evaluation.reviewReasons,
          needsReview: evaluation.needsReview,
        }
      : null,
    confidencePercent: confidenceUi?.percent ?? null,
    confidenceBand: confidenceUi?.band ?? null,
    confidenceNote: confidenceUi?.note ?? null,
    lowConfidenceWarning: confidenceUi?.band === "baixa",
    intention: analysis.intention || null,
    goalLabels,
    contextLabel: contextLabel[analysis.context] || analysis.context || null,
    consultantNote,
    useColors,
    rankedUse: (rec?.rankedUse || []).map((r) => ({ hex: r.hex, why: r.why })),
    avoidColors,
    consultantPlan: consultantPlan
      ? {
          assessment: consultantPlan.assessment,
          priorities: consultantPlan.priorities,
          changes: consultantPlan.changes,
          seasonAlignment: consultantPlan.seasonAlignment,
          needsHumanReview: consultantPlan.needsHumanReview,
        }
      : null,
    looks,
    coachingBlocks,
    skinCorrection: skinCorrection
      ? {
          intro: skinCorrection.intro,
          items: skinCorrection.items.map((i) => ({
            hex: i.hex,
            label: i.label,
            role: i.role,
            why: i.why,
          })),
        }
      : null,
    ethicalNote:
      rec?.ethicalNote ||
      (skinCorrection
        ? "Não é diagnóstico dermatológico nem substitui consultoria presencial."
        : null),
    navItems,
    isOwner,
    isStaff,
    /* Avisos internos de validação só no desk; cliente vê só dicas de foto. */
    qualityWarnings: isStaff ? quality?.warnings || [] : [],
    qualityFailedTips: quality?.failedTips || [],
    canRequestReview: isOwner && analysis.status === "READY",
    paymentsEnabled: paymentsCfg.enabled,
    reviewPriceLabel: input.reviewPriceLabelOverride ?? paymentsCfg.chatExtensionPriceLabel,
    initialCare: isOwner ? input.initialCare ?? null : null,
    feedback: feedbackAvailable
      ? {
          seasonName: season!.namePt,
          clothing: looks.clothing,
          lipstick: looks.lipstick,
          eyeshadow: looks.eyeshadow,
          base: looks.base,
          corrections: (skinCorrection?.items || []).map((i) => ({
            hex: i.hex,
            label: i.label,
            target: i.target,
          })),
          aiChanges: (consultantPlan?.changes || []).map((change) => ({
            id: change.id,
            label: change.suggestion,
            target: consultantChangeTarget(change.id),
            hex: change.colors[0],
          })),
          initialVotes: analysis.feedbackEvents.map((e) => ({
            target: e.target,
            kind: e.kind as "HELPED" | "DID_NOT_HELP",
          })),
        }
      : null,
    staffTech: isStaff
      ? {
          context: analysis.context,
          contrastScore: features?.contrastScore ?? null,
          contrastSource: features?.contrastSource ?? null,
          detectorProvider: quality?.detectorProvider ?? null,
          qualityBand: quality?.qualityBand ?? null,
        }
      : null,
    staffReview:
      isStaff && analysis.status !== "APPROVED"
        ? {
            seasons: input.seasons || [],
            currentSeasonId: analysis.overrideSeasonId || analysis.seasonId,
          }
        : null,
  };
}
