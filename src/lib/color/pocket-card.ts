import { hexToLab } from "./cielab";
import { normalizeHex, resolveColorName } from "./color-names";

export type PocketCardEdition = "stories" | "limpa";

export type PocketCardSwatch = {
  hex: string;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  labelLines: string[];
  labelX: number;
  labelY: number;
  isLight: boolean;
};

export type PocketCardDotItem = {
  label: string;
  hex: string;
  isLight: boolean;
};

export type PocketCardData = {
  seasonId: string | null;
  seasonName: string;
  fileSlug: string;
  titleLines: [string] | [string, string];
  titleFontSize: number;
  undertoneLine: { bold: string; rest: string } | null;
  contrastLine: { bold: string; rest: string } | null;
  swatches: PocketCardSwatch[];
  makeupItems: PocketCardDotItem[];
  metalItems: PocketCardDotItem[];
  guideY: number;
  guideTips: [string, string];
  accessibleTitle: string;
  accessibleDesc: string;
};

type SeasonPocketMeta = {
  undertoneDetail: string;
  blush: { label: string; hex: string };
  metals: Array<{ label: string; hex: string }>;
};

/**
 * Metadados editoriais de apoio das 12 estações para a Cartela de Bolso
 * (blush e metais alinhados a src/lib/color/season-packs.ts).
 */
const SEASON_POCKET_META: Record<string, SeasonPocketMeta> = {
  bright_spring: {
    undertoneDetail: "com fundo dourado e luminoso.",
    blush: { label: "Blush coral", hex: "#E86F5A" },
    metals: [
      { label: "Ouro polido", hex: "#D4AF37" },
      { label: "Ouro rosê", hex: "#C99383" },
    ],
  },
  true_spring: {
    undertoneDetail: "com fundo amarelo e dourado.",
    blush: { label: "Blush coral suave", hex: "#E47E67" },
    metals: [
      { label: "Ouro amarelo", hex: "#C9A03C" },
      { label: "Bronze claro", hex: "#B67A4B" },
    ],
  },
  light_spring: {
    undertoneDetail: "com fundo dourado suave.",
    blush: { label: "Blush pêssego", hex: "#E8A68D" },
    metals: [
      { label: "Ouro claro", hex: "#D9BE72" },
      { label: "Ouro rosê", hex: "#D4A396" },
    ],
  },
  light_summer: {
    undertoneDetail: "com fundo rosado e delicado.",
    blush: { label: "Blush rosa-chá", hex: "#D8A3AE" },
    metals: [
      { label: "Prata clara", hex: "#C7CCD1" },
      { label: "Ouro branco", hex: "#DCE0E3" },
    ],
  },
  true_summer: {
    undertoneDetail: "com fundo rosado e azulado.",
    blush: { label: "Blush malva", hex: "#B67D92" },
    metals: [
      { label: "Prata", hex: "#BCC2C9" },
      { label: "Ouro branco", hex: "#D6DBE0" },
    ],
  },
  soft_summer: {
    undertoneDetail: "com fundo suave e acinzentado.",
    blush: { label: "Blush cinza-rosa", hex: "#B68C96" },
    metals: [
      { label: "Prata fosca", hex: "#AEB4BC" },
      { label: "Grafite", hex: "#636972" },
    ],
  },
  soft_autumn: {
    undertoneDetail: "com fundo dourado suave.",
    blush: { label: "Blush pêssego-poeira", hex: "#C98D77" },
    metals: [
      { label: "Ouro fosco", hex: "#BFA05E" },
      { label: "Bronze suave", hex: "#9E7552" },
    ],
  },
  true_autumn: {
    undertoneDetail: "com fundo dourado.",
    blush: { label: "Blush terracota", hex: "#B8603A" },
    metals: [
      { label: "Ouro amarelo", hex: "#C59A38" },
      { label: "Cobre", hex: "#B36A48" },
    ],
  },
  deep_autumn: {
    undertoneDetail: "com fundo dourado profundo.",
    blush: { label: "Blush terracota fechado", hex: "#9E4C34" },
    metals: [
      { label: "Ouro velho", hex: "#A8843B" },
      { label: "Bronze escuro", hex: "#7C563B" },
    ],
  },
  bright_winter: {
    undertoneDetail: "com fundo frio e luminoso.",
    blush: { label: "Blush rosa frio", hex: "#C85A82" },
    metals: [
      { label: "Prata polida", hex: "#CDD3D9" },
      { label: "Platina", hex: "#B4BCC5" },
    ],
  },
  true_winter: {
    undertoneDetail: "com fundo rosado e azulado.",
    blush: { label: "Blush rosa frio", hex: "#BD4E76" },
    metals: [
      { label: "Prata", hex: "#C2C8CF" },
      { label: "Platina", hex: "#AEB6C0" },
    ],
  },
  deep_winter: {
    undertoneDetail: "com fundo frio e profundo.",
    blush: { label: "Blush ameixa", hex: "#8B4263" },
    metals: [
      { label: "Prata envelhecida", hex: "#99A0A8" },
      { label: "Ônix", hex: "#35383E" },
    ],
  },
};

