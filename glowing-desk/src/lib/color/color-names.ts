import { chromaFromLab, deltaE76, hexToLab } from "./cielab";
import type { LabColor } from "./types";

const HEX_PATTERN = /^#(?:[0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/;

export type NamedColorEntry = {
  name: string;
  hex: string;
};

/**
 * Dicionário curado de tons de moda e colorimetria pessoal em português.
 * Usado com distância perceptiva CIELAB para nomear qualquer #HEX da paleta.
 */
export const COLOR_NAME_DICTIONARY: readonly NamedColorEntry[] = [
  // Neutros claros, cremes e areias
  { name: "Branco Puro", hex: "#FFFFFF" },
  { name: "Off-White", hex: "#F7F4EC" },
  { name: "Marfim", hex: "#F1E8D4" },
  { name: "Creme Suave", hex: "#EADCC2" },
  { name: "Champanhe", hex: "#E5D3B3" },
  { name: "Areia Quente", hex: "#D6BE9B" },
  { name: "Bege Neutro", hex: "#C8B59B" },
  { name: "Camel", hex: "#BA9263" },
  { name: "Taupe Suave", hex: "#9C8D82" },

  // Cinzas, marrons e escuros neutros
  { name: "Cinza Gelo", hex: "#DCE1E6" },
  { name: "Cinza Pérola", hex: "#BCC3C9" },
  { name: "Cinza Médio", hex: "#8B9196" },
  { name: "Cinza Grafite", hex: "#50565E" },
  { name: "Chumbo Frio", hex: "#353B45" },
  { name: "Marrom Cacau", hex: "#6F4E3E" },
  { name: "Chocolate Amargo", hex: "#4D3124" },
  { name: "Café Expresso", hex: "#362219" },
  { name: "Preto Intenso", hex: "#161618" },
  { name: "Preto Puro", hex: "#000000" },

  // Terrosos, dourados e alaranjados
  { name: "Caramelo", hex: "#B97942" },
  { name: "Canela Quente", hex: "#A45B32" },
  { name: "Terracota Queimado", hex: "#B65334" },
  { name: "Ferrugem", hex: "#9A3F24" },
  { name: "Cobre Dourado", hex: "#C46D3B" },
  { name: "Laranja Vivo", hex: "#F97316" },
  { name: "Laranja Neon", hex: "#FF4500" },
  { name: "Âmbar", hex: "#D38728" },
  { name: "Ocre Dourado", hex: "#B88428" },
  { name: "Mostarda Suave", hex: "#CCA03D" },
  { name: "Amarelo Manteiga", hex: "#F0DD96" },
  { name: "Amarelo Sol", hex: "#E8B92E" },
  { name: "Amarelo Ouro", hex: "#FFD700" },
  { name: "Pêssego Quente", hex: "#EBB091" },
  { name: "Damasco", hex: "#E39468" },
  { name: "Salmão Delicado", hex: "#EE9A86" },
  { name: "Coral Suave", hex: "#DF7966" },
  { name: "Coral Vivo", hex: "#E8594E" },

  // Vermelhos, vinhos e rosas
  { name: "Vermelho Puro", hex: "#FF0000" },
  { name: "Vermelho Tomate", hex: "#C8372B" },
  { name: "Vermelho Rubi", hex: "#A41C35" },
  { name: "Cereja Fria", hex: "#B62246" },
  { name: "Vinho Borgonha", hex: "#6D1E31" },
  { name: "Marsala", hex: "#7F3542" },
  { name: "Ameixa Profunda", hex: "#582846" },
  { name: "Framboesa", hex: "#B83A65" },
  { name: "Pink Neon", hex: "#FF1493" },
  { name: "Rosa Pink", hex: "#EC4899" },
  { name: "Magenta Neon", hex: "#FF00FF" },
  { name: "Rosa Fúcsia", hex: "#C92C78" },
  { name: "Rosa Antigo", hex: "#C48A91" },
  { name: "Rosa Chá", hex: "#D9A6A6" },
  { name: "Rosa Bebê Frio", hex: "#E8B9C9" },
  { name: "Malva Suave", hex: "#9E768A" },

  // Lilases e roxos
  { name: "Lavanda Fria", hex: "#B4A3CE" },
  { name: "Lilás Pastel", hex: "#CCC0E2" },
  { name: "Roxo Elétrico", hex: "#7C3AED" },
  { name: "Violeta Real", hex: "#5C358C" },
  { name: "Berinjela", hex: "#432445" },

  // Azuis e cianos
  { name: "Ciano Neon", hex: "#00FFFF" },
  { name: "Azul Gelo", hex: "#CBE0EE" },
  { name: "Azul Bebê", hex: "#A4C6E0" },
  { name: "Azul Sereno", hex: "#6A8FAE" },
  { name: "Azul Jeans", hex: "#49698A" },
  { name: "Azul Turquesa", hex: "#2A9AA8" },
  { name: "Azul Petróleo", hex: "#22576A" },
  { name: "Azul Cobalto", hex: "#1F50AA" },
  { name: "Azul Elétrico", hex: "#0000FF" },
  { name: "Azul Royal", hex: "#234098" },
  { name: "Azul Marinho", hex: "#1B2B4B" },

  // Verdes
  { name: "Verde Neon", hex: "#00FF00" },
  { name: "Verde Limão", hex: "#7CFF6B" },
  { name: "Verde-Água Vivo", hex: "#00C2A8" },
  { name: "Verde Menta", hex: "#9AD0B7" },
  { name: "Verde Sálvia", hex: "#7E9A85" },
  { name: "Oliva Dourado", hex: "#7C7E39" },
  { name: "Verde Bandeira", hex: "#1F8A4C" },
  { name: "Verde Musgo", hex: "#4C5C34" },
  { name: "Verde Esmeralda", hex: "#177B5D" },
  { name: "Verde Pinheiro", hex: "#1F4F3E" },
] as const;

