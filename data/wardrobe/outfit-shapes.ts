import type { OutfitPieceKind } from "@/lib/wardrobe/outfits";

/**
 * Silhuetas de flat-lay dos looks montados (catálogo próprio, vetorial).
 * Cada peça tem a própria caixa (w × h); o OutfitFlatLay posiciona e pinta.
 */
export type OutfitShape = {
  w: number;
  h: number;
  /** Contorno pintado com a cor da peça. */
  body: string;
  /** Costuras/recortes (traço fino). */
  details?: string;
  /** Alça (traço grosso na cor da peça). */
  strap?: string;
};

export const OUTFIT_SHAPES: Record<OutfitPieceKind, OutfitShape> = {
  blusa: {
    w: 100,
    h: 88,
    body: "M32 4 Q50 18 68 4 L88 12 L100 34 L84 42 L80 30 L82 86 Q50 90 18 86 L20 30 L16 42 L0 34 L12 12 Z",
    details: "M20 76 Q50 80 80 76",
  },
  camisa: {
    w: 100,
    h: 92,
    body: "M34 4 L50 14 L66 4 L88 12 L100 52 L86 56 L80 34 L82 90 L18 90 L20 34 L14 56 L0 52 L12 12 Z",
    details:
      "M50 14 V90 M34 4 L42 20 L50 14 L58 20 L66 4 M12 46 L20 44 M88 46 L80 44",
  },
  vestido: {
    w: 100,
    h: 150,
    body: "M34 4 Q50 16 66 4 L76 8 L74 40 Q72 50 68 54 L94 146 Q50 152 6 146 L32 54 Q28 50 26 40 L24 8 Z",
    details: "M31 54 Q50 59 69 54",
  },
  blazer: {
    w: 124,
    h: 112,
    body:
      "M40 2 L58 46 L58 110 L26 110 L26 42 L20 104 L2 100 L16 12 Z " +
      "M84 2 L66 46 L66 110 L98 110 L98 42 L104 104 L122 100 L108 12 Z",
    details: "M40 2 L50 30 L42 36 M84 2 L74 30 L82 36 M32 80 H48 M76 80 H92",
  },
  calca: {
    w: 80,
    h: 132,
    body: "M6 2 H74 L78 130 H48 L40 36 L32 130 H2 Z",
    details: "M6 12 H74 M40 12 V30",
  },
  saia: {
    w: 92,
    h: 84,
    body: "M20 2 H72 L90 80 Q46 86 2 80 Z",
    details: "M20 10 H72 M46 10 V82",
  },
  sapato: {
    w: 64,
    h: 34,
    body: "M2 26 Q2 14 16 14 Q30 14 40 10 Q56 6 62 18 Q64 30 56 32 L8 32 Q2 32 2 26 Z",
    details: "M16 14 Q28 22 40 10",
  },
  bolsa: {
    w: 64,
    h: 58,
    body: "M8 20 H56 Q60 20 60 26 L62 54 Q62 58 58 58 H6 Q2 58 2 54 L4 26 Q4 20 8 20 Z",
    details: "M4 32 H60",
    strap: "M20 20 Q20 3 32 3 Q44 3 44 20",
  },
};
