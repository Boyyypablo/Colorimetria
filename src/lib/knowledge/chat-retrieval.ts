import { KNOWLEDGE_CARDS } from "../../../data/knowledge/cards";
import type { KnowledgeAxis, KnowledgeCard } from "@/lib/knowledge/types";

/** Cards puramente internos de arquitetura/ML que não agregam na conversa com a cliente. */
const INTERNAL_ONLY_CARD_IDS = new Set([
  "consultant-gold",
  "llm-does-not-classify",
  "photo-needs-review",
  "measure-cheeks",
]);

type TopicRule = {
  keywords: string[];
  axes: KnowledgeAxis[];
  cardIds: string[];
};

const TOPIC_RULES: TopicRule[] = [
  {
    keywords: [
      "cabelo",
      "mecha",
      "mechas",
      "luzes",
      "loiro",
      "loira",
      "ruivo",
      "ruiva",
      "castanho",
      "morena",
      "iluminada",
      "tinta",
      "tintura",
      "coloracao",
      "acobreado",
      "cobre",
      "dourado",
      "platinado",
      "marsala",
      "raiz",
      "fio",
      "fios",
      "descolorir",
      "tonalizante",
      "hair",
      "highlights",
      "blonde",
      "brunette",
      "copper",
      "dye",
    ],
    axes: ["hair", "contrast"],
    cardIds: ["hair-complements", "hair-harmony-steps", "value-not-only-skin"],
  },
  {
    keywords: [
      "maquiagem",
      "make",
      "batom",
      "boca",
      "labio",
      "labios",
      "gloss",
      "sombra",
      "olho",
      "olhos",
      "delineador",
      "rimel",
      "blush",
      "contorno",
      "bronzer",
      "iluminador",
      "base",
      "corretivo",
      "po",
      "sobrancelha",
      "sobrancelhas",
      "makeup",
      "lipstick",
      "eyeshadow",
      "foundation",
      "concealer",
      "contour",
      "eyebrow",
      "eyebrows",
    ],
    axes: ["visagismo", "harmony", "temperature"],
    cardIds: [
      "makeup-blush-map",
      "base-undertone",
      "face-shapes-contour",
      "visagismo-not-season",
    ],
  },
  {
    keywords: [
      "olheira",
      "olheiras",
      "mancha",
      "manchas",
      "melasma",
      "vermelhidao",
      "espinha",
      "espinhas",
      "acne",
      "camuflagem",
      "disfarcar",
      "suavizar",
      "dark circles",
      "blemish",
      "redness",
      "spots",
    ],
    axes: ["visagismo", "harmony"],
    cardIds: [
      "camouflage-then-palette",
      "attention-redirect",
      "features-not-defects",
    ],
  },
  {
    keywords: [
      "rosto",
      "formato",
      "oval",
      "redondo",
      "quadrado",
      "nariz",
      "queixo",
      "visagismo",
      "traco",
      "tracos",
      "feicao",
      "feicoes",
      "temperamento",
      "estilo",
      "face shape",
      "features",
    ],
    axes: ["visagismo"],
    cardIds: [
      "visagismo-not-season",
      "face-shapes-contour",
      "features-not-defects",
      "temperament-style",
    ],
  },
  {
    keywords: [
      "roupa",
      "roupas",
      "look",
      "looks",
      "blusa",
      "camisa",
      "vestido",
      "blazer",
      "casaco",
      "calca",
      "saia",
      "sapato",
      "bolsa",
      "lenco",
      "estampa",
      "tecido",
      "jeans",
      "preto",
      "branco",
      "fora da paleta",
      "nao esta na paleta",
      "nao esta na cartela",
      "gosto de",
      "amo usar",
      "casamento",
      "festa",
      "trabalho",
      "entrevista",
      "monocromatico",
      "monocromia",
      "combinar",
      "combinacao",
      "outfit",
      "clothes",
      "dress",
      "black",
      "white",
      "off palette",
      "wedding",
      "work",
    ],
    axes: ["harmony", "contrast", "chroma"],
    cardIds: [
      "off-palette",
      "sister-palette",
      "color-wheel-harmony",
      "monochrome-family",
      "consultoria-practice",
    ],
  },
  {
    keywords: [
      "oculos",
      "armacao",
      "brinco",
      "brincos",
      "colar",
      "joia",
      "joias",
      "bijuteria",
      "acessorio",
      "acessorios",
      "metal",
      "metais",
      "ouro",
      "dourado",
      "prata",
      "prateado",
      "rose",
      "platina",
      "glasses",
      "jewelry",
      "gold",
      "silver",
      "metals",
      "accessories",
    ],
    axes: ["contrast", "temperature"],
    cardIds: ["metals-glasses", "contrast-bands"],
  },
  {
    keywords: [
      "foto",
      "selfie",
      "luz",
      "iluminacao",
      "lampada",
      "amarela",
      "sombra",
      "errada",
      "certeza",
      "duvida",
      "confianca",
      "outra estacao",
      "outra cartela",
      "revisao",
      "irma",
      "cartela irma",
      "subtom",
      "contraste",
      "quente",
      "frio",
      "neutro",
      "photo",
      "lighting",
      "undertone",
      "contrast",
      "sister",
    ],
    axes: ["photo_quality", "temperature", "contrast", "value", "chroma"],
    cardIds: [
      "photo-protocol",
      "light-and-perception",
      "false-warm-light",
      "temperature-ambiguous",
      "sister-palette",
      "contrast-bands",
      "chroma-bright-soft",
      "value-not-only-skin",
    ],
  },
];

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokenize(value: string): Set<string> {
  const norm = normalizeText(value);
  const out = new Set<string>();
  for (const token of norm.split(" ")) {
    if (token.length >= 3) out.add(token);
  }
  return out;
}