/** Blush e metais editoriais da estação (mesma fonte da Cartela de Bolso). */
export function seasonAccentMeta(
  seasonId: string | null | undefined,
): Pick<SeasonPocketMeta, "blush" | "metals"> | null {
  const meta = seasonId ? SEASON_POCKET_META[seasonId] : undefined;
  return meta ? { blush: meta.blush, metals: meta.metals } : null;
}

export const DEFAULT_POCKET_TIPS: readonly [string, string] = [
  "Experimente uma cor da cartela perto do rosto.",
  "Escolha um neutro da sua cartela para combinar.",
];

export function slugifySeasonName(name: string): string {
  const slug = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug || "estacao";
}

export function pocketCardFileName(
  seasonName: string,
  edition: PocketCardEdition,
): string {
  return `glowing-cartela-${slugifySeasonName(seasonName)}-${edition}.png`;
}

function isLightHex(hex: string): boolean {
  const norm = normalizeHex(hex);
  if (!norm) return false;
  return hexToLab(norm).L >= 76;
}

function estimateFrauncesWidth(text: string, fontSize: number): number {
  let units = 0;
  for (const ch of text) {
    if (ch === " ") units += 0.28;
    else if (/[ilíìîÍÌÎjtfr]/.test(ch)) units += 0.36;
    else if (/[mwMW]/.test(ch)) units += 0.86;
    else if (/[A-ZÁÀÂÃÉÊÍÓÔÕÚÇ]/.test(ch)) units += 0.68;
    else units += 0.54;
  }
  return units * fontSize;
}

function splitSeasonTitle(name: string): {
  lines: [string] | [string, string];
  fontSize: number;
} {
  const cleaned = name.trim().replace(/\s+/g, " ") || "Sua cartela";
  const words = cleaned.split(" ");
  let lines: [string] | [string, string];
  if (words.length === 1) {
    lines = [words[0]!];
  } else if (words.length === 2) {
    lines = [words[0]!, words[1]!];
  } else {
    const mid = Math.ceil(words.length / 2);
    lines = [words.slice(0, mid).join(" "), words.slice(mid).join(" ")];
  }

  let fontSize = 104;
  const maxWidth = 880;
  while (
    fontSize > 72 &&
    lines.some((line) => estimateFrauncesWidth(line, fontSize) > maxWidth)
  ) {
    fontSize -= 4;
  }

  return { lines, fontSize };
}

function wrapSwatchLabel(label: string, maxWidthPx: number): string[] {
  const clean = label.trim();
  const maxChars = Math.max(10, Math.floor(maxWidthPx / 16.5));
  if (clean.length <= maxChars) return [clean];

  const words = clean.split(/\s+/);
  if (words.length <= 1) return [clean];

  let first = "";
  let second = "";
  for (const w of words) {
    if (!first) {
      first = w;
    } else if ((`${first} ${w}`).length <= maxChars) {
      first = `${first} ${w}`;
    } else {
      second = second ? `${second} ${w}` : w;
    }
  }
  if (!second) return [first];
  return [first, second];
}

function ensurePrefix(label: string, prefix: string): string {
  const trimmed = label.trim();
  if (!trimmed) return "";
  if (trimmed.toLowerCase().startsWith(prefix.toLowerCase())) {
    return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
  }
  const lowerFirst = trimmed.charAt(0).toLowerCase() + trimmed.slice(1);
  return `${prefix} ${lowerFirst}`;
}

