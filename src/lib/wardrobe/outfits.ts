import { SEASON_PALETTES } from "../../../data/palettes/seasons";
import { SEASON_NEUTRALS } from "../../../data/wardrobe/season-neutrals";
import { chromaFromLab, deltaE76, hexToLab } from "@/lib/color/cielab";
import { normalizeHex, resolveColorName } from "@/lib/color/color-names";
import { seasonAccentMeta } from "@/lib/color/pocket-card";
import {
  SEASON_CONTRAST_BANDS,
  type ContrastBand,
} from "@/lib/color/season-contrast";
import type { LabColor } from "@/lib/color/types";

/**
 * Looks montados da aba "Looks": cada look junta uma cor "Usar" perto do
 * rosto, um neutro de base escolhido pelo CONTRASTE da cliente e um detalhe
 * escolhido pelo CROMA, mais metal e maquiagem da estação. Determinístico,
 * sem IA, calculado no cliente a partir do que a análise já tem.
 */

export type Occasion = "trabalho" | "casual" | "noite";
export const OCCASIONS: readonly Occasion[] = ["trabalho", "casual", "noite"];

export type ChromaBand = "bright" | "soft";
export type OutfitRole = "face" | "base" | "accent";
export type OutfitPieceKind =
  | "blusa"
  | "camisa"
  | "vestido"
  | "blazer"
  | "calca"
  | "saia"
  | "sapato"
  | "bolsa";

export type OutfitColor = { hex: string; name: string };
export type OutfitPiece = OutfitColor & {
  kind: OutfitPieceKind;
  role: OutfitRole;
};

export type OutfitPlanNote = {
  suggestion: string;
  do: string;
  dont: string;
  extras: Array<{ area: string; suggestion: string; colors: string[] }>;
};

export type Outfit = {
  /** Id estável (favoritos). */
  id: string;
  occasion: Occasion;
  source: "auto" | "plan";
  title: string;
  pieces: OutfitPiece[];
  /** Percentuais inteiros por papel (somam 100). */
  proportion: Record<OutfitRole, number>;
  makeup: {
    lipstick: OutfitColor | null;
    eyeshadow: OutfitColor | null;
    blush: OutfitColor | null;
  };
  metal: OutfitColor | null;
  why: string;
  plan?: OutfitPlanNote;
};

export type OutfitKit = {
  base: OutfitColor[];
  blush: OutfitColor | null;
  metals: OutfitColor[];
};

export type OutfitsResult = {
  looks: Outfit[];
  kit: OutfitKit;
  contrast: ContrastBand;
  chroma: ChromaBand;
  defaultOccasion: Occasion;
};

type Labeled = { hex: string; label?: string | null };

export type BuildOutfitsInput = {
  seasonId: string | null;
  locale?: "pt" | "en";
  /** Cores "Usar", já na ordem do ranking pela pele. */
  paletteUse: Array<{ hex: string }>;
  clothing: Labeled[];
  avoidColors: string[];
  axes?: Array<{ id: string; value: string }> | null;
  lipstick: Labeled[];
  eyeshadow: Labeled[];
  base: Labeled[];
  planChanges?: Array<{
    id: string;
    area: string;
    suggestion: string;
    colors: string[];
    do: string;
    dont: string;
  }> | null;
  contextLabel?: string | null;
};

/** Distância mínima (ΔE76) para considerar uma cor "perto" de uma cor Evitar. */
export const AVOID_DELTA_E = 10;
/** ΔL* alvo entre a peça do rosto e a base, por faixa de contraste. */
export const CONTRAST_TARGET_DL: Record<ContrastBand, number> = {
  high: 55,
  medium: 30,
  low: 10,
};

/** Croma C* a partir do qual um detalhe é "cor forte". */
export const VIVID_ACCENT_CHROMA = 45;

const PIECE_WEIGHT: Record<OutfitPieceKind, number> = {
  vestido: 55,
  blazer: 30,
  camisa: 30,
  blusa: 30,
  calca: 28,
  saia: 24,
  bolsa: 8,
  sapato: 6,
};

type Template = {
  titlePt: string;
  titleEn: string;
  face: OutfitPieceKind;
  base: OutfitPieceKind[];
  accent: OutfitPieceKind;
  /** 3ª peça (blazer) num segundo neutro. */
  layer?: OutfitPieceKind;
};

