/**
 * Explicações em linguagem simples dos termos da cartela (estação + 4 eixos).
 * Usado na cartela da cliente e na tela de liberação, para quem nunca ouviu falar
 * de "croma" ou "valor".
 */

export type GlossaryTermId = "season" | "temperature" | "value" | "chroma" | "contrast";

export type GlossaryTerm = {
  id: GlossaryTermId;
  term: string;
  /** Nome alternativo que a cliente pode ter ouvido. */
  aka?: string;
  /** O que é, em uma ou duas frases. */
  what: string;
  /** Como isso aparece no dia a dia (roupa, maquiagem). */
  inPractice: string;
};

const PT: GlossaryTerm[] = [
  {
    id: "season",
    term: "Estação (12 cartelas)",
    what:
      "A colorimetria agrupa as pessoas em 4 estações — Primavera, Verão, Outono e Inverno — e cada uma se divide em 3, somando 12 cartelas. A sua é a combinação das quatro características abaixo.",
    inPractice:
      "É o conjunto de cores que harmoniza com você: pele mais uniforme, olhar mais vivo e menos sombras no rosto.",
  },
  {
    id: "temperature",
    term: "Temperatura",
    aka: "subtom",
    what:
      "Diz se a sua pele, cabelo e olhos puxam para o dourado (quente) ou para o rosado e azulado (frio).",
    inPractice:
      "Quentes brilham com caramelo, coral e dourado; frias, com azul-gelo, rosa-frio e prata.",
  },
  {
    id: "value",
    term: "Valor",
    aka: "profundidade",
    what:
      "O quanto o seu conjunto pele + cabelo + olhos é claro ou escuro.",
    inPractice:
      "Valor claro fica melhor com cores leves; valor profundo sustenta cores escuras e densas sem pesar.",
  },
  {
    id: "chroma",
    term: "Croma",
    aka: "intensidade",
    what:
      "Se as cores que te favorecem são vivas e puras (croma alto) ou suaves e um pouco acinzentadas (croma baixo).",
    inPractice:
      "Cor viva demais para quem é suave “grita” mais que o rosto; cor apagada demais para quem é intensa deixa a pele sem vida.",
  },
  {
    id: "contrast",
    term: "Contraste",
    what:
      "A diferença entre o ponto mais claro e o mais escuro do seu rosto — por exemplo, pele clara com cabelo bem escuro é alto contraste.",
    inPractice:
      "Alto contraste pede combinações marcadas (preto com branco); baixo contraste fica melhor em tom sobre tom.",
  },
];

const EN: GlossaryTerm[] = [
  {
    id: "season",
    term: "Season (12 palettes)",
    what:
      "Color analysis groups people into 4 seasons — Spring, Summer, Autumn and Winter — each split into 3, for 12 palettes in total. Yours is the combination of the four traits below.",
    inPractice:
      "It is the set of colors that harmonizes with you: more even skin, brighter eyes and fewer shadows on the face.",
  },
  {
    id: "temperature",
    term: "Undertone",
    aka: "temperature",
    what:
      "Whether your skin, hair and eyes lean golden (warm) or pink and bluish (cool).",
    inPractice:
      "Warm people glow in caramel, coral and gold; cool people in icy blue, cool pink and silver.",
  },
  {
    id: "value",
    term: "Depth",
    aka: "value",
    what: "How light or dark your skin + hair + eyes are as a whole.",
    inPractice:
      "Light depth looks best in lighter colors; deep depth carries dark, dense colors without looking heavy.",
  },
  {
    id: "chroma",
    term: "Chroma",
    aka: "intensity",
    what:
      "Whether your best colors are vivid and clear (high chroma) or soft and slightly greyed (low chroma).",
    inPractice:
      "Colors too vivid for a soft person overpower the face; colors too muted for a bright person make the skin look dull.",
  },
  {
    id: "contrast",
    term: "Contrast",
    what:
      "The difference between the lightest and darkest points of your face — e.g. fair skin with very dark hair is high contrast.",
    inPractice:
      "High contrast calls for bold pairings (black and white); low contrast looks best tone on tone.",
  },
];

export function getAxisGlossary(locale: "pt" | "en" = "pt"): GlossaryTerm[] {
  return locale === "en" ? EN : PT;
}