function buildQuickTips(swatches: PocketCardSwatch[]): [string, string] {
  if (swatches.length < 2) {
    return [DEFAULT_POCKET_TIPS[0], DEFAULT_POCKET_TIPS[1]];
  }

  const lightOrNeutral = swatches.find((s) => s.isLight);
  const accents = swatches.filter((s) => s !== lightOrNeutral);

  const firstAccent = accents[0] ?? swatches[0]!;
  const secondAccent = accents[1] ?? swatches[1]!;

  const tip1Candidate = `Aproxime ${firstAccent.name.toLowerCase()} e ${secondAccent.name.toLowerCase()} do rosto.`;
  const tip1 =
    tip1Candidate.length <= 54
      ? tip1Candidate
      : `Aproxime ${firstAccent.name.toLowerCase()} perto do rosto.`;

  const baseTone = lightOrNeutral ?? swatches[swatches.length - 1]!;
  const tip2Candidate = `Use ${baseTone.name.toLowerCase()} como base para combinar a cartela.`;
  const tip2 =
    tip2Candidate.length <= 54
      ? tip2Candidate
      : DEFAULT_POCKET_TIPS[1];

  return [tip1, tip2];
}

export type BuildPocketCardInput = {
  seasonId: string | null;
  seasonName: string;
  undertoneLabel?: string | null;
  contrastLabel?: string | null;
  rankedUse?: Array<{ hex: string; why?: string; label?: string }>;
  useColors?: string[];
  clothing?: Array<{ hex: string; label?: string }>;
  lipstick?: Array<{ hex: string; label?: string }>;
  eyeshadow?: Array<{ hex: string; label?: string }>;
};