const TEMPLATES: Record<Occasion, [Template, Template]> = {
  trabalho: [
    {
      titlePt: "Reunião impecável",
      titleEn: "Polished meeting",
      face: "camisa",
      base: ["calca", "sapato"],
      accent: "bolsa",
      layer: "blazer",
    },
    {
      titlePt: "Dia de escritório",
      titleEn: "Office day",
      face: "blusa",
      base: ["saia", "sapato"],
      accent: "bolsa",
    },
  ],
  casual: [
    {
      titlePt: "Fim de semana leve",
      titleEn: "Easy weekend",
      face: "blusa",
      base: ["calca", "bolsa"],
      accent: "sapato",
    },
    {
      titlePt: "Passeio de dia",
      titleEn: "Daytime outing",
      face: "vestido",
      base: ["sapato"],
      accent: "bolsa",
    },
  ],
  noite: [
    {
      titlePt: "Jantar especial",
      titleEn: "Special dinner",
      face: "vestido",
      base: ["sapato"],
      accent: "bolsa",
    },
    {
      titlePt: "Noite na cidade",
      titleEn: "Night in town",
      face: "blusa",
      base: ["saia", "sapato"],
      accent: "bolsa",
    },
  ],
};

const PLAN_TEMPLATE: Template = {
  titlePt: "Look sugerido no seu plano",
  titleEn: "Look from your plan",
  face: "blusa",
  base: ["calca", "sapato"],
  accent: "bolsa",
};

const FALLBACK_NEUTRALS: Labeled[] = [
  { hex: "#F5F3EF", label: "Off-white" },
  { hex: "#8C8780", label: "Cinza taupe" },
  { hex: "#2E2B29", label: "Grafite" },
];

type Swatch = {
  hex: string;
  name: string;
  lab: LabColor;
  L: number;
  C: number;
  neutral: boolean;
  rank: number;
};

function toSwatch(
  hex: string,
  label: string | null | undefined,
  rank: number,
): Swatch | null {
  const norm = normalizeHex(hex);
  if (!norm) return null;
  const lab = hexToLab(norm);
  const C = chromaFromLab(lab);
  return {
    hex: norm,
    name: sentenceCase(resolveColorName(norm, label)),
    lab,
    L: lab.L,
    C,
    neutral: C < 22,
    rank,
  };
}

/** "Coral Vivo" → "Coral vivo" (o dicionário de cores usa Title Case). */
function sentenceCase(name: string): string {
  const lower = name.toLocaleLowerCase("pt-BR");
  return lower.charAt(0).toLocaleUpperCase("pt-BR") + lower.slice(1);
}

const dE = (a: Swatch, b: Swatch) => deltaE76(a.lab, b.lab);

function dedupe(list: Swatch[], minDistance = 6): Swatch[] {
  const out: Swatch[] = [];
  for (const s of list) {
    if (!out.some((o) => o.hex === s.hex || dE(o, s) < minDistance))
      out.push(s);
  }
  return out;
}

export function contrastBandFromAxes(
  axes: BuildOutfitsInput["axes"],
  seasonId: string | null,
): ContrastBand {
  const raw =
    axes?.find((a) => a.id === "contrast")?.value?.toLowerCase() ?? "";
  if (/alto|high/.test(raw)) return "high";
  if (/baixo|low/.test(raw)) return "low";
  if (/m[eé]dio|medium/.test(raw)) return "medium";
  return (seasonId && SEASON_CONTRAST_BANDS[seasonId]?.[0]) || "medium";
}

export function chromaBandFromAxes(
  axes: BuildOutfitsInput["axes"],
  seasonId: string | null,
): ChromaBand {
  const raw = axes?.find((a) => a.id === "chroma")?.value?.toLowerCase() ?? "";
  if (/brilh|bright|viv|intens|clear/.test(raw)) return "bright";
  if (/suave|soft|muted|baixa|opac/.test(raw)) return "soft";
  const season = SEASON_PALETTES.find((s) => s.id === seasonId);
  return season?.chroma === "bright" ? "bright" : "soft";
}

export function occasionFromLabel(label: string | null | undefined): Occasion {
  const v = (label ?? "").toLowerCase();
  if (/trabalh|work|office/.test(v)) return "trabalho";
  if (/noite|night|evening|festa/.test(v)) return "noite";
  return "casual";
}

function inlineName(text: string): string {
  return text.toLocaleLowerCase("pt-BR");
}

function achievedBand(dl: number): ContrastBand {
  if (dl >= 40) return "high";
  if (dl >= 18) return "medium";
  return "low";
}