type LabEntry = {
  name: string;
  hex: string;
  lab: LabColor;
};

const DICTIONARY_LAB: readonly LabEntry[] = COLOR_NAME_DICTIONARY.map((entry) => ({
  ...entry,
  lab: hexToLab(entry.hex),
}));

export function normalizeHex(hex: string): string | null {
  const trimmed = hex.trim();
  if (!HEX_PATTERN.test(trimmed)) return null;
  if (trimmed.length === 4) {
    const expanded = trimmed
      .slice(1)
      .split("")
      .map((c) => c + c)
      .join("");
    return `#${expanded.toUpperCase()}`;
  }
  return trimmed.toUpperCase();
}

/**
 * Retorna o nome humano em português mais próximo via distância CIELAB.
 * Respeita `explicitLabel` quando já informado.
 */
export function resolveColorName(
  hex: string,
  explicitLabel?: string | null,
): string {
  const cleanLabel = explicitLabel?.trim();
  if (cleanLabel) return cleanLabel;

  const normalized = normalizeHex(hex);
  if (!normalized) return "Tom personalizado";

  const targetLab = hexToLab(normalized);
  let best = DICTIONARY_LAB[0]!;
  let bestDistance = Number.POSITIVE_INFINITY;

  for (const entry of DICTIONARY_LAB) {
    const dist = deltaE76(targetLab, entry.lab);
    if (dist < bestDistance) {
      bestDistance = dist;
      best = entry;
    }
  }

  return best.name;
}

export type PaletteFilterId = "all" | "neutrals" | "accents" | "light" | "deep";

export const PALETTE_FILTER_OPTIONS: ReadonlyArray<{
  id: PaletteFilterId;
  label: string;
}> = [
  { id: "all", label: "Todas" },
  { id: "neutrals", label: "Neutros" },
  { id: "accents", label: "Pontos de cor" },
  { id: "light", label: "Claras" },
  { id: "deep", label: "Profundas" },
];

export type ColorLabBuckets = {
  L: number;
  C: number;
  isNeutral: boolean;
  isAccent: boolean;
  isLight: boolean;
  isDeep: boolean;
};

/** Classifica um #HEX por luminosidade L* e croma C* em CIELAB. */
export function classifyColorByLab(hex: string): ColorLabBuckets {
  const normalized = normalizeHex(hex);
  if (!normalized) {
    return {
      L: 50,
      C: 0,
      isNeutral: true,
      isAccent: false,
      isLight: false,
      isDeep: false,
    };
  }
  const lab = hexToLab(normalized);
  const C = chromaFromLab(lab);
  const isNeutral = C < 22;
  return {
    L: lab.L,
    C,
    isNeutral,
    isAccent: !isNeutral,
    isLight: lab.L >= 65,
    isDeep: lab.L <= 42,
  };
}

export function matchesPaletteFilter(
  hex: string,
  filter: PaletteFilterId,
): boolean {
  if (filter === "all") return true;
  const buckets = classifyColorByLab(hex);
  switch (filter) {
    case "neutrals":
      return buckets.isNeutral;
    case "accents":
      return buckets.isAccent;
    case "light":
      return buckets.isLight;
    case "deep":
      return buckets.isDeep;
  }
}