export function buildPocketCardData(
  input: BuildPocketCardInput,
): PocketCardData {
  const seasonName = input.seasonName.trim() || "Sua cartela";
  const meta = input.seasonId ? SEASON_POCKET_META[input.seasonId] : undefined;

  const { lines: titleLines, fontSize: titleFontSize } =
    splitSeasonTitle(seasonName);

  // Mapa de rótulos editoriais explícitos da estação (vindos de roupas/swatches)
  const explicitLabels = new Map<string, string>();
  for (const item of input.clothing || []) {
    const norm = normalizeHex(item.hex);
    const lbl = item.label?.trim();
    if (norm && lbl && !explicitLabels.has(norm)) {
      explicitLabels.set(norm, lbl);
    }
  }
  for (const item of input.rankedUse || []) {
    const norm = normalizeHex(item.hex);
    const lbl = item.label?.trim();
    if (norm && lbl && !explicitLabels.has(norm)) {
      explicitLabels.set(norm, lbl);
    }
  }

  // Até 6 cores positivas distintas: rankedUse primeiro, completando com useColors
  const rawHexes: string[] = [
    ...(input.rankedUse || []).map((r) => r.hex),
    ...(input.useColors || []),
  ];
  const deduped: Array<{ hex: string; name: string }> = [];
  const seen = new Set<string>();
  for (const hex of rawHexes) {
    const norm = normalizeHex(hex);
    if (!norm || seen.has(norm)) continue;
    seen.add(norm);
    deduped.push({
      hex: norm,
      name: resolveColorName(norm, explicitLabels.get(norm)),
    });
    if (deduped.length >= 6) break;
  }

  // Geometria dos chips (1–3 em 1 linha; 4–6 em 2 linhas)
  const swatches: PocketCardSwatch[] = [];
  const row1 = deduped.slice(0, Math.min(3, deduped.length));
  const row2 = deduped.slice(3, 6);

  const layoutRow = (
    items: Array<{ hex: string; name: string }>,
    chipY: number,
    singleLineBaseY: number,
  ) => {
    const count = items.length;
    if (count === 0) return;
    const widths =
      count === 1 ? [900] : count === 2 ? [440, 440] : [287, 286, 287];
    let curX = 90;
    items.forEach((item, idx) => {
      const width = widths[idx]!;
      const labelLines = wrapSwatchLabel(item.name, width);
      const labelY = labelLines.length > 1 ? singleLineBaseY - 16 : singleLineBaseY;
      swatches.push({
        hex: item.hex,
        name: item.name,
        x: curX,
        y: chipY,
        width,
        height: 98,
        labelLines,
        labelX: curX,
        labelY,
        isLight: isLightHex(item.hex),
      });
      curX += width + 20;
    });
  };

  layoutRow(row1, 733, 875);
  layoutRow(row2, 897, 1039);

  // Subtom e contraste
  const cleanUndertone = input.undertoneLabel
    ?.replace(/\s*\(revisado\)\s*/gi, "")
    .trim()
    .toLowerCase();
  let undertoneLine: { bold: string; rest: string } | null = null;
  if (cleanUndertone) {
    const isWarm = cleanUndertone.includes("quente");
    const isCool = cleanUndertone.includes("frio") || cleanUndertone.includes("fria");
    if (isWarm) {
      undertoneLine = {
        bold: "Subtom quente,",
        rest: meta?.undertoneDetail || "com fundo dourado.",
      };
    } else if (isCool) {
      undertoneLine = {
        bold: "Subtom frio,",
        rest: meta?.undertoneDetail || "com fundo rosado ou azulado.",
      };
    } else {
      undertoneLine = {
        bold: `Subtom ${cleanUndertone}.`,
        rest: "",
      };
    }
  }

  const cleanContrast = input.contrastLabel?.trim().toLowerCase();
  const contrastLine = cleanContrast
    ? {
        bold: `Contraste ${cleanContrast}`,
        rest: "entre pele, olhos e cabelo.",
      }
    : null;

  // Maquiagem (batom, blush, sombra)
  const makeupItems: PocketCardDotItem[] = [];
  const topLipstick = input.lipstick?.[0];
  if (topLipstick) {
    const norm = normalizeHex(topLipstick.hex);
    if (norm) {
      const name = resolveColorName(norm, topLipstick.label);
      makeupItems.push({
        label: ensurePrefix(name, "Batom"),
        hex: norm,
        isLight: isLightHex(norm),
      });
    }
  }
  if (meta?.blush) {
    const norm = normalizeHex(meta.blush.hex) || meta.blush.hex;
    makeupItems.push({
      label: ensurePrefix(meta.blush.label, "Blush"),
      hex: norm,
      isLight: isLightHex(norm),
    });
  }
  const topEyeshadow = input.eyeshadow?.[0];
  if (topEyeshadow) {
    const norm = normalizeHex(topEyeshadow.hex);
    if (norm) {
      const name = resolveColorName(norm, topEyeshadow.label);
      makeupItems.push({
        label: ensurePrefix(name, "Sombra"),
        hex: norm,
        isLight: isLightHex(norm),
      });
    }
  }

  // Metais (até 2)
  const metalItems: PocketCardDotItem[] = (meta?.metals || [])
    .slice(0, 2)
    .map((m) => ({
      label: m.label,
      hex: normalizeHex(m.hex) || m.hex,
      isLight: isLightHex(m.hex),
    }));

  const hasMakeupOrMetals = makeupItems.length > 0 || metalItems.length > 0;
  const guideY = hasMakeupOrMetals ? 1353 : 1110;
  const guideTips = buildQuickTips(swatches);

  const descParts = [
    undertoneLine
      ? `${undertoneLine.bold} ${undertoneLine.rest}`.trim()
      : null,
    contrastLine
      ? `${contrastLine.bold} ${contrastLine.rest}`.trim()
      : null,
    swatches.length > 0
      ? `Cores-chave: ${swatches.map((s) => s.name).join(", ")}.`
      : null,
    makeupItems.length > 0
      ? `Maquiagem: ${makeupItems.map((m) => m.label).join(", ")}.`
      : null,
    metalItems.length > 0
      ? `Metais: ${metalItems.map((m) => m.label).join(", ")}.`
      : null,
    guideTips.join(" "),
  ].filter(Boolean);

  return {
    seasonId: input.seasonId,
    seasonName,
    fileSlug: slugifySeasonName(seasonName),
    titleLines,
    titleFontSize,
    undertoneLine,
    contrastLine,
    swatches,
    makeupItems,
    metalItems,
    guideY,
    guideTips,
    accessibleTitle: `Glowing · Cartela de bolso · ${seasonName}`,
    accessibleDesc: descParts.join(" "),
  };
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/**
 * Gera a string SVG vetorial fiel ao gabarito 1080×1920 da Lina
 * (Stories ou Versão limpa), pronta para prévia, impressão A4 ou testes unitários.
 */
export function renderPocketCardSvg(
  data: PocketCardData,
  edition: PocketCardEdition,
): string {
  const isClean = edition === "limpa";
  const hasMakeup = data.makeupItems.length > 0;
  const hasMetals = data.metalItems.length > 0;
  const hasBothColumns = hasMakeup && hasMetals;
  const metalsX = hasBothColumns ? 621 : 90;

  const rules: string[] = ["M90 316H990", "M90 657H990"];
  if (hasMakeup || hasMetals) {
    rules.push("M90 1080H990");
    if (hasBothColumns) {
      rules.push("M573 1115V1318");
    }
  }

  const titleMarkup =
    data.titleLines.length === 1
      ? `<text x="90" y="528" font-size="${data.titleFontSize}">${escapeXml(data.titleLines[0])}</text>`
      : `<text x="90" y="417" font-size="${data.titleFontSize}">${escapeXml(data.titleLines[0])}</text>
      <text x="90" y="528" font-size="${data.titleFontSize}" font-style="italic">${escapeXml(data.titleLines[1])}</text>`;

  const swatchRects = data.swatches
    .map(
      (s) =>
        `<rect x="${s.x}" y="${s.y}" width="${s.width}" height="${s.height}" rx="9" fill="${s.hex}"${s.isLight ? ' stroke="#1a1208" stroke-opacity=".22" stroke-width="1.2"' : ' stroke="#1a1208" stroke-opacity=".14" stroke-width="1"'}/>`,
    )
    .join("\n      ");

  const swatchLabels = data.swatches
    .map((s) =>
      s.labelLines
        .map(
          (line, idx) =>
            `<text x="${s.labelX}" y="${s.labelY + idx * 36}">${escapeXml(line)}</text>`,
        )
        .join(""),
    )
    .join("\n      ");

  const dotBases = [1196, 1247, 1298];
  const makeupMarkup = hasMakeup
    ? `<text class="art-display art-ink" x="90" y="1142" font-size="42">Maquiagem</text>
      ${data.makeupItems
        .slice(0, 3)
        .map((item, idx) => {
          const baseY = dotBases[idx]!;
          return `<circle cx="105" cy="${baseY - 10}" r="15" fill="${item.hex}" stroke="#1a1208" stroke-opacity="${item.isLight ? ".24" : ".18"}" stroke-width="1"/>
      <text class="art-sans art-ink" x="136" y="${baseY}" font-size="30">${escapeXml(item.label)}</text>`;
        })
        .join("\n      ")}`
    : "";

  const metalsMarkup = hasMetals
    ? `<text class="art-display art-ink" x="${metalsX}" y="1142" font-size="42">Metais</text>
      ${data.metalItems
        .slice(0, 2)
        .map((item, idx) => {
          const baseY = dotBases[idx]!;
          return `<circle cx="${metalsX + 15}" cy="${baseY - 10}" r="15" fill="${item.hex}" stroke="#1a1208" stroke-opacity="${item.isLight ? ".24" : ".18"}" stroke-width="1"/>
      <text class="art-sans art-ink" x="${metalsX + 46}" y="${baseY}" font-size="30">${escapeXml(item.label)}</text>`;
        })
        .join("\n      ")}`
    : "";

  const guideTitleY = data.guideY + 56;
  const tip1Y = data.guideY + 112;
  const tip2Y = data.guideY + 164;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1920" viewBox="0 0 1080 1920" role="img" aria-labelledby="pocket-card-title pocket-card-desc" lang="pt-BR" data-edition="${edition}">
  <title id="pocket-card-title">${escapeXml(data.accessibleTitle)}</title>
  <desc id="pocket-card-desc">${escapeXml(data.accessibleDesc)}</desc>
  <defs>
    <linearGradient id="pocket-paper-wash" x1="0" x2="1" y1="0" y2="1">
      <stop stop-color="#f5e9dd"/>
      <stop offset=".38" stop-color="#faf7f0"/>
      <stop offset=".78" stop-color="#faf7f0"/>
      <stop offset="1" stop-color="#ede6d8"/>
    </linearGradient>
    <pattern id="pocket-paper-fiber" width="56" height="57" patternUnits="userSpaceOnUse">
      <path d="M4 6l5 1m25 15 3-1M13 37l3 1m20 11 6-1m9-11 2 1" fill="none" stroke="#6a5a4a" stroke-width="1" stroke-linecap="round" opacity=".14"/>
      <path d="M17 16h6m22 9 4 2M2 50l7 1m15-17 4-1" fill="none" stroke="#fffdf9" stroke-width="1.4" opacity=".55"/>
    </pattern>
    <style>
      .art-display { font-family: var(--font-display), "Fraunces", Georgia, serif; font-weight: 400; }
      .art-sans { font-family: var(--font-sans), "DM Sans", system-ui, sans-serif; font-weight: 400; }
      .art-label { font-weight: 500; }
      .art-ink { fill: #1a1208; }
      .art-muted { fill: #6a5a4a; }
      .art-terra { fill: #9e4f2c; }
      .art-rule { stroke: #cdbda9; stroke-width: 1.3; }
    </style>
  </defs>
  <g aria-hidden="true">
    ${
      isClean
        ? `<rect width="1080" height="1920" fill="#ffffff"/>`
        : `<rect width="1080" height="1920" fill="url(#pocket-paper-wash)"/>
    <rect width="1080" height="1920" fill="url(#pocket-paper-fiber)"/>
    <rect x="38" y="38" width="1004" height="1844" rx="10" fill="none" stroke="#cdbda9" stroke-opacity=".60"/>
    <rect x="50" y="50" width="980" height="1820" rx="7" fill="none" stroke="#cdbda9" stroke-opacity=".28"/>`
    }

    <g class="art-display art-ink">
      <text x="90" y="294" font-size="42">Glowing</text>
      ${titleMarkup}
    </g>
    <text class="art-sans art-label art-terra" x="990" y="294" text-anchor="end" font-size="24" letter-spacing="3">CARTELA DE BOLSO</text>
    <path class="art-rule" d="${rules.join(" ")}" fill="none"/>

    ${
      !isClean && data.titleFontSize >= 96
        ? `<g fill="none" stroke="#b8603a" stroke-width="1.7" opacity=".59">
      <path d="M726 394q106 4 202-38m-93 29q24-37 63-40-14 26-63 40Zm-52 8q22 25 70 14-29-17-70-14Zm99-18q32 11 69-9-39-2-69 9Z"/>
      <path d="M932 353q15-9 33-9m-23 21q11 2 25-1"/>
    </g>`
        : ""
    }

    <g class="art-sans art-muted" font-size="32">
      ${
        data.undertoneLine
          ? `<text x="90" y="582"><tspan class="art-label art-ink">${escapeXml(data.undertoneLine.bold)}</tspan>${data.undertoneLine.rest ? ` ${escapeXml(data.undertoneLine.rest)}` : ""}</text>`
          : ""
      }
      ${
        data.contrastLine
          ? `<text x="90" y="622"><tspan class="art-label art-ink">${escapeXml(data.contrastLine.bold)}</tspan>${data.contrastLine.rest ? ` ${escapeXml(data.contrastLine.rest)}` : ""}</text>`
          : ""
      }
    </g>

    <text class="art-display art-ink" x="90" y="708" font-size="46">Cores-chave</text>
    <g>
      ${swatchRects}
    </g>
    <g class="art-sans art-ink" font-size="30">
      ${swatchLabels}
    </g>

    ${makeupMarkup}
    ${metalsMarkup}

    <rect x="90" y="${data.guideY}" width="900" height="214" rx="14" fill="${isClean ? "#ffffff" : "#f2e8dc"}" stroke="#d3c3b0" stroke-width="1.25"/>
    <text class="art-display art-ink" x="120" y="${guideTitleY}" font-size="42">Guia rápido</text>
    <g fill="#9e4f2c">
      <path d="M124 ${tip1Y - 12}l5 5-5 5-5-5Z"/>
      <path d="M124 ${tip2Y - 12}l5 5-5 5-5-5Z"/>
    </g>
    <g class="art-sans art-ink" font-size="30">
      <text x="147" y="${tip1Y}">${escapeXml(data.guideTips[0])}</text>
      <text x="147" y="${tip2Y}">${escapeXml(data.guideTips[1])}</text>
    </g>
  </g>
</svg>`;
}