function whyText(
  locale: "pt" | "en",
  contrast: ContrastBand,
  chroma: ChromaBand,
  face: Swatch,
  base: Swatch,
  accent: Swatch | null,
): string {
  const f = inlineName(face.name);
  const b = inlineName(base.name);
  const matches = achievedBand(Math.abs(face.L - base.L)) === contrast;
  let text: string;
  if (locale === "en") {
    if (!matches) {
      text = `${face.name} near your face flatters your coloring; ${b} as the base keeps the look true to your palette.`;
    } else if (contrast === "high") {
      text = `Your contrast is high: ${f} near your face with ${b} echoes the natural light–dark of your features.`;
    } else if (contrast === "medium") {
      text = `Medium contrast: ${f} and ${b} differ moderately in lightness, at the same rhythm as your face.`;
    } else {
      text = `Your contrast is low: ${f} and ${b} stay close in lightness, tone on tone, so your face stays the focus.`;
    }
    if (accent) {
      const vivid = accent.C >= VIVID_ACCENT_CHROMA;
      const a = inlineName(accent.name);
      text +=
        chroma === "bright"
          ? vivid
            ? ` The ${a} accent adds the vivid pop your coloring asks for.`
            : ` The ${a} accent closes the look without dimming your face.`
          : vivid
            ? ` The ${a} accent stays in a small piece, so the strong color doesn't compete with you.`
            : ` The ${a} accent finishes it softly, without competing with you.`;
    }
    return text;
  }
  if (!matches) {
    text = `${face.name} perto do rosto valoriza sua cor; ${b} na base deixa o look fiel à sua cartela.`;
  } else if (contrast === "high") {
    text = `Seu contraste é alto: ${f} perto do rosto com ${b} repete o claro-escuro natural do seu rosto.`;
  } else if (contrast === "medium") {
    text = `Contraste médio: ${f} e ${b} têm diferença moderada de luz, no mesmo ritmo do seu rosto.`;
  } else {
    text = `Seu contraste é baixo: ${f} e ${b} ficam próximos em luz, tom sobre tom, e o rosto continua sendo o destaque.`;
  }
  if (accent) {
    const vivid = accent.C >= VIVID_ACCENT_CHROMA;
    const a = inlineName(accent.name);
    text +=
      chroma === "bright"
        ? vivid
          ? ` O detalhe em ${a} traz o ponto de cor vivo que sua coloração pede.`
          : ` O detalhe em ${a} fecha o look sem apagar o brilho do rosto.`
        : vivid
          ? ` O detalhe em ${a} fica numa peça pequena, para a cor forte não competir com você.`
          : ` O detalhe em ${a} completa em tom suave, sem competir com você.`;
  }
  return text;
}

function proportionOf(pieces: OutfitPiece[]): Record<OutfitRole, number> {
  const sums: Record<OutfitRole, number> = { face: 0, base: 0, accent: 0 };
  for (const p of pieces) sums[p.role] += PIECE_WEIGHT[p.kind];
  const total = sums.face + sums.base + sums.accent || 1;
  const face = Math.round((sums.face / total) * 100);
  const accent = Math.round((sums.accent / total) * 100);
  return { face, accent, base: 100 - face - accent };
}

function pickMakeup(
  list: Swatch[],
  occasion: Occasion,
  by: "L" | "C",
): Swatch | null {
  if (list.length === 0) return null;
  // L: claro → profundo · C: neutro → saturado
  const sorted = [...list].sort((a, b) => (by === "L" ? b.L - a.L : a.C - b.C));
  if (occasion === "noite") {
    return by === "L"
      ? sorted[sorted.length - 1]!
      : [...list].sort((a, b) => a.L - b.L)[0]!;
  }
  if (occasion === "casual" && sorted.length > 2) return sorted[1]!;
  return sorted[0]!;
}

const asColor = (s: Swatch | null | undefined): OutfitColor | null =>
  s ? { hex: s.hex, name: s.name } : null;

const idHex = (s: Swatch | null) => (s ? s.hex.slice(1) : "-");