/**
 * Seleciona os cards de colorimetria/visagismo mais relevantes para a pergunta
 * da cliente no chat, sem depender de embeddings locais/Ollama.
 */
export function selectKnowledgeCardsForChat(opts: {
  message: string;
  recentMessages?: string[];
  seasonId?: string | null;
  goals?: string[];
  rubricCardIds?: string[];
  limit?: number;
}): KnowledgeCard[] {
  const limit = opts.limit ?? 8;
  const seasonId = opts.seasonId?.trim() || null;
  const goalsSet = new Set((opts.goals ?? []).map((g) => g.toLowerCase()));
  const rubricSet = new Set(opts.rubricCardIds ?? []);

  const currentNorm = normalizeText(opts.message);
  const recentNorm = normalizeText((opts.recentMessages ?? []).slice(-4).join(" "));
  const currentTokens = tokenize(opts.message);
  const recentTokens = tokenize((opts.recentMessages ?? []).slice(-4).join(" "));

  const boostedAxes = new Set<KnowledgeAxis>();
  const boostedCardIds = new Set<string>();

  for (const rule of TOPIC_RULES) {
    const matchedCurrent = rule.keywords.some((kw) => currentNorm.includes(kw));
    const matchedRecent =
      !matchedCurrent && rule.keywords.some((kw) => recentNorm.includes(kw));
    if (matchedCurrent || matchedRecent) {
      for (const axis of rule.axes) boostedAxes.add(axis);
      for (const id of rule.cardIds) boostedCardIds.add(id);
    }
  }

  const scored: Array<{ card: KnowledgeCard; score: number }> = [];

  for (const card of KNOWLEDGE_CARDS) {
    if (INTERNAL_ONLY_CARD_IDS.has(card.id)) continue;

    // Respeita cards exclusivos de outras estações
    if (
      card.seasonIds.length > 0 &&
      (!seasonId || !card.seasonIds.includes(seasonId))
    ) {
      continue;
    }

    let score = 0;

    // Card específico da estação da cliente sempre entra forte
    if (seasonId && card.seasonIds.includes(seasonId)) {
      score += 12;
    }

    // Match direto de tópico detectado na pergunta
    if (boostedCardIds.has(card.id)) {
      score += 9;
    }

    for (const axis of card.axes) {
      if (boostedAxes.has(axis)) score += 3;
    }

    // Match lexical direto com título/corpo/dicas do card
    const cardTokens = tokenize(
      `${card.title} ${card.body} ${card.do.join(" ")} ${card.dont.join(" ")}`,
    );
    let lexicalHits = 0;
    for (const token of currentTokens) {
      if (cardTokens.has(token)) lexicalHits += 2;
    }
    for (const token of recentTokens) {
      if (cardTokens.has(token) && !currentTokens.has(token)) lexicalHits += 1;
    }
    score += Math.min(lexicalHits, 10);

    // Reforço leve de objetivos e rubrica da análise
    if (card.goals.some((g) => goalsSet.has(g))) {
      score += 1.5;
    }
    if (rubricSet.has(card.id)) {
      score += 2;
    }

    // Base útil geral quando a cliente faz uma pergunta aberta (ex.: "por onde começo?")
    if (
      card.id === "sister-palette" ||
      card.id === "off-palette" ||
      card.id === "consultoria-practice"
    ) {
      score += 1;
    }

    if (score > 0) {
      scored.push({ card, score });
    }
  }

  scored.sort((a, b) => b.score - a.score || a.card.id.localeCompare(b.card.id));
  return scored.slice(0, limit).map((item) => item.card);
}