export function buildOutfits(input: BuildOutfitsInput): OutfitsResult {
  const locale = input.locale ?? "pt";
  const contrast = contrastBandFromAxes(input.axes, input.seasonId);
  const chroma = chromaBandFromAxes(input.axes, input.seasonId);
  const defaultOccasion = occasionFromLabel(input.contextLabel);
  const meta = seasonAccentMeta(input.seasonId);

  const avoid = input.avoidColors
    .map((hex) => toSwatch(hex, null, 0))
    .filter((s): s is Swatch => s !== null);
  const nearAvoid = (s: Swatch) => avoid.some((a) => dE(a, s) < AVOID_DELTA_E);

  // Nomes editoriais: roupas recebidas + todas as roupas da estação (as que
  // chegam vêm filtradas pela ocasião da análise).
  const seasonClothing =
    SEASON_PALETTES.find((s) => s.id === input.seasonId)?.clothing ?? [];
  const labels = new Map<string, string>();
  for (const item of [...input.clothing, ...seasonClothing]) {
    const norm = normalizeHex(item.hex);
    if (norm && item.label?.trim() && !labels.has(norm))
      labels.set(norm, item.label.trim());
  }

  const use = dedupe(
    [...input.paletteUse.map((c) => c.hex), ...input.clothing.map((c) => c.hex)]
      .map((hex, i) => toSwatch(hex, labels.get(normalizeHex(hex) ?? ""), i))
      .filter((s): s is Swatch => s !== null && !nearAvoid(s)),
  );

  const curated = (input.seasonId && SEASON_NEUTRALS[input.seasonId]) || [];
  const neutrals = dedupe(
    [...curated, ...use.filter((s) => s.neutral)]
      .map((n, i) => ("rank" in n ? n : toSwatch(n.hex, n.label, 100 + i)))
      .filter((s): s is Swatch => s !== null && !nearAvoid(s)),
  );
  if (neutrals.length === 0) {
    for (const n of FALLBACK_NEUTRALS) {
      const s = toSwatch(n.hex, n.label, 200);
      if (s && !nearAvoid(s)) neutrals.push(s);
    }
  }

  const lipsticks = input.lipstick
    .map((c, i) => toSwatch(c.hex, c.label, i))
    .filter((s): s is Swatch => s !== null);
  const shadows = input.eyeshadow
    .map((c, i) => toSwatch(c.hex, c.label, i))
    .filter((s): s is Swatch => s !== null);
  const makeupLabels = new Map<string, string>();
  for (const item of [...input.lipstick, ...input.eyeshadow]) {
    const norm = normalizeHex(item.hex);
    if (norm && item.label?.trim() && !makeupLabels.has(norm)) {
      makeupLabels.set(norm, item.label.trim());
    }
  }

  const blush = meta
    ? toSwatch(meta.blush.hex, meta.blush.label.replace(/^blush\s+/i, ""), 0)
    : null;
  const metals = (meta?.metals ?? [])
    .map((m, i) => toSwatch(m.hex, m.label, i))
    .filter((s): s is Swatch => s !== null);

  const kit: OutfitKit = {
    base: input.base
      .map((c) => toSwatch(c.hex, c.label, 0))
      .filter((s): s is Swatch => s !== null)
      .map((s) => ({ hex: s.hex, name: s.name })),
    blush: asColor(blush),
    metals: metals.map((m) => ({ hex: m.hex, name: m.name })),
  };

  const usage = new Map<string, number>();
  const used = (s: Swatch) => usage.get(s.hex) ?? 0;
  const markUsed = (...list: Array<Swatch | null>) => {
    for (const s of list) if (s) usage.set(s.hex, used(s) + 1);
  };

  const pickBase = (face: Swatch, exclude: Swatch[] = []): Swatch | null => {
    const target = CONTRAST_TARGET_DL[contrast];
    let best: Swatch | null = null;
    let bestScore = Number.POSITIVE_INFINITY;
    for (const n of neutrals) {
      if (
        dE(n, face) < 8 ||
        inlineName(n.name) === inlineName(face.name) ||
        exclude.some((e) => e.hex === n.hex)
      ) {
        continue;
      }
      const score = Math.abs(Math.abs(face.L - n.L) - target) + used(n) * 6;
      if (score < bestScore) {
        bestScore = score;
        best = n;
      }
    }
    return best;
  };

  const pickAccent = (face: Swatch, base: Swatch): Swatch | null => {
    const far = (s: Swatch) => dE(s, face) >= 18 && dE(s, base) >= 18;
    let candidates = use.filter((s) => !s.neutral && far(s));
    if (candidates.length === 0) candidates = use.filter(far);
    if (candidates.length === 0) return null;
    const score = (s: Swatch) =>
      (chroma === "bright"
        ? -s.C - 0.2 * dE(s, face)
        : dE(s, face) +
          Math.abs(s.C - face.C) * 0.5 +
          Math.max(0, s.C - VIVID_ACCENT_CHROMA) * 0.8) +
      used(s) * 8;
    return [...candidates].sort(
      (a, b) => score(a) - score(b) || a.rank - b.rank,
    )[0]!;
  };

  const faceOrder = (occasion: Occasion): Swatch[] => {
    if (occasion === "trabalho")
      return [...use].sort((a, b) => a.rank - b.rank);
    if (occasion === "casual") {
      return [...use].sort(
        (a, b) => Number(a.neutral) - Number(b.neutral) || a.rank - b.rank,
      );
    }
    const drama = (s: Swatch) => s.C * 0.6 + (100 - s.L) * 0.4;
    return [...use].sort((a, b) => drama(b) - drama(a) || a.rank - b.rank);
  };

  const assemble = (
    template: Template,
    occasion: Occasion,
    face: Swatch,
    base: Swatch,
    accent: Swatch | null,
    variant: number,
    source: Outfit["source"],
    id: string,
    layerColor: Swatch | null,
  ): Outfit => {
    const metal = metals.length > 0 ? metals[variant % metals.length]! : null;
    const accentColor = accent ?? metal ?? base;
    const pieces: OutfitPiece[] = [
      { kind: template.face, role: "face", hex: face.hex, name: face.name },
      ...template.base.map((kind) => ({
        kind,
        role: "base" as const,
        hex: base.hex,
        name: base.name,
      })),
      {
        kind: template.accent,
        role: "accent",
        hex: accentColor.hex,
        name: accentColor.name,
      },
    ];
    if (template.layer && layerColor) {
      pieces.push({
        kind: template.layer,
        role: "base",
        hex: layerColor.hex,
        name: layerColor.name,
      });
    }
    return {
      id,
      occasion,
      source,
      title: locale === "en" ? template.titleEn : template.titlePt,
      pieces,
      proportion: proportionOf(pieces),
      makeup: {
        lipstick: asColor(pickMakeup(lipsticks, occasion, "L")),
        eyeshadow: asColor(pickMakeup(shadows, occasion, "C")),
        blush: asColor(blush),
      },
      metal: asColor(metal),
      why: whyText(locale, contrast, chroma, face, base, accent),
    };
  };

  const looks: Outfit[] = [];

  // Look do plano personalizado (quando o plano sugere cores de roupa).
  const planChanges = input.planChanges ?? [];
  const clothingChange = planChanges.find(
    (c) => c.area === "roupa" && c.colors.length > 0,
  );
  if (clothingChange) {
    const planColors = clothingChange.colors
      .map((hex, i) => toSwatch(hex, labels.get(normalizeHex(hex) ?? ""), i))
      .filter((s): s is Swatch => s !== null);
    const face = planColors[0];
    const base = face ? (planColors[1] ?? pickBase(face)) : null;
    if (face && base) {
      const accent = planColors[2] ?? pickAccent(face, base);
      const outfit = assemble(
        PLAN_TEMPLATE,
        defaultOccasion,
        face,
        base,
        accent,
        0,
        "plan",
        `look:plan:${clothingChange.id}`,
        null,
      );
      const firstColor = (area: string) => {
        const hex = planChanges.find(
          (c) => c.area === area && c.colors.length > 0,
        )?.colors[0];
        const norm = hex ? normalizeHex(hex) : null;
        const s = norm ? toSwatch(norm, makeupLabels.get(norm), 0) : null;
        return s ? { hex: s.hex, name: s.name } : null;
      };
      outfit.makeup.lipstick = firstColor("batom") ?? outfit.makeup.lipstick;
      outfit.makeup.eyeshadow = firstColor("sombra") ?? outfit.makeup.eyeshadow;
      outfit.plan = {
        suggestion: clothingChange.suggestion,
        do: clothingChange.do,
        dont: clothingChange.dont,
        extras: planChanges
          .filter((c) => ["acessorio", "batom", "sombra"].includes(c.area))
          .map((c) => ({
            area: c.area,
            suggestion: c.suggestion,
            colors: c.colors,
          })),
      };
      looks.push(outfit);
    }
  }

  OCCASIONS.forEach((occasion, occIndex) => {
    const order = faceOrder(occasion);
    const usedFaces = new Set<string>();
    TEMPLATES[occasion].forEach((template, i) => {
      const face =
        [...order]
          .filter((s) => !usedFaces.has(s.hex))
          .sort(
            (a, b) => used(a) - used(b) || order.indexOf(a) - order.indexOf(b),
          )[0] ?? order[0];
      if (!face) return;
      const base = pickBase(face);
      if (!base) return;
      const accent = pickAccent(face, base);
      const layer = template.layer ? (pickBase(face, [base]) ?? base) : null;
      usedFaces.add(face.hex);
      markUsed(face, base, accent);
      looks.push(
        assemble(
          template,
          occasion,
          face,
          base,
          accent,
          occIndex + i,
          "auto",
          `look:${occasion}:${idHex(face)}:${idHex(base)}:${idHex(accent)}`,
          layer,
        ),
      );
    });
  });

  return { looks, kit, contrast, chroma, defaultOccasion };
}
